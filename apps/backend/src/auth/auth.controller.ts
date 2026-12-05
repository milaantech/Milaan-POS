import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
  UsePipes,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  loginSchema,
  pinLoginSchema,
  registerSchema,
  twoFactorCodeSchema,
  twoFactorDisableSchema,
  type SessionUser,
} from '@nodedr-restaurant/types';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { Auth } from '../common/decorators/auth.decorator';
import { AuthService } from './auth.service';
import { ACCESS_COOKIE, REFRESH_COOKIE } from './session.constants';
import { TwoFactorService } from './two-factor.service';
import { SupabaseAuthService } from './supabase-auth.service';

const REFRESH_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

// A `Secure` cookie is silently dropped by every browser on a plain
// `http://` origin — including the default `http://<lan-ip>:1995` this app
// is normally reached at. Deriving this from `NODE_ENV === 'production'`
// (the old behavior) meant every Docker deployment set `Secure` on the
// session cookie yet was served over HTTP, so login "succeeded" but the
// browser never stored the cookie and every following request came back
// 401 Unauthorized. Default to false; opt in explicitly via COOKIE_SECURE
// once the app is actually served over HTTPS (see README).
function isCookieSecure(): boolean {
  return process.env.COOKIE_SECURE === 'true';
}

@ApiTags('auth')
@Controller('v1/auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly twoFactor: TwoFactorService,
    private readonly supabaseAuth: SupabaseAuthService,
  ) {}

  // Tighter than the app-wide default — unauthenticated and creates a full
  // restaurant + owner account, a more attractive abuse target than login.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  @UsePipes(new ZodValidationPipe(registerSchema))
  async register(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { session, user } = await this.authService.register(body as never);
    this.setSessionCookies(res, session);
    return { user };
  }

  // Tighter than the app-wide default (see register above) — login is a
  // classic credential-stuffing/brute-force target.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @UsePipes(new ZodValidationPipe(loginSchema))
  async login(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { session, user } = await this.authService.login(body as never);
    this.setSessionCookies(res, session);
    return { user };
  }

  // Much tighter than login: a PIN is a short numeric secret (4-8 digits,
  // as low as 10,000 possibilities) rather than a full password, so the
  // app-wide throttle alone (300 req/min/IP) would let an attacker exhaust
  // a 4-digit PIN space in well under an hour against a known userId. This
  // caps that to 5/min/IP — the same budget register() uses for its own
  // higher-value target.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('pin-login')
  @UsePipes(new ZodValidationPipe(pinLoginSchema))
  pinLogin(@Body() body: unknown) {
    return this.authService.pinLogin(body as never);
  }

  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const accessToken = req.cookies?.[ACCESS_COOKIE] as string | undefined;
    if (accessToken) await this.authService.signOut(accessToken);
    this.clearSessionCookies(res);
    return { ok: true };
  }

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (!refreshToken) {
      this.clearSessionCookies(res);
      return { refreshed: false };
    }
    const { session } = await this.authService.refreshSession(refreshToken);
    this.setSessionCookies(res, session);
    return { refreshed: true };
  }

  private clearSessionCookies(res: Response) {
    const options = {
      httpOnly: true,
      sameSite: 'lax',
      secure: isCookieSecure(),
      path: '/',
    } as const;
    res.clearCookie(ACCESS_COOKIE, options);
    res.clearCookie(REFRESH_COOKIE, options);
  }

  @UseGuards(JwtAuthGuard)
  @Get('2fa/status')
  twoFactorStatus(@CurrentUser() user: SessionUser) {
    return this.twoFactor.status(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('2fa/setup')
  twoFactorSetup(@CurrentUser() user: SessionUser) {
    return this.twoFactor.setup(user.id);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseGuards(JwtAuthGuard)
  @Post('2fa/enable')
  @UsePipes(new ZodValidationPipe(twoFactorCodeSchema))
  twoFactorEnable(
    @CurrentUser() user: SessionUser,
    @Body() body: { code: string },
  ) {
    return this.twoFactor.enable(user.id, body.code);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseGuards(JwtAuthGuard)
  @Post('2fa/disable')
  @UsePipes(new ZodValidationPipe(twoFactorDisableSchema))
  twoFactorDisable(
    @CurrentUser() user: SessionUser,
    @Body() body: { password: string; code: string },
  ) {
    return this.twoFactor.disable(user.id, body.password, body.code);
  }

  // An owner/admin unlocks a staff member who lost their authenticator.
  @Auth('users.manage')
  @Post('2fa/reset/:userId')
  twoFactorReset(
    @CurrentUser() user: SessionUser,
    @Param('userId') userId: string,
  ) {
    return this.twoFactor.adminReset(user.id, user.restaurantId, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: unknown) {
    return { user };
  }

  @UseGuards(JwtAuthGuard)
  @Get('realtime-session')
  realtimeSession(@CurrentUser() user: SessionUser, @Req() req: Request) {
    const accessToken = req.cookies?.[ACCESS_COOKIE] as string | undefined;
    if (!accessToken) {
      throw new UnauthorizedException('Sign in required');
    }
    return {
      ...this.supabaseAuth.realtimeSession(accessToken),
      userId: user.id,
    };
  }

  // Public and unauthenticated — the marketing/login page needs this before
  // anyone is signed in, to decide whether to show the full landing pitch
  // (no restaurant registered on this instance yet) or just Sign in + View
  // documentation (someone already completed setup, so this is a live
  // business instance, not an unclaimed install).
  @Get('setup-status')
  async setupStatus() {
    const isSetup = await this.authService.hasAnyRestaurant();
    return { isSetup };
  }

  private setSessionCookies(
    res: Response,
    session: {
      accessToken: string;
      refreshToken: string;
      expiresIn: number;
    },
  ) {
    const options = {
      httpOnly: true,
      sameSite: 'lax',
      secure: isCookieSecure(),
      path: '/',
    } as const;
    res.cookie(ACCESS_COOKIE, session.accessToken, {
      ...options,
      maxAge: session.expiresIn * 1000,
    });
    res.cookie(REFRESH_COOKIE, session.refreshToken, {
      ...options,
      maxAge: REFRESH_MAX_AGE_MS,
    });
  }
}
