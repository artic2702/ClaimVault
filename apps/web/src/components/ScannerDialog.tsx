'use client';

import {
  useLayoutEffect,
  useRef,
  type ChangeEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { Banner, Button, IconButton } from '@/components/ui';
import type { Camera } from '@/hooks/useCamera';

/** Full screen and always dark, for everything that uses the camera. */
export function ScannerDialog({
  label,
  closeLabel,
  onClose,
  camera,
  children,
}: {
  label: string;
  closeLabel: string;
  onClose: () => void;
  /** Left out while the camera is off. */
  camera?: Camera;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // As in PhotoViewer: closes before React removes it, so focus goes back.
  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="cv-scanner"
      data-theme="dark"
      aria-label={label}
      onCancel={(event) => {
        // Closing the file picker sends the same event.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
    >
      <header>
        <IconButton icon="x" label={closeLabel} onClick={onClose} />
        {camera?.hasLight && (
          <IconButton
            icon="flashlight"
            label={camera.isLightOn ? 'Turn off light' : 'Turn on light'}
            onClick={() => void camera.toggleLight()}
          />
        )}
      </header>
      {children}
    </dialog>
  );
}

/** The camera picture, or other ways to give a photo when it is blocked. */
export function CameraView({
  videoRef,
  camera,
  subject,
  hint,
  notice,
  shutter,
  onPick,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  camera: Camera;
  /** Such as "bill", for "choose a photo of the bill". */
  subject: string;
  hint: string;
  notice?: ReactNode;
  shutter?: ReactNode;
  onPick: (file: File) => void;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Lets the same file be picked again.
    event.target.value = '';
    if (file) onPick(file);
  };

  return (
    <>
      <div className="cv-scanner__view">
        {notice}
        {camera.isBlocked ? (
          <>
            <Banner kind="warning" title="The camera isn’t available">
              {`Allow the camera in your browser’s settings, or choose a photo of the ${subject}.`}
            </Banner>
            <Button
              block
              icon="camera"
              className="cv-touch-only"
              onClick={() => cameraRef.current?.click()}
            >
              Take photo
            </Button>
            <Button
              block
              variant="secondary"
              icon="image"
              onClick={() => galleryRef.current?.click()}
            >
              Choose from gallery
            </Button>
          </>
        ) : (
          <>
            <div className="cv-scanner__guide">
              <video ref={videoRef} autoPlay muted playsInline />
              <i />
              <i />
              <i />
              <i />
            </div>
            <p>{hint}</p>
          </>
        )}
      </div>
      {!camera.isBlocked && (
        <footer>
          <IconButton
            icon="image"
            label="Choose from gallery"
            onClick={() => galleryRef.current?.click()}
          />
          {shutter ?? <span />}
          <span />
        </footer>
      )}
      <input
        ref={cameraRef}
        hidden
        type="file"
        accept="image/*"
        capture="environment"
        aria-label="Take photo"
        onChange={onChange}
      />
      <input
        ref={galleryRef}
        hidden
        type="file"
        accept="image/*"
        aria-label="Choose from gallery"
        onChange={onChange}
      />
    </>
  );
}
