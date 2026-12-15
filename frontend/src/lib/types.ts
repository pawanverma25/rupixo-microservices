export type BusinessType =
  | "LLP"
  | "PROPRIETORSHIP"
  | "PARTNERSHIP"
  | "PRIVATE_LIMITED"
  | "PUBLIC_LIMITED"
  | "TRUST";

export type MerchantStatus = "PENDING_KYC" | "ACTIVE" | "SUSPENDED";

export type Environment = "TEST" | "LIVE";

export type OrderStatus = "CREATED" | "ATTEMPTED" | "PAID" | "CANCELLED";

export type PaymentMethod = "CARD" | "NET_BANKING" | "UPI" | "WALLET";

export type PaymentStatus =
  | "CREATED"
  | "AUTHORIZING"
  | "AUTHORIZED"
  | "CAPTURING"
  | "CAPTURED"
  | "FAILED"
  | "CANCELLED"
  | "REFUNDED"
  | "PARTIALLY_REFUNDED"
  | "SETTLED"
  | "AUTH_EXPIRED";

export type RefundStatus = "PENDING" | "PROCESSING" | "PROCESSED" | "FAILED";

export type RefundEvent = "CREATED" | "PROCESS_ATTEMPT" | "PROCESS_SUCCESS" | "PROCESS_FAIL";

export type OutboxStatus = "PENDING" | "PUBLISHED" | "FAILED";

export type EventAggregateType = "PAYMENT" | "ORDER" | "REFUND" | "SETTLEMENT";

export type CardBrand = "VISA" | "MASTERCARD" | "RUPAY" | "AMEX";

export type SettlementStatus = "INITIATED" | "TRANSFER_PENDING" | "PROCESSED" | "FAILED";

export type WebhookEventStatus = "PENDING" | "DELIVERED" | "FAILED" | "DEAD";

export type PaymentActor = "MERCHANT" | "CUSTOMER" | "PROCESSOR" | "SYSTEM";

export type PaymentEvent =
  | "AUTHORIZE_REQUEST"
  | "AUTHORIZE_SUCCESS"
  | "AUTHORIZE_FAIL"
  | "CAPTURE_REQUEST"
  | "CAPTURE_SUCCESS"
  | "CAPTURE_FAIL"
  | "CANCEL"
  | "REFUND_INIT"
  | "REFUND_COMPLETE"
  | "SETTLE"
  | "EXPIRE";

export interface Money {
  amountUnits: number;
  currency: string;
}

export interface ErrorResponse {
  errorCode: string;
  errorDescription: string;
  timestamp?: string;
}

export interface MerchantResponse {
  id: string;
  name: string;
  email: string;
  businessName: string | null;
  businessType: BusinessType | null;
  merchantStatus: MerchantStatus;
}

export interface MerchantProfileResponse {
  id: string;
  name: string;
  email: string;
  contactNumber: string | null;
  businessName: string | null;
  businessType: BusinessType | null;
  websiteUrl: string | null;
  merchantStatus: MerchantStatus;
  gstId: string | null;
  panId: string | null;
  settlementBankAccount: string | null;
  settlementBankIfsc: string | null;
  settlementBankAccountHolderName: string | null;
  createdAt: string;
}

export interface UpdateMerchantProfileRequest {
  name?: string;
  contactNumber?: string;
  businessName?: string;
  businessType?: BusinessType;
  websiteUrl?: string;
  gstId?: string;
  panId?: string;
  settlementBankAccount?: string;
  settlementBankIfsc?: string;
  settlementBankAccountHolderName?: string;
}

export interface CustomerResponse {
  id: string;
  merchantId: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  createdAt: string;
}

