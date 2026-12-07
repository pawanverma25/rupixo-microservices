"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { sessionApi, type GatewayCallOptions } from "@/lib/gateway-client";
import {
  loadWorkspace,
  saveWorkspace,
  type MerchantWorkspaceState,
} from "@/lib/workspace-store";
import { applyRefundToWorkspace, applyWebhookEventsToWorkspace } from "@/lib/webhook-sync";
import type {
  ApiCallLog,
  ApiKeyCredentials,
  OrderResponse,
  PaymentResponse,
  ReceivedWebhookEvent,
  RefundResponse,
  SavedVaultToken,
  SessionUser,
} from "@/lib/types";

interface GatewayHealth {
  reachable: boolean;
  gatewayUrl: string;
  latencyMs: number;
  checkedAt: string;
}

interface AuthContextValue {
  user: SessionUser | null;
  loading: boolean;
  health: GatewayHealth | null;
  workspace: MerchantWorkspaceState;
  refreshSession: () => Promise<void>;
  refreshHealth: () => Promise<void>;
  logout: () => Promise<void>;
  gatewayOptions: (overrides?: Partial<GatewayCallOptions>) => GatewayCallOptions;
  addOrder: (order: OrderResponse) => void;
  markOrderAttempted: (orderId: string) => void;
  upsertPayment: (payment: PaymentResponse) => void;
  upsertRefund: (refund: RefundResponse) => void;
  syncFromWebhooks: () => Promise<{
    syncedEvents: number;
    updatedPayments: number;
    updatedOrders: number;
    updatedRefunds: number;
  }>;
  addVaultToken: (token: SavedVaultToken) => void;
  saveWebhookSecret: (webhookId: string, secret: string) => void;
  setActiveApiKey: (creds: ApiKeyCredentials | null) => void;
  setAuthMode: (mode: "jwt" | "apikey") => void;
  appendLog: (entry: ApiCallLog) => void;
  clearLogs: () => void;
}

