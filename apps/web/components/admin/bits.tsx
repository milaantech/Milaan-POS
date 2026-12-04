"use client";

import { Badge } from "@/components/ui/badge";
import { ApiError } from "@/lib/api";
import type { PayStatus, SubStatus } from "@/hooks/use-admin";

export const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong");

export const fmtDate = (s?: string | null) =>
  s ? new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

export const daysLeft = (s?: string | null) =>
  s ? Math.ceil((new Date(s).getTime() - Date.now()) / 86_400_000) : null;

export const toInputDate = (s?: string | null) => (s ? new Date(s).toISOString().slice(0, 10) : "");
// date input (yyyy-mm-dd) -> ISO string at end of that day (IST-safe enough for day-level billing)
export const fromInputDate = (d: string) => (d ? new Date(`${d}T23:59:59`).toISOString() : null);

const SUB_STYLE: Record<SubStatus, string> = {
  TRIAL: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  ACTIVE: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  PAST_DUE: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  SUSPENDED: "bg-red-500/15 text-red-600 dark:text-red-400",
  CANCELLED: "bg-muted text-muted-foreground",
};

export function SubStatusBadge({ status }: { status?: SubStatus | null }) {
  if (!status) return <Badge variant="outline">No subscription</Badge>;
  return <Badge className={SUB_STYLE[status]}>{status.replace("_", " ")}</Badge>;
}

const PAY_STYLE: Record<PayStatus, string> = {
  PAID: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  PENDING: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  FAILED: "bg-red-500/15 text-red-600 dark:text-red-400",
  REFUNDED: "bg-muted text-muted-foreground",
};

export function PayStatusBadge({ status }: { status: PayStatus }) {
  return <Badge className={PAY_STYLE[status]}>{status}</Badge>;
}

export const selectClass = "rounded-lg border border-border bg-background px-2 py-2 text-sm";
