import {
  DeleteObjectsCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema.js';

export const UPLOAD_URL_SECONDS = 5 * 60;
const VIEW_URL_SECONDS = 10 * 60;

export interface UploadTarget {
  url: string;
  /** The browser must send exactly these, because they are signed. */
  headers: Record<string, string>;
}

export interface StoredFile {
  size: number;
  firstBytes: Uint8Array;
}

/** The only place that talks to S3. Files go straight to and from browsers. */
@Injectable()
export class StorageService {
  private readonly s3: S3Client;
  private readonly bucket: string;

  constructor(config: ConfigService<Env, true>) {
    this.bucket = config.get('S3_BUCKET', { infer: true });
    this.s3 = new S3Client({
      region: config.get('S3_REGION', { infer: true }),
      endpoint: config.get('S3_ENDPOINT', { infer: true }),
      credentials: {
        accessKeyId: config.get('S3_ACCESS_KEY_ID', { infer: true }),
        secretAccessKey: config.get('S3_SECRET_ACCESS_KEY', { infer: true }),
      },
      // Otherwise the SDK signs a checksum of an empty file into upload links.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }

  /** A link that accepts one JPEG of exactly this size, once. */
  async uploadTarget(key: string, size: number): Promise<UploadTarget> {
    // If-None-Match: * makes S3 refuse to replace a file that already exists.
    const url = await getSignedUrl(
      this.s3,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: 'image/jpeg',
        ContentLength: size,
        IfNoneMatch: '*',
      }),
      {
        expiresIn: UPLOAD_URL_SECONDS,
        signableHeaders: new Set([
          'host',
          'content-type',
          'content-length',
          'if-none-match',
        ]),
        unhoistableHeaders: new Set(['if-none-match']),
      },
    );
    return {
      url,
      headers: { 'Content-Type': 'image/jpeg', 'If-None-Match': '*' },
    };
  }

  /**
   * A link that shows the file for 5 to 10 minutes. The signing time is
   * rounded down to 5 minutes, so the link stays the same for a while and the
   * browser can reuse the photo it already downloaded. With `saveAs`, opening
   * the link saves the file under that name instead.
   */
  viewUrl(key: string, saveAs?: string): Promise<string> {
    const window = (VIEW_URL_SECONDS / 2) * 1000;
    return getSignedUrl(
      this.s3,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseContentType: 'image/jpeg',
        ResponseContentDisposition:
          saveAs && `attachment; filename="${saveAs}"`,
        ResponseCacheControl: `private, max-age=${VIEW_URL_SECONDS}`,
      }),
      {
        expiresIn: VIEW_URL_SECONDS,
        signingDate: new Date(Math.floor(Date.now() / window) * window),
      },
    );
  }

  /** The size and first bytes of a file, or null when it is not there. */
  async inspect(key: string): Promise<StoredFile | null> {
    try {
      const { ContentRange, Body } = await this.s3.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Range: 'bytes=0-2',
        }),
      );
      return {
        size: Number(ContentRange?.split('/')[1]),
        firstBytes: await Body!.transformToByteArray(),
      };
    } catch (error) {
      // Our key may not list the bucket, so S3 answers 403 for a missing file.
      const status =
        error instanceof S3ServiceException && error.$metadata.httpStatusCode;
      if (status === 403 || status === 404) return null;
      throw error;
    }
  }

  /** Deletes up to 1,000 files and returns the keys that are gone. */
  async deleteFiles(keys: string[]): Promise<string[]> {
    const { Errors = [] } = await this.s3.send(
      new DeleteObjectsCommand({
        Bucket: this.bucket,
        Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true },
      }),
    );
    const failed = new Set(Errors.map(({ Key }) => Key));
    return keys.filter((key) => !failed.has(key));
  }
}
