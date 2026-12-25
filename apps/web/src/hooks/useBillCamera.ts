import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { drawFrame, fullFrame, useCamera } from '@/hooks/useCamera';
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
  const camera = useCamera(videoRef, active);
  const { track } = camera;
  const onPhotoRef = useRef(onPhoto);
  useEffect(() => {
    onPhotoRef.current = onPhoto;
  });

  const takePhoto = useCallback(() => {
    const video = videoRef.current;
    if (!video?.videoWidth) return;
    fullFrame(video).toBlob(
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

  return { ...camera, takePhoto };
}
