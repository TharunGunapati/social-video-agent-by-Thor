import Link from "next/link";
import { clsx } from "clsx";
import type { ReactNode } from "react";
import type { Tone } from "@/lib/status";

export function cn(...parts: Parameters<typeof clsx>) {
  return clsx(...parts);
}

const toneClass: Record<Tone, string> = {
  neutral: "text-fg-2 bg-surface-3 border-border-strong",
  info: "text-info bg-info-soft border-info/30",
  ok: "text-ok bg-ok-soft border-ok/30",
  warn: "text-warn bg-warn-soft border-warn/30",
  danger: "text-accent bg-accent-soft border-accent/30",
  accent: "text-accent bg-accent-soft border-accent/40",
};

export function Badge({ tone = "neutral", children, dot }: { tone?: Tone; children: ReactNode; dot?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-[0.06em]",
        toneClass[tone],
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}

export function Card({ className, children, as: Tag = "section" }: { className?: string; children: ReactNode; as?: "section" | "div" | "article" }) {
  return <Tag className={cn("rounded-[var(--radius-card)] border border-border bg-surface", className)}>{children}</Tag>;
}

export function CardHeader({ title, label, action }: { title: ReactNode; label?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
      <div className="min-w-0">
        {label && <p className="label mb-1">{label}</p>}
        <h2 className="truncate text-[15px] font-semibold tracking-tight">{title}</h2>
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, description, label, actions }: { title: string; description?: ReactNode; label?: string; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {label && <p className="label mb-2">{label}</p>}
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-fg-2">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {icon && <div className="mb-3 grid size-10 place-items-center rounded-xl border border-border bg-surface-2 text-fg-3">{icon}</div>}
      <p className="text-sm font-medium">{title}</p>
      {children && <div className="mt-1 max-w-sm text-[13px] text-fg-3">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export const buttonClass = {
  base: "inline-flex items-center justify-center gap-2 rounded-lg px-3.5 h-9 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
  primary: "bg-accent text-white hover:brightness-110",
  secondary: "border border-border-strong bg-surface-2 text-fg hover:bg-surface-3",
  ghost: "text-fg-2 hover:bg-surface-2 hover:text-fg",
  danger: "border border-accent/40 text-accent hover:bg-accent-soft",
};

export function ButtonLink({ href, children, variant = "secondary" }: { href: string; children: ReactNode; variant?: keyof Omit<typeof buttonClass, "base"> }) {
  return (
    <Link href={href} className={cn(buttonClass.base, buttonClass[variant])}>
      {children}
    </Link>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-fg-3">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "w-full rounded-lg border border-border-strong bg-surface-2 px-3 py-2 text-sm text-fg placeholder:text-fg-3 focus:border-accent focus:outline-none";

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "danger" | "accent" }) {
  return (
    <Card className="p-4">
      <p className="label">{label}</p>
      <p className={cn("mt-2 font-mono text-[28px] leading-none tabular-nums tracking-tight",
        tone === "danger" && "text-accent", tone === "accent" && "text-accent")}>{value}</p>
      {sub && <p className="mt-2 text-xs text-fg-3">{sub}</p>}
    </Card>
  );
}
