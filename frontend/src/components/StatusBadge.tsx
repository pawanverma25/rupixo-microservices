"use client";

import React from "react";

const DARK_TONE_MAP: Record<string, string> = {
  // Positive / Terminal Success
  PAID: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  CAPTURED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  SETTLED: "bg-teal-500/10 text-teal-400 border-teal-500/25",
  PROCESSED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  PUBLISHED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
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

const LIGHT_TONE_MAP: Record<string, string> = {
  PAID: "bg-emerald-50 text-emerald-700 border-emerald-200",
  CAPTURED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  SETTLED: "bg-teal-50 text-teal-700 border-teal-200",
  PROCESSED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PUBLISHED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  DELIVERED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  LIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",

  CREATED: "bg-slate-100 text-slate-700 border-slate-200",
  INITIATED: "bg-slate-100 text-slate-700 border-slate-200",
  ATTEMPTED: "bg-amber-50 text-amber-700 border-amber-200",
  AUTHORIZING: "bg-amber-50 text-amber-700 border-amber-200",
  AUTHORIZED: "bg-indigo-50 text-indigo-700 border-indigo-200",
  CAPTURING: "bg-indigo-50 text-indigo-700 border-indigo-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  PROCESSING: "bg-indigo-50 text-indigo-700 border-indigo-200",
  TRANSFER_PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  PENDING_KYC: "bg-amber-50 text-amber-700 border-amber-200",
  TEST: "bg-sky-50 text-sky-700 border-sky-200",

  REFUNDED: "bg-violet-50 text-violet-700 border-violet-200",
  PARTIALLY_REFUNDED: "bg-purple-50 text-purple-700 border-purple-200",

  FAILED: "bg-rose-50 text-rose-700 border-rose-200",
  CANCELLED: "bg-slate-100 text-slate-500 border-slate-200",
  SUSPENDED: "bg-rose-50 text-rose-700 border-rose-200",
  AUTH_EXPIRED: "bg-rose-50 text-rose-700 border-rose-200",
  DEAD: "bg-rose-50 text-rose-700 border-rose-200",
  REVOKED: "bg-rose-50 text-rose-700 border-rose-200",
};

export function StatusBadge({
  status,
  variant = "dark",
}: {
  status: string;
  variant?: "dark" | "light";
}) {
  const key = status.toUpperCase();
  const map = variant === "light" ? LIGHT_TONE_MAP : DARK_TONE_MAP;
  const fallback =
    variant === "light"
      ? "bg-slate-100 text-slate-700 border-slate-200"
      : "bg-zinc-500/10 text-zinc-300 border-zinc-700/60";
  const cls = map[key] ?? fallback;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-mono text-[11px] font-medium border tracking-tight ${cls}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
      {status}
    </span>
  );
}
