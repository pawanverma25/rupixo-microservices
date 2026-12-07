"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { AlertCircle, CheckCircle2, Clock, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { rupixoApi, RupixoApiError } from "@/lib/gateway-client";
import type { CheckoutOrderResponse, PaymentResponse } from "@/lib/types";
import { CheckoutWidget } from "@/components/CheckoutWidget";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDateTime, formatMoney } from "@/lib/format";

function HostedCheckoutInner() {
  const params = useParams<{ orderId: string }>();
  const searchParams = useSearchParams();
  const orderId = params?.orderId ?? "";
  const token = searchParams.get("token") ?? "";

  const [order, setOrder] = useState<CheckoutOrderResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [latestPayment, setLatestPayment] = useState<PaymentResponse | null>(null);

  const fetchOrder = useCallback(async () => {
    if (!orderId || !token) {
      setError("Invalid checkout link. Both orderId and signed token are required.");
      setLoading(false);
      return;
    }
    try {
      const res = await rupixoApi.getPublicCheckoutOrder(orderId, token);
      setOrder(res.data);
      if (res.data.payments?.length > 0) {
        setLatestPayment(res.data.payments[res.data.payments.length - 1]);
      }
      setError(null);
    } catch (err) {
      if (err instanceof RupixoApiError) {
        setError(`${err.errorCode}: ${err.errorDescription}`);
      } else {
        setError("Failed to load checkout session.");
      }
    } finally {
      setLoading(false);
    }
  }, [orderId, token]);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!orderId || !token) {
        if (active) {
          setError("Invalid checkout link. Both orderId and signed token are required.");
          setLoading(false);
        }
        return;
      }
      try {
        const res = await rupixoApi.getPublicCheckoutOrder(orderId, token);
        if (!active) return;
        setOrder(res.data);
        if (res.data.payments?.length > 0) {
          setLatestPayment(res.data.payments[res.data.payments.length - 1]);
        }
        setError(null);
      } catch (err) {
        if (!active) return;
        if (err instanceof RupixoApiError) {
          setError(`${err.errorCode}: ${err.errorDescription}`);
        } else {
          setError("Failed to load checkout session.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [orderId, token]);

  // Poll while payment is in AUTHORIZING/CAPTURING state
  useEffect(() => {
    if (
      !latestPayment ||
      (latestPayment.status !== "AUTHORIZING" && latestPayment.status !== "CAPTURING")
    ) {
      return;
    }
    const timer = setInterval(() => {
      void fetchOrder();
    }, 2500);
    return () => clearInterval(timer);
  }, [latestPayment, fetchOrder]);

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg space-y-5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center font-mono font-bold text-xs text-white">
              R
            </div>
            <span className="text-sm font-semibold text-zinc-100">Rupixo Checkout</span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            Verified Link
          </span>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-zinc-800 bg-[#111115] p-12 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
            <p className="text-xs font-mono text-zinc-400">Verifying checkout session...</p>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-500/30 bg-[#111115] p-6 space-y-3">
            <div className="flex items-center gap-2 text-rose-400">
              <AlertCircle className="w-5 h-5" />
              <h1 className="text-sm font-semibold">Checkout Unavailable</h1>
            </div>
            <p className="text-xs font-mono text-zinc-300">{error}</p>
          </div>
        ) : order ? (
          <div className="rounded-2xl border border-zinc-800 bg-[#0d0d11] p-5 sm:p-6 space-y-5 shadow-2xl">
            {order.status === "PAID" ? (
              <div className="py-6 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-400">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-semibold text-zinc-50">Payment Complete</h2>
                <p className="text-sm font-mono text-zinc-300">
                  {formatMoney(order.amount.amountUnits, order.amount.currency)}
                </p>
                <div className="flex items-center justify-center gap-2">
                  <StatusBadge status={order.status} />
                  {latestPayment && <StatusBadge status={latestPayment.status} />}
                </div>
                <p className="text-xs font-mono text-zinc-500">Order {order.orderId}</p>
              </div>
            ) : (
              <>
                <CheckoutWidget
                  order={{
                    id: order.orderId,
                    amount: order.amount,
                    receipt: order.receipt,
                    status: order.status,
                    expiresAt: order.expiresAt,
                  }}
                  mode="public"
                  checkoutToken={token}
                  onPaymentResult={(p) => {
                    setLatestPayment(p);
                    void fetchOrder();
                  }}
                />

                {latestPayment && (
                  <div className="rounded-xl border border-zinc-800 bg-[#111115] p-3.5 flex items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="font-mono text-zinc-300">
                        Attempt: {latestPayment.id.slice(0, 12)}... ({latestPayment.method})
                      </div>
                      <div className="font-mono text-[11px] text-zinc-500 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatDateTime(latestPayment.createdAt)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={latestPayment.status} />
                      <button
                        type="button"
                        onClick={() => void fetchOrder()}
                        className="p-1.5 rounded-md border border-zinc-800 text-zinc-400 hover:text-zinc-100"
                        title="Refresh payment status"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function HostedCheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#09090b] flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
        </div>
      }
    >
      <HostedCheckoutInner />
    </Suspense>
  );
}
