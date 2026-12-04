"use client";

import Link from "next/link";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDate, PayStatusBadge, selectClass } from "@/components/admin/bits";
import { useAdminPayments } from "@/hooks/use-admin";
import { formatCurrency } from "@/lib/format";

export default function AdminPaymentsPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const { data, isLoading, isError } = useAdminPayments(q, status);
  const total = data?.filter((p) => p.status === "PAID").reduce((a, p) => a + p.amount, 0) ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Payments</h1>
      <div className="flex flex-wrap items-center gap-2">
        <Input className="max-w-xs" placeholder="Search restaurant…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Status" className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>
          {["PAID", "PENDING", "FAILED", "REFUNDED"].map((s) => <option key={s}>{s}</option>)}
        </select>
        <span className="text-sm text-muted-foreground">Paid total in view: {formatCurrency(total)}</span>
      </div>
      <Card className="p-0">
        {isLoading ? <Skeleton className="m-4 h-24" /> : isError ? <p className="p-4 text-sm text-destructive">Could not load payments.</p> : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead><TableHead>Restaurant</TableHead><TableHead>Amount</TableHead>
                <TableHead>Method</TableHead><TableHead>Reference</TableHead><TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{fmtDate(p.paidAt)}</TableCell>
                  <TableCell><Link className="hover:underline" href={`/admin/restaurants/${p.restaurantId}`}>{p.restaurant?.name}</Link></TableCell>
                  <TableCell>{formatCurrency(p.amount, p.currency)}</TableCell>
                  <TableCell>{p.method}</TableCell>
                  <TableCell>{p.reference ?? "—"}</TableCell>
                  <TableCell><PayStatusBadge status={p.status} /></TableCell>
                </TableRow>
              ))}
              {data?.length === 0 && <TableRow><TableCell colSpan={6} className="py-6 text-center text-sm text-muted-foreground">No payments.</TableCell></TableRow>}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
