import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import {
  CHECK_HEIGHT,
  CHECK_WIDTH,
  difference,
  looksLikeBill,
} from '@/lib/receipt';

const CHECK_EVERY = 200;
/** How many checks in a row the bill must be still: about one second. */
const STEADY_CHECKS = 5;
/** A hand always moves a little, and a camera always has some noise. */
const STEADY_DIFFERENCE = 6;

/** The light is not in TypeScript's list of camera features yet. */
type Light = { torch?: boolean };

/** Draws the part of the video that is on screen, as object-fit: cover does. */
function drawFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement) {
  const { videoWidth, videoHeight } = video;
  const scale = Math.max(
    canvas.width / videoWidth,
    canvas.height / videoHeight,
  );
  const width = videoWidth * scale;
  const height = videoHeight * scale;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(
    video,
    (canvas.width - width) / 2,
    (canvas.height - height) / 2,
    width,
    height,
  );
  return context;
}

function smallGrayCopy(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
): Uint8Array {
  canvas.width = CHECK_WIDTH;
  canvas.height = CHECK_HEIGHT;
  const { data } = drawFrame(video, canvas).getImageData(
    0,
    0,
    CHECK_WIDTH,
    CHECK_HEIGHT,
  );
  return Uint8Array.from(
    { length: CHECK_WIDTH * CHECK_HEIGHT },
    (_, i) => (data[4 * i] + data[4 * i + 1] + data[4 * i + 2]) / 3,
  );
}

/**
 * Shows the back camera in the video while `active`, and takes the photo by
 * itself once a whole bill is steady in the picture.
 */
export function useBillCamera(
  videoRef: RefObject<HTMLVideoElement | null>,
  active: boolean,
  onPhoto: (photo: Blob) => void,
) {
  const [isBlocked, setIsBlocked] = useState(false);
  const [track, setTrack] = useState<MediaStreamTrack>();
  const [isLightOn, setIsLightOn] = useState(false);
  const onPhotoRef = useRef(onPhoto);
  useEffect(() => {
    onPhotoRef.current = onPhoto;
  });

  useEffect(() => {
    if (!active) return;
    let stream: MediaStream | undefined;
    let isStopped = false;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());

    const start = async () => {
      try {
        // Without https the browser has no mediaDevices at all.
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'environment',
            width: { ideal: 3840 },
            height: { ideal: 2160 },
          },
        });
        if (isStopped) return stop();
        videoRef.current!.srcObject = stream;
        setTrack(stream.getVideoTracks()[0]);
        setIsBlocked(false);
      } catch {
        if (!isStopped) setIsBlocked(true);
      }
    };
    void start();
    return () => {
      isStopped = true;
      stop();
      setTrack(undefined);
      setIsLightOn(false);
    };
  }, [active, videoRef]);

  const takePhoto = useCallback(() => {
    const video = videoRef.current;
    if (!video?.videoWidth) return;
    const canvas = document.createElement('canvas');
    // The largest 3 to 4 part of the picture, at full sharpness.
    canvas.width = Math.min(video.videoWidth, (video.videoHeight * 3) / 4);
    canvas.height = (canvas.width * 4) / 3;
    drawFrame(video, canvas);
    canvas.toBlob(
      (blob) => blob && onPhotoRef.current(blob),
      'image/jpeg',
      0.95,
    );
  }, [videoRef]);

  useEffect(() => {
    if (!track) return;
    const canvas = document.createElement('canvas');
    let previous: Uint8Array | undefined;
    let steady = 0;
    const timer = setInterval(() => {
      const video = videoRef.current;
      if (!video?.videoWidth) return;
      const picture = smallGrayCopy(video, canvas);
      const isStill =
        previous !== undefined &&
        difference(picture, previous) < STEADY_DIFFERENCE;
      previous = picture;
      steady = isStill && looksLikeBill(picture) ? steady + 1 : 0;
      if (steady < STEADY_CHECKS) return;
      clearInterval(timer);
      takePhoto();
    }, CHECK_EVERY);
    return () => clearInterval(timer);
  }, [track, takePhoto, videoRef]);

  const hasLight = Boolean((track?.getCapabilities?.() as Light)?.torch);
  const toggleLight = async () => {
    try {
      await track?.applyConstraints({
        advanced: [{ torch: !isLightOn } as MediaTrackConstraintSet],
      });
      setIsLightOn(!isLightOn);
    } catch {
      // The phone said no, for example with a low battery.
    }
  };

  return { isBlocked, takePhoto, hasLight, isLightOn, toggleLight };
}
