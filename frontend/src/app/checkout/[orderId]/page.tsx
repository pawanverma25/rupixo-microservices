"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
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
      setError("Invalid or incomplete checkout link. Please request a fresh link from the merchant.");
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
        setError(err.errorDescription || "This checkout link is invalid or expired.");
      } else {
        setError("Unable to reach the payment service right now. Please try again.");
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
          setError("Invalid or incomplete checkout link. Please request a fresh link from the merchant.");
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
          setError(err.errorDescription || "This checkout link is invalid or expired.");
        } else {
          setError("Unable to reach the payment service right now. Please try again.");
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
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-lg mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center font-mono font-bold text-xs text-white">
              R
            </div>
            <span className="text-sm font-semibold text-slate-900">Rupixo Checkout</span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5" />
            Secure Checkout
          </span>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-lg space-y-4">
          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 shadow-sm flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
              <p className="text-xs text-slate-500">Preparing your checkout session...</p>
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-200 bg-white p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2 text-rose-600">
                <AlertCircle className="w-5 h-5" />
                <h1 className="text-sm font-semibold">Checkout Unavailable</h1>
              </div>
              <p className="text-sm text-slate-600">{error}</p>
              <Link
                href="/pay"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Try another payment link
              </Link>
            </div>
          ) : order ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5 shadow-sm">
              {order.status === "PAID" ? (
                <div className="py-6 text-center space-y-4">
                  <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto text-emerald-600">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-lg font-semibold text-slate-900">Payment Successful</h2>
                    <p className="text-2xl font-semibold text-slate-900">
                      {formatMoney(order.amount.amountUnits, order.amount.currency)}
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <StatusBadge status={order.status} variant="light" />
                    {latestPayment && <StatusBadge status={latestPayment.status} variant="light" />}
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 space-y-1 text-left">
                    {order.receipt && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Receipt</span>
                        <span className="font-mono font-medium text-slate-800">{order.receipt}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-slate-500">Reference</span>
                      <span className="font-mono text-slate-700">{order.orderId.slice(0, 12)}...</span>
                    </div>
                    {latestPayment && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Method</span>
                        <span className="font-medium text-slate-800">{latestPayment.method}</span>
                      </div>
                    )}
                  </div>
                  <Link
                    href="/pay"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700 pt-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Pay Another Order
                  </Link>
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
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 flex items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <div className="font-medium text-slate-700">
                          Latest Payment Attempt ({latestPayment.method})
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDateTime(latestPayment.createdAt)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={latestPayment.status} variant="light" />
                        <button
                          type="button"
                          onClick={() => void fetchOrder()}
                          className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-500 hover:text-slate-900"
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
      </main>
    </div>
  );
}

export default function HostedCheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
        </div>
      }
    >
      <HostedCheckoutInner />
    </Suspense>
  );
}