const EMPTY_WORKSPACE: MerchantWorkspaceState = {
  orders: [],
  payments: [],
  refunds: [],
  vaultTokens: [],
  webhookSecrets: {},
  activeApiKey: null,
  authMode: "jwt",
  apiLogs: [],
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState<GatewayHealth | null>(null);
  const [workspace, setWorkspace] = useState<MerchantWorkspaceState>(EMPTY_WORKSPACE);
  const userRef = useRef<SessionUser | null>(null);
  const workspaceRef = useRef<MerchantWorkspaceState>(EMPTY_WORKSPACE);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    workspaceRef.current = workspace;
  }, [workspace]);

  const refreshSession = useCallback(async () => {
    try {
      const res = await sessionApi.me();
      const nextUser = res.authenticated ? res.user : null;
      userRef.current = nextUser;
      setUser(nextUser);
      if (nextUser?.merchantId) {
        const loaded = loadWorkspace(nextUser.merchantId);
        workspaceRef.current = loaded;
        setWorkspace(loaded);
      } else {
        workspaceRef.current = EMPTY_WORKSPACE;
        setWorkspace(EMPTY_WORKSPACE);
      }
    } catch {
      userRef.current = null;
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshHealth = useCallback(async () => {
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      const data = await res.json();
      setHealth({
        reachable: Boolean(data.reachable),
        gatewayUrl: data.gatewayUrl ?? "http://localhost:8080",
        latencyMs: data.latencyMs ?? 0,
        checkedAt: new Date().toISOString(),
      });
    } catch {
      setHealth({
        reachable: false,
        gatewayUrl: "http://localhost:8080",
        latencyMs: 0,
        checkedAt: new Date().toISOString(),
      });
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const [sessionRes, healthRes] = await Promise.all([
          sessionApi.me(),
          fetch("/api/health", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
        ]);
        if (!active) return;
        const nextUser = sessionRes.authenticated ? sessionRes.user : null;
        userRef.current = nextUser;
        setUser(nextUser);
        if (nextUser?.merchantId) {
          const loaded = loadWorkspace(nextUser.merchantId);
          workspaceRef.current = loaded;
          setWorkspace(loaded);
        } else {
          workspaceRef.current = EMPTY_WORKSPACE;
          setWorkspace(EMPTY_WORKSPACE);
        }
        if (healthRes) {
          setHealth({
            reachable: Boolean(healthRes.reachable),
            gatewayUrl: healthRes.gatewayUrl ?? "http://localhost:8080",
            latencyMs: healthRes.latencyMs ?? 0,
            checkedAt: new Date().toISOString(),
          });
        }
      } catch {
        if (!active) return;
        setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    }
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const updateWorkspace = useCallback(
    (updater: (prev: MerchantWorkspaceState) => MerchantWorkspaceState) => {
      setWorkspace((prev) => {
        const next = updater(prev);
        workspaceRef.current = next;
        const merchantId = userRef.current?.merchantId;
        if (merchantId) {
          saveWorkspace(merchantId, next);
        }
        return next;
      });
    },
    []
  );

  const appendLog = useCallback(
    (entry: ApiCallLog) => {
      updateWorkspace((prev) => ({
        ...prev,
        apiLogs: [entry, ...prev.apiLogs].slice(0, 60),
      }));
    },
    [updateWorkspace]
  );

  const clearLogs = useCallback(() => {
    updateWorkspace((prev) => ({ ...prev, apiLogs: [] }));
  }, [updateWorkspace]);

  const addOrder = useCallback(
    (order: OrderResponse) => {
      updateWorkspace((prev) => ({
        ...prev,
        orders: [order, ...prev.orders.filter((o) => o.id !== order.id)],
      }));
    },
    [updateWorkspace]
  );

  const markOrderAttempted = useCallback(
    (orderId: string) => {
      updateWorkspace((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: o.status === "CREATED" ? "ATTEMPTED" : o.status,
                attempts: (o.attempts ?? 0) + 1,
              }
            : o
        ),
      }));
    },
    [updateWorkspace]
  );

  const upsertPayment = useCallback(
    (payment: PaymentResponse) => {
      updateWorkspace((prev) => {
        const markPaid =
          payment.status === "CAPTURED" ||
          payment.status === "SETTLED" ||
          payment.status === "PARTIALLY_REFUNDED" ||
          payment.status === "REFUNDED";
        const orders = markPaid
          ? prev.orders.map((o) =>
              o.id === payment.orderId && (o.status === "CREATED" || o.status === "ATTEMPTED")
                ? { ...o, status: "PAID" as const }
                : o
            )
          : prev.orders;
        return {
          ...prev,
          orders,
          payments: [payment, ...prev.payments.filter((p) => p.id !== payment.id)],
        };
      });
    },
    [updateWorkspace]
  );

  const upsertRefund = useCallback(
    (refund: RefundResponse) => {
      updateWorkspace((prev) => applyRefundToWorkspace(prev, refund));
    },
    [updateWorkspace]
  );

  const syncFromWebhooks = useCallback(async () => {
    const merchantId = userRef.current?.merchantId;
    if (!merchantId) {
      return {
        syncedEvents: 0,
        updatedPayments: 0,
        updatedOrders: 0,
        updatedRefunds: 0,
      };
    }
    const res = await fetch("/api/webhook-receiver", { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`Webhook receiver returned status ${res.status}`);
    }
    const data = (await res.json()) as { events?: ReceivedWebhookEvent[] };
    const events = Array.isArray(data.events) ? data.events : [];
    const preview = applyWebhookEventsToWorkspace(
      workspaceRef.current,
      events,
      merchantId
    );
    if (events.length > 0) {
      updateWorkspace((prev) => {
        const applied = applyWebhookEventsToWorkspace(
          prev,
          events,
          userRef.current?.merchantId ?? merchantId
        );
        return applied.changed ? applied.nextState : prev;
      });
    }
    return {
      syncedEvents: events.length,
      updatedPayments: preview.updatedPayments,
      updatedOrders: preview.updatedOrders,
      updatedRefunds: preview.updatedRefunds,
    };
  }, [updateWorkspace]);

  const addVaultToken = useCallback(
    (token: SavedVaultToken) => {
      updateWorkspace((prev) => ({
        ...prev,
        vaultTokens: [token, ...prev.vaultTokens.filter((t) => t.token !== token.token)],
      }));
    },
    [updateWorkspace]
  );

  const saveWebhookSecret = useCallback(
    (webhookId: string, secret: string) => {
      updateWorkspace((prev) => ({
        ...prev,
        webhookSecrets: { ...prev.webhookSecrets, [webhookId]: secret },
      }));
    },
    [updateWorkspace]
  );

  const setActiveApiKey = useCallback(
    (creds: ApiKeyCredentials | null) => {
      updateWorkspace((prev) => ({
        ...prev,
        activeApiKey: creds,
      }));
    },
    [updateWorkspace]
  );

  const setAuthMode = useCallback(
    (mode: "jwt" | "apikey") => {
      updateWorkspace((prev) => ({
        ...prev,
        authMode: mode,
      }));
    },
    [updateWorkspace]
  );

  const gatewayOptions = useCallback(
    (overrides?: Partial<GatewayCallOptions>): GatewayCallOptions => {
      const effectiveMode =
        overrides?.authMode ??
        (workspace.authMode === "apikey" && workspace.activeApiKey ? "apikey" : "jwt");
      return {
        authMode: effectiveMode,
        apiKey: workspace.activeApiKey,
        onLog: appendLog,
        ...overrides,
      };
    },
    [appendLog, workspace.activeApiKey, workspace.authMode]
  );

  const logout = useCallback(async () => {
    await sessionApi.logout();
    userRef.current = null;
    workspaceRef.current = EMPTY_WORKSPACE;
    setUser(null);
    setWorkspace(EMPTY_WORKSPACE);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        health,
        workspace,
        refreshSession,
        refreshHealth,
        logout,
        gatewayOptions,
        addOrder,
        markOrderAttempted,
        upsertPayment,
        upsertRefund,
        syncFromWebhooks,
        addVaultToken,
        saveWebhookSecret,
        setActiveApiKey,
        setAuthMode,
        appendLog,
        clearLogs,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
