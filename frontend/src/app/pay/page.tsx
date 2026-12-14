"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, CreditCard, Lock, ShieldCheck } from "lucide-react";
import { buildCheckoutPath, parseCheckoutLinkInput } from "@/lib/portal-routing";

export default function CustomerPayPage() {
  const router = useRouter();
  const [linkInput, setLinkInput] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [orderId, setOrderId] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleOpenLink = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = showManual
      ? buildCheckoutPath(orderId, token)
      : parseCheckoutLinkInput(linkInput);

    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    router.push(parsed.path);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center font-mono font-bold text-xs text-white">
              R
            </div>
            <span className="text-sm font-semibold text-slate-900">Rupixo Pay</span>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 shadow-sm space-y-5">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-medium text-emerald-700">
                <ShieldCheck className="w-3.5 h-3.5" />
                Verified Customer Checkout
              </div>
              <h1 className="text-xl font-semibold tracking-tight text-slate-900">
                Pay an Order
              </h1>
              <p className="text-xs text-slate-500 leading-relaxed">
                Paste the hosted payment link provided by your merchant to complete payment via Card,
                UPI, or NetBanking.
              </p>
            </div>

            <form onSubmit={handleOpenLink} className="space-y-4">
              {!showManual ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Payment Link
                  </label>
                  <input
                    type="text"
                    value={linkInput}
                    onChange={(e) => setLinkInput(e.target.value)}
                    placeholder="https://.../checkout/<orderId>?token=..."
                    className="w-full rounded-lg bg-white border border-slate-300 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/10"
                    required
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Order ID
                    </label>
                    <input
                      type="text"
                      value={orderId}
                      onChange={(e) => setOrderId(e.target.value)}
                      placeholder="489f8a0f-36bd-40b9-9ebf-b09c6e19c248"
                      className="w-full rounded-lg bg-white border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-600"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Checkout Token
                    </label>
                    <input
                      type="text"
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                      placeholder="Signed token..."
                      className="w-full rounded-lg bg-white border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-600"
                      required
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowManual((v) => !v);
                  setError(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                {showManual ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    Paste full payment link instead
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    Enter Order ID &amp; Token manually
                  </>
                )}
              </button>

              {error && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition shadow-xs"
              >
                <CreditCard className="w-4 h-4" />
                Continue to Payment
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Lock className="w-3 h-3 text-emerald-600" />
                256-bit TLS Encrypted
              </span>
              <span>No login required</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white/80 px-4 py-3 text-xs text-slate-600 text-center">
            Running a demo? Create an order in the{" "}
            <Link href="/dashboard/orders" className="font-medium text-indigo-600 hover:underline">
              Merchant Console
            </Link>{" "}
            and click <strong>Open as Customer</strong>.
          </div>
        </div>
      </main>
    </div>
  );
}
