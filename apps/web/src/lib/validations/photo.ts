export type PhotoType = 'RECEIPT' | 'WARRANTY_CARD' | 'PRODUCT' | 'OTHER';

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

export const PHOTO_TYPES: Record<PhotoType, string> = {
  RECEIPT: 'Receipt',
  WARRANTY_CARD: 'Warranty card',
  PRODUCT: 'Product',
  OTHER: 'Other',
};
