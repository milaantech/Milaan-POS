import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import type { ConfigService } from '@nestjs/config';
import { SupabaseAuthService } from './supabase-auth.service';

function createService() {
  const values: Record<string, string> = {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    SUPABASE_SECRET_KEY: 'sb_secret_test',
  };
  const config = {
    get: (key: string) => values[key],
  } as ConfigService;
  return new SupabaseAuthService(config);
}

describe('SupabaseAuthService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('preserves Supabase admin validation errors during signup', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ message: 'Password is too weak' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(
      createService().createUser({
        email: 'owner@example.test',
        password: 'weak-password',
        name: 'Owner',
      }),
    ).rejects.toThrow(new ServiceUnavailableException('Password is too weak'));
  });

  it('keeps invalid login credentials generic', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ message: 'Invalid login credentials' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(
      createService().signIn('owner@example.test', 'wrong-password'),
    ).rejects.toThrow(new UnauthorizedException('Invalid email or password'));
  });
});
