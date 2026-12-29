"use client";

import { useState } from "react";
import { History, Trash2, Database, Search, Headphones } from "lucide-react";
import type { StoredCall } from "@/lib/types";
import { CallRecordView } from "./CallRecordView";

interface CallHistoryPanelProps {
  calls: StoredCall[];
  selectedCallId: string | null;
  onSelectCall: (callId: string | null) => void;
  onLoadSamples: () => void;
  onClearHistory: () => void;
}

export function CallHistoryPanel({
  calls,
  selectedCallId,
  onSelectCall,
  onLoadSamples,
  onClearHistory,
}: CallHistoryPanelProps) {
  const [query, setQuery] = useState("");

  const filtered = calls.filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      c.record.call_id.toLowerCase().includes(q) ||
      (c.record.order_id ?? "").toLowerCase().includes(q) ||
      c.record.customer_intent.toLowerCase().includes(q) ||
      c.record.call_summary.toLowerCase().includes(q) ||
      c.record.language.toLowerCase().includes(q)
    );
  });

  const selectedCall = calls.find((c) => c.record.call_id === selectedCallId) ?? filtered[0] ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Call History</h2>
          <p className="text-xs text-ink-muted">
            Every completed call is saved locally and survives page refreshes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onLoadSamples}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-border bg-white px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-sand"
          >
            <Database className="h-3.5 w-3.5 text-sage" />
            Load 3 sample calls
          </button>
          {calls.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-border bg-white px-3 py-1.5 text-xs font-medium text-clay transition hover:bg-clay-soft"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>
      </div>

      {calls.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-border bg-white p-8 text-center sm:p-12">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sage-soft text-sage">
            <History className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-sm font-semibold text-ink">No calls recorded yet</h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-ink-muted">
            Place a live call with Aria to generate a transcript and structured record, or load 3 sample calls to preview the history & manager dashboard right away.
          </p>
          <button
            type="button"
            onClick={onLoadSamples}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-sage px-4 py-2 text-xs font-semibold text-white transition hover:bg-sage-dark"
          >
            <Database className="h-3.5 w-3.5" />
            Load 3 sample calls
          </button>
        </div>
      ) : (
        <div className="grid min-w-0 gap-5 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]">
          {/* Call List */}
          <div className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-stone-border bg-white shadow-[0_2px_10px_rgba(30,40,34,0.04)]">
            <div className="border-b border-stone-border p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search call ID, order, intent..."
                  className="w-full rounded-lg border border-stone-border bg-cream/60 py-2 pl-8 pr-3 text-base text-ink placeholder:text-ink-muted focus:border-sage focus:bg-white focus:outline-none sm:py-1.5 sm:text-xs"
                />
              </div>
            </div>

            <div className="aria-scroll max-h-[420px] divide-y divide-stone-border/70 overflow-y-auto lg:max-h-[600px]">
              {filtered.map((call) => {
                const active = selectedCall?.record.call_id === call.record.call_id;
                return (
                  <button
                    key={call.record.call_id}
                    type="button"
                    onClick={() => onSelectCall(call.record.call_id)}
                    className={`w-full px-4 py-3 text-left transition ${
                      active ? "bg-sage-soft/70" : "hover:bg-cream/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-ink">
                        {call.record.call_id}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          call.record.resolution_status === "RESOLVED"
                            ? "bg-sage-soft text-sage-dark"
                            : call.record.resolution_status === "ESCALATED"
                              ? "bg-clay-soft text-clay"
                              : "bg-sand text-ink-muted"
                        }`}
                      >
                        {call.record.resolution_status}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-ink">
                      <span>{call.record.customer_intent.replace(/_/g, " ")}</span>
                      {call.record.order_id && (
                        <span className="font-mono text-sage">· {call.record.order_id}</span>
                      )}
                      {call.record.handed_off_to_human && (
                        <Headphones className="h-3 w-3 text-clay" />
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-ink-muted">
                      {call.record.call_summary}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-ink-muted">
                      <span>{call.record.language}</span>
                      <span>{new Date(call.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Detail View */}
          <div className="min-w-0">{selectedCall && <CallRecordView call={selectedCall} />}</div>
        </div>
      )}
    </div>
  );
}
