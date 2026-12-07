"use client";

import React from "react";

const TONE_MAP: Record<string, string> = {
  // Positive / Terminal Success
  PAID: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  CAPTURED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  SETTLED: "bg-teal-500/10 text-teal-400 border-teal-500/25",
  PROCESSED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  ACTIVE: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  DELIVERED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  LIVE: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",

  // In-Progress / Pending
  CREATED: "bg-zinc-500/10 text-zinc-300 border-zinc-700/60",
  INITIATED: "bg-zinc-500/10 text-zinc-300 border-zinc-700/60",
  ATTEMPTED: "bg-amber-500/10 text-amber-400 border-amber-500/25",
  AUTHORIZING: "bg-amber-500/10 text-amber-400 border-amber-500/25",
  AUTHORIZED: "bg-indigo-500/10 text-indigo-400 border-indigo-500/25",
  CAPTURING: "bg-indigo-500/10 text-indigo-400 border-indigo-500/25",
  PENDING: "bg-amber-500/10 text-amber-400 border-amber-500/25",
  PROCESSING: "bg-indigo-500/10 text-indigo-400 border-indigo-500/25",
  TRANSFER_PENDING: "bg-amber-500/10 text-amber-400 border-amber-500/25",
  PENDING_KYC: "bg-amber-500/10 text-amber-400 border-amber-500/25",
  TEST: "bg-sky-500/10 text-sky-400 border-sky-500/25",

  // Refunded
  REFUNDED: "bg-violet-500/10 text-violet-400 border-violet-500/25",
  PARTIALLY_REFUNDED: "bg-purple-500/10 text-purple-400 border-purple-500/25",

  // Failures / Inactive
  FAILED: "bg-rose-500/10 text-rose-400 border-rose-500/25",
  CANCELLED: "bg-zinc-500/10 text-zinc-500 border-zinc-800",
  SUSPENDED: "bg-rose-500/10 text-rose-400 border-rose-500/25",
  AUTH_EXPIRED: "bg-rose-500/10 text-rose-400 border-rose-500/25",
  DEAD: "bg-rose-500/10 text-rose-400 border-rose-500/25",
  REVOKED: "bg-rose-500/10 text-rose-400 border-rose-500/25",
};

export function StatusBadge({ status }: { status: string }) {
  const key = status.toUpperCase();
  const cls = TONE_MAP[key] ?? "bg-zinc-500/10 text-zinc-300 border-zinc-700/60";
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-mono text-[11px] font-medium border tracking-tight ${cls}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
      {status}
    </span>
  );
}
