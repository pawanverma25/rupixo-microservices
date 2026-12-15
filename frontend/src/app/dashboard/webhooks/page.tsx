"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  Webhook,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { rupixoApi, RupixoApiError } from "@/lib/gateway-client";
import { formatDateTime } from "@/lib/format";
import { filterOutboxEvents, mergeOutboxEvents } from "@/lib/outbox-utils";
import type {
  DlqEventResponse,
  EventAggregateType,
  OutboxEventResponse,
  OutboxStatus,
  ReceivedWebhookEvent,
  WebhookConfigResponse,
  WebhookDeliveryLogResponse,
} from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { SlideOverDrawer } from "@/components/SlideOverDrawer";
import { JsonViewer } from "@/components/JsonViewer";
import { ConfirmDialog } from "@/components/ConfirmDialog";

type WebhookTab = "endpoints" | "deliveries" | "outbox" | "dlq" | "receiver";

const OUTBOX_STATUS_FILTERS: Array<"ALL" | OutboxStatus> = [
  "ALL",
  "PUBLISHED",
  "PENDING",
  "FAILED",
];

const OUTBOX_AGGREGATE_FILTERS: Array<"ALL" | EventAggregateType> = [
  "ALL",
  "PAYMENT",
  "ORDER",
  "REFUND",
  "SETTLEMENT",
];

