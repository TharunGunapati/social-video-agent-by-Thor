"use client";

import { RotateCcw, Square } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/forms";
import { cancelJob, retryJob } from "@/app/(app)/actions";

export function JobControls({ kind, jobId, status, canEdit }: {
  kind: "render" | "publish"; jobId: string; status: string; canEdit: boolean;
}) {
  if (!canEdit) return null;
  if (status === "failed") {
    return (
      <ActionForm action={retryJob}>
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="jobId" value={jobId} />
        <SubmitButton variant="secondary" className="h-7 px-2.5 text-xs"><RotateCcw className="size-3" /> Retry</SubmitButton>
      </ActionForm>
    );
  }
  if (status === "queued") {
    return (
      <ActionForm action={cancelJob}>
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="jobId" value={jobId} />
        <SubmitButton variant="ghost" className="h-7 px-2.5 text-xs"><Square className="size-3" /> Cancel</SubmitButton>
      </ActionForm>
    );
  }
  return null;
}
