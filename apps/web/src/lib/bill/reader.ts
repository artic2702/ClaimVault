import type { BillReading } from '@/lib/bill/judge';

export type WorkerAnswer =
  | { type: 'ready' }
  | { type: 'read'; reading: BillReading }
  | { type: 'failed' };

/**
 * Reads bills in a worker. The first time, the browser downloads the reader
 * (about 20 MB), and keeps it. Close it afterwards: it needs a lot of memory.
 */
export class BillReader {
  private readonly worker = new Worker(
    new URL('../../workers/bill-reader.worker.ts', import.meta.url),
    { type: 'module' },
  );
  private hasFailed = false;
  private settle?: {
    resolve: (reading: BillReading) => void;
    reject: (error: Error) => void;
  };

  constructor(onReady: () => void) {
    this.worker.onmessage = ({ data }: MessageEvent<WorkerAnswer>) => {
      if (data.type === 'ready') onReady();
      else if (data.type === 'read') this.settle?.resolve(data.reading);
      else this.fail();
    };
    // An old browser, or a download that stopped.
    this.worker.onerror = () => this.fail();
  }

  /** One photo at a time. */
  read(photo: Blob): Promise<BillReading> {
    return new Promise((resolve, reject) => {
      this.settle = { resolve, reject };
      if (this.hasFailed) this.fail();
      else this.worker.postMessage(photo);
    });
  }

  close() {
    this.worker.terminate();
  }

  private fail() {
    this.hasFailed = true;
    this.settle?.reject(new Error('The bill could not be read'));
  }
}
