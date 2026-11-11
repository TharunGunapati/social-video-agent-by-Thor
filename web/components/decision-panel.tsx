"use client";

import { Check, MessageSquareWarning, X } from "lucide-react";
import { ConfirmAction } from "@/components/forms";
import { inputClass } from "@/components/ui";
import { decide } from "@/app/(app)/actions";

export function DecisionPanel({ postId, versionId, version, hash, privacyNote }: {
  postId: string; versionId: string; version: number; hash: string; privacyNote: string;
}) {
  const fields = { postId, versionId };
  const note = (required: boolean) => (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium">Note for the team{required ? "" : " (optional)"}</span>
      <textarea name="note" rows={3} required={required} maxLength={1000} className={inputClass}
        placeholder={required ? "What needs to change?" : ""} />
    </label>
  );
  return (
    <div className="space-y-3">
      <p className="text-xs text-fg-3">
        You are reviewing <span className="font-mono text-fg-2">v{version}</span> · fingerprint{" "}
        <span className="font-mono text-fg-2">{hash.slice(0, 10)}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <ConfirmAction action={decide} fields={{ ...fields, decision: "approved" }} triggerVariant="primary"
          trigger={<><Check className="size-3.5" /> Approve v{version}</>}
          title={`Approve version ${version} for YouTube?`}
          description={<>This exact video, script and caption will be queued for upload. {privacyNote} Any later edit cancels this approval.</>}
          confirmLabel="Approve and queue">
          {note(false)}
        </ConfirmAction>
        <ConfirmAction action={decide} fields={{ ...fields, decision: "changes_requested" }}
          trigger={<><MessageSquareWarning className="size-3.5" /> Request changes</>}
          title="Request changes" description="The video stays unpublished. Edit the script in Script Studio and render again."
          confirmLabel="Request changes">
          {note(true)}
        </ConfirmAction>
        <ConfirmAction action={decide} fields={{ ...fields, decision: "rejected" }} triggerVariant="danger" variant="danger"
          trigger={<><X className="size-3.5" /> Reject</>}
          title="Reject this video?" description="It will not be published. The decision is recorded in the history."
          confirmLabel="Reject">
          {note(true)}
        </ConfirmAction>
      </div>
    </div>
  );
}
