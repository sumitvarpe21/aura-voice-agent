"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  Headphones,
  Wrench,
  Clock,
  ShieldCheck,
  X,
  Code2,
} from "lucide-react";
import type { StoredCall } from "@/lib/types";

interface CallRecordViewProps {
  call: StoredCall;
  onClose?: () => void;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function CallRecordView({ call, onClose }: CallRecordViewProps) {
  const [copied, setCopied] = useState(false);
  const [showJson, setShowJson] = useState(true);

  const jsonString = JSON.stringify(call.record, null, 2);

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonString);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-stone-border bg-white shadow-[0_2px_10px_rgba(30,40,34,0.045)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-border px-4 py-3.5 sm:px-5 sm:py-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-mono text-sm font-bold text-ink">{call.record.call_id}</h3>
            <span className="rounded-full bg-sage-soft px-2.5 py-0.5 text-[11px] font-semibold text-sage-dark">
              {call.record.resolution_status}
            </span>
            <span className="rounded-full bg-sand px-2.5 py-0.5 text-[11px] font-medium text-ink-muted">
              {call.record.customer_intent.replace(/_/g, " ")}
            </span>
            <span className="rounded-full border border-stone-border px-2 py-0.5 text-[11px] font-medium text-ink-muted">
              {call.record.language}
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            {new Date(call.startedAt).toLocaleString()} · {call.durationSec}s duration
            {call.avgResponseTimeMs !== null
              ? ` · Avg reply ${(call.avgResponseTimeMs / 1000).toFixed(2)}s`
              : ""}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowJson((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-border px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:bg-sand hover:text-ink"
          >
            <Code2 className="h-3.5 w-3.5" />
            {showJson ? "Hide JSON" : "Show JSON"}
          </button>
          <button
            type="button"
            onClick={copyJson}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-border px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:bg-sand hover:text-ink"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-sage" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy JSON"}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-ink-muted hover:bg-sand hover:text-ink"
              aria-label="Close call record"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-5 p-4 sm:p-5">
        {/* Human Handoff Banner if triggered */}
        {call.handoff && (
          <div className="rounded-xl border border-clay/30 bg-clay-soft p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-clay">
              <Headphones className="h-4 w-4" />
              <span>Support Handoff Summary</span>
              <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-medium text-clay">
                Demo preview
              </span>
            </div>
            <dl className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-clay/80">
                  Customer
                </dt>
                <dd className="font-medium text-ink">{call.handoff.customer_name}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-clay/80">
                  Order ID
                </dt>
                <dd className="font-mono font-semibold text-ink">
                  {call.handoff.order_id || "Not provided"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-clay/80">
                  Reason
                </dt>
                <dd className="font-medium text-ink">{call.handoff.reason}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-clay/80">
                  Summary (no repeat needed)
                </dt>
                <dd className="text-ink-muted">{call.handoff.summary}</dd>
              </div>
            </dl>
          </div>
        )}

        {/* Quick Metadata Pills */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-stone-border bg-cream/60 p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
              Verified
            </div>
            <div className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-ink">
              <ShieldCheck className={`h-3.5 w-3.5 ${call.record.customer_verified ? "text-sage" : "text-ink-muted"}`} />
              {call.record.customer_verified ? "Yes" : "No"}
            </div>
          </div>
          <div className="rounded-xl border border-stone-border bg-cream/60 p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
              Order ID
            </div>
            <div className="mt-1 font-mono text-xs font-semibold text-ink">
              {call.record.order_id || "—"}
            </div>
          </div>
          <div className="rounded-xl border border-stone-border bg-cream/60 p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
              Sentiment
            </div>
            <div className="mt-1 text-xs font-semibold text-ink">
              {call.record.customer_sentiment}
            </div>
          </div>
          <div className="rounded-xl border border-stone-border bg-cream/60 p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
              Voice Settings
            </div>
            <div className="mt-1 text-xs font-semibold text-ink">
              {call.record.voice_settings.speed}x · {call.record.voice_settings.tone}
            </div>
          </div>
        </div>

        {/* Summary & Structured JSON */}
        {showJson && (
          <div className="min-w-0 rounded-xl border border-stone-border bg-[#1e2621] p-3.5 text-[#e9efe9] sm:p-4">
            <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[#9db0a4]">
              Structured Call Record JSON
            </div>
            <pre className="aria-scroll max-w-full overflow-x-auto font-mono text-[11px] leading-relaxed">{jsonString}</pre>
          </div>
        )}

        {/* Tools Used */}
        <div>
          <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Wrench className="h-3.5 w-3.5 text-sage" />
            Actions &amp; Tools Used ({call.toolCalls.length})
          </h4>
          {call.toolCalls.length === 0 ? (
            <p className="rounded-xl border border-dashed border-stone-border px-3 py-2.5 text-xs text-ink-muted">
              No order actions were needed on this call.
            </p>
          ) : (
            <div className="space-y-2">
              {call.toolCalls.map((tc) => (
                <div
                  key={tc.id}
                  className="rounded-xl border border-stone-border bg-cream/60 px-3 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-sage-dark">{tc.tool}()</span>
                    <span className="font-mono text-[10px] text-ink-muted">
                      {formatTime(tc.timestamp)}
                    </span>
                  </div>
                  <div className="mt-1.5 grid gap-1 font-mono text-[11px] text-ink-muted sm:grid-cols-2">
                    <div className="break-all">args: {JSON.stringify(tc.args)}</div>
                    <div className="break-words text-ink">
                      result: {String(tc.result.code ?? tc.result.ok ?? "ok")}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Full Timestamped Transcript */}
        <div>
          <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Clock className="h-3.5 w-3.5 text-sage" />
            Transcript ({call.transcript.length} messages)
          </h4>
          <div className="aria-scroll max-h-80 space-y-2 overflow-y-auto rounded-xl border border-stone-border bg-cream/40 p-3">
            {call.transcript.length === 0 ? (
              <p className="text-xs text-ink-muted">No transcript lines captured.</p>
            ) : (
              call.transcript.map((entry) => (
                <div
                  key={entry.id}
                  className={`rounded-xl px-3 py-2 text-xs ${
                    entry.role === "aria"
                      ? "mr-2 border border-stone-border/80 bg-white sm:mr-6"
                      : "ml-2 bg-sage-soft text-ink sm:ml-6"
                  }`}
                >
                  <div className="mb-0.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10px] font-medium text-ink-muted">
                    <span className={entry.role === "aria" ? "font-semibold text-sage-dark" : "font-semibold text-ink"}>
                      {entry.role === "aria" ? "Aria" : "Customer"}
                      {entry.interrupted ? " · interrupted" : ""}
                    </span>
                    <span className="font-mono">
                      {formatTime(entry.timestamp)}
                      {entry.responseTimeMs ? ` · ${(entry.responseTimeMs / 1000).toFixed(2)}s` : ""}
                    </span>
                  </div>
                  <p className="break-words leading-relaxed text-ink">{entry.text}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
