"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Ban,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { rupixoApi, RupixoApiError } from "@/lib/gateway-client";
import { formatDateTime, formatMoney, parseJsonObject } from "@/lib/format";
import type {
  CardTokenResponse,
  CheckoutSessionResponse,
  OrderResponse,
  OrderStatus,
  PaymentResponse,
} from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { SlideOverDrawer } from "@/components/SlideOverDrawer";
import { JsonViewer } from "@/components/JsonViewer";
import { CheckoutWidget } from "@/components/CheckoutWidget";

const STATUS_FILTERS: Array<"ALL" | OrderStatus> = [
  "ALL",
  "CREATED",
  "ATTEMPTED",
  "PAID",
  "CANCELLED",
];

export default function OrdersPage() {
  const { gatewayOptions, addOrder, upsertPayment } = useAuth();
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [vaultTokens, setVaultTokens] = useState<CardTokenResponse[]>([]);
  const [statusFilter, setStatusFilter] = useState<"ALL" | OrderStatus>("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create order drawer
  const [createOpen, setCreateOpen] = useState(false);
  const [amountRupees, setAmountRupees] = useState("499.00");
  const [currency, setCurrency] = useState("INR");
  const [receipt, setReceipt] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notesJson, setNotesJson] = useState('{"source": "console"}');
  const [creating, setCreating] = useState(false);

  // Order inspector drawer
  const [selectedOrder, setSelectedOrder] = useState<OrderResponse | null>(null);
  const [orderPayments, setOrderPayments] = useState<PaymentResponse[]>([]);
  const [checkoutSession, setCheckoutSession] = useState<CheckoutSessionResponse | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [showSimulator, setShowSimulator] = useState(false);

  const fetchOrders = useCallback(async () => {
    try {
      const [ordersRes, tokensRes] = await Promise.all([
        rupixoApi.listOrders(statusFilter === "ALL" ? undefined : statusFilter, gatewayOptions()),
        rupixoApi.listVaultTokens(gatewayOptions()).catch(() => null),
      ]);
      setOrders(ordersRes.data);
      if (tokensRes) setVaultTokens(tokensRes.data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to load orders."
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, gatewayOptions]);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    await fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [ordersRes, tokensRes] = await Promise.all([
          rupixoApi.listOrders(statusFilter === "ALL" ? undefined : statusFilter, gatewayOptions()),
          rupixoApi.listVaultTokens(gatewayOptions()).catch(() => null),
        ]);
        if (!active) return;
        setOrders(ordersRes.data);
        if (tokensRes) setVaultTokens(tokensRes.data);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof RupixoApiError
            ? `${err.errorCode}: ${err.errorDescription}`
            : "Failed to load orders."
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
  }, [statusFilter]);

  const openOrderDetail = async (order: OrderResponse) => {
    setSelectedOrder(order);
    setCheckoutSession(null);
    setShowSimulator(false);
    setOrderPayments([]);
    try {
      const res = await rupixoApi.listOrderPayments(order.id, gatewayOptions());
      setOrderPayments(res.data);
    } catch {
      // ignore
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedNotes = parseJsonObject(notesJson);
    if (!parsedNotes.ok) {
      setError(parsedNotes.error);
      return;
    }
    const units = Math.round(Number(amountRupees) * 100);
    if (!Number.isFinite(units) || units <= 0) {
      setError("Amount must be greater than 0.");
      return;
    }

    setCreating(true);
    try {
      const hasCustomer = customerName.trim() || customerEmail.trim() || customerPhone.trim();
      const res = await rupixoApi.createOrder(
        {
          amount: { amountUnits: units, currency: currency.trim().toUpperCase() || "INR" },
          receipt: receipt.trim() || `rcpt_${Date.now()}`,
          notes: parsedNotes.value,
          customerDetails: hasCustomer
            ? {
                name: customerName.trim() || undefined,
                email: customerEmail.trim() || undefined,
                phone: customerPhone.trim() || undefined,
              }
            : undefined,
        },
        gatewayOptions()
      );
      addOrder(res.data);
      setOrders((prev) => [res.data, ...prev]);
      setCreateOpen(false);
      setReceipt("");
      void openOrderDetail(res.data);
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Order creation failed."
      );
    } finally {
      setCreating(false);
    }
  };

  const handleGenerateCheckoutLink = async () => {
    if (!selectedOrder) return;
    setActionLoading(true);
    setError(null);
    try {
      const res = await rupixoApi.createCheckoutSession(selectedOrder.id, gatewayOptions());
      setCheckoutSession(res.data);
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to generate checkout link."
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!selectedOrder) return;
    setActionLoading(true);
    setError(null);
    try {
      const res = await rupixoApi.cancelOrder(selectedOrder.id, gatewayOptions());
      setSelectedOrder(res.data);
      setOrders((prev) => prev.map((o) => (o.id === res.data.id ? res.data : o)));
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to cancel order."
      );
    } finally {
      setActionLoading(false);
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      o.id.toLowerCase().includes(q) ||
      (o.receipt ?? "").toLowerCase().includes(q) ||
      (o.customerId ?? "").toLowerCase().includes(q)
    );
  });

  const fullCheckoutUrl =
    checkoutSession && typeof window !== "undefined"
      ? `${window.location.origin}${checkoutSession.checkoutPath}`
      : checkoutSession?.checkoutPath ?? "";

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Orders & Checkout
          </h1>
          <p className="text-xs font-mono text-zinc-400 mt-0.5">
            Create orders, launch the in-console checkout simulator, or share public checkout links
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOrders()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-mono text-zinc-200 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Sync
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Order
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1 p-1 rounded-lg bg-[#111115] border border-zinc-800">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 rounded-md text-xs font-mono transition ${
                statusFilter === st
                  ? "bg-zinc-800 text-zinc-50"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID, receipt..."
            className="w-full rounded-lg bg-[#111115] border border-zinc-800 pl-8 pr-3 py-1.5 text-xs font-mono text-zinc-100 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-mono text-rose-300">
          {error}
        </div>
      )}

      {/* Orders Table */}
      <div className="rounded-xl border border-zinc-800/90 bg-[#111115] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-800/80 text-[11px] font-mono uppercase tracking-wider text-zinc-500 bg-zinc-950/60">
                <th className="px-4 py-3">Order ID</th>
                <th className="px-4 py-3">Receipt</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Attempts</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center font-mono text-zinc-500">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                    Loading orders...
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center font-mono text-zinc-500">
                    No orders found.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => (
                  <tr
                    key={o.id}
                    onClick={() => void openOrderDetail(o)}
                    className="hover:bg-zinc-900/60 cursor-pointer transition"
                  >
                    <td className="px-4 py-3 font-mono text-indigo-300">
                      {o.id.slice(0, 12)}...
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-300">
                      {o.receipt || "—"}
                    </td>
                    <td className="px-4 py-3 font-mono font-medium text-zinc-100">
                      {formatMoney(o.amount.amountUnits, o.amount.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={o.status} />
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-400">{o.attempts}</td>
                    <td className="px-4 py-3 font-mono text-zinc-500">
                      {formatDateTime(o.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Order Drawer */}
      <SlideOverDrawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Payment Order"
        subtitle="POST /v1/orders"
      >
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Amount (Major Units)
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100 focus:outline-none focus:border-indigo-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Currency
              </label>
              <input
                type="text"
                maxLength={3}
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100 focus:outline-none focus:border-indigo-500"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Receipt Reference (unique)
            </label>
            <input
              type="text"
              value={receipt}
              onChange={(e) => setReceipt(e.target.value)}
              placeholder="Auto-generated if blank"
              className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="rounded-xl border border-zinc-800 bg-[#111115] p-3.5 space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              Customer Details (Optional)
            </div>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer Name"
              className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-indigo-500"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="customer@example.com"
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-indigo-500"
              />
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="+919876543210"
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-1.5 text-xs font-mono text-zinc-100 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Notes (JSON)
            </label>
            <textarea
              rows={3}
              value={notesJson}
              onChange={(e) => setNotesJson(e.target.value)}
              className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs font-mono text-zinc-100 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <button
            type="submit"
            disabled={creating}
            className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium transition"
          >
            {creating ? "Creating Order..." : "Create Order"}
          </button>
        </form>
      </SlideOverDrawer>

      {/* Order Inspector & Checkout Drawer */}
      <SlideOverDrawer
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={selectedOrder?.receipt || "Order Inspector"}
        subtitle={selectedOrder?.id}
        widthClass="max-w-2xl"
      >
        {selectedOrder && (
          <div className="space-y-5">
            {/* Summary + Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-[#111115] p-4">
              <div>
                <div className="text-2xl font-mono font-semibold text-zinc-50">
                  {formatMoney(selectedOrder.amount.amountUnits, selectedOrder.amount.currency)}
                </div>
                <div className="text-xs font-mono text-zinc-500 mt-0.5">
                  Expires {formatDateTime(selectedOrder.expiresAt)}
                </div>
              </div>
              <StatusBadge status={selectedOrder.status} />
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowSimulator((v) => !v)}
                disabled={selectedOrder.status === "PAID" || selectedOrder.status === "CANCELLED"}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs font-medium text-white transition"
              >
                <Play className="w-3.5 h-3.5" />
                {showSimulator ? "Hide Checkout Simulator" : "Launch In-Console Checkout"}
              </button>

              <button
                type="button"
                onClick={() => void handleGenerateCheckoutLink()}
                disabled={
                  actionLoading ||
                  selectedOrder.status === "PAID" ||
                  selectedOrder.status === "CANCELLED"
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 text-xs font-medium text-zinc-100 transition"
              >
                <Link2 className="w-3.5 h-3.5 text-emerald-400" />
                Generate Public Checkout Link
              </button>

              <button
                type="button"
                onClick={() => void handleCancelOrder()}
                disabled={
                  actionLoading ||
                  selectedOrder.status === "PAID" ||
                  selectedOrder.status === "CANCELLED"
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-40 text-xs font-medium text-rose-300 transition"
              >
                <Ban className="w-3.5 h-3.5" />
                Cancel Order
              </button>
            </div>

            {/* Public Checkout Link Box */}
            {checkoutSession && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono uppercase tracking-wider text-emerald-400">
                    Shareable Hosted Checkout URL
                  </span>
                  <a
                    href={checkoutSession.checkoutPath}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white transition"
                  >
                    Open as Customer
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={fullCheckoutUrl}
                    className="flex-1 rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-1.5 text-xs font-mono text-zinc-200"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(fullCheckoutUrl);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 1500);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-xs font-mono text-zinc-200 hover:bg-zinc-800 inline-flex items-center gap-1"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedLink ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
            )}

            {/* In-Console Checkout Simulator */}
            {showSimulator && (
              <div className="rounded-xl border border-indigo-500/30 bg-[#09090b] p-4">
                <CheckoutWidget
                  order={selectedOrder}
                  mode="console"
                  vaultTokens={vaultTokens}
                  gatewayOptions={gatewayOptions}
                  onPaymentResult={(payment) => {
                    upsertPayment(payment);
                    setOrderPayments((prev) => [payment, ...prev]);
                    void loadOrders();
                  }}
                />
              </div>
            )}

            {/* Associated Payments */}
            <div className="space-y-2">
              <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-400">
                Payments for Order ({orderPayments.length})
              </h3>
              {orderPayments.length === 0 ? (
                <div className="rounded-lg border border-zinc-800 bg-[#111115] p-4 text-xs font-mono text-zinc-500">
                  No payments attempted for this order yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {orderPayments.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-lg border border-zinc-800 bg-[#111115] p-3 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-mono text-zinc-200">
                          {p.id} · {p.method}
                        </div>
                        <div className="font-mono text-[11px] text-zinc-500">
                          {formatDateTime(p.createdAt)}
                        </div>
                      </div>
                      <StatusBadge status={p.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <JsonViewer data={selectedOrder} title="Raw Order Payload" />
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
