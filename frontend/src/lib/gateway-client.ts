import type {
  ApiCallLog,
  ApiKeyCreateResponse,
  ApiKeyCredentials,
  ApiKeyResponse,
  CardTokenResponse,
  CheckoutOrderResponse,
  CheckoutPayRequest,
  CheckoutSessionResponse,
  CheckoutTokenizeRequest,
  CreateOrderRequest,
  CreateRefundRequest,
  CustomerResponse,
  DlqEventResponse,
  EventAggregateType,
  LoginRequest,
  MerchantProfileResponse,
  MerchantResponse,
  MerchantSignupRequest,
  OrderResponse,
  OrderStatus,
  OutboxEventResponse,
  OutboxStatus,
  PaymentDetailResponse,
  PaymentInitRequest,
  PaymentResponse,
  PaymentStatus,
  PaymentTransitionResponse,
  RefundDetailResponse,
  RefundResponse,
  SandboxSettlementTriggerResponse,
  SessionUser,
  SettlementResponse,
  TokenizeRequest,
  TokenizeResponse,
  UpdateMerchantProfileRequest,
  UpdateWebhookConfigRequest,
  WebhookConfigResponse,
  WebhookDeliveryLogResponse,
} from "./types";

export class RupixoApiError extends Error {
  status: number;
  errorCode: string;
  errorDescription: string;
  rateLimitLimit?: string | null;
  rateLimitRemaining?: string | null;

  constructor(
    status: number,
    errorCode: string,
    errorDescription: string,
    rateLimitLimit?: string | null,
    rateLimitRemaining?: string | null
  ) {
    super(errorDescription);
    this.status = status;
    this.errorCode = errorCode;
    this.errorDescription = errorDescription;
    this.rateLimitLimit = rateLimitLimit;
    this.rateLimitRemaining = rateLimitRemaining;
  }
}

export interface GatewayCallOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  authMode?: "jwt" | "apikey" | "public";
  apiKey?: ApiKeyCredentials | null;
  idempotencyKey?: string;
  onLog?: (log: ApiCallLog) => void;
}

