"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Banknote,
  CreditCard,
  ExternalLink,
  Gauge,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  ShoppingBag,
  Terminal,
  Users,
  Webhook,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { SlideOverDrawer } from "@/components/SlideOverDrawer";
import { JsonViewer } from "@/components/JsonViewer";
import {
  getDefaultObservabilityLinks,
  loadObservabilityLinks,
  OBSERVABILITY_SERVICES,
  OBSERVABILITY_UPDATED_EVENT,
  type ObservabilityLinks,
} from "@/lib/observability";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/orders", label: "Orders & Checkout", icon: ShoppingBag },
  { href: "/dashboard/payments", label: "Payments & Refunds", icon: CreditCard },
  { href: "/dashboard/customers", label: "Customers", icon: Users },
  { href: "/dashboard/vault", label: "Card Vault", icon: Lock },
  { href: "/dashboard/settlements", label: "Settlements", icon: Banknote },
  { href: "/dashboard/webhooks", label: "Webhooks & DLQ", icon: Webhook },
  { href: "/dashboard/api-keys", label: "API Keys", icon: KeyRound },
  { href: "/dashboard/observability", label: "Observability", icon: Gauge },
  { href: "/dashboard/settings", label: "Merchant & KYC", icon: Settings },
  { href: "/dashboard/playground", label: "API Inspector", icon: Terminal },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, health, refreshHealth, logout, workspace, setAuthMode } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [obsLinks, setObsLinks] = useState<ObservabilityLinks>(() =>
    getDefaultObservabilityLinks()
  );

  useEffect(() => {
    let active = true;
    const syncLinks = () => {
      if (active) {
        setObsLinks(loadObservabilityLinks());
      }
    };
    const timer = window.setTimeout(syncLinks, 0);
    window.addEventListener(OBSERVABILITY_UPDATED_EVENT, syncLinks);
    window.addEventListener("storage", syncLinks);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener(OBSERVABILITY_UPDATED_EVENT, syncLinks);
      window.removeEventListener("storage", syncLinks);
    };
  }, []);

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#09090b] border-r border-zinc-800/80 text-zinc-200 w-64">
      <div className="px-5 py-4 border-b border-zinc-800/80 flex items-center justify-between">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center font-mono font-bold text-white shadow-sm">
            R
          </div>
          <div>
            <div className="text-sm font-semibold text-zinc-100 tracking-tight flex items-center gap-1.5">
              Rupixo
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
                v1
              </span>
            </div>
            <div className="text-[11px] font-mono text-zinc-500">Command Center</div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden text-zinc-400 hover:text-zinc-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const active =
            item.href === "/dashboard"
              ? pathname === "/dashboard"
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium transition ${
                active
                  ? "bg-zinc-900 text-zinc-50 border border-zinc-800 shadow-xs"
                  : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/50 border border-transparent"
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active ? "text-indigo-400" : "text-zinc-500"
                }`}
              />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-zinc-800/80 space-y-3">
        <div className="rounded-lg bg-[#111115] border border-zinc-800/80 p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] text-zinc-400 uppercase tracking-wider">
              Observability
            </span>
            <Link
              href="/dashboard/observability"
              onClick={() => setMobileOpen(false)}
              className="text-[10px] font-mono text-indigo-400 hover:text-indigo-300 transition"
            >
              Configure
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {OBSERVABILITY_SERVICES.map((service) => (
              <a
                key={service.id}
                href={obsLinks[service.id]}
                target="_blank"
                rel="noopener noreferrer"
                title={`${service.name} (${obsLinks[service.id]})`}
                className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800/80 text-[11px] font-mono text-zinc-300 hover:text-zinc-100 transition"
              >
                <span className="truncate">{service.shortLabel}</span>
                <ExternalLink className="w-2.5 h-2.5 text-zinc-500 shrink-0" />
              </a>
            ))}
          </div>
        </div>

        <div className="rounded-lg bg-[#111115] border border-zinc-800/80 p-3 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-zinc-400">GATEWAY</span>
            <button
              type="button"
              onClick={() => void refreshHealth()}
              className="text-zinc-500 hover:text-zinc-200 inline-flex items-center gap-1 transition"
              title="Re-check gateway health"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                health?.reachable
                  ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]"
                  : "bg-rose-400"
              }`}
            />
            <span className="font-mono text-[11px] text-zinc-200 truncate">
              {health?.reachable ? `Online · ${health.latencyMs}ms` : "Offline / Unreachable"}
            </span>
          </div>
          <div className="font-mono text-[10px] text-zinc-500 truncate">
            {health?.gatewayUrl ?? "http://localhost:8080"}
          </div>
        </div>

        {user && (
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-200 truncate">{user.email}</div>
              <div className="text-[10px] font-mono text-zinc-500 truncate">
                {user.role} · {user.merchantId.slice(0, 8)}...
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="p-1.5 rounded-md text-zinc-400 hover:text-rose-400 hover:bg-zinc-900 transition"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#09090b] text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-[#09090b]/90 backdrop-blur-md border-b border-zinc-800/80 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-md text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-zinc-400">
              <Activity className="w-3.5 h-3.5 text-indigo-400" />
              <span>BFF Proxy:</span>
              <code className="font-mono text-zinc-300 bg-zinc-900 border border-zinc-800 px-1.5 py-0.5 rounded">
                /api/gateway/*
              </code>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setInspectorOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900/70 hover:bg-zinc-900 text-xs font-mono text-zinc-300 transition"
            >
              <Terminal className="w-3.5 h-3.5 text-indigo-400" />
              <span>Logs ({workspace.apiLogs.length})</span>
            </button>

            <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-900/80 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setAuthMode("jwt")}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  workspace.authMode === "jwt"
                    ? "bg-zinc-800 text-zinc-100 shadow-xs"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                JWT
              </button>
              <button
                type="button"
                onClick={() => setAuthMode("apikey")}
                disabled={!workspace.activeApiKey}
                title={
                  workspace.activeApiKey
                    ? `Use Basic Auth (${workspace.activeApiKey.keyId})`
                    : "Create or load an API Key in the API Keys page first"
                }
                className={`px-2.5 py-1 rounded-md font-medium transition disabled:opacity-40 ${
                  workspace.authMode === "apikey"
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                API Key{" "}
                {workspace.activeApiKey ? `(${workspace.activeApiKey.environment ?? "KEY"})` : ""}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Live API Telemetry Slide-Over Drawer */}
      <SlideOverDrawer
        open={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        title="Live Gateway API Telemetry"
        subtitle={`${workspace.apiLogs.length} recent requests`}
        widthClass="max-w-2xl"
      >
        {workspace.apiLogs.length === 0 ? (
          <div className="text-center py-12 text-xs font-mono text-zinc-500">
            No API requests recorded yet in this session.
          </div>
        ) : (
          <div className="space-y-3">
            {workspace.apiLogs.slice(0, 15).map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-zinc-800 bg-[#111115] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-mono">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-200">
                      {log.method}
                    </span>
                    <span className="text-zinc-200 truncate">{log.path}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-1.5 py-0.5 rounded ${
                        log.status >= 200 && log.status < 300
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-rose-500/15 text-rose-400"
                      }`}
                    >
                      {log.status}
                    </span>
                    <span className="text-zinc-500">{log.durationMs}ms</span>
                  </div>
                </div>
                {log.responseBody !== undefined && (
                  <JsonViewer
                    data={log.responseBody}
                    title={`Response · ${log.authMode.toUpperCase()}`}
                    maxHeight="max-h-40"
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
