import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AdminService } from './admin.service';
import { PlatformAdminGuard } from './platform-admin.guard';

const status = z.enum([
  'TRIAL',
  'ACTIVE',
  'PAST_DUE',
  'SUSPENDED',
  'CANCELLED',
]);
const isoOrNull = z.string().datetime({ offset: true }).nullable().optional();

const subscriptionSchema = z.object({
  planId: z.string().nullable().optional(),
  status: status.optional(),
  billingCycle: z.enum(['MONTHLY', 'YEARLY']).optional(),
  trialEndsAt: isoOrNull,
  currentPeriodEnd: isoOrNull,
  notes: z.string().max(2000).nullable().optional(),
});

const paymentSchema = z.object({
  amount: z.number().positive().max(10_000_000),
  method: z.enum(['UPI', 'BANK', 'CASH', 'RAZORPAY', 'OTHER']),
  reference: z.string().max(200).nullable().optional(),
  note: z.string().max(1000).nullable().optional(),
  paidAt: z.string().datetime({ offset: true }).optional(),
  extendPeriod: z.boolean().default(true),
});

const paymentStatusSchema = z.object({
  status: z.enum(['PAID', 'PENDING', 'FAILED', 'REFUNDED']),
});

const planCreateSchema = z.object({
  name: z.string().min(1).max(80),
  priceMonthly: z.number().min(0),
  priceYearly: z.number().min(0),
  maxBranches: z.number().int().min(1).max(1000),
  maxUsers: z.number().int().min(1).max(10000),
});
const planUpdateSchema = planCreateSchema
  .partial()
  .extend({ isActive: z.boolean().optional() });

@ApiTags('admin')
@ApiCookieAuth()
@UseGuards(PlatformAdminGuard)
@Controller('v1/admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  // The frontend probes this to decide whether to show the Admin link.
  @Get('me')
  me() {
    return { isPlatformAdmin: true };
  }

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @Get('restaurants')
  restaurants(@Query('q') q?: string, @Query('status') status?: string) {
    return this.admin.listRestaurants(q, status);
  }

  @Get('restaurants/:id')
  restaurant(@Param('id') id: string) {
    return this.admin.getRestaurant(id);
  }

  @Patch('restaurants/:id/subscription')
  @UsePipes(new ZodValidationPipe(subscriptionSchema))
  updateSubscription(@Param('id') id: string, @Body() body: unknown) {
    return this.admin.updateSubscription(id, body as never);
  }

  @Post('restaurants/:id/payments')
  @UsePipes(new ZodValidationPipe(paymentSchema))
  recordPayment(@Param('id') id: string, @Body() body: unknown) {
    return this.admin.recordPayment(id, body as never);
  }

  @Get('payments')
  payments(@Query('q') q?: string, @Query('status') status?: string) {
    return this.admin.listPayments({ q, status });
  }

  @Patch('payments/:id')
  @UsePipes(new ZodValidationPipe(paymentStatusSchema))
  setPaymentStatus(@Param('id') id: string, @Body() body: unknown) {
    return this.admin.setPaymentStatus(id, (body as { status: 'PAID' }).status);
  }

  @Get('plans')
  plans() {
    return this.admin.listPlans();
  }

  @Post('plans')
  @UsePipes(new ZodValidationPipe(planCreateSchema))
  createPlan(@Body() body: unknown) {
    return this.admin.createPlan(body as never);
  }

  @Patch('plans/:id')
  @UsePipes(new ZodValidationPipe(planUpdateSchema))
  updatePlan(@Param('id') id: string, @Body() body: unknown) {
    return this.admin.updatePlan(id, body as never);
  }
}
