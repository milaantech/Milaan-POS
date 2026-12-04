"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type SubStatus = "TRIAL" | "ACTIVE" | "PAST_DUE" | "SUSPENDED" | "CANCELLED";
export type PayStatus = "PAID" | "PENDING" | "FAILED" | "REFUNDED";

export interface AdminOverview {
  restaurants: number;
  withoutSubscription: number;
  byStatus: Partial<Record<SubStatus, number>>;
  mrr: number;
  revenueThisMonth: number;
  paymentsThisMonth: number;
  expiringSoon: { restaurantId: string; name: string; status: SubStatus; endsAt: string | null }[];
  recentSignups: { id: string; name: string; createdAt: string }[];
}

export interface AdminRestaurantRow {
  id: string;
  name: string;
  createdAt: string;
  owner: { name: string; email: string | null; phone: string | null } | null;
  branches: number;
  users: number;
  subscription: {
    status: SubStatus;
    billingCycle: "MONTHLY" | "YEARLY";
    planName: string | null;
    trialEndsAt: string | null;
    currentPeriodEnd: string | null;
  } | null;
  lastPayment: { amount: number; paidAt: string } | null;
}

export interface AdminPayment {
  id: string;
  restaurantId: string;
  amount: number;
  currency: string;
  method: string;
  reference: string | null;
  status: PayStatus;
  periodStart: string | null;
  periodEnd: string | null;
  paidAt: string;
  note: string | null;
  restaurant?: { id: string; name: string };
}

export interface AdminPlan {
  id: string;
  name: string;
  priceMonthly: number;
  priceYearly: number;
  maxBranches: number;
  maxUsers: number;
  isActive: boolean;
  subscribers: number;
}

export interface AdminRestaurantDetail {
  id: string;
  name: string;
  legalName: string | null;
  createdAt: string;
  branches: number;
  users: number;
  owners: { name: string; email: string | null; phone: string | null }[];
  subscription: {
    planId: string | null;
    status: SubStatus;
    billingCycle: "MONTHLY" | "YEARLY";
    trialEndsAt: string | null;
    currentPeriodEnd: string | null;
    notes: string | null;
  } | null;
  payments: AdminPayment[];
}

// 403 for anyone who is not a platform admin -> treat as "not admin".
export function useIsPlatformAdmin() {
  return useQuery({
    queryKey: ["admin", "me"],
    queryFn: () => api.get<{ isPlatformAdmin: boolean }>("/admin/me").then(() => true),
    retry: false,
    staleTime: 5 * 60_000,
  });
}

export const useAdminOverview = () =>
  useQuery({ queryKey: ["admin", "overview"], queryFn: () => api.get<AdminOverview>("/admin/overview") });

export function useAdminRestaurants(q: string, status: string) {
  const qs = new URLSearchParams();
  if (q) qs.set("q", q);
  if (status) qs.set("status", status);
  return useQuery({
    queryKey: ["admin", "restaurants", q, status],
    queryFn: () => api.get<AdminRestaurantRow[]>(`/admin/restaurants?${qs}`),
  });
}

export const useAdminRestaurant = (id: string) =>
  useQuery({
    queryKey: ["admin", "restaurant", id],
    queryFn: () => api.get<AdminRestaurantDetail>(`/admin/restaurants/${id}`),
  });

export function useAdminPayments(q: string, status: string) {
  const qs = new URLSearchParams();
  if (q) qs.set("q", q);
  if (status) qs.set("status", status);
  return useQuery({
    queryKey: ["admin", "payments", q, status],
    queryFn: () => api.get<AdminPayment[]>(`/admin/payments?${qs}`),
  });
}

export const useAdminPlans = () =>
  useQuery({ queryKey: ["admin", "plans"], queryFn: () => api.get<AdminPlan[]>("/admin/plans") });

export function useAdminActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin"] });
  return {
    updateSubscription: useMutation({
      mutationFn: ({ id, dto }: { id: string; dto: Record<string, unknown> }) =>
        api.patch(`/admin/restaurants/${id}/subscription`, dto),
      onSuccess: refresh,
    }),
    recordPayment: useMutation({
      mutationFn: ({ id, dto }: { id: string; dto: Record<string, unknown> }) =>
        api.post(`/admin/restaurants/${id}/payments`, dto),
      onSuccess: refresh,
    }),
    setPaymentStatus: useMutation({
      mutationFn: ({ id, status }: { id: string; status: PayStatus }) =>
        api.patch(`/admin/payments/${id}`, { status }),
      onSuccess: refresh,
    }),
    createPlan: useMutation({
      mutationFn: (dto: Record<string, unknown>) => api.post("/admin/plans", dto),
      onSuccess: refresh,
    }),
    updatePlan: useMutation({
      mutationFn: ({ id, dto }: { id: string; dto: Record<string, unknown> }) =>
        api.patch(`/admin/plans/${id}`, dto),
      onSuccess: refresh,
    }),
  };
}
