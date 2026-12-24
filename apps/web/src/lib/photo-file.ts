/** Longest side in pixels. Large enough to read small print on a bill. */
const MAX_SIDE = 2560;
/** Product photos are only shown small, and load many at a time in lists. */
const MAX_PRODUCT_SIDE = 1200;

export class UnreadablePhotoError extends Error {}

/**
 * Makes a smaller JPEG copy of a photo. Uploads are faster on mobile data, and
 * the copy leaves out hidden details such as where the photo was taken.
 */
export async function toJpeg(file: File, isProduct: boolean): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();

    const side = Math.max(image.naturalWidth, image.naturalHeight);
    const scale = Math.min(
      1,
      (isProduct ? MAX_PRODUCT_SIDE : MAX_SIDE) / side,
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d')!;
    // JPEG has no transparency, which would otherwise turn black.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.85),
    );
    if (!blob) throw new UnreadablePhotoError();
    return blob;
  } catch {
    throw new UnreadablePhotoError();
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Sends a file straight to storage. fetch can't report upload progress. */
export function putFile(
  { url, headers }: { url: string; headers: Record<string, string> },
  body: Blob,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const fail = () => reject(new Error('The upload did not finish'));
    request.open('PUT', url);
    for (const [name, value] of Object.entries(headers)) {
      request.setRequestHeader(name, value);
    }
    request.upload.onprogress = ({ loaded, total }) =>
      onProgress(Math.round((loaded / total) * 100));
    request.onload = () => (request.status === 200 ? resolve() : fail());
    request.onerror = fail;
    request.onabort = fail;
    signal.addEventListener('abort', () => request.abort());
    if (signal.aborted) fail();
    else request.send(body);
  });
}
