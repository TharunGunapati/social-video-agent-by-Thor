"use client";

import { useActionState, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { ActionState } from "@/app/(app)/actions";
import { buttonClass, cn } from "@/components/ui";

type Action = (state: ActionState, form: FormData) => Promise<ActionState>;

export function SubmitButton({ children, variant = "primary", className, pendingText }: {
  children: ReactNode; variant?: "primary" | "secondary" | "ghost" | "danger"; className?: string; pendingText?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending}
      className={cn(buttonClass.base, buttonClass[variant], className)}>
      {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
      {pending && pendingText ? pendingText : children}
    </button>
  );
}

/**
 * A form that calls a server action and shows the result as a toast.
 * The toast fires when the action returns, so it still shows if the form itself
 * disappears after the page refreshes (e.g. an approved item leaving the queue).
 */
export function ActionForm({ action, children, className, resetOnSuccess, onDone }: {
  action: Action; children: ReactNode; className?: string; resetOnSuccess?: boolean; onDone?: () => void;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [, formAction] = useActionState(async (prev: ActionState, form: FormData) => {
    let result: ActionState;
    try {
      result = await action(prev, form);
    } catch {
      result = { ok: false, message: "Something went wrong. Please try again." };
    }
    if (result?.ok) {
      toast.success(result.message);
      if (resetOnSuccess) ref.current?.reset();
      onDone?.();
    } else if (result) {
      toast.error(result.message);
    }
    return result;
  }, null);
  return (
    <form ref={ref} action={formAction} className={className}>
      {children}
    </form>
  );
}

/** Button that asks for confirmation before submitting a destructive or important action. */
export function ConfirmAction({ action, fields, trigger, title, description, confirmLabel, variant = "primary", triggerVariant = "secondary", children }: {
  action: Action; fields: Record<string, string>; trigger: ReactNode; title: string; description: ReactNode;
  confirmLabel: string; variant?: "primary" | "danger"; triggerVariant?: "primary" | "secondary" | "ghost" | "danger";
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className={cn(buttonClass.base, buttonClass[triggerVariant])}>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] fade-in" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border-strong bg-surface p-6 shadow-2xl fade-in">
          <Dialog.Title className="text-base font-semibold">{title}</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-fg-2">{description}</Dialog.Description>
          <ActionForm action={action} onDone={() => setOpen(false)} className="mt-5 space-y-4">
            {Object.entries(fields).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            {children}
            <div className="flex justify-end gap-2">
              <Dialog.Close className={cn(buttonClass.base, buttonClass.ghost)}>Cancel</Dialog.Close>
              <SubmitButton variant={variant}>{confirmLabel}</SubmitButton>
            </div>
          </ActionForm>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Plain button that runs an argument-less server action. */
export function RunButton({ action, children, variant = "primary" }: {
  action: () => Promise<ActionState>; children: ReactNode; variant?: "primary" | "secondary";
}) {
  const [pending, setPending] = useState(false);
  return (
    <button type="button" disabled={pending} aria-busy={pending}
      className={cn(buttonClass.base, buttonClass[variant])}
      onClick={async () => {
        setPending(true);
        try {
          const result = await action();
          if (result?.ok) toast.success(result.message);
          else if (result) toast.error(result.message);
        } finally {
          setPending(false);
        }
      }}>
      {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
