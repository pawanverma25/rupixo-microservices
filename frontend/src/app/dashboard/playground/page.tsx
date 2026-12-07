"use client";

import React, { useState } from "react";
import { Play, Trash2 } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { callGateway, RupixoApiError } from "@/lib/gateway-client";
import { parseJsonObject } from "@/lib/format";
import { JsonViewer } from "@/components/JsonViewer";
import { SlideOverDrawer } from "@/components/SlideOverDrawer";
import type { ApiCallLog } from "@/lib/types";

const PRESETS = [
  { label: "GET /v1/merchants/me", method: "GET" as const, path: "/v1/merchants/me", body: "" },
  { label: "GET /v1/orders", method: "GET" as const, path: "/v1/orders", body: "" },
  { label: "GET /v1/payments", method: "GET" as const, path: "/v1/payments", body: "" },
  { label: "GET /v1/vault/tokens", method: "GET" as const, path: "/v1/vault/tokens", body: "" },
  { label: "GET /v1/operations/settlements", method: "GET" as const, path: "/v1/operations/settlements", body: "" },
  { label: "GET /v1/operations/dlq", method: "GET" as const, path: "/v1/operations/dlq", body: "" },
];

export default function ApiPlaygroundPage() {
  const { workspace, gatewayOptions, clearLogs } = useAuth();
  const [method, setMethod] = useState<"GET" | "POST" | "PUT" | "DELETE">("GET");
  const [path, setPath] = useState("/v1/merchants/me");
  const [bodyText, setBodyText] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ status: number; durationMs: number; data: unknown } | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<ApiCallLog | null>(null);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    let parsedBody: unknown = undefined;
    if (method !== "GET" && bodyText.trim()) {
      const parsed = parseJsonObject(bodyText);
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      parsedBody = parsed.value;
    }

    setRunning(true);
    try {
      const res = await callGateway<unknown>(path.trim(), {
        ...gatewayOptions(),
        method,
        body: parsedBody,
        idempotencyKey: idempotencyKey.trim() || undefined,
      });
      setResult({ status: res.status, durationMs: res.durationMs, data: res.data });
    } catch (err) {
      if (err instanceof RupixoApiError) {
        setError(`${err.status} ${err.errorCode}: ${err.errorDescription}`);
      } else {
        setError("Request failed.");
      }
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
          API Inspector & Runner
        </h1>
        <p className="text-xs font-mono text-zinc-400 mt-0.5">
          Execute authenticated requests through /api/gateway/* and inspect live telemetry
        </p>
      </div>

      {/* Presets */}
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setMethod(p.method);
              setPath(p.path);
              setBodyText(p.body);
            }}
            className="px-2.5 py-1 rounded-md border border-zinc-800 bg-[#111115] hover:bg-zinc-900 text-[11px] font-mono text-zinc-300 transition"
          >
            {p.label}
          </button>
        ))}
      </div>

      <form
        onSubmit={handleRun}
        className="rounded-xl border border-zinc-800/90 bg-[#111115] p-4 space-y-3"
      >
        <div className="flex flex-col sm:flex-row gap-2">
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as "GET" | "POST" | "PUT" | "DELETE")}
            className="rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs font-mono text-indigo-300"
          >
            <option value="GET">GET</option>
            <option value="POST">POST</option>
            <option value="PUT">PUT</option>
            <option value="DELETE">DELETE</option>
          </select>
          <input
            type="text"
            value={path}
            onChange={(e) => setPath(e.target.value)}
            placeholder="/v1/orders"
            className="flex-1 rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs font-mono text-zinc-100"
            required
          />
          <button
            type="submit"
            disabled={running}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-medium text-white"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? "Sending..." : "Send"}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={idempotencyKey}
            onChange={(e) => setIdempotencyKey(e.target.value)}
            placeholder="Optional X-Idempotency-Key"
            className="rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-1.5 text-xs font-mono text-zinc-100"
          />
        </div>

        {method !== "GET" && (
          <textarea
            rows={4}
            value={bodyText}
            onChange={(e) => setBodyText(e.target.value)}
            placeholder='{"key": "value"}'
            className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs font-mono text-zinc-100"
          />
        )}
      </form>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-mono text-rose-300">
          {error}
        </div>
      )}

      {result && (
        <JsonViewer
          data={result.data}
          title={`HTTP ${result.status} · ${result.durationMs}ms`}
          maxHeight="max-h-96"
        />
      )}

      {/* Session Telemetry Log */}
      <div className="rounded-xl border border-zinc-800/90 bg-[#111115] overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800/80 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-wider text-zinc-400">
            Session Request Log ({workspace.apiLogs.length})
          </span>
          <button
            type="button"
            onClick={clearLogs}
            className="inline-flex items-center gap-1 text-xs font-mono text-zinc-400 hover:text-rose-400"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        </div>
        <div className="divide-y divide-zinc-800/60 text-xs font-mono">
          {workspace.apiLogs.length === 0 ? (
            <div className="p-8 text-center text-zinc-500">No requests logged yet.</div>
          ) : (
            workspace.apiLogs.map((log) => (
              <div
                key={log.id}
                onClick={() => setSelectedLog(log)}
                className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-zinc-900/60 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-200">
                    {log.method}
                  </span>
                  <span className="text-zinc-200 truncate">{log.path}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={
                      log.status >= 200 && log.status < 300
                        ? "text-emerald-400"
                        : "text-rose-400"
                    }
                  >
                    {log.status}
                  </span>
                  <span className="text-zinc-500">{log.durationMs}ms</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <SlideOverDrawer
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={selectedLog ? `${selectedLog.method} ${selectedLog.path}` : "Request"}
        subtitle={selectedLog ? `HTTP ${selectedLog.status} · ${selectedLog.durationMs}ms` : ""}
      >
        {selectedLog && (
          <div className="space-y-4">
            {selectedLog.requestBody !== undefined && (
              <JsonViewer data={selectedLog.requestBody} title="Request Body" />
            )}
            <JsonViewer data={selectedLog.responseBody} title="Response Body" />
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
