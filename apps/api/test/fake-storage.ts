import type {
  StorageService,
  StoredFile,
  UploadTarget,
} from '../src/storage/storage.service.js';

/** Stands in for S3, so tests need no network and never touch real photos. */
export class FakeStorage implements Pick<StorageService, keyof StorageService> {
  readonly files = new Map<string, Uint8Array>();
  /** Set to make every call fail, as when S3 is down. */
  isDown = false;

  reset(): void {
    this.files.clear();
    this.isDown = false;
  }

  uploadTarget(key: string, size: number): Promise<UploadTarget> {
    return this.answer({
      url: `https://fake/${key}?size=${size}`,
      headers: {},
    });
  }

  viewUrl(key: string): Promise<string> {
    return Promise.resolve(`https://fake/${key}`);
  }

  inspect(key: string): Promise<StoredFile | null> {
    const file = this.files.get(key);
    return this.answer(
      file ? { size: file.length, firstBytes: file.slice(0, 3) } : null,
    );
  }

  deleteFiles(keys: string[]): Promise<string[]> {
    if (!this.isDown) keys.forEach((key) => this.files.delete(key));
    return this.answer(keys);
  }

  private answer<T>(value: T): Promise<T> {
    return this.isDown
      ? Promise.reject(new Error('Storage is down'))
      : Promise.resolve(value);
  }
}
