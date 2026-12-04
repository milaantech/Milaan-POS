"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  errMsg, fmtDate, fromInputDate, PayStatusBadge, selectClass, SubStatusBadge, toInputDate,
} from "@/components/admin/bits";
import {
  useAdminActions, useAdminPlans, useAdminRestaurant, type AdminRestaurantDetail,
} from "@/hooks/use-admin";
import { formatCurrency } from "@/lib/format";

function SubscriptionForm({ r }: { r: AdminRestaurantDetail }) {
  const { data: plans } = useAdminPlans();
  const { updateSubscription } = useAdminActions();
  const s = r.subscription;
  const [form, setForm] = useState({
    planId: s?.planId ?? "",
    status: s?.status ?? "TRIAL",
    billingCycle: s?.billingCycle ?? "MONTHLY",
    trialEndsAt: toInputDate(s?.trialEndsAt),
    currentPeriodEnd: toInputDate(s?.currentPeriodEnd),
    notes: s?.notes ?? "",
  });

  const save = (override: Partial<typeof form> = {}) => {
    const f = { ...form, ...override };
    updateSubscription.mutate(
      {
        id: r.id,
        dto: {
          planId: f.planId || null,
          status: f.status,
          billingCycle: f.billingCycle,
          trialEndsAt: fromInputDate(f.trialEndsAt),
          currentPeriodEnd: fromInputDate(f.currentPeriodEnd),
          notes: f.notes || null,
        },
      },
      { onSuccess: () => toast.success("Subscription saved"), onError: (e) => toast.error(errMsg(e)) },
    );
  };

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">Subscription</h2>
        <SubStatusBadge status={s?.status} />
      </div>
      {!s && <p className="text-xs text-muted-foreground">No subscription yet (older install). Saving creates one.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">Plan
          <select className={selectClass} value={form.planId} onChange={(e) => setForm({ ...form, planId: e.target.value })}>
            <option value="">— none —</option>
            {plans?.map((p) => <option key={p.id} value={p.id}>{p.name} ({formatCurrency(p.priceMonthly)}/mo)</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">Billing cycle
          <select className={selectClass} value={form.billingCycle} onChange={(e) => setForm({ ...form, billingCycle: e.target.value as "MONTHLY" })}>
            <option value="MONTHLY">Monthly</option>
            <option value="YEARLY">Yearly</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">Status
          <select className={selectClass} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as "TRIAL" })}>
            {["TRIAL", "ACTIVE", "PAST_DUE", "SUSPENDED", "CANCELLED"].map((x) => <option key={x} value={x}>{x.replace("_", " ")}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">Trial ends
          <Input type="date" value={form.trialEndsAt} onChange={(e) => setForm({ ...form, trialEndsAt: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">Paid until
          <Input type="date" value={form.currentPeriodEnd} onChange={(e) => setForm({ ...form, currentPeriodEnd: e.target.value })} />
        </label>
      </div>
      <Textarea placeholder="Internal notes (not visible to the restaurant)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => save()} disabled={updateSubscription.isPending}>Save</Button>
        {form.status !== "SUSPENDED" ? (
          <Button variant="outline" onClick={() => { setForm({ ...form, status: "SUSPENDED" }); save({ status: "SUSPENDED" }); }}>Suspend now</Button>
        ) : (
          <Button variant="outline" onClick={() => { setForm({ ...form, status: "ACTIVE" }); save({ status: "ACTIVE" }); }}>Reactivate</Button>
        )}
      </div>
    </Card>
  );
}

function PaymentForm({ r }: { r: AdminRestaurantDetail }) {
  const { data: plans } = useAdminPlans();
  const { recordPayment } = useAdminActions();
  const plan = plans?.find((p) => p.id === r.subscription?.planId);
  const suggested = plan ? (r.subscription?.billingCycle === "YEARLY" ? plan.priceYearly : plan.priceMonthly) : "";
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("UPI");
  const [reference, setReference] = useState("");
  const [extend, setExtend] = useState(true);

  const submit = () => {
    const value = Number(amount || suggested);
    if (!value || value <= 0) return toast.error("Enter the amount received");
    recordPayment.mutate(
      { id: r.id, dto: { amount: value, method, reference: reference || null, extendPeriod: extend } },
      {
        onSuccess: () => { toast.success("Payment recorded"); setAmount(""); setReference(""); },
        onError: (e) => toast.error(errMsg(e)),
      },
    );
  };

  return (
    <Card className="flex flex-col gap-3 p-4">
      <h2 className="text-sm font-medium">Record a payment</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <Input type="number" min="0" placeholder={suggested ? `Amount (${suggested})` : "Amount (₹)"} value={amount} onChange={(e) => setAmount(e.target.value)} />
        <select aria-label="Method" className={selectClass} value={method} onChange={(e) => setMethod(e.target.value)}>
          {["UPI", "BANK", "CASH", "RAZORPAY", "OTHER"].map((m) => <option key={m}>{m}</option>)}
        </select>
        <Input placeholder="UTR / reference" value={reference} onChange={(e) => setReference(e.target.value)} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={extend} onChange={(e) => setExtend(e.target.checked)} />
        Mark ACTIVE and extend paid-until by one {r.subscription?.billingCycle === "YEARLY" ? "year" : "month"}
      </label>
      <div><Button onClick={submit} disabled={recordPayment.isPending}>Record payment</Button></div>
    </Card>
  );
}

export default function AdminRestaurantPage() {
  const { id } = useParams<{ id: string }>();
  const { data: r, isLoading, isError } = useAdminRestaurant(id);
  const { setPaymentStatus } = useAdminActions();

  if (isLoading) return <Skeleton className="h-40" />;
  if (isError || !r) return <p className="text-sm text-destructive">Restaurant not found.</p>;

  return (
    <div className="flex flex-col gap-4">
      <Link href="/admin/restaurants" className="text-sm text-muted-foreground hover:underline">← Restaurants</Link>
      <div>
        <h1 className="text-xl font-semibold">{r.name}</h1>
        <p className="text-sm text-muted-foreground">
          Joined {fmtDate(r.createdAt)} · {r.branches} branch(es) · {r.users} user(s)
        </p>
        {r.owners.map((o, i) => (
          <p key={i} className="text-sm">{o.name} · {o.email ?? "no email"}{o.phone ? ` · ${o.phone}` : ""}</p>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SubscriptionForm key={r.subscription?.status + String(r.subscription?.currentPeriodEnd)} r={r} />
        <PaymentForm r={r} />
      </div>

      <Card className="p-0">
        <h2 className="p-4 pb-0 text-sm font-medium">Payment history</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead><TableHead>Amount</TableHead><TableHead>Method</TableHead>
              <TableHead>Reference</TableHead><TableHead>Period</TableHead><TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {r.payments.map((p) => (
              <TableRow key={p.id}>
                <TableCell>{fmtDate(p.paidAt)}</TableCell>
                <TableCell>{formatCurrency(p.amount, p.currency)}</TableCell>
                <TableCell>{p.method}</TableCell>
                <TableCell>{p.reference ?? "—"}</TableCell>
                <TableCell className="text-xs">{p.periodEnd ? `${fmtDate(p.periodStart)} → ${fmtDate(p.periodEnd)}` : "—"}</TableCell>
                <TableCell>
                  <select
                    aria-label="Payment status"
                    className="rounded border border-border bg-background px-1 py-0.5 text-xs"
                    value={p.status}
                    onChange={(e) =>
                      setPaymentStatus.mutate({ id: p.id, status: e.target.value as typeof p.status }, { onError: (er) => toast.error(errMsg(er)) })
                    }
                  >
                    {["PAID", "PENDING", "FAILED", "REFUNDED"].map((x) => <option key={x}>{x}</option>)}
                  </select>{" "}
                  <PayStatusBadge status={p.status} />
                </TableCell>
              </TableRow>
            ))}
            {r.payments.length === 0 && (
              <TableRow><TableCell colSpan={6} className="py-6 text-center text-sm text-muted-foreground">No payments yet.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
