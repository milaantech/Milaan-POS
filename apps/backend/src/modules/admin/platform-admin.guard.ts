import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedRequest } from '../../common/types/authenticated-request';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { isPlatformAdminEmail } from './subscription-access';

// Only the Milaan Tech operators listed in PLATFORM_ADMIN_EMAILS may use the
// /v1/admin routes. Being the OWNER of a restaurant is NOT enough.
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly authGuard: JwtAuthGuard,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    await this.authGuard.canActivate(context);
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = await this.prisma.user.findUnique({
      where: { id: req.user.id },
      select: { email: true },
    });
    if (
      !isPlatformAdminEmail(
        user?.email,
        this.config.get<string>('PLATFORM_ADMIN_EMAILS'),
      )
    ) {
      throw new ForbiddenException('Platform admin only');
    }
    return true;
  }
}
