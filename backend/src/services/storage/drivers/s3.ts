import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { config } from "@src/helpers/config";
import { NODE_ENV, S3_ERROR_NAMES } from "@src/helpers/constants";
import { HTTP_STATUS } from "@src/helpers/error/constants";
import { logger } from "@src/helpers/logger";
import { assertSafeRelativePath } from "@src/services/storage/path";
import type { StorageService } from "@src/services/storage/types";

export class S3StorageService implements StorageService {
  private client: S3Client;
  private bucket = config.storage.s3.bucket;
  // Bucket check, started by the first operation rather than the constructor:
  // a promise created there could reject before anyone awaits it (unhandled
  // rejection). Cleared on failure so a later operation retries.
  private ready: Promise<void> | null = null;

  constructor() {
    this.client = new S3Client({
      endpoint: config.storage.s3.endpoint,
      region: config.storage.s3.region,
      forcePathStyle: config.storage.s3.forcePathStyle,
      credentials: {
        accessKeyId: config.storage.s3.accessKey,
        secretAccessKey: config.storage.s3.secretKey,
      },
    });
  }

  private ensureReady(): Promise<void> {
    this.ready ??= this.setUpBucket();
    return this.ready;
  }

  private async setUpBucket(): Promise<void> {
    try {
      await this.ensureBucket();
    } catch (error) {
      this.ready = null;
      throw error;
    }
  }

  private async ensureBucket(): Promise<void> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      return;
    } catch {
      // Bucket missing or not reachable — handled below.
    }

    // In production the bucket must be pre-provisioned and the app should run
    // with a least-privilege, bucket-scoped credential — never require
    // s3:CreateBucket at runtime. Auto-create only as a dev convenience.
    if (config.nodeEnv === NODE_ENV.PRODUCTION) {
      logger.warn(
        `S3 bucket "${this.bucket}" not found; pre-provision it (auto-create is disabled in production)`,
      );
      return;
    }

    await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
    logger.info(`S3 bucket "${this.bucket}" created`);
  }

  // Reject traversing/absolute keys before they reach S3 (defence in depth:
  // the key may originate, directly or not, from request input).
  private safeKey(relativePath: string): string {
    assertSafeRelativePath(relativePath);
    return relativePath;
  }

  async saveText(relativePath: string, content: string): Promise<string> {
    await this.ensureReady();
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: this.safeKey(relativePath),
        Body: content,
        ContentType: "text/plain",
      }),
    );

    return relativePath;
  }

  async saveJson(relativePath: string, value: unknown): Promise<string> {
    await this.ensureReady();
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: this.safeKey(relativePath),
        Body: JSON.stringify(value, null, 2),
        ContentType: "application/json",
      }),
    );

    return relativePath;
  }

  async saveBuffer(relativePath: string, buffer: Buffer): Promise<string> {
    await this.ensureReady();
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: this.safeKey(relativePath),
        Body: buffer,
      }),
    );

    return relativePath;
  }

  async readText(relativePath: string): Promise<string | null> {
    const buffer = await this.readBuffer(relativePath);

    if (!buffer) {
      return null;
    }

    return buffer.toString("utf8");
  }

  async readBuffer(relativePath: string): Promise<Buffer | null> {
    await this.ensureReady();
    try {
      const response = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: this.safeKey(relativePath),
        }),
      );

      if (!response.Body) {
        return null;
      }

      const bytes = await response.Body.transformToByteArray();
      return Buffer.from(bytes);
    } catch (error) {
      const err = error as {
        name?: string;
        $metadata?: { httpStatusCode?: number };
      };

      if (
        err.name === S3_ERROR_NAMES.NO_SUCH_KEY ||
        err.$metadata?.httpStatusCode === HTTP_STATUS.NOT_FOUND
      ) {
        return null;
      }

      throw error;
    }
  }

  async readJson<T>(relativePath: string): Promise<T | null> {
    const content = await this.readText(relativePath);

    if (!content) {
      return null;
    }

    try {
      return JSON.parse(content) as T;
    } catch {
      return null;
    }
  }

  async delete(relativePath: string): Promise<boolean> {
    await this.ensureReady();
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: this.safeKey(relativePath),
        }),
      );

      return true;
    } catch (error) {
      const err = error as {
        name?: string;
        $metadata?: { httpStatusCode?: number };
      };

      if (
        err.name === S3_ERROR_NAMES.NO_SUCH_KEY ||
        err.$metadata?.httpStatusCode === HTTP_STATUS.NOT_FOUND
      ) {
        return false;
      }

      throw error;
    }
  }

  async close(): Promise<void> {
    this.client.destroy();
  }
}
