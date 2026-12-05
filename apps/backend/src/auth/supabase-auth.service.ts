import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface SupabaseIdentity {
  id: string;
  email: string | null;
}

export interface SupabaseSession {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  identity: SupabaseIdentity;
}

interface SupabaseUserResponse {
  id: string;
  email?: string;
}

interface SupabaseTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: SupabaseUserResponse;
}

@Injectable()
export class SupabaseAuthService {
  private readonly url: string;
  private readonly publishableKey: string;
  private readonly serviceRoleKey: string;

  constructor(config: ConfigService) {
    this.url = (config.get<string>('SUPABASE_URL') ?? '').replace(/\/$/, '');
    this.publishableKey =
      config.get<string>('SUPABASE_PUBLISHABLE_KEY') ??
      config.get<string>('SUPABASE_ANON_KEY') ??
      '';
    this.serviceRoleKey =
      config.get<string>('SUPABASE_SECRET_KEY') ??
      config.get<string>('SUPABASE_SERVICE_ROLE_KEY') ??
      '';
  }

  isConfigured() {
    return Boolean(this.url && this.publishableKey && this.serviceRoleKey);
  }

  realtimeSession(accessToken: string) {
    this.assertConfigured();
    return {
      url: this.url,
      publishableKey: this.publishableKey,
      accessToken,
    };
  }

  assertConfigured() {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Supabase Auth is not configured yet. Add SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY to the backend environment.',
      );
    }
  }

  async signIn(email: string, password: string): Promise<SupabaseSession> {
    this.assertConfigured();
    const response = await this.request<SupabaseTokenResponse>(
      '/auth/v1/token?grant_type=password',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      this.publishableKey,
      'Invalid email or password',
    );
    return this.toSession(response);
  }

  async verifyPassword(email: string, password: string): Promise<boolean> {
    try {
      const session = await this.signIn(email, password);
      await this.signOut(session.accessToken);
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) return false;
      throw error;
    }
  }

  async refresh(refreshToken: string): Promise<SupabaseSession> {
    this.assertConfigured();
    const response = await this.request<SupabaseTokenResponse>(
      '/auth/v1/token?grant_type=refresh_token',
      {
        method: 'POST',
        body: JSON.stringify({ refresh_token: refreshToken }),
      },
      this.publishableKey,
      'Session expired. Please sign in again.',
    );
    return this.toSession(response);
  }

  async createUser(input: {
    email: string;
    password: string;
    name: string;
  }): Promise<SupabaseIdentity> {
    this.assertConfigured();
    const user = await this.request<SupabaseUserResponse>(
      '/auth/v1/admin/users',
      {
        method: 'POST',
        body: JSON.stringify({
          email: input.email,
          password: input.password,
          email_confirm: true,
          user_metadata: { name: input.name },
        }),
      },
      this.serviceRoleKey,
      'Could not create the Supabase account',
      true,
    );
    return { id: user.id, email: user.email ?? null };
  }

  async deleteUser(authUserId: string): Promise<void> {
    if (!this.isConfigured()) return;
    await this.request(
      `/auth/v1/admin/users/${encodeURIComponent(authUserId)}`,
      { method: 'DELETE' },
      this.serviceRoleKey,
      'Could not roll back the Supabase account',
    );
  }

  async updateUser(
    authUserId: string,
    input: { email?: string; password?: string; name?: string },
  ): Promise<void> {
    this.assertConfigured();
    await this.request(
      `/auth/v1/admin/users/${encodeURIComponent(authUserId)}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          ...(input.email ? { email: input.email, email_confirm: true } : {}),
          ...(input.password ? { password: input.password } : {}),
          ...(input.name ? { user_metadata: { name: input.name } } : {}),
        }),
      },
      this.serviceRoleKey,
      'Could not update the Supabase account',
      true,
    );
  }

  async signOut(accessToken: string): Promise<void> {
    if (!this.url || !this.publishableKey) return;
    await fetch(`${this.url}/auth/v1/logout`, {
      method: 'POST',
      headers: {
        apikey: this.publishableKey,
        Authorization: `Bearer ${accessToken}`,
      },
    }).catch(() => undefined);
  }

  async verifyAccessToken(accessToken: string): Promise<SupabaseIdentity> {
    this.assertConfigured();
    // Ask Supabase Auth to validate the token. This supports both current
    // asymmetric signing keys and legacy HS256 projects without copying a
    // JWT signing secret into Milaan POS.
    const user = await this.request<SupabaseUserResponse>(
      '/auth/v1/user',
      { method: 'GET', headers: { Authorization: `Bearer ${accessToken}` } },
      this.publishableKey,
      'Session is no longer valid',
    );
    return { id: user.id, email: user.email ?? null };
  }

  private toSession(response: SupabaseTokenResponse): SupabaseSession {
    return {
      accessToken: response.access_token,
      refreshToken: response.refresh_token,
      expiresIn: response.expires_in,
      identity: {
        id: response.user.id,
        email: response.user.email ?? null,
      },
    };
  }

  private async request<T = unknown>(
    path: string,
    init: RequestInit,
    key: string,
    fallbackMessage: string,
    conflictOnDuplicate = false,
  ): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${this.url}${path}`, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          apikey: key,
          // Legacy anon/service_role keys are JWTs and historically went in
          // both headers. New sb_publishable_/sb_secret_ keys must stay out
          // of Authorization or Supabase will try to parse them as a JWT.
          ...(key.startsWith('sb_') ? {} : { Authorization: `Bearer ${key}` }),
          ...init.headers,
        },
      });
    } catch {
      throw new ServiceUnavailableException(
        'Could not reach Supabase Auth. Please try again.',
      );
    }

    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as {
        msg?: string;
        message?: string;
        error_description?: string;
        error_code?: string;
      };
      const message =
        body.msg ?? body.message ?? body.error_description ?? fallbackMessage;
      if (
        conflictOnDuplicate &&
        (response.status === 409 || /already|registered|exists/i.test(message))
      ) {
        throw new ConflictException(
          'An account with this email already exists',
        );
      }
      if (
        !conflictOnDuplicate &&
        (response.status === 400 || response.status === 401)
      ) {
        throw new UnauthorizedException(fallbackMessage);
      }
      throw new ServiceUnavailableException(message);
    }

    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }
}
