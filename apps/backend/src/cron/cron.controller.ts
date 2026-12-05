import {
  Controller,
  Get,
  Headers,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';
import { ReportSchedulesService } from '../modules/reports/report-schedules.service';
import { WebhooksService } from '../modules/webhooks/webhooks.service';
import { ScheduledOrdersService } from '../modules/orders/scheduled-orders.service';
import { VerifactuService } from '../modules/verifactu/verifactu.service';

@Controller('cron')
export class CronController {
  private readonly logger = new Logger(CronController.name);

  constructor(
    private readonly config: ConfigService,
    private readonly reports: ReportSchedulesService,
    private readonly webhooks: WebhooksService,
    private readonly scheduledOrders: ScheduledOrdersService,
    private readonly verifactu: VerifactuService,
  ) {}

  @Get('reports')
  async runReports(@Headers('authorization') authorization?: string) {
    this.assertAuthorized(authorization);
    await this.reports.tick();
    return { ok: true };
  }

  @Get('webhooks')
  async runWebhooks(@Headers('authorization') authorization?: string) {
    this.assertAuthorized(authorization);
    await this.webhooks.tick();
    return { ok: true };
  }

  @Get('scheduled-orders')
  async runScheduledOrders(@Headers('authorization') authorization?: string) {
    this.assertAuthorized(authorization);
    await this.scheduledOrders.tick();
    return { ok: true };
  }

  @Get('verifactu')
  async runVerifactu(@Headers('authorization') authorization?: string) {
    this.assertAuthorized(authorization);
    await this.verifactu.tick();
    return { ok: true };
  }

  @Get('webhook-cleanup')
  async cleanupWebhooks(@Headers('authorization') authorization?: string) {
    this.assertAuthorized(authorization);
    await this.webhooks.cleanup();
    return { ok: true };
  }

  private assertAuthorized(authorization?: string) {
    const secret = this.config.get<string>('CRON_SECRET');
    if (!secret) {
      this.logger.error('CRON_SECRET is not configured.');
      throw new UnauthorizedException('Unauthorized');
    }

    const actual = Buffer.from(authorization ?? '');
    const expected = Buffer.from(`Bearer ${secret}`);
    if (
      actual.length !== expected.length ||
      !timingSafeEqual(actual, expected)
    ) {
      throw new UnauthorizedException('Unauthorized');
    }
  }
}
