"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { CreditCard, LayoutDashboard, Package, Store, ArrowLeft } from "lucide-react";
import { useIsPlatformAdmin } from "@/hooks/use-admin";
import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/restaurants", label: "Restaurants", icon: Store },
  { href: "/admin/payments", label: "Payments", icon: CreditCard },
  { href: "/admin/plans", label: "Plans", icon: Package },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { data, isLoading, isError } = useIsPlatformAdmin();

  useEffect(() => {
    if (!isLoading && isError) router.replace("/login?as=admin");
  }, [isLoading, isError, router]);

  if (isLoading || isError || !data) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Checking access…</div>;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background md:flex-row">
      <aside className="border-b border-border md:w-56 md:border-b-0 md:border-r">
        <div className="px-4 py-4">
          <p className="text-sm font-semibold">{BRAND.company}</p>
          <p className="text-xs text-muted-foreground">Platform admin</p>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:pb-0">
          {LINKS.map(({ href, label, icon: Icon }) => {
            const active = href === "/admin" ? pathname === href : pathname?.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm",
                  active ? "bg-secondary font-medium" : "text-muted-foreground hover:bg-secondary/60",
                )}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
          <Link
            href="/dashboard"
            className="flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-secondary/60 md:mt-4"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to app
          </Link>
        </nav>
      </aside>
      <main className="flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}
