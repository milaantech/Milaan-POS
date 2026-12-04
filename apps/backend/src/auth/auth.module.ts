import { Global, Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SupabaseAuthService } from './supabase-auth.service';
import { TwoFactorService } from './two-factor.service';

@Global()
@Module({
  imports: [AuditModule],
  controllers: [AuthController],
  providers: [AuthService, SupabaseAuthService, TwoFactorService, JwtAuthGuard],
  exports: [AuthService, SupabaseAuthService, JwtAuthGuard],
})
export class AuthModule {}
