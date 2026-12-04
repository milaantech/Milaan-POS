import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const num = (d: Prisma.Decimal | number | null | undefined) =>
  d === null || d === undefined ? 0 : Number(d);

function addCycle(from: Date, cycle: 'MONTHLY' | 'YEARLY'): Date {
  const d = new Date(from);
  if (cycle === 'YEARLY') d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return d;
}

export interface SubscriptionPatch {
  planId?: string | null;
  status?: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';
  billingCycle?: 'MONTHLY' | 'YEARLY';
  trialEndsAt?: string | null;
  currentPeriodEnd?: string | null;
  notes?: string | null;
}

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const in7 = new Date(now.getTime() + 7 * 86_400_000);

    const [subs, restaurantCount, paidThisMonth, expiring, recent] =
      await Promise.all([
        this.prisma.subscription.findMany({
          include: { plan: true },
        }),
        this.prisma.restaurant.count(),
        this.prisma.subscriptionPayment.aggregate({
          where: { status: 'PAID', paidAt: { gte: monthStart } },
          _sum: { amount: true },
          _count: true,
        }),
        this.prisma.subscription.findMany({
          where: {
            status: { in: ['TRIAL', 'ACTIVE', 'PAST_DUE'] },
            OR: [
              { currentPeriodEnd: { lte: in7 } },
              { status: 'TRIAL', trialEndsAt: { lte: in7 } },
            ],
          },
          include: { restaurant: { select: { id: true, name: true } } },
          take: 20,
        }),
        this.prisma.restaurant.findMany({
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: { id: true, name: true, createdAt: true },
        }),
      ]);

    const byStatus: Record<string, number> = {};
    let mrr = 0;
    for (const s of subs) {
      byStatus[s.status] = (byStatus[s.status] ?? 0) + 1;
      if (s.status === 'ACTIVE' && s.plan) {
        mrr +=
          s.billingCycle === 'YEARLY'
            ? num(s.plan.priceYearly) / 12
            : num(s.plan.priceMonthly);
      }
    }

    return {
      restaurants: restaurantCount,
      withoutSubscription: restaurantCount - subs.length,
      byStatus,
      mrr: Math.round(mrr * 100) / 100,
      revenueThisMonth: num(paidThisMonth._sum.amount),
      paymentsThisMonth: paidThisMonth._count,
      expiringSoon: expiring.map((s) => ({
        restaurantId: s.restaurantId,
        name: s.restaurant.name,
        status: s.status,
        endsAt: s.status === 'TRIAL' ? s.trialEndsAt : s.currentPeriodEnd,
      })),
      recentSignups: recent,
    };
  }

  async listRestaurants(q?: string, status?: string) {
    const where: Prisma.RestaurantWhereInput = {};
    if (q) {
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { users: { some: { email: { contains: q, mode: 'insensitive' } } } },
      ];
    }
    if (status === 'NONE') where.subscription = { is: null };
    else if (status)
      where.subscription = { is: { status: status as 'ACTIVE' } };

    const rows = await this.prisma.restaurant.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 500,
      include: {
        subscription: { include: { plan: true } },
        _count: { select: { branches: true, users: true } },
        users: {
          where: { role: { name: 'OWNER' } },
          select: { name: true, email: true, phone: true },
          take: 1,
        },
        subscriptionPayments: {
          where: { status: 'PAID' },
          orderBy: { paidAt: 'desc' },
          take: 1,
          select: { amount: true, paidAt: true },
        },
      },
    });

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      createdAt: r.createdAt,
      owner: r.users[0] ?? null,
      branches: r._count.branches,
      users: r._count.users,
      subscription: r.subscription && {
        status: r.subscription.status,
        billingCycle: r.subscription.billingCycle,
        planName: r.subscription.plan?.name ?? null,
        trialEndsAt: r.subscription.trialEndsAt,
        currentPeriodEnd: r.subscription.currentPeriodEnd,
      },
      lastPayment: r.subscriptionPayments[0]
        ? {
            amount: num(r.subscriptionPayments[0].amount),
            paidAt: r.subscriptionPayments[0].paidAt,
          }
        : null,
    }));
  }

  async getRestaurant(id: string) {
    const r = await this.prisma.restaurant.findUnique({
      where: { id },
      include: {
        subscription: { include: { plan: true } },
        _count: { select: { branches: true, users: true } },
        users: {
          where: { role: { name: 'OWNER' } },
          select: { name: true, email: true, phone: true },
        },
        subscriptionPayments: { orderBy: { paidAt: 'desc' }, take: 100 },
      },
    });
    if (!r) throw new NotFoundException('Restaurant not found');
    return {
      id: r.id,
      name: r.name,
      legalName: r.legalName,
      createdAt: r.createdAt,
      branches: r._count.branches,
      users: r._count.users,
      owners: r.users,
      subscription: r.subscription,
      payments: r.subscriptionPayments.map((p) => ({
        ...p,
        amount: num(p.amount),
      })),
    };
  }

  private async ensureRestaurant(id: string) {
    const r = await this.prisma.restaurant.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!r) throw new NotFoundException('Restaurant not found');
  }

  async updateSubscription(restaurantId: string, patch: SubscriptionPatch) {
    await this.ensureRestaurant(restaurantId);
    const data: Prisma.SubscriptionUncheckedUpdateInput = {};
    if (patch.planId !== undefined) data.planId = patch.planId;
    if (patch.status !== undefined) data.status = patch.status;
    if (patch.billingCycle !== undefined)
      data.billingCycle = patch.billingCycle;
    if (patch.notes !== undefined) data.notes = patch.notes;
    if (patch.trialEndsAt !== undefined)
      data.trialEndsAt = patch.trialEndsAt ? new Date(patch.trialEndsAt) : null;
    if (patch.currentPeriodEnd !== undefined)
      data.currentPeriodEnd = patch.currentPeriodEnd
        ? new Date(patch.currentPeriodEnd)
        : null;

    return this.prisma.subscription.upsert({
      where: { restaurantId },
      update: data,
      create: {
        restaurantId,
        planId: patch.planId ?? null,
        status: patch.status ?? 'TRIAL',
        billingCycle: patch.billingCycle ?? 'MONTHLY',
        trialEndsAt: patch.trialEndsAt
          ? new Date(patch.trialEndsAt)
          : new Date(Date.now() + 14 * 86_400_000),
        currentPeriodEnd: patch.currentPeriodEnd
          ? new Date(patch.currentPeriodEnd)
          : null,
        notes: patch.notes ?? null,
      },
    });
  }

  // Records money received and pushes the paid-through date forward by one
  // billing cycle (from the later of "now" and the current period end, so an
  // early renewal doesn't lose days).
  async recordPayment(
    restaurantId: string,
    dto: {
      amount: number;
      method: string;
      reference?: string | null;
      note?: string | null;
      paidAt?: string;
      extendPeriod: boolean;
    },
  ) {
    await this.ensureRestaurant(restaurantId);
    return this.prisma.$transaction(async (tx) => {
      const sub = await tx.subscription.upsert({
        where: { restaurantId },
        update: {},
        create: { restaurantId, status: 'TRIAL' },
      });
      const paidAt = dto.paidAt ? new Date(dto.paidAt) : new Date();
      let periodStart: Date | null = null;
      let periodEnd: Date | null = null;
      if (dto.extendPeriod) {
        periodStart =
          sub.currentPeriodEnd && sub.currentPeriodEnd > paidAt
            ? sub.currentPeriodEnd
            : paidAt;
        periodEnd = addCycle(periodStart, sub.billingCycle);
      }
      const payment = await tx.subscriptionPayment.create({
        data: {
          restaurantId,
          subscriptionId: sub.id,
          amount: dto.amount,
          method: dto.method,
          reference: dto.reference ?? null,
          note: dto.note ?? null,
          paidAt,
          periodStart,
          periodEnd,
          status: 'PAID',
        },
      });
      if (periodEnd) {
        await tx.subscription.update({
          where: { id: sub.id },
          data: { status: 'ACTIVE', currentPeriodEnd: periodEnd },
        });
      }
      return { ...payment, amount: num(payment.amount) };
    });
  }

  async listPayments(opts: { q?: string; status?: string; take?: number }) {
    const where: Prisma.SubscriptionPaymentWhereInput = {};
    if (opts.status) where.status = opts.status as 'PAID';
    if (opts.q)
      where.restaurant = { name: { contains: opts.q, mode: 'insensitive' } };
    const rows = await this.prisma.subscriptionPayment.findMany({
      where,
      orderBy: { paidAt: 'desc' },
      take: Math.min(opts.take ?? 200, 500),
      include: { restaurant: { select: { id: true, name: true } } },
    });
    return rows.map((p) => ({ ...p, amount: num(p.amount) }));
  }

  async setPaymentStatus(
    id: string,
    status: 'PAID' | 'PENDING' | 'FAILED' | 'REFUNDED',
  ) {
    const p = await this.prisma.subscriptionPayment.findUnique({
      where: { id },
    });
    if (!p) throw new NotFoundException('Payment not found');
    const updated = await this.prisma.subscriptionPayment.update({
      where: { id },
      data: { status },
    });
    return { ...updated, amount: num(updated.amount) };
  }

  async listPlans() {
    const plans = await this.prisma.plan.findMany({
      orderBy: { priceMonthly: 'asc' },
      include: { _count: { select: { subscriptions: true } } },
    });
    return plans.map((p) => ({
      ...p,
      priceMonthly: num(p.priceMonthly),
      priceYearly: num(p.priceYearly),
      subscribers: p._count.subscriptions,
    }));
  }

  createPlan(dto: {
    name: string;
    priceMonthly: number;
    priceYearly: number;
    maxBranches: number;
    maxUsers: number;
  }) {
    return this.prisma.plan.create({ data: dto });
  }

  async updatePlan(
    id: string,
    dto: Partial<{
      name: string;
      priceMonthly: number;
      priceYearly: number;
      maxBranches: number;
      maxUsers: number;
      isActive: boolean;
    }>,
  ) {
    const p = await this.prisma.plan.findUnique({ where: { id } });
    if (!p) throw new NotFoundException('Plan not found');
    return this.prisma.plan.update({ where: { id }, data: dto });
  }
}
