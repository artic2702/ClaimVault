'use client';

import { useState } from 'react';
import { AddPhotoSheet } from '@/components/AddPhotoSheet';
import { PhotoViewer } from '@/components/PhotoViewer';
import { useToast } from '@/components/ToastProvider';
import { Banner, Button, Dialog, Tabs } from '@/components/ui';
import { useDeletePhoto, usePhotos } from '@/hooks/usePhotos';
import { errorText } from '@/lib/api';
import { PHOTO_TYPES, type GalleryPhotoType } from '@/lib/validations/photo';

/** An item's photos in tabs, with adding, viewing and deleting. */
export function ItemPhotos({
  itemId,
  canDelete,
}: {
  itemId: string;
  canDelete: boolean;
}) {
  const toast = useToast();
  const { data: photos, isError, refetch } = usePhotos(itemId);
  const deletePhoto = useDeletePhoto(itemId);
  const [addingType, setAddingType] = useState<GalleryPhotoType>();
  const [openId, setOpenId] = useState<string>();
  const [deletingId, setDeletingId] = useState<string>();
  const openPhoto = photos?.find(({ id }) => id === openId);

  const onDelete = () => {
    deletePhoto.mutate(deletingId!, { onSuccess: () => toast('Photo deleted') });
    setDeletingId(undefined);
  };

  const panel = (type: GalleryPhotoType) => {
    const name = PHOTO_TYPES[type].toLowerCase();
    const add = (text: string) => (
      <Button
        data-needs-connection=""
        variant="secondary"
        icon="camera"
        onClick={() => setAddingType(type)}
      >
        {text}
      </Button>
    );
    if (!photos) {
      return (
        <div className="cv-photo">
          {isError && (
            <>
              <p>Your photos didn’t load</p>
              <Button variant="secondary" onClick={() => refetch()}>
                Try again
              </Button>
            </>
          )}
        </div>
      );
    }
    const shown = photos.filter((photo) => photo.type === type);
    if (shown.length === 0) {
      return (
        <div className="cv-photo">
          <p>No {name} photo yet</p>
          {add('Add photo')}
        </div>
      );
    }
    return (
      <>
        {/* A new photo comes first, and the key scrolls back to it. */}
        <div key={shown[0].id} className="cv-photos">
          {shown.map((photo, index) => (
            <button
              key={photo.id}
              type="button"
              className="cv-photo"
              aria-label={`Open ${name} photo ${shown.length > 1 ? `${index + 1} of ${shown.length} ` : ''}full screen`}
              onClick={() => setOpenId(photo.id)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- private photo, not for the image optimizer */}
              <img src={photo.url} alt="" />
            </button>
          ))}
        </div>
        <div className="cv-photos__add">{add('Add another photo')}</div>
      </>
    );
  };

  // Other has no tab until it is used, as most items never need it.
  const types = (Object.keys(PHOTO_TYPES) as GalleryPhotoType[]).filter(
    (type) => type !== 'OTHER' || photos?.some((photo) => photo.type === type),
  );

  return (
    <section className="cv-gallery" aria-label="Photos">
      {deletePhoto.isError && (
        <Banner kind="error" title="Your photo wasn’t deleted">
          {errorText(deletePhoto.error)}
        </Banner>
      )}
      <Tabs
        label="Photos"
        tabs={types.map((type) => ({
          id: type,
          label: PHOTO_TYPES[type],
          content: panel(type),
        }))}
      />
      {addingType && (
        <AddPhotoSheet
          itemId={itemId}
          initialType={addingType}
          onClose={() => setAddingType(undefined)}
        />
      )}
      {openPhoto && (
        <PhotoViewer
          photo={openPhoto}
          onClose={() => setOpenId(undefined)}
          onExpired={() => refetch()}
          onDelete={
            canDelete
              ? () => {
                  setOpenId(undefined);
                  setDeletingId(openPhoto.id);
                }
              : undefined
          }
        />
      )}
      <Dialog
        open={deletingId !== undefined}
        danger
        title="Delete this photo?"
        confirmLabel="Delete"
        cancelLabel="Keep photo"
        onClose={() => setDeletingId(undefined)}
        onConfirm={onDelete}
      >
        <p>It will be deleted for everyone in this vault. You can’t undo this.</p>
      </Dialog>
    </section>
  );
}
