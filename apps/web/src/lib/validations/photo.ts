/** The kinds that show in the photo tabs of an item. */
export type GalleryPhotoType = 'RECEIPT' | 'WARRANTY_CARD' | 'PRODUCT' | 'OTHER';
/** A service bill shows with its service record instead. */
export type PhotoType = GalleryPhotoType | 'SERVICE_BILL';

export interface ItemPhoto {
  id: string;
  type: PhotoType;
  /** Temporary links, which stop working after a few minutes. */
  url: string;
  downloadUrl: string;
  createdAt: string;
}

/** What the API returns before the file is uploaded. */
export interface NewPhoto {
  id: string;
  upload: { url: string; headers: Record<string, string> };
}

export const PHOTO_TYPES: Record<GalleryPhotoType, string> = {
  RECEIPT: 'Receipt',
  WARRANTY_CARD: 'Warranty card',
  PRODUCT: 'Product',
  OTHER: 'Other',
};

export const photoLabel = (type: PhotoType) =>
  type === 'SERVICE_BILL' ? 'Bill' : PHOTO_TYPES[type];
