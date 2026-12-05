import { randomUUID } from 'node:crypto';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ImageExtension } from '../upload/image-upload.config';
import { assertValidImageSignature } from '../upload/image-upload.config';

type ImageFolder = 'menu' | 'restaurant';

@Injectable()
export class SupabaseStorageService {
  private readonly url: string;
  private readonly secretKey: string;
  private readonly bucket: string;

  constructor(config: ConfigService) {
    this.url = (config.get<string>('SUPABASE_URL') ?? '').replace(/\/$/, '');
    this.secretKey =
      config.get<string>('SUPABASE_SECRET_KEY') ??
      config.get<string>('SUPABASE_SERVICE_ROLE_KEY') ??
      '';
    this.bucket =
      config.get<string>('SUPABASE_STORAGE_BUCKET') ?? 'restaurant-assets';
  }

  async uploadImage(
    file: Express.Multer.File,
    folder: ImageFolder,
  ): Promise<string> {
    return this.uploadImageBuffer(file.buffer, file.mimetype, folder);
  }

  async uploadImageBuffer(
    buffer: Buffer,
    contentType: string,
    folder: ImageFolder,
  ): Promise<string> {
    const extension: ImageExtension = assertValidImageSignature(buffer);
    if (!this.url || !this.secretKey) {
      throw new ServiceUnavailableException(
        'Supabase Storage is not configured. Set SUPABASE_URL and SUPABASE_SECRET_KEY.',
      );
    }

    const objectPath = `${folder}/${randomUUID()}.${extension}`;
    const encodedPath = objectPath
      .split('/')
      .map((part) => encodeURIComponent(part))
      .join('/');
    const bucket = encodeURIComponent(this.bucket);
    const legacyJwtKey = !this.secretKey.startsWith('sb_');
    const body = new ArrayBuffer(buffer.byteLength);
    new Uint8Array(body).set(buffer);
    let response: Response;
    try {
      response = await fetch(
        `${this.url}/storage/v1/object/${bucket}/${encodedPath}`,
        {
          method: 'POST',
          headers: {
            apikey: this.secretKey,
            ...(legacyJwtKey
              ? { Authorization: `Bearer ${this.secretKey}` }
              : {}),
            'Content-Type': contentType,
            'Cache-Control': '31536000',
            'x-upsert': 'false',
          },
          body,
        },
      );
    } catch {
      throw new ServiceUnavailableException(
        'Could not reach Supabase Storage. Please try again.',
      );
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(
        `Supabase Storage rejected the image upload (HTTP ${response.status}). Check the bucket and storage permissions.`,
      );
    }

    return `${this.url}/storage/v1/object/public/${bucket}/${encodedPath}`;
  }
}
