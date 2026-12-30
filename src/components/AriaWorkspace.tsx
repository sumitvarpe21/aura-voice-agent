"use client";

import { useEffect, useRef, useState } from "react";
import {
  Phone,
  PhoneOff,
  Mic,
  Sparkles,
  Volume2,
  VolumeX,
  AlertCircle,
  AlertTriangle,
  X,
  Headphones,
  Wrench,
  Send,
  History,
  BarChart3,
  Radio,
  Clock,
  ShieldCheck,
} from "lucide-react";
import { getDemoSeedCalls } from "@/lib/call-analytics";
import type { CallStatus, TranscriptEntry } from "@/lib/types";
import { useVoiceAgent } from "@/lib/voice/useVoiceAgent";
import { CallHistoryPanel } from "./CallHistoryPanel";
import { CallRecordView } from "./CallRecordView";
import { ManagerDashboard } from "./ManagerDashboard";
import { TestHelperPanel } from "./TestHelperPanel";
import { VoiceControlPanel } from "./VoiceControlPanel";

type ActiveTab = "call" | "history" | "dashboard";

const STATUS_META: Record<
  CallStatus,
  { label: string; sub: string; dot: string; bg: string; text: string }
> = {
  idle: {
    label: "Ready",
    sub: "Click Start Call and speak naturally in English, Hindi, or Hinglish",
    dot: "bg-stone-400",
    bg: "bg-sand",
    text: "text-ink-muted",
  },
  connecting: {
    label: "Connecting",
    sub: "Preparing microphone and connecting to Aria...",
    dot: "bg-amber-500 animate-pulse",
    bg: "bg-amber-50",
    text: "text-amber-800",
  },
  listening: {
    label: "Listening",
    sub: "Go ahead and speak — you can interrupt Aria anytime",
    dot: "bg-sage animate-pulse",
    bg: "bg-sage-soft",
    text: "text-sage-dark",
  },
  thinking: {
    label: "Thinking",
    sub: "Checking your order and store policies...",
    dot: "bg-amber-500 animate-pulse",
    bg: "bg-amber-50",
    text: "text-amber-800",
  },
  speaking: {
    label: "Speaking",
    sub: "Speak anytime to interrupt Aria",
    dot: "bg-clay animate-pulse",
    bg: "bg-clay-soft",
    text: "text-clay",
  },
  ended: {
    label: "Call Ended",
    sub: "Transcript and structured call record saved below",
    dot: "bg-stone-400",
    bg: "bg-sand",
    text: "text-ink-muted",
  },
};

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
}

function humanToolLabel(tool: string, code: unknown): string {
  const status = String(code ?? "");
  if (tool === "get_order_details") {
    if (status === "VERIFIED") return "Order verified";
    if (status === "VERIFICATION_FAILED") return "Phone digits didn't match";
    if (status === "NOT_FOUND") return "Order not found";
    return "Checking order details";
  }
  if (tool === "cancel_order") {
    if (status === "CANCELLED") return "Order cancelled";
    if (status === "NOT_CANCELLABLE") return "Cannot cancel — already shipped";
    if (status === "CONFIRMATION_REQUIRED") return "Waiting for confirmation";
    if (status === "ALREADY_CANCELLED") return "Already cancelled";
    return "Cancellation checked";
  }
  if (tool === "transfer_to_human") return "Transferred to specialist";
  return tool;
}

function latencyBadgeClass(ms: number): string {
  if (ms < 1500) return "bg-sage-soft text-sage-dark border-sage/20";
  if (ms <= 2000) return "bg-amber-50 text-amber-800 border-amber-200";
  return "bg-clay-soft text-clay border-clay/30";
}

