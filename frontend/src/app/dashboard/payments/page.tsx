"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { rupixoApi, RupixoApiError } from "@/lib/gateway-client";
import { formatDateTime, formatMoney } from "@/lib/format";
import type {
  PaymentDetailResponse,
  PaymentResponse,
  RefundDetailResponse,
  RefundResponse,
} from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { SlideOverDrawer } from "@/components/SlideOverDrawer";
import { JsonViewer } from "@/components/JsonViewer";

export default function PaymentsPage() {
  const { gatewayOptions, upsertPayment, upsertRefund } = useAuth();
  const [tab, setTab] = useState<"payments" | "refunds">("payments");
  const [payments, setPayments] = useState<PaymentResponse[]>([]);
  const [refunds, setRefunds] = useState<RefundResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Payment detail drawer
  const [selectedDetail, setSelectedDetail] = useState<PaymentDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [paymentRefunds, setPaymentRefunds] = useState<RefundResponse[]>([]);
  const [capturing, setCapturing] = useState(false);

  // Refund detail drawer
  const [selectedRefund, setSelectedRefund] = useState<RefundDetailResponse | null>(null);
  const [refundDetailLoading, setRefundDetailLoading] = useState(false);

  // Refund form
  const [refundAmountRupees, setRefundAmountRupees] = useState("");
  const [refundReason, setRefundReason] = useState("Customer requested refund");
  const [refunding, setRefunding] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [pRes, rRes] = await Promise.all([
        rupixoApi.listPayments(undefined, gatewayOptions()),
        rupixoApi.listRefunds(gatewayOptions()),
      ]);
      setPayments(pRes.data);
      setRefunds(rRes.data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to load payments & refunds."
      );
    } finally {
      setLoading(false);
    }
  }, [gatewayOptions]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    await fetchData();
  }, [fetchData]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [pRes, rRes] = await Promise.all([
          rupixoApi.listPayments(undefined, gatewayOptions()),
          rupixoApi.listRefunds(gatewayOptions()),
        ]);
        if (!active) return;
        setPayments(pRes.data);
        setRefunds(rRes.data);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof RupixoApiError
            ? `${err.errorCode}: ${err.errorDescription}`
            : "Failed to load payments & refunds."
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

  const openPaymentInspector = async (paymentId: string) => {
    setSelectedRefund(null);
    setDetailLoading(true);
    setError(null);
    try {
      const [detailRes, refundsRes] = await Promise.all([
        rupixoApi.getPaymentDetail(paymentId, gatewayOptions()),
        rupixoApi.listRefundsByPayment(paymentId, gatewayOptions()),
      ]);
      setSelectedDetail(detailRes.data);
      setPaymentRefunds(refundsRes.data);
      setRefundAmountRupees((detailRes.data.amount.amountUnits / 100).toFixed(2));
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to load payment details."
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const openRefundInspector = async (refundId: string) => {
    setSelectedDetail(null);
    setRefundDetailLoading(true);
    setError(null);
    try {
      const res = await rupixoApi.getRefundById(refundId, gatewayOptions());
      setSelectedRefund(res.data);
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to load refund details."
      );
    } finally {
      setRefundDetailLoading(false);
    }
  };

  const handleCapture = async () => {
    if (!selectedDetail) return;
    setCapturing(true);
    try {
      const res = await rupixoApi.capturePayment(selectedDetail.id, gatewayOptions());
      upsertPayment(res.data);
      await openPaymentInspector(selectedDetail.id);
      await loadData();
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Capture failed."
      );
    } finally {
      setCapturing(false);
    }
  };

  const handleCreateRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDetail) return;
    const units = Math.round(Number(refundAmountRupees) * 100);
    if (!Number.isFinite(units) || units <= 0) {
      setError("Refund amount must be positive.");
      return;
    }
    setRefunding(true);
    setError(null);
    try {
      const res = await rupixoApi.createRefund(
        selectedDetail.id,
        {
          amountUnits: units,
          reason: refundReason.trim() || "Merchant initiated refund",
        },
        gatewayOptions()
      );
      upsertRefund(res.data);
      await openPaymentInspector(selectedDetail.id);
      await loadData();
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Refund creation failed."
      );
    } finally {
      setRefunding(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Payments & Refunds
          </h1>
          <p className="text-xs font-mono text-zinc-400 mt-0.5">
            Inspect state-machine transition logs, capture authorized payments, and issue refunds
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-mono text-zinc-200 transition self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Sync
        </button>
      </div>

      {/* Tabs */}
      <div className="inline-flex gap-1 p-1 rounded-lg bg-[#111115] border border-zinc-800">
        <button
          type="button"
          onClick={() => setTab("payments")}
          className={`px-3 py-1.5 rounded-md text-xs font-mono transition ${
            tab === "payments" ? "bg-zinc-800 text-zinc-50" : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Payments ({payments.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("refunds")}
          className={`px-3 py-1.5 rounded-md text-xs font-mono transition ${
            tab === "refunds" ? "bg-zinc-800 text-zinc-50" : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Refunds ({refunds.length})
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-mono text-rose-300">
          {error}
        </div>
      )}

      {tab === "payments" ? (
        <div className="rounded-xl border border-zinc-800/90 bg-[#111115] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800/80 text-[11px] font-mono uppercase tracking-wider text-zinc-500 bg-zinc-950/60">
                  <th className="px-4 py-3">Payment ID</th>
                  <th className="px-4 py-3">Order ID</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center font-mono text-zinc-500">
                      <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                      Loading payments...
                    </td>
                  </tr>
                ) : payments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center font-mono text-zinc-500">
                      No payments recorded yet.
                    </td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => void openPaymentInspector(p.id)}
                      className="hover:bg-zinc-900/60 cursor-pointer transition"
                    >
                      <td className="px-4 py-3 font-mono text-indigo-300">
                        {p.id.slice(0, 12)}...
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-400">
                        {p.orderId.slice(0, 12)}...
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-300">{p.method}</td>
                      <td className="px-4 py-3 font-mono font-medium text-zinc-100">
                        {formatMoney(p.amount.amountUnits, p.amount.currency)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-500">
                        {formatDateTime(p.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-800/90 bg-[#111115] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800/80 text-[11px] font-mono uppercase tracking-wider text-zinc-500 bg-zinc-950/60">
                  <th className="px-4 py-3">Refund ID</th>
                  <th className="px-4 py-3">Payment ID</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 text-xs">
                {refunds.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center font-mono text-zinc-500">
                      No refunds found.
                    </td>
                  </tr>
                ) : (
                  refunds.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => void openRefundInspector(r.id)}
                      className="hover:bg-zinc-900/60 cursor-pointer transition"
                    >
                      <td className="px-4 py-3 font-mono text-violet-300">
                        {r.id.slice(0, 12)}...
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-400">
                        {r.paymentId.slice(0, 12)}...
                      </td>
                      <td className="px-4 py-3 font-mono font-medium text-zinc-100">
                        {formatMoney(r.amount.amountUnits, r.amount.currency)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="px-4 py-3 text-zinc-300 truncate max-w-xs">
                        {r.reason || "—"}
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-500">
                        {formatDateTime(r.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Payment Inspector Slide-Over Drawer */}
      <SlideOverDrawer
        open={Boolean(selectedDetail) || detailLoading}
        onClose={() => setSelectedDetail(null)}
        title="Payment State Machine & Inspector"
        subtitle={selectedDetail?.id}
        widthClass="max-w-2xl"
      >
        {detailLoading && !selectedDetail ? (
          <div className="py-12 text-center font-mono text-xs text-zinc-500">
            <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
            Loading payment transition timeline...
          </div>
        ) : selectedDetail ? (
          <div className="space-y-5">
            <div className="rounded-xl border border-zinc-800 bg-[#111115] p-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-2xl font-mono font-semibold text-zinc-50">
                  {formatMoney(selectedDetail.amount.amountUnits, selectedDetail.amount.currency)}
                </div>
                <div className="text-xs font-mono text-zinc-400 mt-1">
                  {selectedDetail.method} · Bank Ref: {selectedDetail.bankReference || "pending"}
                </div>
              </div>
              <StatusBadge status={selectedDetail.status} />
            </div>

            {selectedDetail.status === "AUTHORIZED" && (
              <button
                type="button"
                onClick={() => void handleCapture()}
                disabled={capturing}
                className="w-full py-2 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                {capturing ? "Capturing..." : "Capture Authorized Payment"}
              </button>
            )}

            {/* PaymentTransitionLog Timeline */}
            <div className="rounded-xl border border-zinc-800 bg-[#111115] p-4 space-y-3">
              <div className="text-xs font-mono uppercase tracking-wider text-zinc-400">
                PaymentTransitionLog Timeline ({selectedDetail.transitions?.length ?? 0})
              </div>
              {!selectedDetail.transitions || selectedDetail.transitions.length === 0 ? (
                <div className="text-xs font-mono text-zinc-500 py-2">
                  No transition logs recorded.
                </div>
              ) : (
                <div className="space-y-3 border-l border-zinc-800 pl-4 ml-1">
                  {selectedDetail.transitions.map((t) => (
                    <div key={t.id} className="relative space-y-1">
                      <span className="w-2 h-2 rounded-full bg-indigo-400 absolute -left-[21px] top-1.5" />
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
                        <span className="text-zinc-400">{t.fromStatus ?? "INIT"}</span>
                        <ArrowRight className="w-3 h-3 text-zinc-600" />
                        <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
                          {t.event}
                        </span>
                        <ArrowRight className="w-3 h-3 text-zinc-600" />
                        <StatusBadge status={t.toStatus} />
                      </div>
                      <div className="text-[11px] font-mono text-zinc-500 flex items-center gap-2">
                        <Clock className="w-3 h-3" />
                        <span>{formatDateTime(t.occurredAt)}</span>
                        {t.actor && <span>· Actor: {t.actor}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Refund Section */}
            {(selectedDetail.status === "CAPTURED" ||
              selectedDetail.status === "SETTLED" ||
              selectedDetail.status === "PARTIALLY_REFUNDED") && (
              <form
                onSubmit={handleCreateRefund}
                className="rounded-xl border border-zinc-800 bg-[#111115] p-4 space-y-3"
              >
                <div className="text-xs font-mono uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5 text-violet-400" />
                  Issue Refund
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={refundAmountRupees}
                    onChange={(e) => setRefundAmountRupees(e.target.value)}
                    placeholder="Amount"
                    className="rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-1.5 text-xs font-mono text-zinc-100"
                    required
                  />
                  <input
                    type="text"
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    placeholder="Reason"
                    className="rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-1.5 text-xs text-zinc-100"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={refunding}
                  className="px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-medium"
                >
                  {refunding ? "Issuing Refund..." : "Create Refund"}
                </button>
              </form>
            )}

            {paymentRefunds.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider text-zinc-400">
                  Refunds ({paymentRefunds.length})
                </div>
                {paymentRefunds.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => void openRefundInspector(r.id)}
                    className="w-full text-left rounded-lg border border-zinc-800 bg-[#111115] hover:bg-zinc-900/70 p-3 flex items-center justify-between text-xs transition"
                  >
                    <div className="font-mono text-zinc-300">
                      {formatMoney(r.amount.amountUnits, r.amount.currency)} · {r.reason || r.id.slice(0, 8)}
                    </div>
                    <StatusBadge status={r.status} />
                  </button>
                ))}
              </div>
            )}

            <JsonViewer data={selectedDetail} title="Raw Payment Payload" />
          </div>
        ) : null}
      </SlideOverDrawer>

      {/* Refund Inspector Slide-Over Drawer */}
      <SlideOverDrawer
        open={Boolean(selectedRefund) || refundDetailLoading}
        onClose={() => setSelectedRefund(null)}
        title="Refund State Machine & Inspector"
        subtitle={selectedRefund?.id}
        widthClass="max-w-2xl"
      >
        {refundDetailLoading && !selectedRefund ? (
          <div className="py-12 text-center font-mono text-xs text-zinc-500">
            <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
            Loading refund state transitions...
          </div>
        ) : selectedRefund ? (
          <div className="space-y-5">
            <div className="rounded-xl border border-zinc-800 bg-[#111115] p-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-2xl font-mono font-semibold text-zinc-50">
                  {formatMoney(selectedRefund.amount.amountUnits, selectedRefund.amount.currency)}
                </div>
                <div className="text-xs font-mono text-zinc-400 mt-1">
                  Reason: {selectedRefund.reason || "—"}
                </div>
              </div>
              <StatusBadge status={selectedRefund.status} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
              <div className="rounded-lg border border-zinc-800 bg-[#111115] p-3 space-y-1">
                <div className="text-[11px] uppercase text-zinc-500">Gateway Ref</div>
                <div className="text-zinc-200 truncate">
                  {selectedRefund.gatewayReference || "Pending processor assignment"}
                </div>
              </div>
              <div className="rounded-lg border border-zinc-800 bg-[#111115] p-3 space-y-1">
                <div className="text-[11px] uppercase text-zinc-500">Bank Ref</div>
                <div className="text-zinc-200 truncate">
                  {selectedRefund.bankReference || "Pending bank settlement"}
                </div>
              </div>
            </div>

            {selectedRefund.errorCode && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-mono text-rose-300 space-y-1">
                <div className="font-semibold">{selectedRefund.errorCode}</div>
                {selectedRefund.errorDescription && (
                  <div className="text-rose-200/80">{selectedRefund.errorDescription}</div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => void openPaymentInspector(selectedRefund.paymentId)}
              className="w-full py-2 px-4 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-mono text-indigo-300 inline-flex items-center justify-center gap-2 transition"
            >
              <span>Inspect Parent Payment ({selectedRefund.paymentId.slice(0, 12)}...)</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            {/* RefundTransitionLog Timeline */}
            <div className="rounded-xl border border-zinc-800 bg-[#111115] p-4 space-y-3">
              <div className="text-xs font-mono uppercase tracking-wider text-zinc-400">
                RefundTransitionLog Timeline ({selectedRefund.transitions?.length ?? 0})
              </div>
              {!selectedRefund.transitions || selectedRefund.transitions.length === 0 ? (
                <div className="text-xs font-mono text-zinc-500 py-2">
                  No refund transition rows recorded (current state: {selectedRefund.status}).
                </div>
              ) : (
                <div className="space-y-3 border-l border-zinc-800 pl-4 ml-1">
                  {selectedRefund.transitions.map((t) => (
                    <div key={t.id} className="relative space-y-1">
                      <span className="w-2 h-2 rounded-full bg-violet-400 absolute -left-[21px] top-1.5" />
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
                        <span className="text-zinc-400">{t.fromStatus ?? "INIT"}</span>
                        <ArrowRight className="w-3 h-3 text-zinc-600" />
                        <span className="px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/25">
                          {t.event}
                        </span>
                        <ArrowRight className="w-3 h-3 text-zinc-600" />
                        <StatusBadge status={t.toStatus} />
                      </div>
                      <div className="text-[11px] font-mono text-zinc-500 flex items-center gap-2">
                        <Clock className="w-3 h-3" />
                        <span>{formatDateTime(t.occurredAt)}</span>
                        {t.actor && <span>· Actor: {t.actor}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <JsonViewer data={selectedRefund} title="Raw Refund Payload" />
          </div>
        ) : null}
      </SlideOverDrawer>
    </div>
  );
}
