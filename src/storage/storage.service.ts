import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomBytes } from 'crypto';
import { extname } from 'path';
import sharp from 'sharp';

export interface SavedFile {
  filename: string;
  key: string;
  relativePath: string;
  url: string; // private reference ("/key"), NOT openable: use getSignedViewUrl()
  size: number;
  mimeType: string;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client | null = null;
  private readonly bucket: string;

  constructor() {
    const accountId = process.env.R2_ACCOUNT_ID;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
    this.bucket = process.env.R2_BUCKET_NAME || '';

    if (accountId && accessKeyId && secretAccessKey && this.bucket) {
      const endpoint =
        process.env.R2_ENDPOINT ||
        `https://${accountId}.r2.cloudflarestorage.com`;
      this.client = new S3Client({
        region: 'auto',
        endpoint,
        credentials: { accessKeyId, secretAccessKey },
        forcePathStyle: true,
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      });
      this.logger.log(`R2 storage configured for bucket "${this.bucket}"`);
    } else {
      this.logger.warn(
        '⚠️ R2 storage not configured — set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME',
      );
    }
  }

  private assertConfigured() {
    if (!this.client) {
      throw new InternalServerErrorException(
        'Storage is not configured (missing R2 environment variables)',
      );
    }
  }

  async saveFile(file: Express.Multer.File, folder: string): Promise<SavedFile> {
    if (!file) throw new BadRequestException('No file provided');
    this.assertConfigured();

    const ext = extname(file.originalname || '').toLowerCase() || '.bin';
    const filename = `${Date.now()}-${randomBytes(6).toString('hex')}${ext}`;
    const key = `${folder}/${filename}`;

    try {
      await this.client!.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype,
          CacheControl: 'private, no-store',
        }),
      );
    } catch (err: any) {
      this.logger.error(`R2 upload failed: ${err?.message}`, err?.stack);
      throw new InternalServerErrorException('Failed to upload file to storage');
    }

    return {
      filename,
      key,
      relativePath: `/${key}`,
      url: `/${key}`,
      size: file.size,
      mimeType: file.mimetype,
    };
  }

  // Temporary link for viewing a private file. Check permission before calling.
  async getSignedViewUrl(stored: string, expiresInSeconds = 300): Promise<string> {
    this.assertConfigured();
    return getSignedUrl(
      this.client!,
      new GetObjectCommand({ Bucket: this.bucket, Key: this.toKey(stored) }),
      { expiresIn: expiresInSeconds },
    );
  }

  async deleteByUrl(url?: string | null): Promise<void> {
    if (!url || !this.client) return;
    const key = this.toKey(url);
    try {
      await this.client.send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
      );
    } catch (err) {
      this.logger.warn(`R2 delete failed for ${key}: ${(err as Error).message}`);
    }
  }

  // Accepts "key", "/key" or a full URL saved earlier
  private toKey(stored: string): string {
    const path = /^https?:\/\//i.test(stored)
      ? decodeURIComponent(new URL(stored).pathname)
      : stored;
    return path.replace(/^\/+/, '');
  }

  async extractDominantColor(buffer: Buffer): Promise<string | null> {
    try {
      const { data, info } = await sharp(buffer)
        .resize(32, 32, { fit: 'inside' })
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      const counts: Record<string, number> = {};
      const channels = info.channels;
      for (let i = 0; i < data.length; i += channels) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        if (max > 245 && min > 245) continue;
        if (max < 15) continue;
        const qr = Math.min(255, Math.round(r / 16) * 16);
        const qg = Math.min(255, Math.round(g / 16) * 16);
        const qb = Math.min(255, Math.round(b / 16) * 16);
        const key = `${qr},${qg},${qb}`;
        counts[key] = (counts[key] || 0) + 1;
      }

      const entries = Object.entries(counts);
      if (!entries.length) return null;
      entries.sort((a, b) => b[1] - a[1]);
      const rgb = entries[0][0].split(',').map(Number);
      return `#${rgb
        .map((n) => n.toString(16).padStart(2, '0'))
        .join('')}`;
    } catch (err) {
      this.logger.warn(
        `Dominant color extraction failed: ${(err as Error).message}`,
      );
      return null;
    }
  }
}