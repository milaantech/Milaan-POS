"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { daysLeft, fmtDate, selectClass, SubStatusBadge } from "@/components/admin/bits";
import { useAdminRestaurants } from "@/hooks/use-admin";
import { formatCurrency } from "@/lib/format";

function RestaurantsList() {
  const params = useSearchParams();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState(params.get("status") ?? "");
  const { data, isLoading, isError } = useAdminRestaurants(q, status);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Restaurants</h1>
      <div className="flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder="Search name or owner email…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Status" className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="TRIAL">Trial</option>
          <option value="PAST_DUE">Past due</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="NONE">No subscription</option>
        </select>
      </div>
      <Card className="p-0">
        {isLoading ? (
          <Skeleton className="m-4 h-24" />
        ) : isError ? (
          <p className="p-4 text-sm text-destructive">Could not load restaurants.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Restaurant</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Paid until / trial ends</TableHead>
                <TableHead>Last payment</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.map((r) => {
                const end = r.subscription?.status === "TRIAL" ? r.subscription.trialEndsAt : r.subscription?.currentPeriodEnd;
                const d = daysLeft(end);
                return (
                  <TableRow key={r.id}>
                    <TableCell>
                      <Link href={`/admin/restaurants/${r.id}`} className="font-medium hover:underline">{r.name}</Link>
                      <p className="text-xs text-muted-foreground">{r.branches} branch(es) · {r.users} user(s)</p>
                    </TableCell>
                    <TableCell className="text-sm">
                      {r.owner?.name ?? "—"}
                      <p className="text-xs text-muted-foreground">{r.owner?.email ?? ""}{r.owner?.phone ? ` · ${r.owner.phone}` : ""}</p>
                    </TableCell>
                    <TableCell className="text-sm">{r.subscription?.planName ?? "—"}{r.subscription && <span className="text-xs text-muted-foreground"> ({r.subscription.billingCycle.toLowerCase()})</span>}</TableCell>
                    <TableCell><SubStatusBadge status={r.subscription?.status} /></TableCell>
                    <TableCell className="text-sm">
                      {fmtDate(end)} {d !== null && <span className={d < 0 ? "text-destructive" : "text-muted-foreground"}>({d < 0 ? `${-d}d overdue` : `${d}d left`})</span>}
                    </TableCell>
                    <TableCell className="text-sm">{r.lastPayment ? `${formatCurrency(r.lastPayment.amount)} · ${fmtDate(r.lastPayment.paidAt)}` : "—"}</TableCell>
                  </TableRow>
                );
              })}
              {data?.length === 0 && (
                <TableRow><TableCell colSpan={6} className="py-6 text-center text-sm text-muted-foreground">No restaurants match.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

export default function AdminRestaurantsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-24" />}>
      <RestaurantsList />
    </Suspense>
  );
}
