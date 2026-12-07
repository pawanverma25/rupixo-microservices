"use client";

import React, { useMemo, useState } from "react";
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  QrCode,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { rupixoApi, RupixoApiError } from "@/lib/gateway-client";
import type { GatewayCallOptions } from "@/lib/gateway-client";
import { detectCardBrand, formatMoney, isValidCvv, isValidLuhn } from "@/lib/format";
import type {
  CardTokenResponse,
  Money,
  OrderStatus,
  PaymentMethod,
  PaymentResponse,
} from "@/lib/types";
import { StatusBadge } from "./StatusBadge";

const NETBANKING_BANKS = [
  { code: "HDFC", name: "HDFC Bank", short: "HDFC" },
  { code: "ICIC", name: "ICICI Bank", short: "ICICI" },
  { code: "SBIN", name: "State Bank of India", short: "SBI" },
  { code: "UTIB", name: "Axis Bank", short: "AXIS" },
  { code: "KKBK", name: "Kotak Mahindra", short: "KOTAK" },
  { code: "YESB", name: "Yes Bank", short: "YES" },
];

export interface CheckoutOrderInfo {
  id: string;
  amount: Money;
  receipt?: string | null;
  status: OrderStatus;
  expiresAt?: string;
}

export function CheckoutWidget({
  order,
  mode,
  checkoutToken,
  vaultTokens = [],
  gatewayOptions,
  onPaymentResult,
}: {
  order: CheckoutOrderInfo;
  mode: "console" | "public";
  checkoutToken?: string;
  vaultTokens?: CardTokenResponse[];
  gatewayOptions?: (overrides?: Partial<GatewayCallOptions>) => GatewayCallOptions;
  onPaymentResult: (payment: PaymentResponse) => void;
}) {
  const [method, setMethod] = useState<PaymentMethod>("CARD");

  // Card state
  const [cardMode, setCardMode] = useState<"new" | "saved">(
    mode === "console" && vaultTokens.length > 0 ? "saved" : "new"
  );
  const [selectedToken, setSelectedToken] = useState<string>(vaultTokens[0]?.token ?? "");
  const [pan, setPan] = useState("");
  const [cvv, setCvv] = useState("");
  const [expiryMonth, setExpiryMonth] = useState("12");
  const [expiryYear, setExpiryYear] = useState("2028");
  const [cardHolderName, setCardHolderName] = useState("");

  // UPI state
  const [vpa, setVpa] = useState("customer@okicici");

  // NetBanking state
  const [bankCode, setBankCode] = useState("HDFC");

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastPayment, setLastPayment] = useState<PaymentResponse | null>(null);

  const detectedBrand = useMemo(() => {
    const clean = pan.replace(/\D/g, "");
    return clean.length >= 2 ? detectCardBrand(clean) : null;
  }, [pan]);

  const isOrderPayable = order.status === "CREATED" || order.status === "ATTEMPTED";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const idempotencyKey = `pay_${order.id.slice(0, 8)}_${Date.now()}`;
      let methodDetails: Record<string, unknown> = {};

      if (method === "CARD") {
        if (mode === "console" && cardMode === "saved") {
          if (!selectedToken.trim()) {
            throw new Error("Select or enter a vaulted card token.");
          }
          methodDetails = { token: selectedToken.trim() };
        } else {
          const cleanPan = pan.replace(/\D/g, "");
          if (!isValidLuhn(cleanPan) || cleanPan.length < 13 || cleanPan.length > 19) {
            throw new Error("Enter a valid card number (Luhn check failed).");
          }
          if (!isValidCvv(cvv)) {
            throw new Error("Enter a valid 3 or 4 digit CVV.");
          }
          const month = Number(expiryMonth);
          const year = Number(expiryYear);
          if (!month || month < 1 || month > 12) {
            throw new Error("Invalid expiry month (1-12).");
          }
          if (!year || year < 2025) {
            throw new Error("Invalid expiry year.");
          }

          if (mode === "public") {
            if (!checkoutToken) throw new Error("Missing checkout token.");
            const tokRes = await rupixoApi.tokenizePublicCheckoutCard(
              order.id,
              checkoutToken,
              {
                pan: cleanPan,
                cvv: cvv.trim(),
                expiryMonth: month,
                expiryYear: year,
                cardHolderName: cardHolderName.trim() || "Checkout Customer",
              }
            );
            methodDetails = { token: tokRes.data.token };
          } else {
            const opts = gatewayOptions ? gatewayOptions() : {};
            const tokRes = await rupixoApi.tokenizeCard(
              {
                pan: cleanPan,
                cvv: cvv.trim(),
                expiryMonth: month,
                expiryYear: year,
                cardHolderName: cardHolderName.trim() || "Sandbox Customer",
              },
              opts
            );
            methodDetails = { token: tokRes.data.token };
          }
        }
      } else if (method === "UPI") {
        if (!vpa.includes("@")) {
          throw new Error("Enter a valid UPI VPA (e.g. name@okaxis).");
        }
        methodDetails = { vpa: vpa.trim() };
      } else if (method === "NET_BANKING") {
        methodDetails = { bankCode };
      }

      let payment: PaymentResponse;
      if (mode === "public") {
        if (!checkoutToken) throw new Error("Missing checkout token.");
        const res = await rupixoApi.payPublicCheckout(
          order.id,
          checkoutToken,
          { paymentMethod: method, methodDetails },
          idempotencyKey
        );
        payment = res.data;
      } else {
        const opts = gatewayOptions ? gatewayOptions() : {};
        const res = await rupixoApi.initiatePayment(
          { orderId: order.id, paymentMethod: method, methodDetails },
          idempotencyKey,
          opts
        );
        payment = res.data;
      }

      setLastPayment(payment);
      onPaymentResult(payment);
    } catch (err) {
      if (err instanceof RupixoApiError) {
        setError(`${err.errorCode}: ${err.errorDescription}`);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Payment initiation failed.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Order Summary Header */}
      <div className="rounded-xl border border-zinc-800 bg-[#111115] p-4 flex items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            Order Total
          </div>
          <div className="text-2xl font-mono font-semibold text-zinc-50 mt-0.5">
            {formatMoney(order.amount.amountUnits, order.amount.currency)}
          </div>
          {order.receipt && (
            <div className="text-xs font-mono text-zinc-400 mt-1">
              Receipt: {order.receipt}
            </div>
          )}
        </div>
        <div className="text-right space-y-1">
          <StatusBadge status={order.status} />
          <div className="text-[11px] font-mono text-zinc-500">
            {order.id.slice(0, 12)}...
          </div>
        </div>
      </div>

      {/* Payment Rail Tabs */}
      <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-zinc-900/90 border border-zinc-800">
        {[
          { id: "CARD" as const, label: "Card", icon: CreditCard },
          { id: "UPI" as const, label: "UPI / QR", icon: Smartphone },
          { id: "NET_BANKING" as const, label: "NetBanking", icon: Building2 },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = method === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMethod(tab.id);
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-medium transition ${
                active
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Rail Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {method === "CARD" && (
          <div className="rounded-xl border border-zinc-800 bg-[#111115] p-4 space-y-4">
            {mode === "console" && (
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setCardMode("saved")}
                  className={`px-3 py-1.5 rounded-md font-medium border transition ${
                    cardMode === "saved"
                      ? "bg-indigo-500/15 text-indigo-300 border-indigo-500/40"
                      : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200"
                  }`}
                >
                  Vault Token ({vaultTokens.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCardMode("new")}
                  className={`px-3 py-1.5 rounded-md font-medium border transition ${
                    cardMode === "new"
                      ? "bg-indigo-500/15 text-indigo-300 border-indigo-500/40"
                      : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200"
                  }`}
                >
                  Live Tokenize & Pay
                </button>
              </div>
            )}

            {mode === "console" && cardMode === "saved" ? (
              <div className="space-y-3">
                {vaultTokens.length > 0 && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-300">
                      Select Vaulted Card
                    </label>
                    <select
                      value={selectedToken}
                      onChange={(e) => setSelectedToken(e.target.value)}
                      className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs font-mono text-zinc-100 focus:outline-none focus:border-indigo-500"
                    >
                      {vaultTokens.map((t) => (
                        <option key={t.token} value={t.token}>
                          {t.brand} •••• {t.lastFour} (Exp {t.expiryMonth}/{t.expiryYear}) —{" "}
                          {t.token.slice(0, 14)}...
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-300">
                    Card Token
                  </label>
                  <input
                    type="text"
                    value={selectedToken}
                    onChange={(e) => setSelectedToken(e.target.value)}
                    placeholder="tok_..."
                    className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs font-mono text-zinc-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-zinc-300">Card Number</label>
                    {detectedBrand && (
                      <span className="text-[11px] font-mono text-indigo-400">
                        {detectedBrand}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={pan}
                    onChange={(e) => setPan(e.target.value)}
                    placeholder="4111 1111 1111 1111"
                    className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100 focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Month
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={expiryMonth}
                      onChange={(e) => setExpiryMonth(e.target.value)}
                      className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100 focus:outline-none focus:border-indigo-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Year
                    </label>
                    <input
                      type="number"
                      min={2025}
                      max={2040}
                      value={expiryYear}
                      onChange={(e) => setExpiryYear(e.target.value)}
                      className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100 focus:outline-none focus:border-indigo-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      CVV
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={cvv}
                      onChange={(e) => setCvv(e.target.value)}
                      placeholder="123"
                      className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100 focus:outline-none focus:border-indigo-500"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Cardholder Name
                  </label>
                  <input
                    type="text"
                    value={cardHolderName}
                    onChange={(e) => setCardHolderName(e.target.value)}
                    placeholder="Aarav Sharma"
                    className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {method === "UPI" && (
          <div className="rounded-xl border border-zinc-800 bg-[#111115] p-4 space-y-4">
            <div className="flex flex-col sm:flex-row items-center gap-4 p-3 rounded-lg bg-zinc-950 border border-zinc-800/80">
              <div className="w-24 h-24 rounded-lg bg-white p-2 flex items-center justify-center shrink-0">
                <QrCode className="w-full h-full text-zinc-950" />
              </div>
              <div className="space-y-1 text-center sm:text-left">
                <div className="text-xs font-medium text-zinc-200">
                  Scan & Pay or Enter UPI ID
                </div>
                <div className="text-[11px] font-mono text-zinc-500 break-all">
                  upi://pay?pa={vpa || "merchant@rupixo"}&am=
                  {(order.amount.amountUnits / 100).toFixed(2)}&cu={order.amount.currency}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                UPI VPA / Handle
              </label>
              <input
                type="text"
                value={vpa}
                onChange={(e) => setVpa(e.target.value)}
                placeholder="customer@okicici"
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100 focus:outline-none focus:border-indigo-500"
                required
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {["customer@okicici", "rahul@okhdfcbank", "pay@ybl"].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setVpa(preset)}
                    className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[11px] font-mono text-zinc-400 hover:text-zinc-100"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {method === "NET_BANKING" && (
          <div className="rounded-xl border border-zinc-800 bg-[#111115] p-4 space-y-3">
            <label className="block text-xs font-medium text-zinc-300">
              Select Bank
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {NETBANKING_BANKS.map((bank) => {
                const selected = bankCode === bank.code;
                return (
                  <button
                    key={bank.code}
                    type="button"
                    onClick={() => setBankCode(bank.code)}
                    className={`p-3 rounded-lg border text-left transition ${
                      selected
                        ? "bg-indigo-500/15 border-indigo-500/60 text-zinc-100"
                        : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                    }`}
                  >
                    <div className="text-xs font-mono font-semibold text-indigo-400">
                      {bank.short}
                    </div>
                    <div className="text-[11px] truncate mt-0.5">{bank.name}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-mono text-rose-300">
            {error}
          </div>
        )}

        {lastPayment && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="font-mono">
                Payment {lastPayment.id.slice(0, 10)}... → {lastPayment.status}
              </span>
            </div>
            <StatusBadge status={lastPayment.status} />
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || !isOrderPayable}
          className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition shadow-sm"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Processing {method}...
            </>
          ) : !isOrderPayable ? (
            `Order is ${order.status}`
          ) : (
            <>
              <Lock className="w-4 h-4" />
              Pay {formatMoney(order.amount.amountUnits, order.amount.currency)}
            </>
          )}
        </button>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-500 font-mono">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>256-bit AES-GCM Vaulted · Idempotent Gateway</span>
        </div>
      </form>
    </div>
  );
}
