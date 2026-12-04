import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthService } from '../../auth/auth.service';
import { ACCESS_COOKIE } from '../../auth/session.constants';
import type { AuthenticatedRequest } from '../types/authenticated-request';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const bearer = request.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
    const token =
      bearer ?? (request.cookies?.[ACCESS_COOKIE] as string | undefined);
    if (!token) throw new UnauthorizedException('Sign in required');
    request.user = await this.auth.authenticateAccessToken(token);
    return true;
  }
}
