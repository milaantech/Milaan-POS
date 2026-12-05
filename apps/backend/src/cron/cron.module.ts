import { Module } from '@nestjs/common';
import { OrdersModule } from '../modules/orders/orders.module';
import { ReportsModule } from '../modules/reports/reports.module';
import { VerifactuModule } from '../modules/verifactu/verifactu.module';
import { WebhooksModule } from '../modules/webhooks/webhooks.module';
import { CronController } from './cron.controller';

@Module({
  imports: [OrdersModule, ReportsModule, VerifactuModule, WebhooksModule],
  controllers: [CronController],
})
export class CronModule {}
