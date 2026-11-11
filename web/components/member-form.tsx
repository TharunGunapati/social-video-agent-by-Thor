"use client";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, inputClass } from "@/components/ui";
import { addMember } from "@/app/(app)/actions";

export function MemberForm() {
  return (
    <ActionForm action={addMember} resetOnSuccess className="grid gap-3 sm:grid-cols-[1fr_160px_auto] sm:items-end">
      <Field label="Email" hint="They must sign in once first."><input name="email" type="email" required className={inputClass} /></Field>
      <Field label="Role">
        <select name="role" defaultValue="reviewer" className={inputClass}>
          <option value="reviewer">Reviewer</option>
          <option value="admin">Admin</option>
          <option value="viewer">Viewer</option>
        </select>
      </Field>
      <SubmitButton className="sm:mb-5">Add member</SubmitButton>
    </ActionForm>
  );
}
