import { BadRequestException } from '@nestjs/common';
import { existsSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import type { Request } from 'express';
import { memoryStorage, type FileFilterCallback } from 'multer';

// Persisted separately from the app's own image (a bind/named volume in
// docker-compose.yml) so uploaded menu photos survive container rebuilds,
// the same way the Postgres volume survives them — see README/ARCHITECTURE.
export function uploadsDir(): string {
  const dir = process.env.UPLOADS_DIR ?? join(process.cwd(), 'uploads');
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  return dir;
}

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

export const imageUploadOptions = {
  storage: memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter: (
    _req: Request,
    file: Express.Multer.File,
    cb: FileFilterCallback,
  ) => {
    const ext = extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !file.mimetype.startsWith('image/')) {
      cb(
        new BadRequestException(
          'Only image files (jpg, png, webp, gif) are allowed',
        ),
      );
      return;
    }
    cb(null, true);
  },
};

// The client-declared filename and MIME type are not trustworthy. Check the
// uploaded bytes before sending them to durable storage.
export type ImageExtension = 'jpg' | 'png' | 'gif' | 'webp';

const SIGNATURES: {
  extension: ImageExtension;
  match: (buf: Buffer) => boolean;
}[] = [
  {
    extension: 'jpg',
    match: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    extension: 'png',
    match: (b) =>
      b[0] === 0x89 &&
      b[1] === 0x50 &&
      b[2] === 0x4e &&
      b[3] === 0x47 &&
      b[4] === 0x0d &&
      b[5] === 0x0a &&
      b[6] === 0x1a &&
      b[7] === 0x0a,
  },
  {
    extension: 'gif',
    match: (b) => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46,
  },
  {
    extension: 'webp',
    match: (b) =>
      b[0] === 0x52 &&
      b[1] === 0x49 &&
      b[2] === 0x46 &&
      b[3] === 0x46 &&
      b[8] === 0x57 &&
      b[9] === 0x45 &&
      b[10] === 0x42 &&
      b[11] === 0x50,
  },
];

export function assertValidImageSignature(buffer: Buffer): ImageExtension {
  if (!Buffer.isBuffer(buffer)) {
    throw new BadRequestException('Uploaded file could not be read');
  }
  const header = buffer.subarray(0, 16);
  const signature = SIGNATURES.find((candidate) => candidate.match(header));
  if (!signature) {
    throw new BadRequestException(
      'File content does not match a supported image format (jpg, png, webp, gif)',
    );
  }
  return signature.extension;
}
