"use client";

import React from "react";
import type { PaymentMethod, PaymentResponse, PaymentStatus } from "@/lib/types";
import { formatMoney } from "@/lib/format";

const METHOD_COLORS: Record<PaymentMethod, string> = {
  CARD: "#818cf8",
  UPI: "#34d399",
  NET_BANKING: "#38bdf8",
  WALLET: "#fbbf24",
};

const STATUS_GROUP_COLORS: Record<string, string> = {
  CAPTURED: "#10b981",
  SETTLED: "#14b8a6",
  AUTHORIZING: "#f59e0b",
  AUTHORIZED: "#6366f1",
  FAILED: "#f43f5e",
  REFUNDED: "#a855f7",
  PARTIALLY_REFUNDED: "#c084fc",
};

export function TelemetryCharts({ payments }: { payments: PaymentResponse[] }) {
  const totalCount = payments.length;
  const capturedCount = payments.filter((p) =>
    ["CAPTURED", "SETTLED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(p.status)
  ).length;
  const successRate = totalCount > 0 ? Math.round((capturedCount / totalCount) * 100) : 0;

  // Group by method
  const methodTotals: Record<PaymentMethod, { count: number; units: number }> = {
    CARD: { count: 0, units: 0 },
    UPI: { count: 0, units: 0 },
    NET_BANKING: { count: 0, units: 0 },
    WALLET: { count: 0, units: 0 },
  };
  for (const p of payments) {
    if (methodTotals[p.method]) {
      methodTotals[p.method].count += 1;
      methodTotals[p.method].units += p.amount?.amountUnits ?? 0;
    }
  }
  const maxMethodUnits = Math.max(
    1,
    ...Object.values(methodTotals).map((m) => m.units)
  );

  // Group by status
  const statusCounts = new Map<PaymentStatus, number>();
  for (const p of payments) {
    statusCounts.set(p.status, (statusCounts.get(p.status) ?? 0) + 1);
  }
  const statusEntries = Array.from(statusCounts.entries()).sort((a, b) => b[1] - a[1]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Payment Method Volume Breakdown */}
      <div className="lg:col-span-2 rounded-xl border border-zinc-800/90 bg-[#111115] p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-400">
              Volume by Payment Rail
            </h3>
            <p className="text-sm font-medium text-zinc-100 mt-0.5">
              Distribution across Card, UPI, NetBanking & Wallet
            </p>
          </div>
          <div className="text-right">
            <span className="text-xs font-mono text-zinc-500">Success Rate</span>
            <div className="text-lg font-mono font-semibold text-emerald-400">
              {successRate}%
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {(Object.keys(methodTotals) as PaymentMethod[]).map((method) => {
            const item = methodTotals[method];
            const pct = Math.round((item.units / maxMethodUnits) * 100);
            return (
              <div key={method} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-zinc-300">{method}</span>
                  <span className="font-mono text-zinc-400">
                    {item.count} txns · {formatMoney(item.units, "INR")}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-zinc-900 overflow-hidden border border-zinc-800/80">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${item.units > 0 ? Math.max(pct, 4) : 0}%`,
                      backgroundColor: METHOD_COLORS[method],
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Status Distribution */}
      <div className="rounded-xl border border-zinc-800/90 bg-[#111115] p-5 flex flex-col justify-between">
        <div>
          <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-400">
            Status Telemetry
          </h3>
          <p className="text-sm font-medium text-zinc-100 mt-0.5">
            {totalCount} total payment{totalCount === 1 ? "" : "s"}
          </p>
        </div>

        {statusEntries.length === 0 ? (
          <div className="py-8 text-center text-xs font-mono text-zinc-500">
            No payment telemetry yet
          </div>
        ) : (
          <div className="space-y-2.5 my-4">
            {statusEntries.map(([status, count]) => {
              const pct = Math.round((count / totalCount) * 100);
              const color = STATUS_GROUP_COLORS[status] ?? "#71717a";
              return (
                <div key={status} className="flex items-center gap-3 text-xs">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: color }}
                  />
                  <span className="font-mono text-zinc-300 flex-1 truncate">{status}</span>
                  <span className="font-mono text-zinc-400">{count}</span>
                  <span className="font-mono text-zinc-500 w-9 text-right">{pct}%</span>
                </div>
              );
            })}
          </div>
        )}

        {/* Stacked SVG bar */}
        <div className="h-2.5 w-full rounded-full bg-zinc-900 overflow-hidden flex border border-zinc-800">
          {statusEntries.map(([status, count]) => (
            <div
              key={status}
              title={`${status}: ${count}`}
              style={{
                width: `${(count / Math.max(1, totalCount)) * 100}%`,
                backgroundColor: STATUS_GROUP_COLORS[status] ?? "#71717a",
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
