import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface BroadcastMessage {
  topic: string;
  event: string;
  payload: unknown;
}

@Injectable()
export class RealtimeBroadcastService {
  private readonly logger = new Logger(RealtimeBroadcastService.name);
  private readonly url: string;
  private readonly secretKey: string;
  private missingConfigLogged = false;

  constructor(config: ConfigService) {
    this.url = (config.get<string>('SUPABASE_URL') ?? '').replace(/\/$/, '');
    this.secretKey =
      config.get<string>('SUPABASE_SECRET_KEY') ??
      config.get<string>('SUPABASE_SERVICE_ROLE_KEY') ??
      '';
  }

  emitToBranch(
    branchId: string,
    event: string,
    payload: unknown,
  ): Promise<void> {
    return this.broadcast([{ topic: `branch:${branchId}`, event, payload }]);
  }

  emitToUsers(
    userIds: string[],
    event: string,
    payload: unknown,
  ): Promise<void> {
    if (userIds.length === 0) return Promise.resolve();
    return this.broadcast(
      userIds.map((userId) => ({
        topic: `user:${userId}`,
        event,
        payload,
      })),
    );
  }

  private async broadcast(messages: BroadcastMessage[]): Promise<void> {
    if (!this.url || !this.secretKey) {
      if (!this.missingConfigLogged) {
        this.logger.error(
          'Supabase Realtime broadcast is unavailable. Set SUPABASE_URL and SUPABASE_SECRET_KEY.',
        );
        this.missingConfigLogged = true;
      }
      return;
    }

    await Promise.all(
      messages.map(async ({ topic, event, payload }) => {
        const endpoint =
          `${this.url}/realtime/v1/api/broadcast/` +
          `${encodeURIComponent(topic)}/events/${encodeURIComponent(event)}?private=true`;
        try {
          const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
              apikey: this.secretKey,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
          });
          if (!response.ok) {
            this.logger.warn(
              `Supabase Realtime rejected ${event} for ${topic} (HTTP ${response.status}).`,
            );
          }
        } catch (error) {
          this.logger.warn(
            `Supabase Realtime failed to broadcast ${event} for ${topic}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }),
    );
  }
}
