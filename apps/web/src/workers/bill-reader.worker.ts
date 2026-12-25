/// <reference lib="webworker" />
/**
 * Reads bills on the user's own device, beside the page so that it doesn't
 * freeze. The photo is not sent anywhere for this.
 */
import { PaddleOCR } from '@paddleocr/paddleocr-js';
import cv from '@techstark/opencv-js';
import { findFields } from '@/lib/bill/fields';
import { makeLines, type FoundText } from '@/lib/bill/lines';
import type { WorkerAnswer } from '@/lib/bill/reader';
import { averageScore, judge } from '@/lib/bill/judge';
import { todayInIndia } from '@/lib/today';

/** As in services/ocr: larger is slower, and finds no more text. */
const FIND_TEXT = { textDetLimitSideLen: 1280, textDetLimitType: 'max' };

// All files are ours: the library would get them from other companies.
const ready = PaddleOCR.create({
  textDetectionModelName: 'PP-OCRv6_tiny_det',
  textDetectionModelAsset: {
    url: new URL('./models/find-text.tar', import.meta.url).href,
  },
  textRecognitionModelName: 'PP-OCRv6_small_rec',
  textRecognitionModelAsset: {
    url: new URL('./models/read-text.tar', import.meta.url).href,
  },
  ortOptions: {
    backend: 'wasm',
    // The library's types only know a folder. Our build renames the file.
    wasmPaths: {
      wasm: new URL(
        'onnxruntime-web/ort-wasm-simd-threaded.wasm',
        import.meta.url,
      ).href,
    } as unknown as string,
    // More need special headers, which would block photos from storage.
    numThreads: 1,
  },
});

interface Reading {
  found: FoundText[];
  /** Most of the text goes up or down: the photo was taken sideways. */
  isSideways: boolean;
  score: number;
}

async function read(photo: ImageBitmap, degrees: number): Promise<Reading> {
  const isTurned = degrees % 180 !== 0;
  const canvas = new OffscreenCanvas(
    isTurned ? photo.height : photo.width,
    isTurned ? photo.width : photo.height,
  );
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((degrees * Math.PI) / 180);
  context.drawImage(photo, -photo.width / 2, -photo.height / 2);

  const ocr = await ready;
  // The library only accepts a photo when there is a page, so it gets pixels.
  // cv is ready, as the library has loaded it. Don't await it: its "then"
  // gives itself again, which never ends.
  const picture = cv.matFromImageData(
    context.getImageData(0, 0, canvas.width, canvas.height),
  );
  try {
    const [{ items }] = await ocr.predict(picture as never, FIND_TEXT as never);
    const found = items.map(({ text, score, poly }) => ({
      text,
      score,
      poly: poly,
    })) as FoundText[];
    const upright = found.filter(({ poly }) => {
      const [xs, ys] = [poly.map(([x]) => x), poly.map(([, y]) => y)];
      const size = (all: number[]) => Math.max(...all) - Math.min(...all);
      return size(ys) <= 1.5 * size(xs);
    });
    return {
      found,
      isSideways: upright.length < found.length / 2,
      score: averageScore(found),
    };
  } finally {
    picture.delete();
  }
}

/** Turns the photo when it was taken sideways or upside down. */
async function readUpright(photo: ImageBitmap): Promise<Reading> {
  let best = await read(photo, 0);
  if (best.found.length === 0) return best;
  const rank = ({ isSideways, score }: Reading) => score - (isSideways ? 1 : 0);
  const turns = best.isSideways ? [90, 270] : best.score < 0.9 ? [180] : [];
  for (const degrees of turns) {
    const reading = await read(photo, degrees);
    if (rank(reading) > rank(best)) best = reading;
    if (rank(best) > 0.93) break;
  }
  return best;
}

const answer = (message: WorkerAnswer) => self.postMessage(message);

ready.then(
  () => answer({ type: 'ready' }),
  () => answer({ type: 'failed' }),
);

self.onmessage = async ({ data }: MessageEvent<Blob>) => {
  try {
    const photo = await createImageBitmap(data);
    const { found, score } = await readUpright(photo);
    photo.close();
    const fields = findFields(makeLines(found), todayInIndia());
    answer({ type: 'read', reading: judge(fields, score) });
  } catch {
    answer({ type: 'failed' });
  }
};
