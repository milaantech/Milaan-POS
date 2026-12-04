"use client";

import { LifeBuoy, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useIsPlatformAdmin } from "@/hooks/use-admin";

export function BrandFooter() {
  const { data: isAdmin } = useIsPlatformAdmin();
  return (
    <div className="flex flex-col gap-2 border-t border-sidebar-border px-4 py-3">
      {isAdmin && (
        <Link
          href="/admin"
          className="flex items-center justify-center gap-1.5 rounded-lg border border-sidebar-border px-3 py-1.5 text-xs font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Platform admin
        </Link>
      )}
      <a
        href="https://milaantech.example/contact"
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center gap-1.5 rounded-lg border border-sidebar-border px-3 py-1.5 text-xs font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
      >
        <LifeBuoy className="h-3.5 w-3.5" />
        Contact support
      </a>
      <a
        href="https://milaantech.example/"
        target="_blank"
        rel="noopener noreferrer"
        className="text-left text-xs font-medium leading-tight text-sidebar-foreground/70 hover:text-sidebar-foreground hover:underline"
      >
        Milaan POS
      </a>
    </div>
  );
}
