"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronRight, LogOut, Menu, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { NAV, breadcrumbs, isActive } from "@/lib/nav";
import { cn } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";

function NavLinks({ pending, onNavigate }: { pending: number; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {NAV.map(({ href, label, icon: Icon }, i) => {
        const active = isActive(pathname, href);
        return (
          <Link key={href} href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] transition-colors",
              active ? "bg-surface-3 text-fg" : "text-fg-2 hover:bg-surface-2 hover:text-fg",
            )}>
            <span className="w-4 font-mono text-[10px] text-fg-3 tabular-nums">{String(i + 1).padStart(2, "0")}</span>
            <Icon className={cn("size-4", active ? "text-accent" : "text-fg-3 group-hover:text-fg-2")} aria-hidden />
            <span className="flex-1 truncate">{label}</span>
            {href === "/approvals" && pending > 0 && (
              <span className="rounded-full bg-accent px-1.5 py-px font-mono text-[10px] text-white" aria-label={`${pending} awaiting approval`}>
                {pending}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-2.5">
      <span className="grid size-7 place-items-center rounded-lg bg-accent font-mono text-[11px] font-bold text-white">SV</span>
      <span className="leading-tight">
        <span className="block text-[13px] font-semibold">Social Video Agent</span>
        <span className="label !text-[9.5px]">ReStructure AI</span>
      </span>
    </Link>
  );
}

export function Shell({ children, email, role, pending, signOut }: {
  children: ReactNode; email: string | null; role: string; pending: number; signOut: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const crumbs = breadcrumbs(pathname);

  const footer = (
    <div className="mt-auto border-t border-border pt-3">
      <div className="flex items-center justify-between gap-2 px-2.5">
        <div className="min-w-0">
          <p className="truncate text-xs text-fg-2">{email ?? "Signed in"}</p>
          <p className="label">{role}</p>
        </div>
        <div className="flex items-center">
          <ThemeToggle />
          <form action={signOut}>
            <button type="submit" aria-label="Sign out" className="grid size-8 place-items-center rounded-lg text-fg-3 hover:bg-surface-2 hover:text-fg">
              <LogOut className="size-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return (
    <div className="grid-bg min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col gap-6 border-r border-border bg-bg/90 px-3 py-5 backdrop-blur lg:flex">
        <Brand />
        <NavLinks pending={pending} />
        {footer}
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-bg/85 px-4 backdrop-blur sm:px-6">
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger aria-label="Open navigation" className="grid size-9 place-items-center rounded-lg border border-border text-fg-2 lg:hidden">
              <Menu className="size-4" />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 lg:hidden" />
              <Dialog.Content className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col gap-6 border-r border-border bg-surface px-3 py-5 fade-in lg:hidden">
                <Dialog.Title className="sr-only">Navigation</Dialog.Title>
                <div className="flex items-center justify-between">
                  <Brand />
                  <Dialog.Close aria-label="Close navigation" className="grid size-8 place-items-center rounded-lg text-fg-3 hover:bg-surface-2">
                    <X className="size-4" />
                  </Dialog.Close>
                </div>
                <NavLinks pending={pending} onNavigate={() => setOpen(false)} />
                {footer}
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <nav aria-label="Breadcrumb">
            <ol className="flex items-center gap-1.5 text-[13px]">
              <li><Link href="/" className="text-fg-3 hover:text-fg">Workspace</Link></li>
              {crumbs.map((c, i) => (
                <li key={c.href} className="flex items-center gap-1.5">
                  <ChevronRight className="size-3.5 text-fg-3" aria-hidden />
                  {i === crumbs.length - 1
                    ? <span aria-current="page" className="text-fg">{c.label}</span>
                    : <Link href={c.href} className="text-fg-3 hover:text-fg">{c.label}</Link>}
                </li>
              ))}
            </ol>
          </nav>
        </header>
        <main id="main" className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-10">{children}</main>
      </div>
    </div>
  );
}
