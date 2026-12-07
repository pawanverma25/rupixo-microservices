"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Copy, CreditCard, Loader2, Lock, Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { rupixoApi, RupixoApiError } from "@/lib/gateway-client";
import { detectCardBrand, formatDateTime, isValidCvv, isValidLuhn } from "@/lib/format";
import type { CardTokenResponse } from "@/lib/types";
import { SlideOverDrawer } from "@/components/SlideOverDrawer";
import { JsonViewer } from "@/components/JsonViewer";

export default function VaultPage() {
  const { gatewayOptions, addVaultToken } = useAuth();
  const [tokens, setTokens] = useState<CardTokenResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [selected, setSelected] = useState<CardTokenResponse | null>(null);

  // Tokenize form
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pan, setPan] = useState("");
  const [cvv, setCvv] = useState("");
  const [expiryMonth, setExpiryMonth] = useState("12");
  const [expiryYear, setExpiryYear] = useState("2028");
  const [cardHolderName, setCardHolderName] = useState("Aarav Sharma");
  const [customerId, setCustomerId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const brand = useMemo(() => {
    const clean = pan.replace(/\D/g, "");
    return clean.length >= 2 ? detectCardBrand(clean) : "CARD";
  }, [pan]);

  const fetchTokens = useCallback(async () => {
    try {
      const res = await rupixoApi.listVaultTokens(gatewayOptions());
      setTokens(res.data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to load vaulted tokens."
      );
    } finally {
      setLoading(false);
    }
  }, [gatewayOptions]);

  const loadTokens = useCallback(async () => {
    setLoading(true);
    setError(null);
    await fetchTokens();
  }, [fetchTokens]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await rupixoApi.listVaultTokens(gatewayOptions());
        if (!active) return;
        setTokens(res.data);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof RupixoApiError
            ? `${err.errorCode}: ${err.errorDescription}`
            : "Failed to load vaulted tokens."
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

  const handleTokenize = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanPan = pan.replace(/\D/g, "");
    if (!isValidLuhn(cleanPan) || cleanPan.length < 13 || cleanPan.length > 19) {
      setError("Invalid PAN (must pass Luhn check and be 13-19 digits).");
      return;
    }
    if (!isValidCvv(cvv)) {
      setError("Invalid CVV (3 or 4 digits).");
      return;
    }
    setSubmitting(true);
    try {
      const res = await rupixoApi.tokenizeCard(
        {
          pan: cleanPan,
          cvv: cvv.trim(),
          expiryMonth: Number(expiryMonth),
          expiryYear: Number(expiryYear),
          cardHolderName: cardHolderName.trim() || undefined,
          customerId: customerId.trim() || undefined,
        },
        gatewayOptions()
      );
      addVaultToken({
        ...res.data,
        cardHolderName: cardHolderName.trim() || undefined,
        createdAt: new Date().toISOString(),
      });
      setPan("");
      setCvv("");
      setDrawerOpen(false);
      await loadTokens();
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Tokenization failed."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Card Vault
          </h1>
          <p className="text-xs font-mono text-zinc-400 mt-0.5">
            PCI-isolated AES-256-GCM envelope tokenization · GET /v1/vault/tokens
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadTokens()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-mono text-zinc-200 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Sync
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Tokenize Card
          </button>
        </div>
      </div>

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
                <th className="px-4 py-3">Vault Token</th>
                <th className="px-4 py-3">Brand / Card</th>
                <th className="px-4 py-3">BIN</th>
                <th className="px-4 py-3">Expiry</th>
                <th className="px-4 py-3">Cardholder</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center font-mono text-zinc-500">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                    Loading vaulted tokens...
                  </td>
                </tr>
              ) : tokens.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center font-mono text-zinc-500">
                    <Lock className="w-4 h-4 inline mr-2 text-zinc-600" />
                    No vaulted card tokens yet.
                  </td>
                </tr>
              ) : (
                tokens.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => setSelected(t)}
                    className="hover:bg-zinc-900/60 cursor-pointer transition"
                  >
                    <td className="px-4 py-3 font-mono text-indigo-300">
                      <div className="inline-flex items-center gap-2">
                        <span>{t.token.slice(0, 18)}...</span>
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            await navigator.clipboard.writeText(t.token);
                            setCopiedToken(t.token);
                            setTimeout(() => setCopiedToken(null), 1500);
                          }}
                          className="text-zinc-500 hover:text-zinc-200"
                        >
                          {copiedToken === t.token ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-200">
                      {t.brand} •••• {t.lastFour}
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-400">{t.bin}</td>
                    <td className="px-4 py-3 font-mono text-zinc-300">
                      {t.expiryMonth}/{t.expiryYear}
                    </td>
                    <td className="px-4 py-3 text-zinc-300">{t.cardHolderName}</td>
                    <td className="px-4 py-3 font-mono text-zinc-500">
                      {formatDateTime(t.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tokenize Card Drawer */}
      <SlideOverDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Tokenize Card into Vault"
        subtitle="POST /v1/vault/tokenize"
      >
        <div className="rounded-xl border border-zinc-800 bg-gradient-to-br from-zinc-900 to-zinc-950 p-5 space-y-5">
          <div className="flex items-center justify-between">
            <CreditCard className="w-5 h-5 text-indigo-400" />
            <span className="font-mono text-xs text-indigo-300">{brand}</span>
          </div>
          <div className="font-mono text-lg tracking-widest text-zinc-100">
            {pan ? pan.replace(/(.{4})/g, "$1 ").trim() : "•••• •••• •••• ••••"}
          </div>
          <div className="flex items-center justify-between text-xs font-mono text-zinc-400">
            <span>{cardHolderName || "CARDHOLDER"}</span>
            <span>
              {expiryMonth.padStart(2, "0")}/{expiryYear}
            </span>
          </div>
        </div>

        <form onSubmit={handleTokenize} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Card Number (PAN)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={pan}
              onChange={(e) => setPan(e.target.value)}
              placeholder="4111111111111111"
              className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100"
              required
            />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Month</label>
              <input
                type="number"
                min={1}
                max={12}
                value={expiryMonth}
                onChange={(e) => setExpiryMonth(e.target.value)}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Year</label>
              <input
                type="number"
                min={2025}
                max={2040}
                value={expiryYear}
                onChange={(e) => setExpiryYear(e.target.value)}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">CVV</label>
              <input
                type="password"
                maxLength={4}
                value={cvv}
                onChange={(e) => setCvv(e.target.value)}
                placeholder="123"
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100"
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
              className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Customer ID (Optional UUID)
            </label>
            <input
              type="text"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              placeholder="Optional"
              className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs font-mono text-zinc-100"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" />
            {submitting ? "Encrypting & Tokenizing..." : "Tokenize Card"}
          </button>
        </form>
      </SlideOverDrawer>

      {/* Token Inspector */}
      <SlideOverDrawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.brand} •••• ${selected.lastFour}` : "Token"}
        subtitle={selected?.token}
      >
        {selected && <JsonViewer data={selected} title="Non-Sensitive Vault Token" />}
      </SlideOverDrawer>
    </div>
  );
}
