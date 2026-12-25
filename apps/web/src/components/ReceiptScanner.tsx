'use client';

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { BlobImage } from '@/components/BlobImage';
import { Banner, Button, IconButton } from '@/components/ui';
import { useBillCamera } from '@/hooks/useBillCamera';
import { ApiError } from '@/lib/api';
import { toJpeg } from '@/lib/photo-file';
import { readReceipt, type ScannedFields } from '@/lib/receipt';

export interface Scan {
  bill: Blob;
  fields: ScannedFields;
  /** Why the user has to type the details, unless that was their own choice. */
  problem?: { title: string; text: string };
}

const TYPE_IT = 'Type the details below. The photo is saved with your item.';

function problemFor(error: unknown): Scan['problem'] {
  if (error instanceof ApiError) {
    const title =
      error.status === 429
        ? 'Too many scans in a minute'
        : 'Bills can’t be read right now';
    return { title, text: TYPE_IT };
  }
  return { title: 'No internet connection', text: TYPE_IT };
}

/** Camera and reading, full screen. The form then shows what was found. */
export function ReceiptScanner({
  onClose,
  onScan,
}: {
  onClose: () => void;
  onScan: (scan: Scan) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController>(undefined);
  const [bill, setBill] = useState<Blob>();
  const [isUnreadable, setIsUnreadable] = useState(false);

  // As in PhotoViewer: closes before React removes it, so focus goes back.
  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => () => abortRef.current?.abort(), []);

  const read = async (photo: Blob) => {
    // The camera and a tap can both take the photo at the same moment.
    if (abortRef.current && !abortRef.current.signal.aborted) return;
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;
    setIsUnreadable(false);

    let jpeg: Blob;
    try {
      jpeg = await toJpeg(photo, false);
    } catch {
      controller.abort();
      setIsUnreadable(true);
      return;
    }
    if (signal.aborted) return;
    setBill(jpeg);
    try {
      const fields = await readReceipt(jpeg, signal);
      if (signal.aborted) return;
      const isEmpty = Object.keys(fields).length === 0;
      onScan({
        bill: jpeg,
        fields,
        problem: isEmpty
          ? { title: 'We couldn’t read this bill', text: TYPE_IT }
          : undefined,
      });
    } catch (error) {
      if (signal.aborted) return;
      onScan({ bill: jpeg, fields: {}, problem: problemFor(error) });
    }
  };

  const camera = useBillCamera(videoRef, !bill, (photo) => void read(photo));

  const onPick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Lets the same file be picked again.
    event.target.value = '';
    if (file) void read(file);
  };

  return (
    <dialog
      ref={dialogRef}
      className="cv-scanner"
      data-theme="dark"
      aria-label="Scan receipt"
      onCancel={(event) => {
        // Closing the file picker sends the same event.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
    >
      <header>
        <IconButton
          icon="x"
          label={bill ? 'Cancel' : 'Close camera'}
          onClick={onClose}
        />
        {!bill && camera.hasLight && (
          <IconButton
            icon="flashlight"
            label={camera.isLightOn ? 'Turn off light' : 'Turn on light'}
            onClick={() => void camera.toggleLight()}
          />
        )}
      </header>

      {bill ? (
        <>
          <div className="cv-scanner__view">
            <div className="cv-scanner__guide">
              <BlobImage blob={bill} alt="Your bill" />
            </div>
            <div className="cv-scanner__reading" role="status">
              <h2>Reading your bill</h2>
              <p>
                This takes a few seconds. You can check every detail before
                saving.
              </p>
            </div>
          </div>
          <footer className="cv-scanner__one">
            <Button
              block
              variant="secondary"
              onClick={() => onScan({ bill, fields: {} })}
            >
              Type it myself
            </Button>
          </footer>
        </>
      ) : (
        <>
          <div className="cv-scanner__view">
            {isUnreadable && (
              <Banner kind="error" title="This photo can’t be opened">
                Choose another photo, or take a new one.
              </Banner>
            )}
            {camera.isBlocked ? (
              <>
                <Banner kind="warning" title="The camera isn’t available">
                  Allow the camera in your browser’s settings, or choose a photo
                  of the bill.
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
                <p>Fit the whole bill inside the corners</p>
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
              <button
                type="button"
                className="cv-scanner__shutter"
                aria-label="Take photo"
                onClick={camera.takePhoto}
              />
              <span />
            </footer>
          )}
        </>
      )}

      <input
        ref={cameraRef}
        hidden
        type="file"
        accept="image/*"
        capture="environment"
        aria-label="Take photo"
        onChange={onPick}
      />
      <input
        ref={galleryRef}
        hidden
        type="file"
        accept="image/*"
        aria-label="Choose from gallery"
        onChange={onPick}
      />
    </dialog>
  );
}
