import { describe, expect, it, jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { Readable } from 'node:stream';
import { SupabaseStorageService } from './supabase-storage.service';

function uploadedImage(buffer: Buffer): Express.Multer.File {
  return {
    fieldname: 'file',
    originalname: 'image.jpg',
    encoding: '7bit',
    mimetype: 'image/jpeg',
    size: buffer.length,
    stream: Readable.from([buffer]),
    destination: '',
    filename: '',
    path: '',
    buffer,
  };
}

describe('SupabaseStorageService', () => {
  const service = new SupabaseStorageService(
    new ConfigService({
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SECRET_KEY: 'sb_secret_test',
      SUPABASE_STORAGE_BUCKET: 'restaurant-assets',
    }),
  );

  it('uploads verified image bytes and returns the public object URL', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 200 }));
    try {
      const url = await service.uploadImage(
        uploadedImage(Buffer.from([0xff, 0xd8, 0xff, 0x00])),
        'menu',
      );

      expect(url).toMatch(
        /^https:\/\/example\.supabase\.co\/storage\/v1\/object\/public\/restaurant-assets\/menu\/[0-9a-f-]+\.jpg$/,
      );
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(
          /\/storage\/v1\/object\/restaurant-assets\/menu\/[0-9a-f-]+\.jpg$/,
        ),
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            apikey: 'sb_secret_test',
            'Content-Type': 'image/jpeg',
            'x-upsert': 'false',
          }),
          body: expect.any(ArrayBuffer),
        }),
      );
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('rejects invalid image bytes before calling Supabase Storage', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    try {
      await expect(
        service.uploadImage(uploadedImage(Buffer.from('not an image')), 'menu'),
      ).rejects.toThrow('File content does not match');
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      fetchMock.mockRestore();
    }
  });
});
