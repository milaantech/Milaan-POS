import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSIONS,
  STAFF_ROLES,
  type LoginDto,
  type PinLoginDto,
  type RegisterDto,
  type SessionUser,
} from '@nodedr-restaurant/types';
import { PrismaService } from '../prisma/prisma.service';
import { TwoFactorService } from './two-factor.service';
import { assertSubscriptionAccess } from '../modules/admin/subscription-access';
import {
  SupabaseAuthService,
  type SupabaseIdentity,
} from './supabase-auth.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly twoFactor: TwoFactorService,
    private readonly config: ConfigService,
    private readonly supabase: SupabaseAuthService,
  ) {}

  private toSessionUser(user: {
    id: string;
    restaurantId: string;
    name: string;
    roleId: string;
    role: { name: string; permissions: { permission: { key: string } }[] };
  }): SessionUser {
    return {
      id: user.id,
      restaurantId: user.restaurantId,
      name: user.name,
      roleId: user.roleId,
      roleName: user.role.name,
      permissions: user.role.permissions.map((rp) => rp.permission.key),
    };
  }

  async login(dto: LoginDto) {
    const session = await this.supabase.signIn(dto.email, dto.password);
    const user = await this.prisma.user.findFirst({
      where: {
        isActive: true,
        OR: [
          { authUserId: session.identity.id },
          {
            authUserId: null,
            email: { equals: dto.email, mode: 'insensitive' },
          },
        ],
      },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
      },
    });

    if (!user) {
      await this.supabase.signOut(session.accessToken);
      throw new UnauthorizedException(
        'This Supabase account is not linked to a Milaan POS user',
      );
    }

    // One-time migration path for accounts created before Supabase Auth was
    // enabled. A verified Supabase email may claim only an unlinked row with
    // that exact email; the unique authUserId constraint prevents re-linking.
    if (!user.authUserId) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { authUserId: session.identity.id },
      });
    }

    // Only asked for after the password is right, so the response never
    // reveals which emails exist or which accounts use two-factor.
    if (user.twoFactorEnabled) {
      await this.twoFactor.verifyLogin(user, dto.totp);
    }

    await this.assertAccess(user);
    return { session, user: this.toSessionUser(user) };
  }

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findFirst({
      where: { email: dto.email },
    });
    if (existing) {
      throw new BadRequestException(
        'An account with this email already exists',
      );
    }

    // Permissions are global, not per-tenant — insert missing rows outside
    // the transaction below rather than re-creating them per restaurant.
    await this.prisma.permission.createMany({
      data: [...PERMISSIONS],
      skipDuplicates: true,
    });
    const allPermissions = await this.prisma.permission.findMany();
    const permissionByKey = new Map(allPermissions.map((p) => [p.key, p]));

    const authIdentity = await this.supabase.createUser({
      email: dto.email,
      password: dto.password,
      name: dto.ownerName,
    });
    let owner: Parameters<AuthService['toSessionUser']>[0];
    try {
      owner = await this.prisma.$transaction(
        async (tx) => {
          const restaurant = await tx.restaurant.create({
            data: { name: dto.restaurantName },
          });
          const branch = await tx.branch.create({
            data: { restaurantId: restaurant.id, name: dto.branchName },
          });
          const trialDays = Number(this.config.get<string>('TRIAL_DAYS') ?? 14);
          await tx.subscription.create({
            data: {
              restaurantId: restaurant.id,
              status: 'TRIAL',
              trialEndsAt: new Date(Date.now() + trialDays * 86_400_000),
            },
          });

          const roles = await tx.role.createManyAndReturn({
            data: STAFF_ROLES.map((name) => ({
              restaurantId: restaurant.id,
              name,
              label: name.replace(/_/g, ' '),
            })),
            select: { id: true, name: true },
          });
          const roleIds = new Map(roles.map((role) => [role.name, role.id]));
          const ownerRoleId = roleIds.get('OWNER');
          if (!ownerRoleId)
            throw new Error('Default OWNER role was not created');

          const rolePermissions = STAFF_ROLES.flatMap((roleName) => {
            const roleId = roleIds.get(roleName);
            if (!roleId)
              throw new Error(`Default ${roleName} role was not created`);

            return DEFAULT_ROLE_PERMISSIONS[roleName]
              .map((key) => permissionByKey.get(key))
              .filter(
                (permission): permission is NonNullable<typeof permission> =>
                  Boolean(permission),
              )
              .map((permission) => ({
                roleId,
                permissionId: permission.id,
              }));
          });
          await tx.rolePermission.createMany({ data: rolePermissions });

          const user = await tx.user.create({
            data: {
              authUserId: authIdentity.id,
              restaurantId: restaurant.id,
              roleId: ownerRoleId,
              name: dto.ownerName,
              email: dto.email,
              passwordHash: null,
            },
            include: {
              role: {
                include: { permissions: { include: { permission: true } } },
              },
            },
          });

          await tx.userBranch.create({
            data: { userId: user.id, branchId: branch.id },
          });

          return user;
        },
        { timeout: 15_000 },
      );
    } catch (error) {
      await this.supabase.deleteUser(authIdentity.id).catch(() => undefined);
      throw error;
    }

    const session = await this.supabase.signIn(dto.email, dto.password);
    return { session, user: this.toSessionUser(owner) };
  }

  private assertAccess(user: { restaurantId: string; email: string | null }) {
    return assertSubscriptionAccess(
      this.prisma,
      user.restaurantId,
      user.email,
      this.config.get<string>('PLATFORM_ADMIN_EMAILS'),
    );
  }

  async hasAnyRestaurant(): Promise<boolean> {
    const restaurant = await this.prisma.restaurant.findFirst({
      select: { id: true },
    });
    return restaurant !== null;
  }

  pinLogin(dto: PinLoginDto) {
    void dto;
    throw new UnauthorizedException(
      'PIN login is temporarily unavailable while Supabase sessions are enabled. Sign in with email and password.',
    );
  }

  async refreshSession(refreshToken: string) {
    const session = await this.supabase.refresh(refreshToken);
    const user = await this.findUserForIdentity(session.identity);
    await this.assertAccess(user);
    return { session, user: this.toSessionUser(user) };
  }

  async authenticateAccessToken(accessToken: string): Promise<SessionUser> {
    const identity = await this.supabase.verifyAccessToken(accessToken);
    const user = await this.findUserForIdentity(identity);
    await this.assertAccess(user);
    return this.toSessionUser(user);
  }

  signOut(accessToken: string) {
    return this.supabase.signOut(accessToken);
  }

  private async findUserForIdentity(identity: SupabaseIdentity) {
    const user = await this.prisma.user.findFirst({
      where: {
        isActive: true,
        OR: [
          { authUserId: identity.id },
          ...(identity.email
            ? [
                {
                  authUserId: null,
                  email: {
                    equals: identity.email,
                    mode: 'insensitive' as const,
                  },
                },
              ]
            : []),
        ],
      },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
      },
    });
    if (!user) throw new UnauthorizedException('Milaan POS user not found');
    if (!user.authUserId) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { authUserId: identity.id },
      });
    }
    return user;
  }
}