export function AriaWorkspace() {
  const agent = useVoiceAgent();
  const [activeTab, setActiveTab] = useState<ActiveTab>("call");
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [textInput, setTextInput] = useState("");
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const callActive =
    agent.callStatus === "connecting" ||
    agent.callStatus === "listening" ||
    agent.callStatus === "thinking" ||
    agent.callStatus === "speaking";

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [agent.transcript.length, agent.callStatus]);

  const meta = STATUS_META[agent.callStatus];

  const handleOpenCallFromDashboard = (callId: string) => {
    setSelectedCallId(callId);
    setActiveTab("history");
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = textInput.trim();
    if (!val) return;
    setTextInput("");
    await agent.sendTextTurn(val);
  };

  const handleSamplePrompt = async (prompt: string) => {
    await agent.sendTextTurn(prompt);
  };

  const handleLoadSamples = () => {
    agent.loadSampleCalls(getDemoSeedCalls());
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-20 border-b border-stone-border/90 bg-cream/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sage to-sage-dark text-white shadow-sm">
                <Sparkles className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-serif text-lg font-semibold leading-tight tracking-tight text-ink">
                    Aura Skincare
                  </span>
                  <span className="rounded-full bg-sage-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sage">
                    Aria
                  </span>
                </div>
                <p className="truncate text-[11px] text-ink-muted">
                  AI voice support · English, Hindi &amp; Hinglish
                </p>
              </div>
            </div>

            {/* Compact mobile/tablet status indicator */}
            {agent.health && (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-stone-border bg-white px-2.5 py-1 text-[10px] font-medium text-ink-muted lg:hidden">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    agent.health.llm === "unconfigured" ? "bg-clay" : "bg-sage"
                  }`}
                />
                {agent.health.llm === "unconfigured" ? "Setup needed" : "Online"}
              </span>
            )}
          </div>

          {/* Primary Navigation (full-width 3-col on mobile, compact inline on desktop) */}
          <nav className="grid w-full grid-cols-3 gap-1 rounded-xl border border-stone-border bg-white/95 p-1 shadow-[0_1px_2px_rgba(30,40,34,0.03)] lg:flex lg:w-auto lg:items-center">
            <button
              type="button"
              onClick={() => setActiveTab("call")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium whitespace-nowrap transition sm:px-3.5 sm:py-1.5 ${
                activeTab === "call"
                  ? "bg-sage text-white shadow-sm"
                  : "text-ink-muted hover:bg-sand hover:text-ink"
              }`}
            >
              <Radio className="h-3.5 w-3.5 shrink-0" />
              <span>Live Call</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium whitespace-nowrap transition sm:px-3.5 sm:py-1.5 ${
                activeTab === "history"
                  ? "bg-sage text-white shadow-sm"
                  : "text-ink-muted hover:bg-sand hover:text-ink"
              }`}
            >
              <History className="h-3.5 w-3.5 shrink-0" />
              <span>History</span>
              {agent.callHistory.length > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none ${
                    activeTab === "history"
                      ? "bg-white/20 text-white"
                      : "bg-sand text-ink-muted"
                  }`}
                >
                  {agent.callHistory.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("dashboard")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium whitespace-nowrap transition sm:px-3.5 sm:py-1.5 ${
                activeTab === "dashboard"
                  ? "bg-sage text-white shadow-sm"
                  : "text-ink-muted hover:bg-sand hover:text-ink"
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Dashboard</span>
              <span className="hidden sm:inline">Manager Dashboard</span>
            </button>
          </nav>

          {/* Clean status indicator (keeps technical provider names out of the main UI) */}
          {agent.health && (
            <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-stone-border bg-white px-3 py-1 text-[11px] font-medium text-ink-muted lg:inline-flex">
              <span
                className={`h-2 w-2 rounded-full ${
                  agent.health.llm === "unconfigured" ? "bg-clay" : "bg-sage"
                }`}
              />
              {agent.health.llm === "unconfigured" ? "Setup needed" : "Voice ready"}
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-3.5 py-4 sm:px-6 sm:py-6">
        {/* Global Error / Warning Banners */}
        {agent.error && (
          <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-clay/30 bg-clay-soft px-4 py-3 text-xs text-ink">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-clay" />
              <div>
                <div className="font-semibold text-clay">Something went wrong</div>
                <p className="mt-0.5 text-ink/90">{agent.error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={agent.dismissError}
              className="rounded-md p-1 text-clay/80 hover:bg-clay/10"
              aria-label="Dismiss error"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {agent.warning && (
          <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
              <span>{agent.warning}</span>
            </div>
            <button
              type="button"
              onClick={agent.dismissWarning}
              className="rounded-md p-1 text-amber-700 hover:bg-amber-100"
              aria-label="Dismiss warning"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {activeTab === "call" && (
          <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_350px] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_370px]">
            {/* Left Main Column: Call Stage + Live Transcript + Post-Call Record + Test Helper */}
            <div className="min-w-0 space-y-5">
              {/* Call Stage Card */}
              <section className="overflow-hidden rounded-2xl border border-stone-border bg-white shadow-[0_2px_10px_rgba(30,40,34,0.045)]">
                {/* Status Strip & Controls */}
                <div className="flex flex-col items-stretch justify-between gap-5 bg-gradient-to-b from-cream/90 to-white px-4 py-5 sm:flex-row sm:items-center sm:px-6 sm:py-7">
                  <div className="flex min-w-0 flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
                    {/* Interactive Voice Orb */}
                    <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                      {callActive && (
                        <span
                          className={`aria-pulse absolute inset-0 rounded-full ${
                            agent.callStatus === "speaking"
                              ? "bg-clay/25"
                              : agent.callStatus === "thinking"
                                ? "bg-amber-400/25"
                                : "bg-sage/25"
                          }`}
                          style={{
                            transform:
                              agent.callStatus === "listening"
                                ? `scale(${1 + agent.micLevel * 0.45})`
                                : undefined,
                          }}
                        />
                      )}
                      <div
                        className={`relative z-10 flex h-16 w-16 items-center justify-center rounded-full shadow-md transition-colors ${
                          agent.callStatus === "speaking"
                            ? "bg-clay text-white"
                            : agent.callStatus === "thinking"
                              ? "bg-amber-500 text-white"
                              : agent.callStatus === "listening"
                                ? "bg-sage text-white"
                                : "bg-sand text-ink-muted"
                        }`}
                      >
                        {agent.callStatus === "speaking" ? (
                          <Volume2 className="h-7 w-7" />
                        ) : agent.callStatus === "listening" ? (
                          <div className="flex items-end gap-1">
                            {[0, 0.15, 0.3, 0.15].map((delay, idx) => (
                              <span
                                key={idx}
                                className="w-1 rounded-full bg-white transition-all"
                                style={{
                                  height: `${Math.max(8, Math.round(8 + agent.micLevel * 22 * (idx % 2 === 0 ? 1 : 0.75)))}px`,
                                  transitionDelay: `${delay * 100}ms`,
                                }}
                              />
                            ))}
                          </div>
                        ) : agent.callStatus === "thinking" ? (
                          <Sparkles className="h-6 w-6 animate-pulse" />
                        ) : (
                          <Mic className="h-6 w-6" />
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${meta.bg} ${meta.text}`}
                        >
                          <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                          {meta.label}
                        </span>
                        <span className="rounded-full border border-stone-border bg-white px-2.5 py-0.5 text-[11px] font-medium text-ink-muted">
                          {agent.settings.tone} · {agent.settings.speed.toFixed(2)}x ·{" "}
                          {agent.settings.language}
                        </span>
                      </div>
                      <h1 className="mt-2 font-serif text-xl font-semibold tracking-tight text-ink">
                        {callActive
                          ? agent.isTextMode
                            ? "Chatting with Aria (text mode)"
                            : "Speaking with Aria"
                          : "Talk to Aria — Aura Skincare"}
                      </h1>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {callActive && agent.isTextMode
                          ? agent.textModeSpeakEnabled
                            ? "Aria replies by voice & text — no microphone needed"
                            : "Muted text mode — same AI assistant, policies & order actions"
                          : meta.sub}
                      </p>
                      {agent.silenceWarningActive && callActive && (
                        <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                          <Clock className="h-3 w-3" />
                          Silence check-in sent — call will end politely if no reply
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Start / End Call Button */}
                  <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
                    {callActive && agent.isTextMode && (
                      <button
                        type="button"
                        onClick={agent.toggleTextModeSpeak}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-stone-border bg-white px-3 py-3 text-xs font-semibold text-ink transition hover:bg-sand"
                        title={agent.textModeSpeakEnabled ? "Mute Aria's voice" : "Unmute Aria's voice"}
                      >
                        {agent.textModeSpeakEnabled ? (
                          <Volume2 className="h-4 w-4 text-sage" />
                        ) : (
                          <VolumeX className="h-4 w-4 text-ink-muted" />
                        )}
                        <span className="sm:hidden">
                          {agent.textModeSpeakEnabled ? "Voice on" : "Muted"}
                        </span>
                      </button>
                    )}
                    {!callActive ? (
                      <button
                        type="button"
                        onClick={agent.startCall}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-sage to-sage-dark px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:brightness-105 active:scale-[0.98] sm:w-auto"
                      >
                        <Phone className="h-4 w-4" />
                        Start Call
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => agent.endCall(false)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-clay px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-clay/90 active:scale-[0.98] sm:w-auto"
                      >
                        <PhoneOff className="h-4 w-4" />
                        {agent.isTextMode ? "End Chat" : "End Call"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Live Human Handoff Banner */}
                {agent.handoff && (
                  <div className="border-t border-clay/30 bg-clay-soft px-5 py-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-clay">
                      <Headphones className="h-4 w-4" />
                      <span>Connecting you to a support specialist</span>
                      <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-medium text-clay">
                        Demo preview
                      </span>
                    </div>
                    <div className="mt-2 grid gap-2 text-xs sm:grid-cols-4">
                      <div>
                        <span className="block text-[10px] font-semibold uppercase tracking-wide text-clay/80">
                          Customer
                        </span>
                        <span className="font-semibold text-ink">{agent.handoff.customer_name}</span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold uppercase tracking-wide text-clay/80">
                          Order
                        </span>
                        <span className="font-mono font-semibold text-ink">
                          {agent.handoff.order_id || "—"}
                        </span>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="block text-[10px] font-semibold uppercase tracking-wide text-clay/80">
                          Reason
                        </span>
                        <span className="font-medium text-ink">{agent.handoff.reason}</span>
                      </div>
                      <div className="sm:col-span-4">
                        <span className="block text-[10px] font-semibold uppercase tracking-wide text-clay/80">
                          Summary (so customer doesn&apos;t repeat themselves)
                        </span>
                        <span className="text-ink/90">{agent.handoff.summary}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Live Transcript View */}
                <div className="border-t border-stone-border">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-cream/60 px-4 py-2.5 sm:px-5">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      Live Transcript
                    </span>
                    <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-ink-muted">
                      {agent.toolCalls.length > 0 && (
                        <span className="inline-flex items-center gap-1 font-medium text-sage-dark">
                          <Wrench className="h-3 w-3" />
                          {agent.toolCalls.length}{" "}
                          {agent.toolCalls.length === 1 ? "action taken" : "actions taken"}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck className="h-3 w-3 text-sage" />
                        No login required
                      </span>
                    </div>
                  </div>

                  <div className="aria-scroll h-[280px] space-y-3 overflow-y-auto px-4 py-4 sm:h-80 sm:px-5">
                    {agent.transcript.length === 0 ? (
                      <div className="flex h-full flex-col items-center justify-center text-center">
                        <p className="max-w-sm text-xs font-medium text-ink-muted">
                          Click <strong>Start Call</strong> to speak, or tap a sample prompt below to test immediately without a microphone.
                        </p>
                        <div className="mt-3 flex flex-wrap justify-center gap-1.5 text-[11px]">
                          {[
                            "Where is ORD-101?",
                            "Mera order ORD-103 cancel karna hai",
                            "मेरा Rose Toner टूटा हुआ आया",
                          ].map((prompt) => (
                            <button
                              key={prompt}
                              type="button"
                              onClick={() => handleSamplePrompt(prompt)}
                              className="cursor-pointer rounded-full border border-stone-border bg-cream px-3 py-1.5 text-ink transition hover:border-sage hover:bg-sage-soft hover:text-sage-dark active:scale-[0.98]"
                            >
                              &ldquo;{prompt}&rdquo;
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      agent.transcript.map((entry: TranscriptEntry) => (
                        <div
                          key={entry.id}
                          className={`flex min-w-0 flex-col ${
                            entry.role === "customer" ? "items-end" : "items-start"
                          }`}
                        >
                          <div
                            className={`max-w-[92%] break-words rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed sm:max-w-[85%] sm:px-4 ${
                              entry.role === "aria"
                                ? "rounded-tl-sm border border-stone-border bg-cream/75 text-ink"
                                : "rounded-tr-sm bg-sage text-white"
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words">{entry.text}</p>
                            {entry.toolCalls && entry.toolCalls.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {entry.toolCalls.map((tc) => (
                                  <span
                                    key={tc.id}
                                    className="inline-flex max-w-full items-center gap-1 break-all rounded-md border border-sage/25 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-sage-dark"
                                  >
                                    <Wrench className="h-2.5 w-2.5 shrink-0" />
                                    {humanToolLabel(tc.tool, tc.result.code)}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                          <div
                            className={`mt-1 flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 px-1 text-[10px] text-ink-muted ${
                              entry.role === "customer" ? "justify-end" : "justify-start"
                            }`}
                          >
                            <span className="font-semibold">
                              {entry.role === "aria" ? "Aria" : "You"}
                            </span>
                            <span className="font-mono">{formatTime(entry.timestamp)}</span>
                            {entry.interrupted && (
                              <span className="rounded bg-clay-soft px-1.5 py-0.5 font-medium text-clay">
                                interrupted
                              </span>
                            )}
                            {entry.role === "aria" && entry.toneUsed && (
                              <span>
                                {entry.toneUsed} · {entry.speedUsed?.toFixed(2)}x
                              </span>
                            )}
                            {typeof entry.responseTimeMs === "number" && (
                              <span
                                className={`rounded border px-1.5 py-0.5 font-mono font-semibold ${latencyBadgeClass(
                                  entry.responseTimeMs
                                )}`}
                                title={`Listening: ${entry.sttMs ?? 0}ms · Reply: ${entry.llmMs ?? 0}ms · Voice: ${entry.ttsMs ?? 0}ms`}
                              >
                                {(entry.responseTimeMs / 1000).toFixed(2)}s
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                    <div ref={transcriptEndRef} />
                  </div>

                  {/* Always-available text fallback ("Type instead") so reviewers without a mic can test right away */}
                  <form
                    onSubmit={handleSendText}
                    className="flex items-center gap-2 border-t border-stone-border bg-cream/40 px-3 py-2.5 sm:px-4"
                  >
                    <input
                      type="text"
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      placeholder={
                        callActive
                          ? "Or type a message..."
                          : "Type instead (no mic needed) — e.g., Where is ORD-101?"
                      }
                      className="min-w-0 flex-1 rounded-lg border border-stone-border bg-white px-3 py-2 text-base text-ink placeholder:text-ink-muted/70 focus:border-sage focus:outline-none sm:py-1.5 sm:text-xs"
                    />
                    <button
                      type="submit"
                      disabled={!textInput.trim()}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-sage px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sage-dark disabled:opacity-40 sm:py-1.5"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send
                    </button>
                  </form>
                </div>
              </section>

              {/* Upfront Demo, AI & Privacy Disclosures */}
              <section className="grid gap-2.5 rounded-2xl border border-stone-border/90 bg-white/80 p-3.5 text-[11px] leading-relaxed text-ink-muted sm:grid-cols-3 sm:gap-3 sm:p-4">
                <div>
                  <div className="font-semibold text-ink">Demo data &amp; storage</div>
                  <p className="mt-0.5">
                    Aura Skincare and all 6 orders are simulated. Live audio is never stored; transcripts stay in this browser until you clear History or click Reset demo data.
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-ink">AI assistant &amp; human help</div>
                  <p className="mt-0.5">
                    Aria is an AI assistant, not a human. Ask for a person anytime — or report a damaged item or policy gap — to escalate cleanly to a specialist.
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-ink">Privacy reminder</div>
                  <p className="mt-0.5">
                    Aria only asks for your order ID and the last 4 phone digits to verify orders. Please never share OTPs, PINs, or payment details.
                  </p>
                </div>
              </section>

              {/* Automatic Post-Call Structured Record */}
              {agent.lastCompletedCall && !callActive && (
                <CallRecordView call={agent.lastCompletedCall} />
              )}

              {/* Test Helper Panel with live orders + policies + Reset */}
              <TestHelperPanel orders={agent.orders} onResetOrders={agent.resetDemoOrders} />
            </div>

            {/* Right Sticky Sidebar: Voice Control Panel */}
            <div className="min-w-0 lg:sticky lg:top-[84px] lg:self-start">
              <VoiceControlPanel
                settings={agent.settings}
                onChange={agent.updateSettings}
                onReset={agent.resetSettings}
                onPreviewVoice={agent.previewVoice}
                previewingVoiceId={agent.previewingVoiceId}
                callActive={callActive}
                ttsProvider={agent.health?.tts}
              />
            </div>
          </div>
        )}

        {activeTab === "history" && (
          <CallHistoryPanel
            calls={agent.callHistory}
            selectedCallId={selectedCallId}
            onSelectCall={setSelectedCallId}
            onLoadSamples={handleLoadSamples}
            onClearHistory={agent.clearCallHistory}
          />
        )}

        {activeTab === "dashboard" && (
          <ManagerDashboard
            calls={agent.callHistory}
            onOpenCall={handleOpenCallFromDashboard}
            onLoadSamples={handleLoadSamples}
          />
        )}
      </main>

      {/* Lightweight Footer */}
      <footer className="mt-8 border-t border-stone-border/80 bg-cream/60">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-center text-[11px] text-ink-muted sm:flex-row sm:px-6 sm:text-left">
          <div>
            Built by <span className="font-semibold text-ink">Sumit Varpe</span> · Aura Skincare AI Support Demo
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <span>Next.js · Groq Whisper &amp; LLM · Sarvam AI · Vercel</span>
            <a
              href="https://github.com/sumitvarpe21/aura-voice-agent"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-sage-dark underline decoration-sage/40 underline-offset-2 transition hover:text-sage"
            >
              GitHub Repo
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
