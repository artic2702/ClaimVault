'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Banner,
  BottomSheet,
  Button,
  ChoiceGroup,
  UploadProgress,
} from '@/components/ui';
import { useUploadPhoto } from '@/hooks/usePhotos';
import { ApiError, errorText } from '@/lib/api';
import { UnreadablePhotoError } from '@/lib/photo-file';
import {
  PHOTO_TYPES,
  photoLabel,
  type GalleryPhotoType,
  type ItemPhoto,
  type PhotoType,
} from '@/lib/validations/photo';

const TYPES = Object.keys(PHOTO_TYPES) as GalleryPhotoType[];

function uploadErrorText(error: Error): string {
  if (error instanceof UnreadablePhotoError) {
    return 'We can’t open this file. Choose a JPG or PNG photo.';
  }
  return error instanceof ApiError
    ? errorText(error)
    : 'Check your internet connection, then try again.';
}

/** Choose, uploading, saved. Mount it to open it, starting on `initialType`. */
export function AddPhotoSheet({
  itemId,
  initialType,
  onUploaded,
  onClose,
}: {
  itemId: string;
  initialType: PhotoType;
  /** Takes the photo instead of the sheet saying that it is saved. */
  onUploaded?: (photo: ItemPhoto) => void;
  onClose: () => void;
}) {
  const [type, setType] = useState<PhotoType>(initialType);
  const [percent, setPercent] = useState(0);
  const upload = useUploadPhoto(itemId);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController>(undefined);
  const lastFileRef = useRef<File>(undefined);

  // Leaving the page stops the upload.
  useEffect(() => () => abortRef.current?.abort(), []);

  const start = (file: File) => {
    const controller = new AbortController();
    abortRef.current = controller;
    lastFileRef.current = file;
    setPercent(0);
    upload.mutate(
      { type, file, onProgress: setPercent, signal: controller.signal },
      { onSuccess: onUploaded },
    );
  };
  const onPick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Lets the same file be chosen again.
    event.target.value = '';
    if (file) start(file);
  };
  const cancel = () => {
    abortRef.current?.abort();
    upload.reset();
  };

  const label = photoLabel(type);
  return (
    <BottomSheet
      open
      title={upload.isSuccess ? 'Photo saved' : 'Add a photo'}
      // A stray tap outside only stops the upload; the next one closes.
      onClose={upload.isPending ? cancel : onClose}
    >
      <div className="cv-stack" aria-live="polite">
        {upload.isPending ? (
          <>
            <UploadProgress name={label} percent={percent} onCancel={cancel} />
            <p className="cv-muted">Keep the app open until this finishes.</p>
          </>
        ) : upload.isSuccess ? (
          <>
            <UploadProgress name={label} percent={100} />
            <p>You’ll find it under {label} on this item.</p>
            <Button block onClick={onClose}>
              Done
            </Button>
            <Button block variant="secondary" onClick={() => upload.reset()}>
              Add another photo
            </Button>
          </>
        ) : (
          <>
            {upload.isError && (
              <Banner
                kind="error"
                title="Your photo wasn’t saved"
                {...(!(upload.error instanceof UnreadablePhotoError) && {
                  actionLabel: 'Try again',
                  onAction: () => start(lastFileRef.current!),
                })}
              >
                {uploadErrorText(upload.error)}
              </Banner>
            )}
            {type !== 'SERVICE_BILL' && (
              <ChoiceGroup
                label="What is it?"
                options={Object.values(PHOTO_TYPES)}
                value={[label]}
                onValueChange={([chosen]) =>
                  setType(TYPES.find((key) => PHOTO_TYPES[key] === chosen)!)
                }
              />
            )}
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
          </>
        )}
      </div>
    </BottomSheet>
  );
}
