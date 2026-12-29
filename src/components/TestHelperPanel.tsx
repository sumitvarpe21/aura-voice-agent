"use client";

import { useState } from "react";
import { RotateCcw, BookOpen, Package, ChevronDown, ChevronUp } from "lucide-react";
import { AURA_POLICIES } from "@/lib/mock-data";
import type { Order } from "@/lib/types";

interface TestHelperPanelProps {
  orders: Order[];
  onResetOrders: () => void;
}

const STATUS_BADGE: Record<Order["status"], string> = {
  Processing: "bg-amber-100 text-amber-800 border-amber-200",
  Shipped: "bg-sky-100 text-sky-800 border-sky-200",
  "Out for Delivery": "bg-sage-soft text-sage-dark border-sage/20",
  Delivered: "bg-stone-100 text-stone-700 border-stone-200",
  Cancelled: "bg-clay-soft text-clay border-clay/30",
};

export function TestHelperPanel({ orders, onResetOrders }: TestHelperPanelProps) {
  const [tab, setTab] = useState<"orders" | "policies">("orders");
  const [expanded, setExpanded] = useState(true);

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-stone-border bg-white shadow-[0_2px_10px_rgba(30,40,34,0.045)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-border px-3.5 py-3 sm:px-4">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setTab("orders")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              tab === "orders"
                ? "bg-sage-soft text-sage-dark"
                : "text-ink-muted hover:bg-sand hover:text-ink"
            }`}
          >
            <Package className="h-3.5 w-3.5" />
            Test Orders ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("policies")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              tab === "policies"
                ? "bg-sage-soft text-sage-dark"
                : "text-ink-muted hover:bg-sand hover:text-ink"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Policies
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {tab === "orders" && (
            <button
              type="button"
              onClick={onResetOrders}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-border px-2.5 py-1 text-[11px] font-medium text-ink-muted transition hover:bg-sand hover:text-ink"
            >
              <RotateCcw className="h-3 w-3" />
              Reset demo data
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="rounded-lg p-1 text-ink-muted hover:bg-sand hover:text-ink"
            aria-label={expanded ? "Collapse helper" : "Expand helper"}
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {expanded && tab === "orders" && (
        <div>
          {/* Mobile card layout — zero horizontal scroll or cropping */}
          <div className="divide-y divide-stone-border/60 md:hidden">
            {orders.map((order) => (
              <div
                key={order.order_id}
                className={`space-y-1.5 p-3.5 text-xs ${
                  order.status === "Cancelled" ? "bg-clay-soft/40" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-ink">{order.order_id}</span>
                    <span className="rounded bg-sage-soft px-1.5 py-0.5 font-mono text-[11px] font-semibold text-sage-dark">
                      {order.phone_last4}
                    </span>
                  </div>
                  <span
                    className={`inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                      STATUS_BADGE[order.status]
                    }`}
                  >
                    {order.status}
                  </span>
                </div>
                <div className="font-medium text-ink">
                  {order.customer_name} · {order.item}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-ink-muted">
                  <span>
                    ₹{order.value_inr.toLocaleString("en-IN")} · {order.payment_method}
                  </span>
                  <span>{order.notes}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop table layout */}
          <div className="aria-scroll hidden overflow-x-auto md:block">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-stone-border/70 bg-cream/60 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                  <th className="px-4 py-2.5">Order</th>
                  <th className="px-3 py-2.5">Customer</th>
                  <th className="px-3 py-2.5">Last 4</th>
                  <th className="px-3 py-2.5">Item &amp; Value</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-border/60">
                {orders.map((order) => (
                  <tr
                    key={order.order_id}
                    className={
                      order.status === "Cancelled"
                        ? "bg-clay-soft/40 transition-colors"
                        : "hover:bg-cream/50"
                    }
                  >
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-ink">
                      {order.order_id}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium text-ink">
                      {order.customer_name}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold text-sage">
                      {order.phone_last4}
                    </td>
                    <td className="px-3 py-2.5 text-ink">
                      <div>{order.item}</div>
                      <div className="text-[11px] text-ink-muted">
                        ₹{order.value_inr.toLocaleString("en-IN")} · {order.payment_method}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          STATUS_BADGE[order.status]
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="max-w-[200px] px-4 py-2.5 text-[11px] text-ink-muted">
                      {order.notes}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-stone-border/60 bg-cream/40 px-3.5 py-3 text-[11px] text-ink-muted sm:px-4">
            <div className="mb-1.5 font-semibold text-ink">Quick test ideas (all 6 orders)</div>
            <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <span className="font-mono font-semibold text-ink">ORD-101</span> (4321): Out for delivery &amp; wrong-phone check
              </div>
              <div>
                <span className="font-mono font-semibold text-ink">ORD-102</span> (8890): Delivered 14 days ago (past 7-day return cutoff)
              </div>
              <div>
                <span className="font-mono font-semibold text-ink">ORD-103</span> (1177): Processing (can cancel after confirmation)
              </div>
              <div>
                <span className="font-mono font-semibold text-ink">ORD-104</span> (5602): Delivered 3 days ago (unopened return allowed)
              </div>
              <div>
                <span className="font-mono font-semibold text-ink">ORD-105</span> (7345): Shipped (cannot cancel — refuse at door)
              </div>
              <div>
                <span className="font-mono font-semibold text-ink">ORD-106</span> (2468): Damaged glass bottle (48h photo + handoff)
              </div>
            </div>
          </div>
        </div>
      )}

      {expanded && tab === "policies" && (
        <div className="grid gap-2.5 p-4 sm:grid-cols-2">
          {AURA_POLICIES.map((p) => (
            <div key={p.id} className="rounded-xl border border-stone-border/80 bg-cream/50 p-3">
              <div className="text-xs font-semibold text-ink">{p.title}</div>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{p.rule}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