export default function WebhooksPage() {
  const { gatewayOptions, workspace, saveWebhookSecret } = useAuth();
  const [tab, setTab] = useState<WebhookTab>("endpoints");
  const [configs, setConfigs] = useState<WebhookConfigResponse[]>([]);
  const [deliveries, setDeliveries] = useState<WebhookDeliveryLogResponse[]>([]);
  const [outboxEvents, setOutboxEvents] = useState<OutboxEventResponse[]>([]);
  const [outboxStatusFilter, setOutboxStatusFilter] = useState<"ALL" | OutboxStatus>("ALL");
  const [outboxAggregateFilter, setOutboxAggregateFilter] = useState<"ALL" | EventAggregateType>("ALL");
  const [outboxWarning, setOutboxWarning] = useState<string | null>(null);
  const [dlqEvents, setDlqEvents] = useState<DlqEventResponse[]>([]);
  const [receiverEvents, setReceiverEvents] = useState<
    Array<ReceivedWebhookEvent & { signatureValid?: boolean | null }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create / Edit endpoint
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [targetUrl, setTargetUrl] = useState("http://localhost:3000/api/webhook-receiver");
  const [eventTypes, setEventTypes] = useState(
    "PAYMENT_STATUS_UPDATED,ORDER_CANCELLED,REFUND_STATUS_UPDATED,SETTLEMENT_PROCESSED"
  );
  const [saving, setSaving] = useState(false);

  // Inspector
  const [inspected, setInspected] = useState<{ title: string; data: unknown } | null>(null);
  const [replayingId, setReplayingId] = useState<string | null>(null);
  const [confirmReplayId, setConfirmReplayId] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    const opts = gatewayOptions();
    const firstSecret = Object.values(workspace.webhookSecrets)[0] ?? "";
    const results = await Promise.allSettled([
      rupixoApi.listWebhooks(opts),
      rupixoApi.listWebhookDeliveries(opts),
      rupixoApi.listDlqEvents(opts),
      fetch(
        firstSecret
          ? `/api/webhook-receiver?secret=${encodeURIComponent(firstSecret)}`
          : "/api/webhook-receiver",
        { cache: "no-store" }
      ).then((r) => r.json()),
      rupixoApi.listPaymentOutbox(undefined, opts),
      rupixoApi.listOperationsOutbox(undefined, opts),
    ]);
    if (results[0].status === "fulfilled") setConfigs(results[0].value.data);
    if (results[1].status === "fulfilled") setDeliveries(results[1].value.data);
    if (results[2].status === "fulfilled") setDlqEvents(results[2].value.data);
    if (results[3].status === "fulfilled" && Array.isArray(results[3].value?.events)) {
      setReceiverEvents(results[3].value.events);
    }
    const paymentOutbox = results[4].status === "fulfilled" ? results[4].value.data : [];
    const opsOutbox = results[5].status === "fulfilled" ? results[5].value.data : [];
    setOutboxEvents(mergeOutboxEvents([paymentOutbox, opsOutbox]));
    const warnings: string[] = [];
    if (results[4].status === "rejected") warnings.push("payment-service outbox unavailable");
    if (results[5].status === "rejected") warnings.push("operations-service outbox unavailable");
    setOutboxWarning(warnings.length > 0 ? warnings.join(" · ") : null);
    setLoading(false);
  }, [gatewayOptions, workspace.webhookSecrets]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    await fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    let active = true;
    async function init() {
      const opts = gatewayOptions();
      const firstSecret = Object.values(workspace.webhookSecrets)[0] ?? "";
      const results = await Promise.allSettled([
        rupixoApi.listWebhooks(opts),
        rupixoApi.listWebhookDeliveries(opts),
        rupixoApi.listDlqEvents(opts),
        fetch(
          firstSecret
            ? `/api/webhook-receiver?secret=${encodeURIComponent(firstSecret)}`
            : "/api/webhook-receiver",
          { cache: "no-store" }
        ).then((r) => r.json()),
        rupixoApi.listPaymentOutbox(undefined, opts),
        rupixoApi.listOperationsOutbox(undefined, opts),
      ]);
      if (!active) return;
      if (results[0].status === "fulfilled") setConfigs(results[0].value.data);
      if (results[1].status === "fulfilled") setDeliveries(results[1].value.data);
      if (results[2].status === "fulfilled") setDlqEvents(results[2].value.data);
      if (results[3].status === "fulfilled" && Array.isArray(results[3].value?.events)) {
        setReceiverEvents(results[3].value.events);
      }
      const paymentOutbox = results[4].status === "fulfilled" ? results[4].value.data : [];
      const opsOutbox = results[5].status === "fulfilled" ? results[5].value.data : [];
      setOutboxEvents(mergeOutboxEvents([paymentOutbox, opsOutbox]));
      const warnings: string[] = [];
      if (results[4].status === "rejected") warnings.push("payment-service outbox unavailable");
      if (results[5].status === "rejected") warnings.push("operations-service outbox unavailable");
      setOutboxWarning(warnings.length > 0 ? warnings.join(" · ") : null);
      setLoading(false);
    }
    void init();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await rupixoApi.createWebhook(
        {
          targetUrl: targetUrl.trim(),
          eventTypes: eventTypes.trim() || undefined,
        },
        gatewayOptions()
      );
      if (res.data.webhookSecret) {
        saveWebhookSecret(res.data.id, res.data.webhookSecret);
      }
      setDrawerOpen(false);
      setNotice("Webhook endpoint registered.");
      await loadAll();
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to create webhook."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteWebhook = async (id: string) => {
    try {
      await rupixoApi.deleteWebhook(id, gatewayOptions());
      setConfigs((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to delete webhook."
      );
    }
  };

  const handleInspectEndpoint = async (id: string) => {
    try {
      const res = await rupixoApi.getWebhookById(id, gatewayOptions());
      setInspected({ title: `Webhook Endpoint ${id.slice(0, 8)}...`, data: res.data });
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Failed to fetch webhook."
      );
    }
  };

  const handleReplayDlq = async (dlqId: string) => {
    setReplayingId(dlqId);
    setError(null);
    setNotice(null);
    try {
      await rupixoApi.replayDlqEvent(dlqId, gatewayOptions());
      setNotice(`DLQ event ${dlqId.slice(0, 8)}... replayed.`);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "DLQ replay failed."
      );
    } finally {
      setReplayingId(null);
    }
  };

  const handleTestDummyWebhook = async () => {
    setError(null);
    setNotice(null);
    try {
      await rupixoApi.testDummyWebhookSuccess(
        { ping: true, timestamp: new Date().toISOString() },
        gatewayOptions()
      );
      setNotice("POST /webhook/success returned 204 No Content.");
    } catch (err) {
      setError(
        err instanceof RupixoApiError
          ? `${err.errorCode}: ${err.errorDescription}`
          : "Dummy webhook call failed."
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Webhooks, Deliveries & DLQ
          </h1>
          <p className="text-xs font-mono text-zinc-400 mt-0.5">
            Manage endpoints, inspect delivery attempts, and replay Dead Letter Queue events
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleTestDummyWebhook()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-mono text-zinc-200 transition"
          >
            <Send className="w-3.5 h-3.5 text-emerald-400" />
            Test /webhook/success
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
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
            Add Endpoint
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap gap-1 p-1 rounded-lg bg-[#111115] border border-zinc-800">
        {[
          { id: "endpoints" as const, label: `Endpoints (${configs.length})` },
          { id: "deliveries" as const, label: `Delivery Logs (${deliveries.length})` },
          { id: "outbox" as const, label: `Outbox Events (${outboxEvents.length})` },
          { id: "dlq" as const, label: `DLQ (${dlqEvents.length})` },
          { id: "receiver" as const, label: `Local Receiver (${receiverEvents.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-mono transition ${
              tab === t.id ? "bg-zinc-800 text-zinc-50" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-mono text-rose-300">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-mono text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {tab === "endpoints" && (
        <div className="rounded-xl border border-zinc-800/90 bg-[#111115] divide-y divide-zinc-800/70">
          {configs.length === 0 ? (
            <div className="p-10 text-center text-xs font-mono text-zinc-500">
              <Webhook className="w-4 h-4 inline mr-2 text-zinc-600" />
              No webhook endpoints configured.
            </div>
          ) : (
            configs.map((cfg) => (
              <div
                key={cfg.id}
                onClick={() => void handleInspectEndpoint(cfg.id)}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-zinc-900/50 cursor-pointer transition"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-indigo-300 truncate">
                      {cfg.targetUrl}
                    </span>
                    <StatusBadge status={cfg.enabled ? "ACTIVE" : "SUSPENDED"} />
                  </div>
                  <div className="text-[11px] font-mono text-zinc-500 truncate">
                    Events: {cfg.eventTypes || "ALL"} · ID: {cfg.id}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDeleteWebhook(cfg.id);
                  }}
                  className="p-1.5 rounded-md text-zinc-500 hover:text-rose-400 hover:bg-zinc-800 self-start sm:self-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "deliveries" && (
        <div className="rounded-xl border border-zinc-800/90 bg-[#111115] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800/80 text-[11px] font-mono uppercase tracking-wider text-zinc-500 bg-zinc-950/60">
                  <th className="px-4 py-3">Event Type</th>
                  <th className="px-4 py-3">Target URL</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Attempts</th>
                  <th className="px-4 py-3">HTTP</th>
                  <th className="px-4 py-3">Last Attempt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 text-xs">
                {deliveries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center font-mono text-zinc-500">
                      No webhook deliveries logged yet.
                    </td>
                  </tr>
                ) : (
                  deliveries.map((d) => (
                    <tr
                      key={d.id}
                      onClick={() =>
                        setInspected({ title: `Delivery ${d.eventType}`, data: d })
                      }
                      className="hover:bg-zinc-900/60 cursor-pointer transition"
                    >
                      <td className="px-4 py-3 font-mono text-indigo-300">{d.eventType}</td>
                      <td className="px-4 py-3 font-mono text-zinc-300 truncate max-w-xs">
                        {d.targetUrl}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={d.status} />
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-400">{d.attempts}</td>
                      <td className="px-4 py-3 font-mono text-zinc-300">
                        {d.lastResponseCode ?? "—"}
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-500">
                        {d.lastAttemptAt ? formatDateTime(d.lastAttemptAt) : "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "outbox" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {OUTBOX_STATUS_FILTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setOutboxStatusFilter(s)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-mono transition ${
                    outboxStatusFilter === s
                      ? "bg-indigo-500/15 border-indigo-500/40 text-indigo-300"
                      : "bg-[#111115] border-zinc-800 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {OUTBOX_AGGREGATE_FILTERS.map((agg) => (
                <button
                  key={agg}
                  type="button"
                  onClick={() => setOutboxAggregateFilter(agg)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-mono transition ${
                    outboxAggregateFilter === agg
                      ? "bg-zinc-800 border-zinc-700 text-zinc-100"
                      : "bg-[#111115] border-zinc-800 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {agg}
                </button>
              ))}
            </div>
          </div>

          {outboxWarning && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs font-mono text-amber-300">
              Partial outbox view: {outboxWarning}
            </div>
          )}

          <div className="rounded-xl border border-zinc-800/90 bg-[#111115] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800/80 text-[11px] font-mono uppercase tracking-wider text-zinc-500 bg-zinc-950/60">
                    <th className="px-4 py-3">Event Type</th>
                    <th className="px-4 py-3">Aggregate</th>
                    <th className="px-4 py-3">Source Service</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Attempts</th>
                    <th className="px-4 py-3">Published</th>
                    <th className="px-4 py-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60 text-xs">
                  {(() => {
                    const filtered = filterOutboxEvents(
                      outboxEvents,
                      outboxStatusFilter,
                      outboxAggregateFilter
                    );
                    if (filtered.length === 0) {
                      return (
                        <tr>
                          <td colSpan={7} className="px-4 py-10 text-center font-mono text-zinc-500">
                            No Kafka outbox events match the selected filters.
                          </td>
                        </tr>
                      );
                    }
                    return filtered.map((ev) => (
                      <tr
                        key={`${ev.sourceService}:${ev.id}`}
                        onClick={() =>
                          setInspected({
                            title: `Outbox ${ev.eventType} (${ev.sourceService})`,
                            data: ev,
                          })
                        }
                        className="hover:bg-zinc-900/60 cursor-pointer transition"
                      >
                        <td className="px-4 py-3 font-mono text-indigo-300">
                          <div>{ev.eventType}</div>
                          {ev.lastError && (
                            <div className="text-[10px] text-rose-400 truncate max-w-xs">
                              {ev.lastError}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-300">
                          <div>{ev.aggregateType}</div>
                          <div className="text-[10px] text-zinc-500">
                            {ev.aggregateId.slice(0, 12)}...
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-400">{ev.sourceService}</td>
                        <td className="px-4 py-3">
                          <StatusBadge status={ev.status} />
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-400">{ev.attempts}</td>
                        <td className="px-4 py-3 font-mono text-zinc-400">
                          {ev.publishedAt ? formatDateTime(ev.publishedAt) : "—"}
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-500">
                          {formatDateTime(ev.createdAt)}
                        </td>
                      </tr>
                    ));
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === "dlq" && (
        <div className="rounded-xl border border-zinc-800/90 bg-[#111115] divide-y divide-zinc-800/70">
          {dlqEvents.length === 0 ? (
            <div className="p-10 text-center text-xs font-mono text-zinc-500">
              No Dead Letter Queue events. All webhook deliveries are healthy.
            </div>
          ) : (
            dlqEvents.map((ev) => (
              <div
                key={ev.id}
                onClick={() => setInspected({ title: `DLQ Event ${ev.id.slice(0, 8)}`, data: ev })}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-zinc-900/50 cursor-pointer transition"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-rose-300">{ev.id}</span>
                    {ev.replayedAt && <StatusBadge status="DELIVERED" />}
                  </div>
                  <div className="text-xs font-mono text-zinc-400 truncate">
                    Error: {ev.finalError || "Unknown"}
                  </div>
                  <div className="text-[11px] font-mono text-zinc-500">
                    Moved: {ev.movedAt ? formatDateTime(ev.movedAt) : "—"}
                    {ev.replayedAt ? ` · Replayed: ${formatDateTime(ev.replayedAt)}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={replayingId === ev.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    setConfirmReplayId(ev.id);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-medium text-white shrink-0"
                >
                  {replayingId === ev.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  Replay
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "receiver" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-zinc-400">
              In-memory receiver at POST /api/webhook-receiver
            </span>
            <button
              type="button"
              onClick={async () => {
                await fetch("/api/webhook-receiver", { method: "DELETE" });
                setReceiverEvents([]);
              }}
              className="text-xs font-mono text-zinc-400 hover:text-rose-400"
            >
              Clear Buffer
            </button>
          </div>
          {receiverEvents.length === 0 ? (
            <div className="rounded-xl border border-zinc-800 bg-[#111115] p-10 text-center text-xs font-mono text-zinc-500">
              No webhook payloads received yet.
            </div>
          ) : (
            receiverEvents.map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl border border-zinc-800 bg-[#111115] p-4 space-y-2"
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-indigo-300">
                    {ev.body?.eventType || "WEBHOOK_EVENT"}
                  </span>
                  <span className="text-zinc-500">{formatDateTime(ev.receivedAt)}</span>
                </div>
                <JsonViewer data={ev.body} title="Payload" maxHeight="max-h-48" />
              </div>
            ))
          )}
        </div>
      )}

      <SlideOverDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Register Webhook Endpoint"
        subtitle="POST /v1/merchants/webhooks"
      >
        <form onSubmit={handleCreateWebhook} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Target URL
            </label>
            <input
              type="url"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs font-mono text-zinc-100"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Event Types (comma-separated)
            </label>
            <input
              type="text"
              value={eventTypes}
              onChange={(e) => setEventTypes(e.target.value)}
              className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs font-mono text-zinc-100"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium"
          >
            {saving ? "Saving..." : "Create Webhook"}
          </button>
        </form>
      </SlideOverDrawer>

      <ConfirmDialog
        open={Boolean(confirmReplayId)}
        tone="warning"
        title="Replay Dead-Letter Webhook Event?"
        description={`Re-dispatch DLQ event ${confirmReplayId ? `${confirmReplayId.slice(0, 8)}...` : ""} to its configured merchant webhook endpoint now.`}
        confirmLabel="Replay Event"
        loading={Boolean(replayingId)}
        onCancel={() => setConfirmReplayId(null)}
        onConfirm={async () => {
          if (!confirmReplayId) return;
          const targetId = confirmReplayId;
          try {
            await handleReplayDlq(targetId);
          } finally {
            setConfirmReplayId(null);
          }
        }}
      />

      <SlideOverDrawer
        open={Boolean(inspected)}
        onClose={() => setInspected(null)}
        title={inspected?.title ?? "Inspector"}
      >
        {inspected && <JsonViewer data={inspected.data} title="Payload" maxHeight="max-h-[75vh]" />}
      </SlideOverDrawer>
    </div>
  );
}
