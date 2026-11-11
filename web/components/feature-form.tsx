"use client";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, inputClass } from "@/components/ui";
import { addFeature } from "@/app/(app)/actions";

export function FeatureForm() {
  return (
    <ActionForm action={addFeature} resetOnSuccess className="space-y-4">
      <Field label="Feature title"><input name="title" required minLength={3} maxLength={140} className={inputClass} placeholder="One-click PDF report" /></Field>
      <Field label="What it does" hint="Only true facts. The script may use numbers only if they appear here.">
        <textarea name="description" required minLength={10} maxLength={2000} rows={4} className={inputClass}
          placeholder="Reese exports all marketing stats to a PDF with one click." />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Target audience"><input name="audience" maxLength={140} className={inputClass} placeholder="Small business owners" /></Field>
        <Field label="Tone">
          <select name="tone" className={inputClass} defaultValue="">
            <option value="">Friendly, plain (default)</option>
            <option value="confident and direct">Confident and direct</option>
            <option value="playful">Playful</option>
            <option value="calm and expert">Calm and expert</option>
          </select>
        </Field>
      </div>
      <SubmitButton pendingText="Adding…">Add feature</SubmitButton>
    </ActionForm>
  );
}
