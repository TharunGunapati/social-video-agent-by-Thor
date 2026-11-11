"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** While work is in progress, re-read server data every few seconds. Supabase stays the source of truth. */
export function AutoRefresh({ active, every = 10000 }: { active: boolean; every?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, every);
    return () => clearInterval(id);
  }, [active, every, router]);
  return active ? (
    <span className="inline-flex items-center gap-1.5 text-xs text-fg-3" role="status">
      <span className="pulse-dot size-1.5 rounded-full bg-warn" aria-hidden /> Live · updating
    </span>
  ) : null;
}
