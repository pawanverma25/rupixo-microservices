"use client";

import React, { useEffect, useState } from "react";
import { Building2, CheckCircle2, Loader2, Save, Sparkles } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { rupixoApi, RupixoApiError } from "@/lib/gateway-client";
import type { BusinessType, MerchantProfileResponse } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";

const BUSINESS_TYPES: BusinessType[] = [
  "PRIVATE_LIMITED",
  "LLP",
  "PROPRIETORSHIP",
  "PARTNERSHIP",
  "PUBLIC_LIMITED",
  "TRUST",
];

export default function MerchantSettingsPage() {
  const { gatewayOptions } = useAuth();
  const [profile, setProfile] = useState<MerchantProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activating, setActivating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Editable form state
  const [name, setName] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [businessType, setBusinessType] = useState<BusinessType>("PRIVATE_LIMITED");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [gstId, setGstId] = useState("");
  const [panId, setPanId] = useState("");
  const [settlementBankAccount, setSettlementBankAccount] = useState("");
  const [settlementBankIfsc, setSettlementBankIfsc] = useState("");
  const [settlementBankAccountHolderName, setSettlementBankAccountHolderName] = useState("");

  const applyProfile = (p: MerchantProfileResponse) => {
    setProfile(p);
    setName(p.name ?? "");
    setContactNumber(p.contactNumber ?? "");
    setBusinessName(p.businessName ?? "");
    setBusinessType(p.businessType ?? "PRIVATE_LIMITED");
    setWebsiteUrl(p.websiteUrl ?? "");
    setGstId(p.gstId ?? "");
    setPanId(p.panId ?? "");
    setSettlementBankAccount(p.settlementBankAccount ?? "");
    setSettlementBankIfsc(p.settlementBankIfsc ?? "");
    setSettlementBankAccountHolderName(p.settlementBankAccountHolderName ?? "");
  };

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await rupixoApi.getMerchantProfile(gatewayOptions());
        if (!active) return;
        applyProfile(res.data);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof RupixoApiError
            ? `${err.errorCode}: ${err.errorDescription}`
            : "Failed to load merchant profile."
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await rupixoApi.updateMerchantProfile(
        {
          name,
          contactNumber,
          businessName,
          businessType,
          websiteUrl,
          gstId,
          panId,
          settlementBankAccount,
          settlementBankIfsc,
          settlementBankAccountHolderName,
        },
        gatewayOptions()
      );
      applyProfile(res.data);
      setSuccess("Merchant KYC & settlement bank details saved.");
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to save profile."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleActivateSandbox = async () => {
    setActivating(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await rupixoApi.activateSandboxKyc(gatewayOptions());
      applyProfile(res.data);
      setSuccess("Sandbox KYC activated! Merchant status is now ACTIVE.");
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Activation failed."
      );
    } finally {
      setActivating(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center font-mono text-xs text-zinc-500">
        <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
        Loading merchant profile...
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
              Merchant Profile & KYC
            </h1>
            {profile && <StatusBadge status={profile.merchantStatus} />}
          </div>
          <p className="text-xs font-mono text-zinc-400 mt-0.5">
            GET / PUT /v1/merchants/me · Sandbox KYC & Settlement Bank Details
          </p>
        </div>

        {profile?.merchantStatus === "PENDING_KYC" && (
          <button
            type="button"
            onClick={() => void handleActivateSandbox()}
            disabled={activating}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {activating ? "Activating..." : "Activate Sandbox KYC"}
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-mono text-rose-300">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-mono text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-5">
        <div className="rounded-xl border border-zinc-800/90 bg-[#111115] p-5 space-y-4">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-zinc-400">
            <Building2 className="w-4 h-4 text-indigo-400" />
            Business & Contact
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Owner Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Contact Number
              </label>
              <input
                type="text"
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                placeholder="+919876543210"
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Business Name
              </label>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Business Type
              </label>
              <select
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value as BusinessType)}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs font-mono text-zinc-100"
              >
                {BUSINESS_TYPES.map((bt) => (
                  <option key={bt} value={bt}>
                    {bt}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Website URL
              </label>
              <input
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://acme.in"
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100"
              />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-[#111115] p-5 space-y-4">
          <div className="text-xs font-mono uppercase tracking-wider text-zinc-400">
            Tax & Settlement Bank Details
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                GST ID
              </label>
              <input
                type="text"
                value={gstId}
                onChange={(e) => setGstId(e.target.value)}
                placeholder="29ABCDE1234F1Z5"
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                PAN ID
              </label>
              <input
                type="text"
                value={panId}
                onChange={(e) => setPanId(e.target.value)}
                placeholder="ABCDE1234F"
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Settlement Bank Account
              </label>
              <input
                type="text"
                value={settlementBankAccount}
                onChange={(e) => setSettlementBankAccount(e.target.value)}
                placeholder="50100234567890"
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Bank IFSC
              </label>
              <input
                type="text"
                value={settlementBankIfsc}
                onChange={(e) => setSettlementBankIfsc(e.target.value)}
                placeholder="HDFC0001234"
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Account Holder Name
              </label>
              <input
                type="text"
                value={settlementBankAccountHolderName}
                onChange={(e) => setSettlementBankAccountHolderName(e.target.value)}
                placeholder="Acme Payments Pvt Ltd"
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium transition"
        >
          <Save className="w-4 h-4" />
          {saving ? "Saving..." : "Save Profile & Bank Details"}
        </button>
      </form>
    </div>
  );
}