export interface MerchantSignupRequest {
  name: string;
  email: string;
  password: string;
  businessName?: string;
  businessType?: BusinessType;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface SessionUser {
  email: string;
  merchantId: string;
  role: string;
  exp?: number;
  iat?: number;
}

export interface ApiKeyCreateResponse {
  id: string;
  keyId: string;
  keySecret: string;
  environment: Environment;
}

export interface ApiKeyResponse {
  id: string;
  keyId: string;
  environment: Environment;
  enabled: boolean;
  lastUsedAt: string | null;
  createdAt: string;
}

export interface WebhookConfigResponse {
  id: string;
  targetUrl: string;
  webhookSecret?: string;
  enabled: boolean;
  eventTypes: string | null;
}

export interface UpdateWebhookConfigRequest {
  targetUrl: string;
  eventTypes?: string;
}

export interface CreateOrderRequest {
  amount: Money;
  receipt?: string;
  notes?: Record<string, unknown>;
  expiresAt?: string;
  customerDetails?: {
    name?: string;
    email?: string;
    phone?: string;
  };
}

export interface OrderResponse {
  id: string;
  merchantId: string;
  customerId: string | null;
  amount: Money;
  receipt: string | null;
  status: OrderStatus;
  attempts: number;
  notes: Record<string, unknown> | null;
  expiresAt: string;
  createdAt: string;
}

export interface PaymentInitRequest {
  orderId: string;
  paymentMethod: PaymentMethod;
  methodDetails?: Record<string, unknown>;
}

export interface PaymentResponse {
  id: string;
  orderId: string;
  merchantId: string;
  amount: Money;
  status: PaymentStatus;
  method: PaymentMethod;
  methodDetails?: Record<string, unknown>;
  errorCode?: string;
  errorDescription?: string;
  capturedAt?: string;
  createdAt: string;
}

export interface CreateRefundRequest {
  amountUnits: number;
  reason: string;
  notes?: Record<string, unknown>;
}

export interface RefundResponse {
  id: string;
  paymentId: string;
  merchantId: string;
  amount: Money;
  status: RefundStatus;
  gatewayReference?: string;
  bankReference?: string;
  errorCode?: string;
  errorDescription?: string;
  reason?: string;
  notes?: Record<string, unknown>;
  processedAt?: string;
  createdAt: string;
}

export interface RefundTransitionResponse {
  id: string;
  fromStatus: RefundStatus | null;
  event: RefundEvent;
  toStatus: RefundStatus;
  actor: PaymentActor | null;
  occurredAt: string;
}

export interface RefundDetailResponse extends RefundResponse {
  transitions: RefundTransitionResponse[];
}

export interface TokenizeRequest {
  pan: string;
  cvv: string;
  expiryMonth: number;
  expiryYear: number;
  customerId?: string;
  cardHolderName?: string;
}

export interface TokenizeResponse {
  token: string;
  lastFour: string;
  brand: CardBrand;
  expiryMonth: number;
  expiryYear: number;
}

export interface SavedVaultToken extends TokenizeResponse {
  cardHolderName?: string;
  createdAt: string;
}

export interface ApiKeyCredentials {
  keyId: string;
  keySecret: string;
  environment?: Environment;
}

export interface ApiCallLog {
  id: string;
  timestamp: string;
  method: string;
  path: string;
  authMode: "jwt" | "apikey" | "public";
  status: number;
  durationMs: number;
  idempotencyKey?: string;
  rateLimitLimit?: string | null;
  rateLimitRemaining?: string | null;
  requestBody?: unknown;
  responseBody?: unknown;
}

export interface ReceivedWebhookEvent {
  id: string;
  receivedAt: string;
  signature: string | null;
  headers: Record<string, string>;
  body: {
    eventType?: string;
    data?: Record<string, unknown>;
    [key: string]: unknown;
  };
  rawBody: string;
}

export interface PaymentTransitionResponse {
  id: string;
  fromStatus: PaymentStatus | null;
  event: PaymentEvent;
  toStatus: PaymentStatus;
  actor: PaymentActor | null;
  occurredAt: string;
}

export interface PaymentDetailResponse extends PaymentResponse {
  bankReference?: string;
  processorReference?: string;
  authorizedAt?: string;
  failedAt?: string;
  refundedAt?: string;
  settledAt?: string;
  transitions: PaymentTransitionResponse[];
}

export interface CardTokenResponse {
  id: string;
  token: string;
  lastFour: string;
  bin: string;
  brand: CardBrand;
  expiryMonth: string;
  expiryYear: string;
  cardHolderName: string;
  customerId: string | null;
  createdAt: string;
}

export interface CheckoutSessionResponse {
  orderId: string;
  token: string;
  expiresAt: string;
  checkoutPath: string;
}

export interface CheckoutOrderResponse {
  orderId: string;
  merchantId: string;
  amount: Money;
  receipt: string | null;
  status: OrderStatus;
  notes: Record<string, unknown> | null;
  expiresAt: string;
  createdAt: string;
  payments: PaymentResponse[];
}

export interface CheckoutPayRequest {
  paymentMethod: PaymentMethod;
  methodDetails?: Record<string, unknown>;
}

export interface CheckoutTokenizeRequest {
  pan: string;
  cvv: string;
  expiryMonth: number;
  expiryYear: number;
  cardHolderName?: string;
}

export interface SettlementResponse {
  id: string;
  merchantId: string;
  grossAmount: Money | null;
  refundAmount: Money | null;
  feeAmount: Money | null;
  gstAmount: Money | null;
  netAmount: Money | null;
  status: SettlementStatus;
  bankReference: string | null;
  failureReason: string | null;
  processedAt: string | null;
  createdAt: string;
  paymentIds: string[];
}

export interface SandboxSettlementTriggerResponse {
  triggered: boolean;
  triggeredAt: string;
  settlements: SettlementResponse[];
}

export interface WebhookDeliveryLogResponse {
  id: string;
  merchantId: string;
  eventType: string;
  targetUrl: string;
  status: WebhookEventStatus;
  attempts: number;
  nextRetryAt: string | null;
  lastAttemptAt: string | null;
  lastResponseCode: number | null;
  lastResponseBody: string | null;
  deliveredAt: string | null;
  createdAt: string;
  payload: Record<string, unknown> | null;
}

export interface DlqEventResponse {
  id: string;
  merchantId: string;
  webhookEventId: string | null;
  finalError: string | null;
  payload: Record<string, unknown>;
  movedAt: string | null;
  replayedAt: string | null;
  createdAt: string;
}

export interface OutboxEventResponse {
  id: string;
  sourceService: string;
  aggregateType: EventAggregateType;
  aggregateId: string;
  eventType: string;
  status: OutboxStatus;
  attempts: number;
  lastError: string | null;
  publishedAt: string | null;
  createdAt: string;
  payload: Record<string, unknown>;
}
