"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2, MailCheck } from "lucide-react";
import { buttonClass, cn, inputClass } from "@/components/ui";
import { sendMagicLink } from "./actions";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={cn(buttonClass.base, buttonClass.primary, "w-full h-10")}>
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
      Email me a sign-in link
    </button>
  );
}

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(sendMagicLink, null);
  if (state?.ok) {
    return (
      <div role="status" className="flex items-start gap-3 rounded-xl border border-ok/30 bg-ok-soft p-4 text-sm">
        <MailCheck className="mt-0.5 size-4 text-ok" aria-hidden />
        <p>{state.message} You can close this tab.</p>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      <label className="block">
        <span className="mb-1.5 block text-[13px] font-medium">Work email</span>
        <input name="email" type="email" required autoComplete="email" placeholder="you@company.com" className={inputClass} />
      </label>
      {state && !state.ok && <p role="alert" className="text-sm text-accent">{state.message}</p>}
      <Submit />
    </form>
  );
}
