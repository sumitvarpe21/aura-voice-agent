"use client";

import { useEffect, useRef, useState } from "react";
import {
  Phone,
  PhoneOff,
  Mic,
  Sparkles,
  Volume2,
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
    sub: "Go ahead — Aria listens hands-free and handles interruptions",
    dot: "bg-sage animate-pulse",
    bg: "bg-sage-soft",
    text: "text-sage-dark",
  },
  thinking: {
    label: "Thinking",
    sub: "Checking policy rules and tools...",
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
    if (!val || !callActive) return;
    setTextInput("");
    await agent.sendTextTurn(val);
  };

  const handleLoadSamples = () => {
    agent.loadSampleCalls(getDemoSeedCalls());
  };

  return (
    <div className="min-h-screen bg-cream">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-20 border-b border-stone-border bg-cream/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sage text-white shadow-sm">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <span className="font-serif text-lg font-semibold tracking-tight text-ink">
                  Aura Skincare
                </span>
                <span className="rounded-full bg-sage-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sage">
                  Aria Voice Agent
                </span>
              </div>
              <p className="text-[11px] text-ink-muted">
                Real-time customer support · English, Hindi &amp; Hinglish
              </p>
            </div>
          </div>

          {/* Primary Navigation */}
          <nav className="flex items-center gap-1 rounded-xl border border-stone-border bg-white p-1">
            <button
              type="button"
              onClick={() => setActiveTab("call")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === "call"
                  ? "bg-sage text-white shadow-sm"
                  : "text-ink-muted hover:bg-sand hover:text-ink"
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              Live Call
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === "history"
                  ? "bg-sage text-white shadow-sm"
                  : "text-ink-muted hover:bg-sand hover:text-ink"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              History
              {agent.callHistory.length > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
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
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === "dashboard"
                  ? "bg-sage text-white shadow-sm"
                  : "text-ink-muted hover:bg-sand hover:text-ink"
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Manager Dashboard
            </button>
          </nav>

          {/* Subtle Provider Status Pills */}
          {agent.health && (
            <div className="hidden items-center gap-1.5 text-[10px] font-medium xl:flex">
              <span className="rounded-md border border-stone-border bg-white px-2 py-1 text-ink-muted">
                STT: <strong className="text-ink">{agent.health.stt}</strong>
              </span>
              <span className="rounded-md border border-stone-border bg-white px-2 py-1 text-ink-muted">
                LLM:{" "}
                <strong
                  className={
                    agent.health.llm === "unconfigured" ? "text-clay" : "text-sage-dark"
                  }
                >
                  {agent.health.llm}
                </strong>
              </span>
              <span className="rounded-md border border-stone-border bg-white px-2 py-1 text-ink-muted">
                TTS: <strong className="text-ink">{agent.health.tts}</strong>
              </span>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Global Error / Warning Banners */}
        {agent.error && (
          <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-clay/30 bg-clay-soft px-4 py-3 text-xs text-ink">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-clay" />
              <div>
                <div className="font-semibold text-clay">Call / Provider Error</div>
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
          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
            {/* Left Main Column: Call Stage + Live Transcript + Post-Call Record + Test Helper */}
            <div className="space-y-5">
              {/* Call Stage Card */}
              <section className="overflow-hidden rounded-2xl border border-stone-border bg-white shadow-[0_1px_2px_rgba(30,40,34,0.04)]">
                {/* Status Strip & Controls */}
                <div className="flex flex-col items-center justify-between gap-6 bg-gradient-to-b from-cream/80 to-white px-6 py-7 sm:flex-row">
                  <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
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
                        {callActive ? "Speaking with Aria" : "Talk to Aria — Aura Skincare"}
                      </h1>
                      <p className="mt-0.5 text-xs text-ink-muted">{meta.sub}</p>
                      {agent.silenceWarningActive && callActive && (
                        <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                          <Clock className="h-3 w-3" />
                          Silence check-in sent — call will end politely if no reply
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Start / End Call Button */}
                  <div className="shrink-0">
                    {!callActive ? (
                      <button
                        type="button"
                        onClick={agent.startCall}
                        className="inline-flex items-center gap-2 rounded-xl bg-sage px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-sage-dark active:scale-[0.98]"
                      >
                        <Phone className="h-4 w-4" />
                        Start Call
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => agent.endCall(false)}
                        className="inline-flex items-center gap-2 rounded-xl bg-clay px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-clay/90 active:scale-[0.98]"
                      >
                        <PhoneOff className="h-4 w-4" />
                        End Call
                      </button>
                    )}
                  </div>
                </div>

                {/* Live Human Handoff Banner */}
                {agent.handoff && (
                  <div className="border-t border-clay/30 bg-clay-soft px-5 py-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-clay">
                      <Headphones className="h-4 w-4" />
                      Connecting to Human Specialist (Simulated Handoff)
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
                  <div className="flex items-center justify-between bg-cream/60 px-5 py-2.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      Live Transcript
                    </span>
                    <div className="flex items-center gap-3 text-[11px] text-ink-muted">
                      {agent.toolCalls.length > 0 && (
                        <span className="inline-flex items-center gap-1 font-medium text-sage-dark">
                          <Wrench className="h-3 w-3" />
                          {agent.toolCalls.length} tool{" "}
                          {agent.toolCalls.length === 1 ? "call" : "calls"}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck className="h-3 w-3 text-sage" />
                        No login required
                      </span>
                    </div>
                  </div>

                  <div className="h-72 space-y-3 overflow-y-auto px-5 py-4">
                    {agent.transcript.length === 0 ? (
                      <div className="flex h-full flex-col items-center justify-center text-center">
                        <p className="text-xs font-medium text-ink-muted">
                          Your live conversation will appear here with per-reply response times.
                        </p>
                        <div className="mt-3 flex flex-wrap justify-center gap-1.5 text-[11px] text-ink-muted">
                          <span className="rounded-full border border-stone-border bg-cream px-2.5 py-1">
                            &ldquo;Where is ORD-101?&rdquo;
                          </span>
                          <span className="rounded-full border border-stone-border bg-cream px-2.5 py-1">
                            &ldquo;Mera order ORD-103 cancel karna hai&rdquo;
                          </span>
                          <span className="rounded-full border border-stone-border bg-cream px-2.5 py-1">
                            &ldquo;मेरा Rose Toner टूटा हुआ आया&rdquo;
                          </span>
                        </div>
                      </div>
                    ) : (
                      agent.transcript.map((entry: TranscriptEntry) => (
                        <div
                          key={entry.id}
                          className={`flex flex-col ${
                            entry.role === "customer" ? "items-end" : "items-start"
                          }`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                              entry.role === "aria"
                                ? "rounded-tl-sm border border-stone-border bg-cream/70 text-ink"
                                : "rounded-tr-sm bg-sage text-white"
                            }`}
                          >
                            <p>{entry.text}</p>
                            {entry.toolCalls && entry.toolCalls.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {entry.toolCalls.map((tc) => (
                                  <span
                                    key={tc.id}
                                    className="inline-flex items-center gap-1 rounded-md border border-sage/25 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-sage-dark"
                                  >
                                    <Wrench className="h-2.5 w-2.5" />
                                    {tc.tool}: {String(tc.result.code ?? (tc.result.ok ? "ok" : "err"))}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="mt-1 flex items-center gap-2 px-1 text-[10px] text-ink-muted">
                            <span className="font-semibold">
                              {entry.role === "aria" ? "Aria" : "You"}
                            </span>
                            <span className="font-mono">{formatTime(entry.timestamp)}</span>
                            {entry.interrupted && (
                              <span className="rounded bg-clay-soft px-1.5 py-0.2 font-medium text-clay">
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
                                className={`rounded border px-1.5 py-0.2 font-mono font-semibold ${latencyBadgeClass(
                                  entry.responseTimeMs
                                )}`}
                                title={`STT: ${entry.sttMs ?? 0}ms · LLM: ${entry.llmMs ?? 0}ms · TTS: ${entry.ttsMs ?? 0}ms`}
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

                  {/* Subtle optional typed turn input while on an active call */}
                  {callActive && (
                    <form
                      onSubmit={handleSendText}
                      className="flex items-center gap-2 border-t border-stone-border bg-cream/40 px-4 py-2.5"
                    >
                      <input
                        type="text"
                        value={textInput}
                        onChange={(e) => setTextInput(e.target.value)}
                        placeholder="Optional: type a turn to test silently (still uses live voice settings & tools)..."
                        className="flex-1 rounded-lg border border-stone-border bg-white px-3 py-1.5 text-xs text-ink placeholder:text-ink-muted/70 focus:border-sage focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!textInput.trim()}
                        className="inline-flex items-center gap-1 rounded-lg bg-sage px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sage-dark disabled:opacity-40"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Send
                      </button>
                    </form>
                  )}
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
            <div className="lg:sticky lg:top-[76px] lg:self-start">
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
    </div>
  );
}
