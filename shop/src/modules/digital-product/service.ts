import { randomBytes, randomUUID } from "node:crypto";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { Logger } from "@medusajs/framework/types";
import { MedusaError, MedusaService } from "@medusajs/framework/utils";

import DigitalAsset from "./models/digital-asset";
import DigitalDownload from "./models/digital-download";

export type DigitalProductOptions = {
  /** Public URL of the shop API, base of the emailed download links. */
  downloadBaseUrl: string;
  /** S3 endpoint the server uploads through (internal, e.g. http://minio:9000). */
  endpoint: string;
  /** Public S3 endpoint the signed download URLs point to. */
  publicEndpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Days a download link stays valid after the order. */
  linkTtlDays: number;
  /** Downloads allowed per purchased item. */
  maxDownloads: number;
  /** Seconds a signed S3 URL stays valid once a download starts. */
  signedUrlTtlSeconds: number;
};

type InjectedDependencies = {
  logger: Logger;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const TOKEN_BYTES = 32;

/** Keeps the original name readable while making it safe as an S3 key part. */
const safeFileName = (name: string): string =>
  name
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .slice(-120) || "file";

class DigitalProductModuleService extends MedusaService({
  DigitalAsset,
  DigitalDownload,
}) {
  protected readonly logger_: Logger;
  protected readonly options_: DigitalProductOptions;
  protected readonly client_: S3Client;
  protected readonly signingClient_: S3Client;

  constructor(container: InjectedDependencies, options: DigitalProductOptions) {
    super(...arguments);
    this.logger_ = container.logger;
    this.options_ = options;

    const base = {
      region: options.region,
      forcePathStyle: true,
      credentials: {
        accessKeyId: options.accessKeyId,
        secretAccessKey: options.secretAccessKey,
      },
    };
    this.client_ = new S3Client({ ...base, endpoint: options.endpoint });
    // Signing never contacts the server, but the signature covers the host:
    // sign against the public endpoint so the browser can use the URL.
    this.signingClient_ = new S3Client({
      ...base,
      endpoint: options.publicEndpoint,
    });
  }

  /** Public URL of a download link (src/api/downloads/[token]/route.ts). */
  downloadUrl(token: string): string {
    return `${this.options_.downloadBaseUrl.replace(/\/+$/, "")}/downloads/${token}`;
  }

  get maxDownloads(): number {
    return this.options_.maxDownloads;
  }

  /** Stores a file in the private bucket and returns its key. */
  async putFile(
    body: Buffer,
    fileName: string,
    mimeType: string,
  ): Promise<string> {
    const key = `digital/${randomUUID()}/${safeFileName(fileName)}`;
    await this.client_.send(
      new PutObjectCommand({
        Bucket: this.options_.bucket,
        Key: key,
        Body: body,
        ContentType: mimeType,
      }),
    );
    return key;
  }

  async removeFile(key: string): Promise<void> {
    try {
      await this.client_.send(
        new DeleteObjectCommand({ Bucket: this.options_.bucket, Key: key }),
      );
    } catch (error) {
      // An orphan object only costs storage; never fail the admin action.
      this.logger_.warn(`Digital product: could not delete ${key}: ${String(error)}`);
    }
  }

  /** New download grant values for a purchased item. */
  newGrant(): { token: string; expires_at: Date; max_downloads: number } {
    return {
      token: randomBytes(TOKEN_BYTES).toString("base64url"),
      expires_at: new Date(Date.now() + this.options_.linkTtlDays * DAY_MS),
      max_downloads: this.options_.maxDownloads,
    };
  }

  /**
   * Checks a download token, counts the download and returns a short-lived
   * signed URL to the file. Throws NOT_FOUND for any invalid token so the
   * response never tells an expired link from a forged one.
   */
  async redeem(token: string): Promise<string> {
    const [download] = await this.listDigitalDownloads(
      { token },
      { relations: ["asset"], take: 1 },
    );

    const invalid =
      !download ||
      new Date(download.expires_at).getTime() < Date.now() ||
      download.download_count >= download.max_downloads;
    if (invalid) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        "This download link is invalid or has expired.",
      );
    }

    await this.updateDigitalDownloads({
      id: download.id,
      download_count: download.download_count + 1,
    });

    return getSignedUrl(
      this.signingClient_,
      new GetObjectCommand({
        Bucket: this.options_.bucket,
        Key: download.asset.file_key,
        ResponseContentDisposition: `attachment; filename="${safeFileName(download.asset.file_name)}"`,
      }),
      { expiresIn: this.options_.signedUrlTtlSeconds },
    );
  }
}

export default DigitalProductModuleService;
