"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Check,
  Copy,
  ExternalLink,
  Gauge,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  ShieldAlert,
  Terminal,
} from "lucide-react";
import { JsonViewer } from "@/components/JsonViewer";
import {
  getDefaultObservabilityLinks,
  loadObservabilityOverrides,
  OBSERVABILITY_SERVICES,
  resetObservabilityOverrides,
  resolveObservabilityLinks,
  sanitizeObservabilityUrl,
  saveObservabilityOverrides,
  type ObservabilityLinks,
  type ObservabilityServiceId,
} from "@/lib/observability";

interface GatewayHealthResponse {
  reachable: boolean;
  statusCode: number;
  latencyMs: number;
  gatewayUrl: string;
  details?: unknown;
  error?: string;
}

const SSH_TUNNEL_COMMAND =
  "ssh -N -L 3000:127.0.0.1:3000 -L 9090:127.0.0.1:9090 -L 9411:127.0.0.1:9411 -L 8761:127.0.0.1:8761 <user>@<oci-host>";

export default function MaintenanceObservabilityPage() {
  const [healthData, setHealthData] = useState<GatewayHealthResponse | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(true);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);

  const [defaults] = useState<ObservabilityLinks>(() => getDefaultObservabilityLinks());
  const [overrides, setOverrides] = useState<Partial<ObservabilityLinks>>({});
  const [formValues, setFormValues] = useState<ObservabilityLinks>(() =>
    getDefaultObservabilityLinks()
  );
  const [formErrors, setFormErrors] = useState<Partial<Record<ObservabilityServiceId, string>>>({});
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [copiedTunnel, setCopiedTunnel] = useState(false);

  const fetchGatewayHealth = useCallback(async () => {
    setCheckingHealth(true);
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      const data = (await res.json()) as GatewayHealthResponse;
      setHealthData(data);
      setCheckedAt(new Date().toISOString());
    } catch (error) {
      setHealthData({
        reachable: false,
        statusCode: 0,
        latencyMs: 0,
        gatewayUrl: "http://localhost:8080",
        error: error instanceof Error ? error.message : "Failed to query /api/health",
      });
      setCheckedAt(new Date().toISOString());
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      const saved = loadObservabilityOverrides();
      const resolved = resolveObservabilityLinks(saved, defaults);
      if (active) {
        setOverrides(saved);
        setFormValues(resolved);
      }
      await fetchGatewayHealth();
    }
    void init();
    return () => {
      active = false;
    };
  }, [defaults, fetchGatewayHealth]);

  const handleFieldChange = (id: ObservabilityServiceId, value: string) => {
    setFormValues((prev) => ({ ...prev, [id]: value }));
    setFormErrors((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setBanner(null);
  };

  const handleSaveOverrides = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Partial<Record<ObservabilityServiceId, string>> = {};
    const toSave: Partial<Record<ObservabilityServiceId, string>> = {};

    for (const service of OBSERVABILITY_SERVICES) {
      const raw = formValues[service.id].trim();
      if (!raw) {
        continue;
      }
      const valid = sanitizeObservabilityUrl(raw);
      if (!valid) {
        nextErrors[service.id] = "Enter a valid http:// or https:// URL.";
        continue;
      }
      if (valid !== defaults[service.id]) {
        toSave[service.id] = valid;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      setBanner({ type: "error", text: "Fix invalid observability URLs before saving." });
      return;
    }

    const resolved = saveObservabilityOverrides(toSave);
    setOverrides(loadObservabilityOverrides());
    setFormValues(resolved);
    setFormErrors({});
    setBanner({
      type: "success",
      text: "Observability URL overrides saved to this browser (localStorage).",
    });
  };

  const handleResetDefaults = () => {
    const resolved = resetObservabilityOverrides();
    setOverrides({});
    setFormValues(resolved);
    setFormErrors({});
    setBanner({
      type: "success",
      text: "Reset observability URLs to environment / localhost defaults.",
    });
  };

  const handleCopyTunnel = async () => {
    try {
      await navigator.clipboard.writeText(SSH_TUNNEL_COMMAND);
      setCopiedTunnel(true);
      setTimeout(() => setCopiedTunnel(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const resolvedLinks = resolveObservabilityLinks(overrides, defaults);

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <header className="border-b border-zinc-800/80 bg-[#09090b]/95 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center font-mono font-bold text-xs text-white">
              M
            </div>
            <span className="text-sm font-semibold text-zinc-100">Rupixo Maintenance</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
              UNLISTED OPS HUB
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-mono text-zinc-500">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
            <span>Direct URL · SSH Port-Forward Required for UIs</span>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-amber-400 uppercase tracking-wider">
              <Gauge className="w-3.5 h-3.5" />
              Platform Telemetry &amp; Service Mesh
            </div>
            <h1 className="text-2xl font-semibold text-zinc-100 tracking-tight mt-1">
              Observability &amp; Health
            </h1>
            <p className="text-sm text-zinc-400 mt-1">
              Inspect live API Gateway actuator health and launch Grafana, Prometheus, Zipkin, and
              Eureka via OCI SSH port-forwarding.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void fetchGatewayHealth()}
            disabled={checkingHealth}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-medium text-zinc-200 transition disabled:opacity-50 self-start"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingHealth ? "animate-spin" : ""}`} />
            Re-check Gateway Health
          </button>
        </div>

        {/* Live Gateway Health & Actuator Panel */}
        <section className="rounded-xl border border-zinc-800 bg-[#111115] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
                <Server className="w-4 h-4 text-amber-400" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  API Gateway Actuator Health
                </h2>
                <p className="text-xs font-mono text-zinc-500">
                  BFF probe: GET /api/health → {"{RUPIXO_GATEWAY_URL}"}/actuator/health
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono border ${
                  healthData?.reachable
                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                    : "bg-rose-500/10 text-rose-400 border-rose-500/30"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    healthData?.reachable ? "bg-emerald-400" : "bg-rose-400"
                  }`}
                />
                {checkingHealth
                  ? "Checking..."
                  : healthData?.reachable
                    ? "UP / Reachable"
                    : "DOWN / Unreachable"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-lg border border-zinc-800/80 bg-[#09090b] p-3">
              <div className="text-[11px] font-mono text-zinc-500 uppercase">Target Gateway URL</div>
              <div className="text-xs font-mono text-zinc-200 mt-1 truncate">
                {healthData?.gatewayUrl ?? "http://localhost:8080"}
              </div>
            </div>
            <div className="rounded-lg border border-zinc-800/80 bg-[#09090b] p-3">
              <div className="text-[11px] font-mono text-zinc-500 uppercase">HTTP Status &amp; Latency</div>
              <div className="text-xs font-mono text-zinc-200 mt-1">
                {healthData ? `HTTP ${healthData.statusCode} · ${healthData.latencyMs}ms` : "—"}
              </div>
            </div>
            <div className="rounded-lg border border-zinc-800/80 bg-[#09090b] p-3">
              <div className="text-[11px] font-mono text-zinc-500 uppercase">Last Checked</div>
              <div className="text-xs font-mono text-zinc-200 mt-1 truncate">
                {checkedAt ? new Date(checkedAt).toLocaleTimeString() : "—"}
              </div>
            </div>
          </div>

          {healthData?.error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-mono text-rose-300">
              {healthData.error}
            </div>
          )}

          <JsonViewer
            data={healthData?.details ?? healthData ?? { status: "loading" }}
            title="GET /actuator/health"
            maxHeight="max-h-64"
          />
        </section>

        {/* Quick-Launch Tool Cards */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
              <Activity className="w-4 h-4 text-amber-400" />
              Observability &amp; Registry Consoles
            </h2>
            <span className="text-[11px] font-mono text-zinc-500">
              Opens in new tab · http/https only
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {OBSERVABILITY_SERVICES.map((service) => {
              const url = resolvedLinks[service.id];
              const isOverridden = Boolean(overrides[service.id]);
              return (
                <div
                  key={service.id}
                  className="rounded-xl border border-zinc-800 bg-[#111115] p-4 flex flex-col justify-between gap-4 hover:border-zinc-700 transition"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-zinc-100">{service.name}</h3>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400">
                          :{service.port}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                          isOverridden
                            ? "bg-amber-500/10 text-amber-300 border-amber-500/30"
                            : "bg-zinc-900 text-zinc-500 border-zinc-800"
                        }`}
                      >
                        {isOverridden ? "Browser Override" : service.envVar}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 leading-relaxed">{service.description}</p>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-800/70">
                    <code className="text-[11px] font-mono text-zinc-300 truncate">{url}</code>
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium shrink-0 transition"
                    >
                      <span>Open {service.shortLabel}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Per-Browser URL Overrides Form */}
        <section className="rounded-xl border border-zinc-800 bg-[#111115] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Per-Browser URL Overrides
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Customize links in <code className="font-mono text-zinc-300">localStorage</code> for
                SSH tunnels or private VPN endpoints without rebuilding the Vercel deployment.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-medium text-zinc-300 transition self-start"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to Defaults
            </button>
          </div>

          {banner && (
            <div
              className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                banner.type === "success"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-300"
              }`}
            >
              {banner.text}
            </div>
          )}

          <form onSubmit={handleSaveOverrides} noValidate className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {OBSERVABILITY_SERVICES.map((service) => (
                <div key={service.id} className="space-y-1.5">
                  <label
                    htmlFor={`obs-url-${service.id}`}
                    className="flex items-center justify-between text-xs font-medium text-zinc-300"
                  >
                    <span>{service.name} URL</span>
                    <span className="text-[10px] font-mono text-zinc-500">
                      Default: {defaults[service.id]}
                    </span>
                  </label>
                  <input
                    id={`obs-url-${service.id}`}
                    type="url"
                    value={formValues[service.id]}
                    onChange={(e) => handleFieldChange(service.id, e.target.value)}
                    placeholder={defaults[service.id]}
                    className="w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-2 text-xs font-mono text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-amber-500"
                  />
                  {formErrors[service.id] && (
                    <p className="text-[11px] text-rose-400 font-mono">{formErrors[service.id]}</p>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-medium text-white transition"
              >
                <Save className="w-3.5 h-3.5" />
                Save Browser Overrides
              </button>
            </div>
          </form>
        </section>

        {/* SSH Tunnel Quick Reference */}
        <section className="rounded-xl border border-zinc-800 bg-[#111115] p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-zinc-100">
                OCI SSH Tunnel for Monitoring UIs
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyTunnel()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-[11px] font-mono text-zinc-300 transition"
            >
              {copiedTunnel ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              {copiedTunnel ? "Copied" : "Copy command"}
            </button>
          </div>
          <p className="text-xs text-zinc-400">
            In <code className="font-mono text-zinc-300">docker-compose.prod.yml</code>, Grafana,
            Prometheus, Zipkin, and Eureka bind to <code className="font-mono text-zinc-300">127.0.0.1</code>{" "}
            on the OCI host. Forward them locally before clicking the launch buttons above:
          </p>
          <pre className="rounded-lg border border-zinc-800 bg-[#09090b] p-3 text-xs font-mono text-zinc-300 overflow-x-auto">
            {SSH_TUNNEL_COMMAND}
          </pre>
        </section>
      </main>
    </div>
  );
}
