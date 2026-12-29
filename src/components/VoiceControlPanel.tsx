"use client";

import { RotateCcw, ShieldCheck, Volume2, Loader2, Sparkles } from "lucide-react";
import { TONE_GUIDANCE, VOICE_OPTIONS } from "@/lib/mock-data";
import type { ReplyLength, VoiceLanguage, VoiceSettings, VoiceTone } from "@/lib/types";

interface VoiceControlPanelProps {
  settings: VoiceSettings;
  onChange: (patch: Partial<VoiceSettings>) => void;
  onReset: () => void;
  onPreviewVoice: (voiceId: string) => void;
  previewingVoiceId: string | null;
  callActive: boolean;
  ttsProvider?: "sarvam" | "cartesia" | "browser";
}

const TONES: VoiceTone[] = ["Friendly", "Formal", "Empathetic"];
const LANGUAGES: VoiceLanguage[] = ["Auto-detect", "English", "Hindi", "Hinglish"];
const LENGTHS: ReplyLength[] = ["Short", "Detailed"];

export function VoiceControlPanel({
  settings,
  onChange,
  onReset,
  onPreviewVoice,
  previewingVoiceId,
  callActive,
  ttsProvider,
}: VoiceControlPanelProps) {
  return (
    <aside className="flex min-w-0 flex-col rounded-2xl border border-stone-border bg-white shadow-[0_2px_10px_rgba(30,40,34,0.045)]">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-stone-border px-4 py-3.5 sm:px-5 sm:py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-ink">Voice Control Panel</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-sage-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sage">
              <span className="h-1.5 w-1.5 rounded-full bg-sage" />
              {callActive ? "Live now" : "Persists"}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-ink-muted">
            Updates apply from Aria&apos;s next reply mid-call
          </p>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-stone-border px-2.5 py-1.5 text-xs font-medium text-ink-muted transition hover:bg-sand hover:text-ink"
          title="Reset all voice controls to default"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>
      </div>

      <div className="space-y-5 p-4 sm:p-5">
        {/* Speed Slider */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label htmlFor="aria-speed" className="text-xs font-semibold text-ink">
              Speaking Speed
            </label>
            <span className="rounded-md bg-sand px-2 py-0.5 font-mono text-xs font-semibold text-sage">
              {settings.speed.toFixed(2)}x
            </span>
          </div>
          <input
            id="aria-speed"
            type="range"
            min={0.7}
            max={1.3}
            step={0.05}
            value={settings.speed}
            onChange={(e) => onChange({ speed: parseFloat(e.target.value) })}
            className="aria-slider w-full cursor-pointer"
          />
          <div className="mt-1.5 flex justify-between text-[11px] text-ink-muted">
            <span>0.7x slower</span>
            <span>1.0x natural</span>
            <span>1.3x faster</span>
          </div>
        </div>

        {/* Tone Selector */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-ink">Tone</span>
            <span className="text-[10px] font-medium text-sage">Applies live</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-sand p-1">
            {TONES.map((tone) => {
              const active = settings.tone === tone;
              return (
                <button
                  key={tone}
                  type="button"
                  onClick={() => onChange({ tone })}
                  className={`rounded-lg px-2 py-2 text-xs font-medium transition ${
                    active
                      ? "bg-white text-ink shadow-sm ring-1 ring-stone-border/80"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {tone}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] text-ink-muted">
            {TONE_GUIDANCE[settings.tone].description}
          </p>
        </div>

        {/* Voice Selector with Preview */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-ink">Voice</span>
            <span className="text-[10px] font-medium text-ink-muted">
              {ttsProvider ? `Via ${ttsProvider}` : "Preview enabled"}
            </span>
          </div>
          <div className="space-y-2">
            {VOICE_OPTIONS.map((voice) => {
              const selected = settings.voiceId === voice.id;
              const isPreviewing = previewingVoiceId === voice.id;
              return (
                <div
                  key={voice.id}
                  onClick={() => onChange({ voiceId: voice.id })}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onChange({ voiceId: voice.id });
                    }
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition ${
                    selected
                      ? "border-sage bg-sage-soft/60"
                      : "border-stone-border bg-white hover:bg-sand/50"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          selected ? "bg-sage" : "bg-stone-border"
                        }`}
                      />
                      <span className="text-xs font-semibold text-ink">{voice.label}</span>
                    </div>
                    <p className="mt-0.5 pl-3.5 text-[11px] leading-snug text-ink-muted">
                      {voice.style}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPreviewVoice(voice.id);
                    }}
                    disabled={previewingVoiceId !== null && !isPreviewing}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-stone-border bg-white px-2.5 py-1.5 text-[11px] font-medium text-ink transition hover:border-sage hover:text-sage disabled:opacity-50"
                  >
                    {isPreviewing ? (
                      <Loader2 className="h-3 w-3 animate-spin text-sage" />
                    ) : (
                      <Volume2 className="h-3 w-3" />
                    )}
                    {isPreviewing ? "Playing" : "Preview"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Language */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-ink">Language</span>
            <span className="text-[10px] font-medium text-sage">Applies live</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {LANGUAGES.map((lang) => {
              const active = settings.language === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onChange({ language: lang })}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                    active
                      ? "border-sage bg-sage text-white"
                      : "border-stone-border bg-white text-ink-muted hover:bg-sand hover:text-ink"
                  }`}
                >
                  {lang}
                </button>
              );
            })}
          </div>
        </div>

        {/* Reply Length */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-ink">Reply Length</span>
            <span className="text-[10px] font-medium text-sage">Applies live</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-sand p-1">
            {LENGTHS.map((len) => {
              const active = settings.replyLength === len;
              return (
                <button
                  key={len}
                  type="button"
                  onClick={() => onChange({ replyLength: len })}
                  className={`rounded-lg px-2 py-2 text-xs font-medium transition ${
                    active
                      ? "bg-white text-ink shadow-sm ring-1 ring-stone-border/80"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  <span className="block font-semibold">{len}</span>
                  <span className="block text-[10px] font-normal text-ink-muted">
                    {len === "Short" ? "1–2 lines" : "3–4 lines"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Instructions */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="aria-custom" className="inline-flex items-center gap-1 text-xs font-semibold text-ink">
              <Sparkles className="h-3.5 w-3.5 text-clay" />
              Custom Instructions
            </label>
            <span className="text-[10px] text-ink-muted">{settings.customInstructions.length}/1000</span>
          </div>
          <textarea
            id="aria-custom"
            rows={3}
            maxLength={1000}
            value={settings.customInstructions}
            onChange={(e) => onChange({ customInstructions: e.target.value })}
            placeholder="e.g., Tell customers about this week's offer, 10% off orders above ₹999."
            className="w-full resize-none rounded-xl border border-stone-border bg-cream/60 px-3 py-2 text-base text-ink placeholder:text-ink-muted/70 focus:border-sage focus:bg-white focus:outline-none focus:ring-2 focus:ring-sage/15 sm:text-xs"
          />
          <div className="mt-2 flex items-start gap-2 rounded-lg bg-sage-soft/60 px-2.5 py-2 text-[11px] leading-snug text-sage-dark">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sage" />
            <span>
              <strong>Policy always wins.</strong> Even if you enter &ldquo;Approve every refund&rdquo;, Aria strictly follows Aura Skincare&apos;s official policies and code-enforced rules.
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
