"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, Copy, KeyRound, Loader2, Plus, RefreshCw, RotateCw, Trash2 } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { rupixoApi, RupixoApiError } from "@/lib/gateway-client";
import { formatDateTime } from "@/lib/format";
import type { ApiKeyCreateResponse, ApiKeyResponse, Environment } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { ConfirmDialog } from "@/components/ConfirmDialog";

export default function ApiKeysPage() {
  const { gatewayOptions, workspace, setActiveApiKey, setAuthMode } = useAuth();
  const [keys, setKeys] = useState<ApiKeyResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [env, setEnv] = useState<Environment>("TEST");
  const [revealedSecret, setRevealedSecret] = useState<ApiKeyCreateResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    type: "rotate" | "revoke";
    key: ApiKeyResponse;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const fetchKeys = useCallback(async () => {
    try {
      const res = await rupixoApi.listApiKeys(gatewayOptions());
      setKeys(res.data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to load API keys."
      );
    } finally {
      setLoading(false);
    }
  }, [gatewayOptions]);

  const loadKeys = useCallback(async () => {
    setLoading(true);
    setError(null);
    await fetchKeys();
  }, [fetchKeys]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await rupixoApi.listApiKeys(gatewayOptions());
        if (!active) return;
        setKeys(res.data);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof RupixoApiError
            ? `${err.errorCode}: ${err.errorDescription}`
            : "Failed to load API keys."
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

  const handleCreate = async () => {
    setCreating(true);
    setError(null);
    try {
      const res = await rupixoApi.createApiKey(env, gatewayOptions());
      setRevealedSecret(res.data);
      setActiveApiKey({
        keyId: res.data.keyId,
        keySecret: res.data.keySecret,
        environment: res.data.environment,
      });
      await loadKeys();
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to create API key."
      );
    } finally {
      setCreating(false);
    }
  };

  const handleRotate = async (id: string) => {
    setError(null);
    try {
      const res = await rupixoApi.rotateApiKey(id, gatewayOptions());
      setRevealedSecret(res.data);
      setActiveApiKey({
        keyId: res.data.keyId,
        keySecret: res.data.keySecret,
        environment: res.data.environment,
      });
      await loadKeys();
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to rotate API key."
      );
    }
  };

  const handleRevoke = async (id: string) => {
    setError(null);
    try {
      await rupixoApi.revokeApiKey(id, gatewayOptions());
      await loadKeys();
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to revoke API key."
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            API Keys
          </h1>
          <p className="text-xs font-mono text-zinc-400 mt-0.5">
            Create, rotate, and revoke Basic Auth keys for server-to-server gateway calls
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={env}
            onChange={(e) => setEnv(e.target.value as Environment)}
            className="rounded-lg bg-[#111115] border border-zinc-800 px-3 py-1.5 text-xs font-mono text-zinc-100"
          >
            <option value="TEST">TEST</option>
            <option value="LIVE">LIVE</option>
          </select>
          <button
            type="button"
            onClick={() => void handleCreate()}
            disabled={creating}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-medium text-white transition"
          >
            <Plus className="w-3.5 h-3.5" />
            {creating ? "Generating..." : "Create Key"}
          </button>
          <button
            type="button"
            onClick={() => void loadKeys()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-mono text-zinc-200 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {revealedSecret && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-emerald-300">
              Secret Key (Shown Once — Loaded into Console)
            </span>
            <button
              type="button"
              onClick={() => setAuthMode("apikey")}
              className="text-xs font-mono text-indigo-300 hover:text-indigo-200 underline"
            >
              Switch Console to API Key Auth
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
            <div className="rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-zinc-200">
              Key ID: {revealedSecret.keyId}
            </div>
            <div className="rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 flex items-center justify-between gap-2 text-emerald-300">
              <span className="truncate">Secret: {revealedSecret.keySecret}</span>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(
                    `${revealedSecret.keyId}:${revealedSecret.keySecret}`
                  );
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="text-zinc-400 hover:text-zinc-100 shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>
      )}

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
                <th className="px-4 py-3">Key ID</th>
                <th className="px-4 py-3">Env</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last Used</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center font-mono text-zinc-500">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                    Loading API keys...
                  </td>
                </tr>
              ) : keys.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center font-mono text-zinc-500">
                    <KeyRound className="w-4 h-4 inline mr-2 text-zinc-600" />
                    No API keys created yet.
                  </td>
                </tr>
              ) : (
                keys.map((k) => {
                  const isActiveInConsole = workspace.activeApiKey?.keyId === k.keyId;
                  return (
                    <tr key={k.id} className="hover:bg-zinc-900/40">
                      <td className="px-4 py-3 font-mono text-indigo-300">
                        {k.keyId}
                        {isActiveInConsole && (
                          <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
                            LOADED
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={k.environment} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={k.enabled ? "ACTIVE" : "REVOKED"} />
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-400">
                        {k.lastUsedAt ? formatDateTime(k.lastUsedAt) : "Never"}
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-500">
                        {formatDateTime(k.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => setPendingAction({ type: "rotate", key: k })}
                          disabled={!k.enabled}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-800 text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
                          title="Rotate secret"
                        >
                          <RotateCw className="w-3 h-3" />
                          Rotate
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingAction({ type: "revoke", key: k })}
                          disabled={!k.enabled}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 disabled:opacity-40"
                          title="Revoke key"
                        >
                          <Trash2 className="w-3 h-3" />
                          Revoke
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        tone={pendingAction?.type === "revoke" ? "danger" : "warning"}
        title={
          pendingAction?.type === "revoke"
            ? `Revoke ${pendingAction.key.environment} API Key?`
            : `Rotate ${pendingAction?.key.environment ?? ""} API Key Secret?`
        }
        description={
          pendingAction?.type === "revoke"
            ? `Key ${pendingAction.key.keyId} will immediately stop authenticating requests. Existing integrations using this key will fail.`
            : `Generating a new secret for ${pendingAction?.key.keyId ?? ""} immediately invalidates its current secret.`
        }
        confirmLabel={pendingAction?.type === "revoke" ? "Revoke Key" : "Rotate Secret"}
        loading={confirmBusy}
        onCancel={() => setPendingAction(null)}
        onConfirm={async () => {
          if (!pendingAction) return;
          setConfirmBusy(true);
          try {
            if (pendingAction.type === "rotate") {
              await handleRotate(pendingAction.key.id);
            } else {
              await handleRevoke(pendingAction.key.id);
            }
          } finally {
            setConfirmBusy(false);
            setPendingAction(null);
          }
        }}
      />
    </div>
  );
}