export async function callGateway<T>(
  path: string,
  options: GatewayCallOptions = {}
): Promise<{
  data: T;
  status: number;
  durationMs: number;
  rateLimitLimit: string | null;
  rateLimitRemaining: string | null;
}> {
  const method = options.method ?? "GET";
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const authMode = options.authMode ?? "jwt";

  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Rupixo-Auth-Mode": authMode,
  };

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (authMode === "apikey" && options.apiKey) {
    headers["X-Rupixo-Api-Key-Id"] = options.apiKey.keyId;
    headers["X-Rupixo-Api-Key-Secret"] = options.apiKey.keySecret;
  }

  if (options.idempotencyKey) {
    headers["X-Idempotency-Key"] = options.idempotencyKey;
  }

  const startedAt = performance.now();
  const response = await fetch(`/api/gateway${normalizedPath}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });
  const durationMs = Math.round(performance.now() - startedAt);

  const rateLimitLimit = response.headers.get("x-ratelimit-limit");
  const rateLimitRemaining = response.headers.get("x-ratelimit-remaining");

  let parsed: unknown = null;
  if (response.status !== 204) {
    const text = await response.text();
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { raw: text };
      }
    }
  }

  options.onLog?.({
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    method,
    path: normalizedPath,
    authMode,
    status: response.status,
    durationMs,
    idempotencyKey: options.idempotencyKey,
    rateLimitLimit,
    rateLimitRemaining,
    requestBody: options.body,
    responseBody: parsed,
  });

  if (!response.ok) {
    const err = (parsed ?? {}) as { errorCode?: string; errorDescription?: string };
    throw new RupixoApiError(
      response.status,
      err.errorCode ?? `HTTP_${response.status}`,
      err.errorDescription ?? `Gateway returned status ${response.status}`,
      rateLimitLimit,
      rateLimitRemaining
    );
  }

  return {
    data: parsed as T,
    status: response.status,
    durationMs,
    rateLimitLimit,
    rateLimitRemaining,
  };
}

async function readResponseJson(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : { raw: parsed };
  } catch {
    return { errorDescription: text };
  }
}

export const sessionApi = {
  async me(): Promise<{ authenticated: boolean; user: SessionUser | null }> {
    const res = await fetch("/api/session/me", { cache: "no-store" });
    if (!res.ok) {
      return { authenticated: false, user: null };
    }
    const data = await readResponseJson(res);
    return {
      authenticated: Boolean(data.authenticated),
      user: (data.user as SessionUser | null | undefined) ?? null,
    };
  },

  async login(payload: LoginRequest): Promise<{ user: SessionUser }> {
    const res = await fetch("/api/session/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await readResponseJson(res);
    if (!res.ok) {
      throw new RupixoApiError(
        res.status,
        String(data.errorCode ?? "LOGIN_FAILED"),
        String(data.errorDescription ?? "Invalid credentials")
      );
    }
    return data as unknown as { user: SessionUser };
  },

  async signup(payload: MerchantSignupRequest): Promise<MerchantResponse> {
    const res = await fetch("/api/session/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await readResponseJson(res);
    if (!res.ok) {
      throw new RupixoApiError(
        res.status,
        String(data.errorCode ?? "SIGNUP_FAILED"),
        String(data.errorDescription ?? "Signup failed")
      );
    }
    return data as unknown as MerchantResponse;
  },

  async logout(): Promise<void> {
    await fetch("/api/session/logout", { method: "POST" });
  },
};

export const rupixoApi = {
  listApiKeys: (opts?: GatewayCallOptions) =>
    callGateway<ApiKeyResponse[]>("/v1/merchants/api-keys", { ...opts, method: "GET" }),

  createApiKey: (environment: "TEST" | "LIVE", opts?: GatewayCallOptions) =>
    callGateway<ApiKeyCreateResponse>("/v1/merchants/api-keys", {
      ...opts,
      method: "POST",
      body: { environment },
    }),

  rotateApiKey: (id: string, opts?: GatewayCallOptions) =>
    callGateway<ApiKeyCreateResponse>(`/v1/merchants/api-keys/${id}/rotate`, {
      ...opts,
      method: "POST",
    }),

  revokeApiKey: (id: string, opts?: GatewayCallOptions) =>
    callGateway<void>(`/v1/merchants/api-keys/${id}`, {
      ...opts,
      method: "DELETE",
    }),

  listWebhooks: (opts?: GatewayCallOptions) =>
    callGateway<WebhookConfigResponse[]>("/v1/merchants/webhooks", { ...opts, method: "GET" }),

  createWebhook: (payload: UpdateWebhookConfigRequest, opts?: GatewayCallOptions) =>
    callGateway<WebhookConfigResponse>("/v1/merchants/webhooks", {
      ...opts,
      method: "POST",
      body: payload,
    }),

  updateWebhook: (id: string, payload: UpdateWebhookConfigRequest, opts?: GatewayCallOptions) =>
    callGateway<WebhookConfigResponse>(`/v1/merchants/webhooks/${id}`, {
      ...opts,
      method: "PUT",
      body: payload,
    }),

  deleteWebhook: (id: string, opts?: GatewayCallOptions) =>
    callGateway<void>(`/v1/merchants/webhooks/${id}`, {
      ...opts,
      method: "DELETE",
    }),

  createOrder: (payload: CreateOrderRequest, opts?: GatewayCallOptions) =>
    callGateway<OrderResponse>("/v1/orders", {
      ...opts,
      method: "POST",
      body: payload,
    }),

  tokenizeCard: (payload: TokenizeRequest, opts?: GatewayCallOptions) =>
    callGateway<TokenizeResponse>("/v1/vault/tokenize", {
      ...opts,
      method: "POST",
      body: payload,
    }),

  initiatePayment: (
    payload: PaymentInitRequest,
    idempotencyKey: string,
    opts?: GatewayCallOptions
  ) =>
    callGateway<PaymentResponse>("/v1/payment", {
      ...opts,
      method: "POST",
      body: payload,
      idempotencyKey,
    }),

  capturePayment: (paymentId: string, opts?: GatewayCallOptions) =>
    callGateway<PaymentResponse>(`/v1/payment/${paymentId}/capture`, {
      ...opts,
      method: "POST",
    }),

  createRefund: (
    paymentId: string,
    payload: CreateRefundRequest,
    opts?: GatewayCallOptions
  ) =>
    callGateway<RefundResponse>(`/v1/payments/${paymentId}/refund`, {
      ...opts,
      method: "POST",
      body: payload,
    }),

  getRefundById: (refundId: string, opts?: GatewayCallOptions) =>
    callGateway<RefundDetailResponse>(`/v1/payments/refunds/${refundId}`, {
      ...opts,
      method: "GET",
    }),

  listRefundsByPayment: (paymentId: string, opts?: GatewayCallOptions) =>
    callGateway<RefundResponse[]>(`/v1/payments/${paymentId}/refunds`, {
      ...opts,
      method: "GET",
    }),

  listRefunds: (opts?: GatewayCallOptions) =>
    callGateway<RefundResponse[]>("/v1/payments/refunds", {
      ...opts,
      method: "GET",
    }),

  getMerchantProfile: (opts?: GatewayCallOptions) =>
    callGateway<MerchantProfileResponse>("/v1/merchants/me", {
      ...opts,
      method: "GET",
    }),

  updateMerchantProfile: (payload: UpdateMerchantProfileRequest, opts?: GatewayCallOptions) =>
    callGateway<MerchantProfileResponse>("/v1/merchants/me", {
      ...opts,
      method: "PUT",
      body: payload,
    }),

  activateSandboxKyc: (opts?: GatewayCallOptions) =>
    callGateway<MerchantProfileResponse>("/v1/merchants/me/activate-sandbox", {
      ...opts,
      method: "POST",
    }),

  listCustomers: (opts?: GatewayCallOptions) =>
    callGateway<CustomerResponse[]>("/v1/merchants/customers", {
      ...opts,
      method: "GET",
    }),

  getWebhookById: (id: string, opts?: GatewayCallOptions) =>
    callGateway<WebhookConfigResponse>(`/v1/merchants/webhooks/${id}`, {
      ...opts,
      method: "GET",
    }),

  listOrders: (status?: OrderStatus, opts?: GatewayCallOptions) =>
    callGateway<OrderResponse[]>(
      status ? `/v1/orders?status=${encodeURIComponent(status)}` : "/v1/orders",
      { ...opts, method: "GET" }
    ),

  getOrderById: (orderId: string, opts?: GatewayCallOptions) =>
    callGateway<OrderResponse>(`/v1/orders/${orderId}`, {
      ...opts,
      method: "GET",
    }),

  cancelOrder: (orderId: string, opts?: GatewayCallOptions) =>
    callGateway<OrderResponse>(`/v1/orders/${orderId}/cancel`, {
      ...opts,
      method: "POST",
    }),

  listOrderPayments: (orderId: string, opts?: GatewayCallOptions) =>
    callGateway<PaymentResponse[]>(`/v1/orders/${orderId}/payments`, {
      ...opts,
      method: "GET",
    }),

  createCheckoutSession: (orderId: string, opts?: GatewayCallOptions) =>
    callGateway<CheckoutSessionResponse>(`/v1/orders/${orderId}/checkout-session`, {
      ...opts,
      method: "POST",
    }),

  getPublicCheckoutOrder: (orderId: string, token: string, opts?: GatewayCallOptions) =>
    callGateway<CheckoutOrderResponse>(
      `/v1/checkout/${orderId}?token=${encodeURIComponent(token)}`,
      { ...opts, authMode: "public", method: "GET" }
    ),

  tokenizePublicCheckoutCard: (
    orderId: string,
    token: string,
    payload: CheckoutTokenizeRequest,
    opts?: GatewayCallOptions
  ) =>
    callGateway<TokenizeResponse>(
      `/v1/checkout/${orderId}/tokenize?token=${encodeURIComponent(token)}`,
      { ...opts, authMode: "public", method: "POST", body: payload }
    ),

  payPublicCheckout: (
    orderId: string,
    token: string,
    payload: CheckoutPayRequest,
    idempotencyKey?: string,
    opts?: GatewayCallOptions
  ) =>
    callGateway<PaymentResponse>(
      `/v1/checkout/${orderId}/pay?token=${encodeURIComponent(token)}`,
      { ...opts, authMode: "public", method: "POST", body: payload, idempotencyKey }
    ),

  listPayments: (
    filters?: { status?: PaymentStatus; orderId?: string },
    opts?: GatewayCallOptions
  ) => {
    const params = new URLSearchParams();
    if (filters?.status) params.set("status", filters.status);
    if (filters?.orderId) params.set("orderId", filters.orderId);
    const qs = params.toString();
    return callGateway<PaymentResponse[]>(qs ? `/v1/payments?${qs}` : "/v1/payments", {
      ...opts,
      method: "GET",
    });
  },

  getPaymentDetail: (paymentId: string, opts?: GatewayCallOptions) =>
    callGateway<PaymentDetailResponse>(`/v1/payments/${paymentId}`, {
      ...opts,
      method: "GET",
    }),

  getPaymentTransitions: (paymentId: string, opts?: GatewayCallOptions) =>
    callGateway<PaymentTransitionResponse[]>(`/v1/payments/${paymentId}/transitions`, {
      ...opts,
      method: "GET",
    }),

  listVaultTokens: (opts?: GatewayCallOptions) =>
    callGateway<CardTokenResponse[]>("/v1/vault/tokens", {
      ...opts,
      method: "GET",
    }),

  listSettlements: (opts?: GatewayCallOptions) =>
    callGateway<SettlementResponse[]>("/v1/operations/settlements", {
      ...opts,
      method: "GET",
    }),

  getSettlement: (settlementId: string, opts?: GatewayCallOptions) =>
    callGateway<SettlementResponse>(`/v1/operations/settlements/${settlementId}`, {
      ...opts,
      method: "GET",
    }),

  triggerSandboxSettlement: (opts?: GatewayCallOptions) =>
    callGateway<SandboxSettlementTriggerResponse>("/v1/operations/settlements/trigger", {
      ...opts,
      method: "POST",
    }),

  listPaymentOutbox: (
    params?: { status?: OutboxStatus; aggregateType?: EventAggregateType },
    opts?: GatewayCallOptions
  ) => {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.aggregateType) query.set("aggregateType", params.aggregateType);
    const qs = query.toString();
    return callGateway<OutboxEventResponse[]>(
      qs ? `/v1/payments/outbox?${qs}` : "/v1/payments/outbox",
      {
        ...opts,
        method: "GET",
      }
    );
  },

  listOperationsOutbox: (
    params?: { status?: OutboxStatus; aggregateType?: EventAggregateType },
    opts?: GatewayCallOptions
  ) => {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.aggregateType) query.set("aggregateType", params.aggregateType);
    const qs = query.toString();
    return callGateway<OutboxEventResponse[]>(
      qs ? `/v1/operations/outbox?${qs}` : "/v1/operations/outbox",
      {
        ...opts,
        method: "GET",
      }
    );
  },

  listWebhookDeliveries: (opts?: GatewayCallOptions) =>
    callGateway<WebhookDeliveryLogResponse[]>("/v1/operations/webhook-deliveries", {
      ...opts,
      method: "GET",
    }),

  listDlqEvents: (opts?: GatewayCallOptions) =>
    callGateway<DlqEventResponse[]>("/v1/operations/dlq", {
      ...opts,
      method: "GET",
    }),

  replayDlqEvent: (dlqEventId: string, opts?: GatewayCallOptions) =>
    callGateway<DlqEventResponse>(`/v1/operations/dlq/${dlqEventId}/replay`, {
      ...opts,
      method: "POST",
    }),

  testDummyWebhookSuccess: (payload: Record<string, unknown>, opts?: GatewayCallOptions) =>
    callGateway<void>("/webhook/success", {
      ...opts,
      authMode: "public",
      method: "POST",
      body: payload,
    }),
};
