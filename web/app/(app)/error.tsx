"use client";
import { RotateCcw } from "lucide-react";
import { buttonClass, cn } from "@/components/ui";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-lg rounded-2xl border border-accent/30 bg-surface p-8 text-center">
      <p className="label mb-2 !text-accent">Something went wrong</p>
      <h1 className="text-lg font-semibold">This page couldn&apos;t load</h1>
      <p className="mt-2 text-sm text-fg-2">{error.message || "An unexpected error occurred."}</p>
      {error.digest && <p className="mt-1 font-mono text-xs text-fg-3">ref {error.digest}</p>}
      <button type="button" onClick={reset} className={cn(buttonClass.base, buttonClass.secondary, "mt-5")}>
        <RotateCcw className="size-3.5" /> Try again
      </button>
    </div>
  );
}
