"use client";

import {
  PhoneCall,
  CheckCircle2,
  AlertTriangle,
  Gauge,
  ArrowUpRight,
  Database,
  BarChart3,
} from "lucide-react";
import { computeDashboardMetrics } from "@/lib/call-analytics";
import type { StoredCall } from "@/lib/types";

interface ManagerDashboardProps {
  calls: StoredCall[];
  onOpenCall: (callId: string) => void;
  onLoadSamples: () => void;
}

export function ManagerDashboard({
  calls,
  onOpenCall,
  onLoadSamples,
}: ManagerDashboardProps) {
  const metrics = computeDashboardMetrics(calls);

  if (calls.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-stone-border bg-white p-8 text-center sm:p-12">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sage-soft text-sage">
          <BarChart3 className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-ink">Manager Dashboard (Option A)</h2>
        <p className="mx-auto mt-1.5 max-w-md text-xs text-ink-muted">
          Once Aria handles calls, this view tracks calls handled, resolution share, response latency, top call reasons, and customers needing human follow-up.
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
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Manager Dashboard</h2>
          <p className="text-xs text-ink-muted">
            Operational overview across {metrics.totalCalls} recorded Aura Skincare support{" "}
            {metrics.totalCalls === 1 ? "call" : "calls"}.
          </p>
        </div>
        <span className="rounded-full bg-sage-soft px-3 py-1 text-[11px] font-semibold text-sage-dark">
          Section 4 · Option A
        </span>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="min-w-0 rounded-2xl border border-stone-border bg-white p-4 shadow-[0_2px_10px_rgba(30,40,34,0.035)] sm:p-5">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Calls Handled</span>
            <PhoneCall className="h-4 w-4 text-sage" />
          </div>
          <div className="mt-2 font-serif text-3xl font-semibold text-ink">
            {metrics.totalCalls}
          </div>
          <div className="mt-1 text-[11px] text-ink-muted">All stored sessions</div>
        </div>

        <div className="min-w-0 rounded-2xl border border-stone-border bg-white p-4 shadow-[0_2px_10px_rgba(30,40,34,0.035)] sm:p-5">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Share Resolved</span>
            <CheckCircle2 className="h-4 w-4 text-sage" />
          </div>
          <div className="mt-2 font-serif text-3xl font-semibold text-ink">
            {metrics.resolvedSharePct}%
          </div>
          <div className="mt-1 text-[11px] text-ink-muted">
            {metrics.resolvedCount} of {metrics.totalCalls} resolved without escalation
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-stone-border bg-white p-4 shadow-[0_2px_10px_rgba(30,40,34,0.035)] sm:p-5">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Needs Follow-Up</span>
            <AlertTriangle className="h-4 w-4 text-clay" />
          </div>
          <div className="mt-2 font-serif text-3xl font-semibold text-ink">
            {metrics.followUpCalls.length}
          </div>
          <div className="mt-1 text-[11px] text-ink-muted">
            {metrics.escalatedCount} human handoff{metrics.escalatedCount === 1 ? "" : "s"}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-stone-border bg-white p-4 shadow-[0_2px_10px_rgba(30,40,34,0.035)] sm:p-5">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Avg Reply Latency</span>
            <Gauge className="h-4 w-4 text-sage" />
          </div>
          <div className="mt-2 font-serif text-3xl font-semibold text-ink">
            {metrics.avgResponseMs !== null ? `${(metrics.avgResponseMs / 1000).toFixed(2)}s` : "—"}
          </div>
          <div className="mt-1 text-[11px] text-ink-muted">
            {metrics.under2sPct !== null ? `${metrics.under2sPct}% of replies under 2.0s` : "No timed replies yet"}
          </div>
        </div>
      </div>

      {/* Main Analytics Grid */}
      <div className="grid min-w-0 gap-4 sm:gap-5 lg:grid-cols-2">
        {/* Top Call Reasons */}
        <div className="min-w-0 rounded-2xl border border-stone-border bg-white p-4 shadow-[0_2px_10px_rgba(30,40,34,0.035)] sm:p-5">
          <h3 className="text-sm font-semibold text-ink">Top Call Reasons</h3>
          <p className="mt-0.5 text-xs text-ink-muted">Distribution of detected customer intents</p>
          <div className="mt-4 space-y-3">
            {metrics.topIntents.map((item) => (
              <div key={item.intent}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-ink">
                    {item.intent.replace(/_/g, " ")}
                  </span>
                  <span className="font-mono text-ink-muted">
                    {item.count} ({item.pct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-sand">
                  <div
                    className="h-full rounded-full bg-sage transition-all duration-300"
                    style={{ width: `${Math.max(8, item.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Language & Sentiment Breakdown */}
        <div className="grid gap-5">
          <div className="rounded-2xl border border-stone-border bg-white p-5">
            <h3 className="text-sm font-semibold text-ink">Language Mix</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {metrics.languages.map((l) => (
                <div
                  key={l.language}
                  className="flex items-center gap-2 rounded-xl border border-stone-border bg-cream/60 px-3 py-2"
                >
                  <span className="text-xs font-medium text-ink">{l.language}</span>
                  <span className="rounded-md bg-sage-soft px-1.5 py-0.5 font-mono text-xs font-semibold text-sage-dark">
                    {l.count}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-stone-border bg-white p-5">
            <h3 className="text-sm font-semibold text-ink">Customer Sentiment</h3>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {(["POSITIVE", "NEUTRAL", "NEGATIVE"] as const).map((sent) => {
                const count = metrics.sentiments.find((s) => s.sentiment === sent)?.count ?? 0;
                const styles =
                  sent === "POSITIVE"
                    ? "bg-sage-soft text-sage-dark border-sage/20"
                    : sent === "NEGATIVE"
                      ? "bg-clay-soft text-clay border-clay/20"
                      : "bg-cream text-ink border-stone-border";
                return (
                  <div key={sent} className={`rounded-xl border px-3 py-2.5 text-center ${styles}`}>
                    <div className="text-lg font-bold">{count}</div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide">{sent}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Actionable Follow-up Queue */}
      <div className="min-w-0 rounded-2xl border border-stone-border bg-white p-4 shadow-[0_2px_10px_rgba(30,40,34,0.035)] sm:p-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-ink">Calls Needing Follow-Up</h3>
            <p className="text-xs text-ink-muted">
              Escalations, unresolved calls, or negative sentiment calls for the support team.
            </p>
          </div>
        </div>

        {metrics.followUpCalls.length === 0 ? (
          <div className="mt-4 rounded-xl bg-sage-soft/50 px-4 py-3 text-xs text-sage-dark">
            All recorded calls were resolved smoothly — no open follow-ups right now.
          </div>
        ) : (
          <div className="mt-4 divide-y divide-stone-border/70">
            {metrics.followUpCalls.map((call) => (
              <div
                key={call.record.call_id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-ink">
                      {call.record.call_id}
                    </span>
                    <span className="rounded-full bg-clay-soft px-2 py-0.5 text-[10px] font-semibold text-clay">
                      {call.record.handed_off_to_human ? "HANDOFF" : call.record.resolution_status}
                    </span>
                    {call.record.order_id && (
                      <span className="font-mono text-[11px] font-semibold text-sage">
                        {call.record.order_id}
                      </span>
                    )}
                    <span className="text-[11px] text-ink-muted">{call.record.language}</span>
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">{call.record.call_summary}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenCall(call.record.call_id)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-stone-border px-3 py-1.5 text-xs font-medium text-ink transition hover:border-sage hover:text-sage"
                >
                  Open call
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
