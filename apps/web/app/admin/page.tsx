"use client";

import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { daysLeft, fmtDate, SubStatusBadge } from "@/components/admin/bits";
import { useAdminOverview, type SubStatus } from "@/hooks/use-admin";
import { formatCurrency } from "@/lib/format";

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );
}

export default function AdminOverviewPage() {
  const { data, isLoading, isError } = useAdminOverview();
  if (isLoading) return <Skeleton className="h-40" />;
  if (isError || !data) return <p className="text-sm text-destructive">Could not load overview.</p>;

  const by = data.byStatus;
  const statuses: SubStatus[] = ["ACTIVE", "TRIAL", "PAST_DUE", "SUSPENDED", "CANCELLED"];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Overview</h1>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Restaurants" value={data.restaurants} hint={data.withoutSubscription ? `${data.withoutSubscription} without a subscription` : undefined} />
        <Stat label="Active subscribers" value={by.ACTIVE ?? 0} hint={`${by.TRIAL ?? 0} on trial`} />
        <Stat label="MRR (active plans)" value={formatCurrency(data.mrr)} />
        <Stat label="Collected this month" value={formatCurrency(data.revenueThisMonth)} hint={`${data.paymentsThisMonth} payments`} />
      </div>

      <div className="flex flex-wrap gap-2">
        {statuses.map((s) => (
          <Link key={s} href={`/admin/restaurants?status=${s}`} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:bg-secondary/50">
            <SubStatusBadge status={s} /> {by[s] ?? 0}
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-3 text-sm font-medium">Expiring in the next 7 days</h2>
          {data.expiringSoon.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing expiring soon.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.expiringSoon.map((e) => {
                const d = daysLeft(e.endsAt);
                return (
                  <li key={e.restaurantId} className="flex items-center justify-between py-2 text-sm">
                    <Link href={`/admin/restaurants/${e.restaurantId}`} className="font-medium hover:underline">{e.name}</Link>
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <SubStatusBadge status={e.status} />
                      {fmtDate(e.endsAt)} {d !== null && `(${d < 0 ? `${-d}d overdue` : `${d}d`})`}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card className="p-4">
          <h2 className="mb-3 text-sm font-medium">Recent signups</h2>
          <ul className="divide-y divide-border">
            {data.recentSignups.map((r) => (
              <li key={r.id} className="flex items-center justify-between py-2 text-sm">
                <Link href={`/admin/restaurants/${r.id}`} className="font-medium hover:underline">{r.name}</Link>
                <span className="text-muted-foreground">{fmtDate(r.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
