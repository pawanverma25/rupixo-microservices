"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Banknote, Loader2, Play, RefreshCw } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { rupixoApi, RupixoApiError } from "@/lib/gateway-client";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { SettlementResponse } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { SlideOverDrawer } from "@/components/SlideOverDrawer";
import { JsonViewer } from "@/components/JsonViewer";
import { ConfirmDialog } from "@/components/ConfirmDialog";

export default function SettlementsPage() {
  const { gatewayOptions } = useAuth();
  const [settlements, setSettlements] = useState<SettlementResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState(false);
  const [confirmTriggerOpen, setConfirmTriggerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<SettlementResponse | null>(null);

  const fetchSettlements = useCallback(async () => {
    try {
      const res = await rupixoApi.listSettlements(gatewayOptions());
      setSettlements(res.data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to load settlements."
      );
    } finally {
      setLoading(false);
    }
  }, [gatewayOptions]);

  const loadSettlements = useCallback(async () => {
    setLoading(true);
    setError(null);
    await fetchSettlements();
  }, [fetchSettlements]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await rupixoApi.listSettlements(gatewayOptions());
        if (!active) return;
        setSettlements(res.data);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof RupixoApiError
            ? `${err.errorCode}: ${err.errorDescription}`
            : "Failed to load settlements."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openDetail = async (id: string) => {
    try {
      const res = await rupixoApi.getSettlement(id, gatewayOptions());
      setSelected(res.data);
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to load settlement details."
      );
    }
  };

  const handleTriggerSandbox = async () => {
    setTriggering(true);
    setError(null);
    try {
      const res = await rupixoApi.triggerSandboxSettlement(gatewayOptions());
      setSettlements(res.data.settlements);
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Sandbox settlement trigger failed."
      );
    } finally {
      setTriggering(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Settlements
          </h1>
          <p className="text-xs font-mono text-zinc-400 mt-0.5">
            Track T+1 bank payouts, fee/GST deductions, and trigger on-demand sandbox settlements
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadSettlements()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-mono text-zinc-200 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Sync
          </button>
          <button
            type="button"
            onClick={() => setConfirmTriggerOpen(true)}
            disabled={triggering}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-medium text-white transition"
          >
            {triggering ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            Trigger Sandbox Settlement
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmTriggerOpen}
        tone="warning"
        title="Trigger Sandbox Settlement Batch?"
        description="This immediately batches all eligible captured payments into a settlement payout run and deducts platform fee + GST."
        confirmLabel="Trigger Settlement"
        loading={triggering}
        onCancel={() => setConfirmTriggerOpen(false)}
        onConfirm={async () => {
          try {
            await handleTriggerSandbox();
          } finally {
            setConfirmTriggerOpen(false);
          }
        }}
      />

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-mono text-rose-300">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-zinc-800/90 bg-[#111115] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-800/80 text-[11px] font-mono uppercase tracking-wider text-zinc-500 bg-zinc-950/60">
                <th className="px-4 py-3">Settlement ID</th>
                <th className="px-4 py-3">Gross</th>
                <th className="px-4 py-3">Fee + GST</th>
                <th className="px-4 py-3">Net Payout</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Bank Ref</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center font-mono text-zinc-500">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                    Loading settlements...
                  </td>
                </tr>
              ) : settlements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center font-mono text-zinc-500">
                    <Banknote className="w-4 h-4 inline mr-2 text-zinc-600" />
                    No settlements yet. Capture payments and click &quot;Trigger Sandbox Settlement&quot;.
                  </td>
                </tr>
              ) : (
                settlements.map((s) => {
                  const feeGst =
                    (s.feeAmount?.amountUnits ?? 0) + (s.gstAmount?.amountUnits ?? 0);
                  const cur = s.netAmount?.currency ?? s.grossAmount?.currency ?? "INR";
                  return (
                    <tr
                      key={s.id}
                      onClick={() => void openDetail(s.id)}
                      className="hover:bg-zinc-900/60 cursor-pointer transition"
                    >
                      <td className="px-4 py-3 font-mono text-indigo-300">
                        {s.id.slice(0, 12)}...
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-300">
                        {s.grossAmount
                          ? formatMoney(s.grossAmount.amountUnits, s.grossAmount.currency)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-400">
                        {formatMoney(feeGst, cur)}
                      </td>
                      <td className="px-4 py-3 font-mono font-medium text-emerald-400">
                        {s.netAmount
                          ? formatMoney(s.netAmount.amountUnits, s.netAmount.currency)
                          : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={s.status} />
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-400">
                        {s.bankReference || "—"}
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-500">
                        {formatDateTime(s.createdAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <SlideOverDrawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Settlement Batch Inspector"
        subtitle={selected?.id}
      >
        {selected && (
          <div className="space-y-4">
            <div className="rounded-xl border border-zinc-800 bg-[#111115] p-4 space-y-2 text-xs font-mono">
              <div className="flex justify-between">
                <span className="text-zinc-400">Status</span>
                <StatusBadge status={selected.status} />
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Gross</span>
                <span className="text-zinc-100">
                  {selected.grossAmount
                    ? formatMoney(selected.grossAmount.amountUnits, selected.grossAmount.currency)
                    : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Platform Fee</span>
                <span className="text-zinc-300">
                  {selected.feeAmount
                    ? formatMoney(selected.feeAmount.amountUnits, selected.feeAmount.currency)
                    : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">GST</span>
                <span className="text-zinc-300">
                  {selected.gstAmount
                    ? formatMoney(selected.gstAmount.amountUnits, selected.gstAmount.currency)
                    : "—"}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-zinc-800">
                <span className="text-zinc-200 font-semibold">Net Payout</span>
                <span className="text-emerald-400 font-semibold">
                  {selected.netAmount
                    ? formatMoney(selected.netAmount.amountUnits, selected.netAmount.currency)
                    : "—"}
                </span>
              </div>
            </div>

            {selected.paymentIds?.length > 0 && (
              <div className="rounded-xl border border-zinc-800 bg-[#111115] p-4 space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider text-zinc-400">
                  Settled Payment IDs ({selected.paymentIds.length})
                </div>
                <div className="space-y-1">
                  {selected.paymentIds.map((pid) => (
                    <div key={pid} className="text-xs font-mono text-indigo-300">
                      {pid}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <JsonViewer data={selected} title="Raw Settlement Payload" />
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
