import { describe, expect, it, jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { RealtimeBroadcastService } from './realtime-broadcast.service';

describe('RealtimeBroadcastService', () => {
  const service = new RealtimeBroadcastService(
    new ConfigService({
      SUPABASE_URL: 'https://example.supabase.co/',
      SUPABASE_SECRET_KEY: 'sb_secret_test',
    }),
  );

  it('sends authenticated private broadcasts to a scoped topic', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 200 }));
    try {
      await service.emitToBranch('branch-id', 'order.updated', {
        id: 'order-id',
      });

      expect(fetchMock).toHaveBeenCalledWith(
        'https://example.supabase.co/realtime/v1/api/broadcast/branch%3Abranch-id/events/order.updated?private=true',
        expect.objectContaining({
          method: 'POST',
          headers: {
            apikey: 'sb_secret_test',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ id: 'order-id' }),
        }),
      );
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('does not request a broadcast when there are no user recipients', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    try {
      await service.emitToUsers([], 'notification.created', {});
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      fetchMock.mockRestore();
    }
  });
});
