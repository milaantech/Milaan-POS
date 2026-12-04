import { accessBlockReason, GRACE_DAYS } from './subscription-access';

const day = 86_400_000;
const now = new Date('2026-10-27T00:00:00Z');

describe('accessBlockReason', () => {
  it('allows restaurants with no subscription row', () => {
    expect(accessBlockReason(null, now)).toBeNull();
  });
  it('blocks suspended and cancelled', () => {
    for (const status of ['SUSPENDED', 'CANCELLED'] as const) {
      expect(
        accessBlockReason(
          { status, trialEndsAt: null, currentPeriodEnd: null },
          now,
        ),
      ).not.toBeNull();
    }
  });
  it('allows an active subscription inside the grace window', () => {
    const end = new Date(now.getTime() - (GRACE_DAYS - 1) * day);
    expect(
      accessBlockReason(
        { status: 'ACTIVE', trialEndsAt: null, currentPeriodEnd: end },
        now,
      ),
    ).toBeNull();
  });
  it('blocks an active subscription past the grace window', () => {
    const end = new Date(now.getTime() - (GRACE_DAYS + 1) * day);
    expect(
      accessBlockReason(
        { status: 'ACTIVE', trialEndsAt: null, currentPeriodEnd: end },
        now,
      ),
    ).not.toBeNull();
  });
  it('blocks an expired trial', () => {
    const end = new Date(now.getTime() - (GRACE_DAYS + 1) * day);
    expect(
      accessBlockReason(
        { status: 'TRIAL', trialEndsAt: end, currentPeriodEnd: null },
        now,
      ),
    ).not.toBeNull();
  });
});
