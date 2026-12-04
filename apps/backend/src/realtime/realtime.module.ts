import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BranchAccessService } from '../common/services/branch-access.service';
import { RealtimeGateway } from './realtime.gateway';

@Global()
@Module({
  imports: [AuthModule],
  providers: [RealtimeGateway, BranchAccessService],
  exports: [RealtimeGateway],
})
export class RealtimeModule {}
