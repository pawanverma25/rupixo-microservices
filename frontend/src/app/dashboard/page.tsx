"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  CreditCard,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Webhook,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { rupixoApi, RupixoApiError } from "@/lib/gateway-client";
import { formatDateTime, formatMoney } from "@/lib/format";
import type {
  ApiKeyResponse,
  MerchantProfileResponse,
  OrderResponse,
  PaymentResponse,
  RefundResponse,
  SettlementResponse,
  WebhookConfigResponse,
} from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { TelemetryCharts } from "@/components/TelemetryCharts";

export default function DashboardOverviewPage() {
  const { user, gatewayOptions } = useAuth();
  const [profile, setProfile] = useState<MerchantProfileResponse | null>(null);
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [payments, setPayments] = useState<PaymentResponse[]>([]);
  const [refunds, setRefunds] = useState<RefundResponse[]>([]);
  const [settlements, setSettlements] = useState<SettlementResponse[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKeyResponse[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookConfigResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [activating, setActivating] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    const opts = gatewayOptions();
    const results = await Promise.allSettled([
      rupixoApi.getMerchantProfile(opts),
      rupixoApi.listOrders(undefined, opts),
      rupixoApi.listPayments(undefined, opts),
      rupixoApi.listRefunds(opts),
      rupixoApi.listSettlements(opts),
      rupixoApi.listApiKeys(opts),
      rupixoApi.listWebhooks(opts),
    ]);

    if (results[0].status === "fulfilled") setProfile(results[0].value.data);
    if (results[1].status === "fulfilled") setOrders(results[1].value.data);
    if (results[2].status === "fulfilled") setPayments(results[2].value.data);
    if (results[3].status === "fulfilled") setRefunds(results[3].value.data);
    if (results[4].status === "fulfilled") setSettlements(results[4].value.data);
    if (results[5].status === "fulfilled") setApiKeys(results[5].value.data);
    if (results[6].status === "fulfilled") setWebhooks(results[6].value.data);
    setLoading(false);
  }, [gatewayOptions]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    await fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    let active = true;
    async function init() {
      const opts = gatewayOptions();
      const results = await Promise.allSettled([
        rupixoApi.getMerchantProfile(opts),
        rupixoApi.listOrders(undefined, opts),
        rupixoApi.listPayments(undefined, opts),
        rupixoApi.listRefunds(opts),
        rupixoApi.listSettlements(opts),
        rupixoApi.listApiKeys(opts),
        rupixoApi.listWebhooks(opts),
      ]);
      if (!active) return;
      if (results[0].status === "fulfilled") setProfile(results[0].value.data);
      if (results[1].status === "fulfilled") setOrders(results[1].value.data);
      if (results[2].status === "fulfilled") setPayments(results[2].value.data);
      if (results[3].status === "fulfilled") setRefunds(results[3].value.data);
      if (results[4].status === "fulfilled") setSettlements(results[4].value.data);
      if (results[5].status === "fulfilled") setApiKeys(results[5].value.data);
      if (results[6].status === "fulfilled") setWebhooks(results[6].value.data);
      setLoading(false);
    }
    void init();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.merchantId]);

  const handleActivateSandbox = async () => {
    setActivating(true);
    setBannerMsg(null);
    try {
      const res = await rupixoApi.activateSandboxKyc(gatewayOptions());
      setProfile(res.data);
      setBannerMsg("Sandbox KYC activated — merchant status is now ACTIVE.");
    } catch (err) {
      setBannerMsg(err instanceof RupixoApiError ? err.errorDescription : "Activation failed.");
    } finally {
      setActivating(false);
    }
  };

  const capturedVolume = payments
    .filter((p) => ["CAPTURED", "SETTLED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(p.status))
    .reduce((sum, p) => sum + (p.amount?.amountUnits ?? 0), 0);

  const settledVolume = settlements
    .filter((s) => s.status === "PROCESSED")
    .reduce((sum, s) => sum + (s.netAmount?.amountUnits ?? 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
              {profile?.businessName || profile?.name || "Merchant Command Center"}
            </h1>
            {profile && <StatusBadge status={profile.merchantStatus} />}
          </div>
          <p className="text-xs font-mono text-zinc-400 mt-1">
            Merchant ID: {user?.merchantId} · {user?.email}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-mono text-zinc-200 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <Link
            href="/dashboard/orders"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white transition"
          >
            New Order
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Sandbox KYC Activation Banner */}
      {profile?.merchantStatus === "PENDING_KYC" && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-medium text-amber-200">
                KYC Verification Pending
              </div>
              <p className="text-xs text-amber-300/80 mt-0.5">
                Activate sandbox KYC to enable settlements and full live-like gateway workflows, or update GST/PAN & bank details in Settings.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/dashboard/settings"
              className="px-3 py-1.5 rounded-lg border border-amber-500/30 text-xs font-medium text-amber-200 hover:bg-amber-500/10"
            >
              Edit KYC
            </Link>
            <button
              type="button"
              onClick={handleActivateSandbox}
              disabled={activating}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {activating ? "Activating..." : "Activate Sandbox KYC"}
            </button>
          </div>
        </div>
      )}

      {bannerMsg && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-mono text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{bannerMsg}</span>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          href="/dashboard/payments"
          className="rounded-xl border border-zinc-800/90 bg-[#111115] hover:border-zinc-700 p-4 transition"
        >
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="font-mono uppercase tracking-wider">Captured Volume</span>
            <CreditCard className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-mono font-semibold text-zinc-50 mt-2">
            {formatMoney(capturedVolume, "INR")}
          </div>
          <div className="text-xs font-mono text-zinc-500 mt-1">
            {payments.length} payments · {refunds.length} refunds
          </div>
        </Link>

        <Link
          href="/dashboard/orders"
          className="rounded-xl border border-zinc-800/90 bg-[#111115] hover:border-zinc-700 p-4 transition"
        >
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="font-mono uppercase tracking-wider">Orders</span>
            <ShoppingBag className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-mono font-semibold text-zinc-50 mt-2">
            {orders.length}
          </div>
          <div className="text-xs font-mono text-zinc-500 mt-1">
            {orders.filter((o) => o.status === "PAID").length} paid ·{" "}
            {orders.filter((o) => o.status === "CREATED").length} open
          </div>
        </Link>

        <Link
          href="/dashboard/settlements"
          className="rounded-xl border border-zinc-800/90 bg-[#111115] hover:border-zinc-700 p-4 transition"
        >
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="font-mono uppercase tracking-wider">Settled Net</span>
            <Banknote className="w-4 h-4 text-teal-400" />
          </div>
          <div className="text-2xl font-mono font-semibold text-zinc-50 mt-2">
            {formatMoney(settledVolume, "INR")}
          </div>
          <div className="text-xs font-mono text-zinc-500 mt-1">
            {settlements.length} settlement batch{settlements.length === 1 ? "" : "es"}
          </div>
        </Link>

        <Link
          href="/dashboard/api-keys"
          className="rounded-xl border border-zinc-800/90 bg-[#111115] hover:border-zinc-700 p-4 transition"
        >
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="font-mono uppercase tracking-wider">Credentials & Hooks</span>
            <KeyRound className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-mono font-semibold text-zinc-50 mt-2">
            {apiKeys.filter((k) => k.enabled).length} / {webhooks.filter((w) => w.enabled).length}
          </div>
          <div className="text-xs font-mono text-zinc-500 mt-1 flex items-center gap-1">
            <Webhook className="w-3 h-3" />
            Active Keys / Active Webhooks
          </div>
        </Link>
      </div>

      {/* Analytics Charts */}
      <TelemetryCharts payments={payments} />

      {/* Recent Payments & Recent Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-zinc-800/90 bg-[#111115] overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-800/80 flex items-center justify-between">
            <h2 className="text-xs font-mono uppercase tracking-wider text-zinc-400">
              Recent Payments
            </h2>
            <Link
              href="/dashboard/payments"
              className="text-xs font-mono text-indigo-400 hover:text-indigo-300"
            >
              View all →
            </Link>
          </div>
          {payments.length === 0 ? (
            <div className="p-8 text-center text-xs font-mono text-zinc-500">
              No payments yet. Create an order and run checkout.
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/70">
              {payments.slice(0, 6).map((p) => (
                <div
                  key={p.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-xs hover:bg-zinc-900/40"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-zinc-200 truncate">
                      {p.id.slice(0, 14)}... · {p.method}
                    </div>
                    <div className="font-mono text-[11px] text-zinc-500">
                      {formatDateTime(p.createdAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono font-medium text-zinc-100">
                      {formatMoney(p.amount.amountUnits, p.amount.currency)}
                    </span>
                    <StatusBadge status={p.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-[#111115] overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-800/80 flex items-center justify-between">
            <h2 className="text-xs font-mono uppercase tracking-wider text-zinc-400">
              Recent Orders
            </h2>
            <Link
              href="/dashboard/orders"
              className="text-xs font-mono text-indigo-400 hover:text-indigo-300"
            >
              View all →
            </Link>
          </div>
          {orders.length === 0 ? (
            <div className="p-8 text-center text-xs font-mono text-zinc-500">
              No orders yet. Click &quot;New Order&quot; to get started.
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/70">
              {orders.slice(0, 6).map((o) => (
                <div
                  key={o.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-xs hover:bg-zinc-900/40"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-zinc-200 truncate">
                      {o.receipt || o.id.slice(0, 14) + "..."}
                    </div>
                    <div className="font-mono text-[11px] text-zinc-500">
                      {formatDateTime(o.createdAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono font-medium text-zinc-100">
                      {formatMoney(o.amount.amountUnits, o.amount.currency)}
                    </span>
                    <StatusBadge status={o.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
