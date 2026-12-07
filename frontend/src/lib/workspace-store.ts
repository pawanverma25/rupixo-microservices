import type {
  ApiCallLog,
  ApiKeyCredentials,
  OrderResponse,
  PaymentResponse,
  RefundResponse,
  SavedVaultToken,
} from "./types";

export interface MerchantWorkspaceState {
  orders: OrderResponse[];
  payments: PaymentResponse[];
  refunds: RefundResponse[];
  vaultTokens: SavedVaultToken[];
  webhookSecrets: Record<string, string>;
  activeApiKey: ApiKeyCredentials | null;
  authMode: "jwt" | "apikey";
  apiLogs: ApiCallLog[];
}

const DEFAULT_STATE: MerchantWorkspaceState = {
  orders: [],
  payments: [],
  refunds: [],
  vaultTokens: [],
  webhookSecrets: {},
  activeApiKey: null,
  authMode: "jwt",
  apiLogs: [],
};

function storageKey(merchantId: string): string {
  return `rupixo_workspace_v1_${merchantId}`;
}

export function loadWorkspace(merchantId: string): MerchantWorkspaceState {
  if (typeof window === "undefined" || !merchantId) {
    return DEFAULT_STATE;
  }
  try {
    const raw = window.localStorage.getItem(storageKey(merchantId));
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<MerchantWorkspaceState>;
    return {
      ...DEFAULT_STATE,
      ...parsed,
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      refunds: Array.isArray(parsed.refunds) ? parsed.refunds : [],
      vaultTokens: Array.isArray(parsed.vaultTokens) ? parsed.vaultTokens : [],
      webhookSecrets: parsed.webhookSecrets ?? {},
      activeApiKey: parsed.activeApiKey ?? null,
      authMode: parsed.authMode === "apikey" ? "apikey" : "jwt",
      apiLogs: Array.isArray(parsed.apiLogs) ? parsed.apiLogs : [],
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function saveWorkspace(merchantId: string, state: MerchantWorkspaceState): void {
  if (typeof window === "undefined" || !merchantId) return;
  try {
    const trimmed: MerchantWorkspaceState = {
      ...state,
      apiLogs: state.apiLogs.slice(0, 60),
    };
    window.localStorage.setItem(storageKey(merchantId), JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}
