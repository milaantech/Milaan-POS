import { ForbiddenException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';

// Days a restaurant keeps working after its trial/period ends, so a late
// payment doesn't stop a kitchen in the middle of service.
export const GRACE_DAYS = 3;
const DAY_MS = 86_400_000;

export function platformAdminEmails(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isPlatformAdminEmail(
  email: string | null | undefined,
  raw: string | undefined,
): boolean {
  return !!email && platformAdminEmails(raw).includes(email.toLowerCase());
}

export interface AccessInput {
  status: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
}

// Pure so it can be unit-tested. Returns null when access is allowed, or the
// message to show the restaurant when it is not.
export function accessBlockReason(
  sub: AccessInput | null,
  now = new Date(),
): string | null {
  if (!sub) return null; // installs from before subscriptions existed
  const expired = (end: Date | null) =>
    end !== null && now.getTime() > end.getTime() + GRACE_DAYS * DAY_MS;
  switch (sub.status) {
    case 'SUSPENDED':
      return 'This account is suspended. Please contact Milaan Tech.';
    case 'CANCELLED':
      return 'This subscription was cancelled. Please contact Milaan Tech to reactivate.';
    case 'TRIAL':
      return expired(sub.trialEndsAt)
        ? 'Your free trial has ended. Please contact Milaan Tech to subscribe.'
        : null;
    default:
      return expired(sub.currentPeriodEnd)
        ? 'Your subscription has expired. Please renew by contacting Milaan Tech.'
        : null;
  }
}

export async function assertSubscriptionAccess(
  prisma: PrismaService,
  restaurantId: string,
  email: string | null | undefined,
  adminEmailsRaw: string | undefined,
): Promise<void> {
  if (isPlatformAdminEmail(email, adminEmailsRaw)) return;
  const sub = await prisma.subscription.findUnique({
    where: { restaurantId },
    select: { status: true, trialEndsAt: true, currentPeriodEnd: true },
  });
  const reason = accessBlockReason(sub);
  if (reason) throw new ForbiddenException(reason);
}
