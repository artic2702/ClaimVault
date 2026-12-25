import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { putFile, toJpeg } from '@/lib/photo-file';
import type { ItemPhoto, NewPhoto, PhotoType } from '@/lib/validations/photo';

const photosKey = (itemId: string) => ['items', 'photos', itemId];

export function usePhotos(itemId: string) {
  return useQuery({
    queryKey: photosKey(itemId),
    queryFn: () => apiFetch<ItemPhoto[]>(`/items/${itemId}/photos`),
    // Links work for at least 5 minutes, so get new ones before that.
    staleTime: 4 * 60 * 1000,
  });
}

/** The product photo also shows on the item itself and in lists. */
function refreshPhotos(queryClient: QueryClient, itemId: string) {
  void queryClient.invalidateQueries({ queryKey: ['items', 'list'] });
  void queryClient.invalidateQueries({ queryKey: ['items', 'detail', itemId] });
  return queryClient.invalidateQueries({ queryKey: photosKey(itemId) });
}

interface Upload {
  type: PhotoType;
  file: File;
  onProgress: (percent: number) => void;
  signal: AbortSignal;
}

/** Sends a photo that is already a small JPEG. */
async function uploadJpeg(
  itemId: string,
  type: PhotoType,
  jpeg: Blob,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
) {
  const path = `/items/${itemId}/photos`;
  const { id, upload } = await apiFetch<NewPhoto>(path, {
    method: 'POST',
    body: JSON.stringify({ type, size: jpeg.size }),
    signal,
  });
  // The last percent is for the check that the photo arrived.
  await putFile(
    upload,
    jpeg,
    (percent) => onProgress(Math.min(percent, 99)),
    signal,
  );
  return apiFetch<ItemPhoto>(`${path}/${id}/complete`, {
    method: 'POST',
    signal,
  });
}

export function useUploadPhoto(itemId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ type, file, onProgress, signal }: Upload) =>
      uploadJpeg(
        itemId,
        type,
        await toJpeg(file, type === 'PRODUCT'),
        onProgress,
        signal,
      ),
    onSuccess: () => refreshPhotos(queryClient, itemId),
  });
}

/** Adds the scanned bill to the item that was just made from it. */
export function useAttachBill() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, bill }: { itemId: string; bill: Blob }) =>
      uploadJpeg(
        itemId,
        'RECEIPT',
        bill,
        () => {},
        new AbortController().signal,
      ),
    onSuccess: (_, { itemId }) => refreshPhotos(queryClient, itemId),
  });
}

export function useDeletePhoto(itemId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (photoId: string) =>
      apiFetch<null>(`/items/${itemId}/photos/${photoId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => refreshPhotos(queryClient, itemId),
  });
}
