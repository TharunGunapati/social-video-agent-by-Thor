"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, inputClass } from "@/components/ui";
import { requestRender, saveScript } from "@/app/(app)/actions";

const WORDS_PER_SECOND = 2.5;

export function ScriptEditor({ postId, script, caption, approved }: {
  postId: string; script: string; caption: string; approved: boolean;
}) {
  const [text, setText] = useState(script);
  const [cap, setCap] = useState(caption);
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const seconds = Math.round(words / WORDS_PER_SECOND);
  const lines = text.split("\n").filter((l) => l.trim()).length;
  const changed = text !== script || cap !== caption;

  return (
    <ActionForm action={saveScript} className="space-y-4">
      <input type="hidden" name="postId" value={postId} />
      <Field label="Script" hint="One line per on-screen card. Keep facts to what the source says.">
        <textarea name="script" value={text} onChange={(e) => setText(e.target.value)} rows={9} maxLength={4000}
          className={`${inputClass} font-mono text-[13px] leading-relaxed`} />
      </Field>
      <p className="label" aria-live="polite">
        {lines} cards · {words} words · ≈{seconds}s spoken {seconds > 60 ? "· longer than a 60s Short" : seconds < 15 ? "· shorter than 15s" : ""}
      </p>
      <Field label="Caption" hint="Used as the YouTube description.">
        <textarea name="caption" value={cap} onChange={(e) => setCap(e.target.value)} rows={3} maxLength={2000} className={inputClass} />
      </Field>
      {approved && changed && (
        <p role="alert" className="rounded-lg border border-warn/30 bg-warn-soft p-3 text-sm text-warn">
          This version is approved. Saving creates a new version and cancels any queued publish.
        </p>
      )}
      <SubmitButton variant={changed ? "primary" : "secondary"}>Save as new version</SubmitButton>
    </ActionForm>
  );
}

export function RenderForm({ postId, disabled, reason }: { postId: string; disabled: boolean; reason?: string }) {
  return (
    <ActionForm action={requestRender} className="space-y-3">
      <input type="hidden" name="postId" value={postId} />
      <Field label="Template">
        <select disabled className={inputClass} defaultValue="text_cards" aria-describedby="template-hint">
          <option value="text_cards">Text cards · 1080×1920</option>
        </select>
      </Field>
      <p id="template-hint" className="-mt-2 text-xs text-fg-3">More templates arrive in a later phase.</p>
      <Field label="Voice" hint="ElevenLabs needs ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID in GitHub.">
        <select name="voice" defaultValue="gtts" className={inputClass}>
          <option value="gtts">Google TTS (free)</option>
          <option value="elevenlabs">ElevenLabs</option>
        </select>
      </Field>
      {disabled && reason && <p className="text-xs text-fg-3">{reason}</p>}
      {!disabled && <SubmitButton pendingText="Queuing…">Render video</SubmitButton>}
    </ActionForm>
  );
}
