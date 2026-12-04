"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { errMsg } from "@/components/admin/bits";
import { useAdminActions, useAdminPlans } from "@/hooks/use-admin";
import { formatCurrency } from "@/lib/format";

export default function AdminPlansPage() {
  const { data, isLoading } = useAdminPlans();
  const { createPlan, updatePlan } = useAdminActions();
  const [f, setF] = useState({ name: "", priceMonthly: "", priceYearly: "", maxBranches: "1", maxUsers: "10" });

  const create = () => {
    if (!f.name.trim()) return toast.error("Give the plan a name");
    createPlan.mutate(
      {
        name: f.name.trim(),
        priceMonthly: Number(f.priceMonthly || 0),
        priceYearly: Number(f.priceYearly || 0),
        maxBranches: Number(f.maxBranches || 1),
        maxUsers: Number(f.maxUsers || 10),
      },
      {
        onSuccess: () => { toast.success("Plan created"); setF({ ...f, name: "", priceMonthly: "", priceYearly: "" }); },
        onError: (e) => toast.error(errMsg(e)),
      },
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Plans</h1>
      <Card className="grid gap-3 p-4 sm:grid-cols-6">
        <Input className="sm:col-span-2" placeholder="Plan name (e.g. Starter)" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <Input type="number" min="0" placeholder="₹ / month" value={f.priceMonthly} onChange={(e) => setF({ ...f, priceMonthly: e.target.value })} />
        <Input type="number" min="0" placeholder="₹ / year" value={f.priceYearly} onChange={(e) => setF({ ...f, priceYearly: e.target.value })} />
        <Input type="number" min="1" placeholder="Max branches" value={f.maxBranches} onChange={(e) => setF({ ...f, maxBranches: e.target.value })} />
        <Input type="number" min="1" placeholder="Max users" value={f.maxUsers} onChange={(e) => setF({ ...f, maxUsers: e.target.value })} />
        <div className="sm:col-span-6"><Button onClick={create} disabled={createPlan.isPending}>Add plan</Button></div>
      </Card>
      {isLoading ? <Skeleton className="h-24" /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data?.map((p) => (
            <Card key={p.id} className="flex flex-col gap-2 p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-medium">{p.name}</h2>
                <Badge variant={p.isActive ? "default" : "outline"}>{p.isActive ? "Active" : "Hidden"}</Badge>
              </div>
              <p className="text-sm">{formatCurrency(p.priceMonthly)}/month · {formatCurrency(p.priceYearly)}/year</p>
              <p className="text-xs text-muted-foreground">Up to {p.maxBranches} branch(es), {p.maxUsers} users · {p.subscribers} subscriber(s)</p>
              <div>
                <Button size="sm" variant="outline" onClick={() => updatePlan.mutate({ id: p.id, dto: { isActive: !p.isActive } }, { onError: (e) => toast.error(errMsg(e)) })}>
                  {p.isActive ? "Hide" : "Show"}
                </Button>
              </div>
            </Card>
          ))}
          {data?.length === 0 && <p className="text-sm text-muted-foreground">No plans yet — add your first above.</p>}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Note: plan limits (branches/users) are recorded for reference; they are not enforced by the app yet.
      </p>
    </div>
  );
}
