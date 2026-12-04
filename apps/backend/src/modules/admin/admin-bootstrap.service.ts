import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '../../auth/auth.service';
import { SupabaseAuthService } from '../../auth/supabase-auth.service';
import { PrismaService } from '../../prisma/prisma.service';
import { platformAdminEmails } from './subscription-access';

// Creates the first platform-admin account from .env so there is no need to
// use /signup by hand. Only runs when PLATFORM_ADMIN_PASSWORD is set, only for
// the FIRST email in PLATFORM_ADMIN_EMAILS, and never touches an account that
// already exists (so changing the password later in the app is not undone).
@Injectable()
export class AdminBootstrapService implements OnApplicationBootstrap {
  private readonly log = new Logger(AdminBootstrapService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly supabase: SupabaseAuthService,
  ) {}

  async onApplicationBootstrap() {
    const password = this.config.get<string>('PLATFORM_ADMIN_PASSWORD');
    const email = platformAdminEmails(
      this.config.get<string>('PLATFORM_ADMIN_EMAILS'),
    )[0];
    if (!password || !email) return;

    try {
      if (password.length < 8) {
        this.log.warn('PLATFORM_ADMIN_PASSWORD must be at least 8 characters');
        return;
      }
      const existing = await this.prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
        select: { id: true, authUserId: true },
      });
      if (existing?.authUserId) return;

      if (existing) {
        const identity = await this.supabase.createUser({
          email,
          password,
          name: this.config.get<string>('PLATFORM_ADMIN_NAME') ?? 'Admin',
        });
        await this.prisma.user.update({
          where: { id: existing.id },
          data: {
            authUserId: identity.id,
            passwordHash: null,
          },
        });
        this.log.log(`Linked platform admin ${email} to Supabase Auth`);
        return;
      }

      await this.auth.register({
        restaurantName: 'Milaan Tech',
        branchName: 'Head Office',
        ownerName: this.config.get<string>('PLATFORM_ADMIN_NAME') ?? 'Admin',
        email,
        password,
      });
      this.log.log(`Created platform admin account for ${email}`);
    } catch (err) {
      this.log.error(
        `Could not create platform admin: ${(err as Error).message}`,
      );
    }
  }
}
