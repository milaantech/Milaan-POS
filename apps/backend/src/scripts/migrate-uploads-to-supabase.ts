import { NestFactory } from '@nestjs/core';
import { extname, basename, join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { uploadsDir } from '../common/upload/image-upload.config';
import { SupabaseStorageService } from '../common/storage/supabase-storage.service';
import { PrismaService } from '../prisma/prisma.service';

const MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

function localUploadFilename(url: string | null): string | null {
  if (!url) return null;
  const pathname = new URL(url, 'http://localhost').pathname;
  const prefix = '/api/uploads/';
  if (!pathname.startsWith(prefix)) return null;

  const filename = decodeURIComponent(pathname.slice(prefix.length));
  if (!filename || basename(filename) !== filename) {
    throw new Error(`Unsafe local upload path: ${pathname}`);
  }
  return filename;
}

async function main() {
  process.env.VERCEL = '1';
  const { AppModule } = await import('../app.module.js');
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const prisma = app.get(PrismaService);
    const storage = app.get(SupabaseStorageService);
    const [items, restaurants] = await Promise.all([
      prisma.menuItem.findMany({
        where: { imageUrl: { not: null } },
        select: { id: true, imageUrl: true },
      }),
      prisma.restaurant.findMany({
        where: { logoUrl: { not: null } },
        select: { id: true, logoUrl: true },
      }),
    ]);

    let migrated = 0;
    for (const item of items) {
      const filename = localUploadFilename(item.imageUrl);
      if (!filename) continue;
      const extension = extname(filename).toLowerCase();
      const contentType = MIME_TYPES[extension];
      if (!contentType)
        throw new Error(`Unsupported image extension: ${extension}`);
      const buffer = await readFile(join(uploadsDir(), filename));
      const imageUrl = await storage.uploadImageBuffer(
        buffer,
        contentType,
        'menu',
      );
      await prisma.menuItem.update({
        where: { id: item.id },
        data: { imageUrl },
      });
      migrated += 1;
    }

    for (const restaurant of restaurants) {
      const filename = localUploadFilename(restaurant.logoUrl);
      if (!filename) continue;
      const extension = extname(filename).toLowerCase();
      const contentType = MIME_TYPES[extension];
      if (!contentType)
        throw new Error(`Unsupported image extension: ${extension}`);
      const buffer = await readFile(join(uploadsDir(), filename));
      const logoUrl = await storage.uploadImageBuffer(
        buffer,
        contentType,
        'restaurant',
      );
      await prisma.restaurant.update({
        where: { id: restaurant.id },
        data: { logoUrl },
      });
      migrated += 1;
    }

    console.log(`Migrated ${migrated} local image(s) to Supabase Storage.`);
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  console.error(
    `Upload migration failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
