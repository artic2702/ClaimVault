import { useEffect, useState, type RefObject } from 'react';

/** The light is not in TypeScript's list of camera features yet. */
type Light = { torch?: boolean };

/** Draws the part of the video that is on screen, as object-fit: cover does. */
export function drawFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement) {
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

/** The largest 3 to 4 part of the picture, at full sharpness. */
export function fullFrame(video: HTMLVideoElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(video.videoWidth, (video.videoHeight * 3) / 4);
  canvas.height = (canvas.width * 4) / 3;
  drawFrame(video, canvas);
  return canvas;
}

export interface Camera {
  isBlocked: boolean;
  /** There while the camera is running. */
  track: MediaStreamTrack | undefined;
  hasLight: boolean;
  isLightOn: boolean;
  toggleLight: () => Promise<void>;
}

/** Shows the back camera in the video while `active`. */
export function useCamera(
  videoRef: RefObject<HTMLVideoElement | null>,
  active: boolean,
): Camera {
  const [isBlocked, setIsBlocked] = useState(false);
  const [track, setTrack] = useState<MediaStreamTrack>();
  const [isLightOn, setIsLightOn] = useState(false);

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

  return { isBlocked, track, hasLight, isLightOn, toggleLight };
}
