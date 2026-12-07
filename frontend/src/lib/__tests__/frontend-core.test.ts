import test from "node:test";
import assert from "node:assert/strict";
import {
  detectCardBrand,
  formatMoney,
  isValidCvv,
  isValidLuhn,
  isValidUuid,
  parseJsonObject,
} from "../format.ts";
import {
  decodeJwtPayload,
  isAllowedGatewayPath,
  safeJsonParse,
  shouldUseSecureCookie,
} from "../server/gateway-config.ts";
import { applyRefundToWorkspace, applyWebhookEventsToWorkspace } from "../webhook-sync.ts";
import type { MerchantWorkspaceState } from "../workspace-store.ts";
import type { ReceivedWebhookEvent } from "../types.ts";

function makeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.fakesig`;
}

test("isValidLuhn validates card numbers accurately", () => {
  assert.equal(isValidLuhn("4111111111111111"), true);
  assert.equal(isValidLuhn("5500000000000004"), true);
  assert.equal(isValidLuhn("378282246310005"), true);
  assert.equal(isValidLuhn("4111111111111112"), false);
  assert.equal(isValidLuhn("4000000000003"), false);
  assert.equal(isValidLuhn("1234"), false);
});

test("detectCardBrand matches VaultServiceImpl rules", () => {
  assert.equal(detectCardBrand("4111111111111111"), "VISA");
  assert.equal(detectCardBrand("5500000000000004"), "MASTERCARD");
  assert.equal(detectCardBrand("2221000000000009"), "MASTERCARD");
  assert.equal(detectCardBrand("378282246310005"), "AMEX");
  assert.equal(detectCardBrand("340000000000009"), "AMEX");
  assert.equal(detectCardBrand("6070950000000002"), "RUPAY");
});

test("formatMoney formats minor units cleanly", () => {
  const formatted = formatMoney(49900, "INR");
  assert.match(formatted, /499\.00/);
  assert.match(formatMoney(10050, "XYZ"), /XYZ\s+100\.50/);
  assert.equal(formatMoney(10050, "INVALID"), "INVALID 100.50");
});

test("isValidUuid validates UUIDs and rejects invalid strings", () => {
  assert.equal(isValidUuid("550e8400-e29b-41d4-a716-446655440000"), true);
  assert.equal(isValidUuid("not-a-uuid"), false);
  assert.equal(isValidUuid(""), false);
});

test("isAllowedGatewayPath allows public/merchant routes and blocks /internal and traversal", () => {
  assert.equal(isAllowedGatewayPath("/v1/auth/login"), true);
  assert.equal(isAllowedGatewayPath("/v1/merchants/me"), true);
  assert.equal(isAllowedGatewayPath("/v1/merchants/me/activate-sandbox"), true);
  assert.equal(isAllowedGatewayPath("/v1/merchants/customers"), true);
  assert.equal(isAllowedGatewayPath("/v1/merchants/api-keys"), true);
  assert.equal(isAllowedGatewayPath("/v1/merchants/webhooks/123"), true);
  assert.equal(isAllowedGatewayPath("/v1/orders"), true);
  assert.equal(isAllowedGatewayPath("/v1/payment"), true);
  assert.equal(isAllowedGatewayPath("/v1/payments/123/refunds"), true);
  assert.equal(isAllowedGatewayPath("/v1/vault/tokenize"), true);
  assert.equal(isAllowedGatewayPath("/v1/vault/tokens"), true);
  assert.equal(isAllowedGatewayPath("/v1/operations/settlements"), true);
  assert.equal(isAllowedGatewayPath("/v1/operations/dlq/123/replay"), true);
  assert.equal(isAllowedGatewayPath("/v1/checkout/123"), true);
  assert.equal(isAllowedGatewayPath("/webhook/success"), true);
  assert.equal(isAllowedGatewayPath("/actuator/health"), true);

  assert.equal(isAllowedGatewayPath("/internal/merchants/active-ids"), false);
  assert.equal(isAllowedGatewayPath("/internal/vault/charge"), false);
  assert.equal(isAllowedGatewayPath("/v1/orders/../internal/merchants"), false);
  assert.equal(isAllowedGatewayPath("/v1/orders://evil.com"), false);
  assert.equal(isAllowedGatewayPath("v1/orders"), false);
  // Regression checks for prefix boundary & encoding/injection bypasses
  assert.equal(isAllowedGatewayPath("/v1/orders-evil"), false);
  assert.equal(isAllowedGatewayPath("/v1/payment-evil"), false);
  assert.equal(isAllowedGatewayPath("/actuator/healthz"), false);
  assert.equal(isAllowedGatewayPath("/v1/orders/internal"), false);
  assert.equal(isAllowedGatewayPath("/v1/orders\\..\\internal"), false);
  assert.equal(isAllowedGatewayPath("/v1/orders/%2e%2e/internal"), false);
  assert.equal(isAllowedGatewayPath("/v1/orders?foo=bar"), false);
  assert.equal(isAllowedGatewayPath("/v1/orders#frag"), false);
  assert.equal(isAllowedGatewayPath("/v1/orders//sub"), false);
});

test("shouldUseSecureCookie respects protocol and x-forwarded-proto", () => {
  assert.equal(shouldUseSecureCookie(new Request("http://localhost:3000/api/session/login")), false);
  assert.equal(shouldUseSecureCookie(new Request("http://127.0.0.1:3000/api/session/login")), false);
  assert.equal(shouldUseSecureCookie(new Request("https://console.rupixo.dev/api/session/login")), true);
  assert.equal(
    shouldUseSecureCookie(
      new Request("http://127.0.0.1:3000/api/session/login", {
        headers: { "x-forwarded-proto": "https" },
      })
    ),
    true
  );
});

test("isValidCvv and parseJsonObject validate input strictly", () => {
  assert.equal(isValidCvv("123"), true);
  assert.equal(isValidCvv("1234"), true);
  assert.equal(isValidCvv("12a"), false);
  assert.equal(isValidCvv("12"), false);

  assert.deepEqual(parseJsonObject('{"source":"ui"}'), { ok: true, value: { source: "ui" } });
  assert.equal(parseJsonObject("[1,2,3]").ok, false);
  assert.equal(parseJsonObject('"hello"').ok, false);
  assert.equal(parseJsonObject("123").ok, false);
  assert.equal(parseJsonObject("null").ok, false);
  assert.equal(parseJsonObject("{bad").ok, false);
});

test("decodeJwtPayload parses valid unexpired JWT and rejects expired/malformed JWT", () => {
  const futureExp = Math.floor(Date.now() / 1000) + 3600;
  const validToken = makeJwt({
    sub: "merchant@acme.in",
    merchantId: "550e8400-e29b-41d4-a716-446655440000",
    role: "OWNER",
    exp: futureExp,
  });
  const decoded = decodeJwtPayload(validToken);
  assert.ok(decoded);
  assert.equal(decoded.email, "merchant@acme.in");
  assert.equal(decoded.merchantId, "550e8400-e29b-41d4-a716-446655440000");
  assert.equal(decoded.role, "OWNER");

  const expiredToken = makeJwt({
    sub: "merchant@acme.in",
    merchantId: "550e8400-e29b-41d4-a716-446655440000",
    exp: Math.floor(Date.now() / 1000) - 60,
  });
  assert.equal(decodeJwtPayload(expiredToken), null);
  assert.equal(decodeJwtPayload("bad.token"), null);
});

test("safeJsonParse handles JSON and non-JSON payloads", () => {
  assert.deepEqual(safeJsonParse('{"ok":true}'), { ok: true });
  assert.deepEqual(safeJsonParse("plain text"), { raw: "plain text" });
  assert.equal(safeJsonParse(""), null);
});

function makeWorkspaceState(
  overrides: Partial<MerchantWorkspaceState> = {}
): MerchantWorkspaceState {
  return {
    orders: [],
    payments: [],
    refunds: [],
    vaultTokens: [],
    webhookSecrets: {},
    activeApiKey: null,
    authMode: "jwt",
    apiLogs: [],
    ...overrides,
  };
}

function makeWebhookEvent(
  eventType: string,
  data: Record<string, unknown>,
  receivedAt = "2026-12-07T00:05:00.000Z"
): ReceivedWebhookEvent {
  const body = { eventType, data };
  return {
    id: `ev-${Math.random().toString(36).slice(2)}`,
    receivedAt,
    signature: null,
    headers: {},
    body,
    rawBody: JSON.stringify(body),
  };
}

test("applyWebhookEventsToWorkspace handles empty events cleanly", () => {
  const state = makeWorkspaceState();
  const res = applyWebhookEventsToWorkspace(state, [], "m-1");
  assert.equal(res.changed, false);
  assert.equal(res.nextState, state);
  assert.equal(res.updatedPayments, 0);
  assert.equal(res.updatedOrders, 0);
  assert.equal(res.updatedRefunds, 0);
});

test("applyWebhookEventsToWorkspace transitions AUTHORIZING payment to CAPTURED and order to PAID", () => {
  const state = makeWorkspaceState({
    orders: [
      {
        id: "ord-1",
        merchantId: "m-1",
        customerId: null,
        amount: { amountUnits: 49900, currency: "INR" },
        receipt: "rcpt_1",
        status: "ATTEMPTED",
        attempts: 1,
        notes: null,
        expiresAt: "2026-12-08T00:00:00.000Z",
        createdAt: "2026-12-07T00:00:00.000Z",
      },
    ],
    payments: [
      {
        id: "pay-1",
        orderId: "ord-1",
        merchantId: "m-1",
        amount: { amountUnits: 49900, currency: "INR" },
        status: "AUTHORIZING",
        method: "UPI",
        createdAt: "2026-12-07T00:00:01.000Z",
      },
    ],
  });

  // Newest-first as returned by GET /api/webhook-receiver
  const events: ReceivedWebhookEvent[] = [
    makeWebhookEvent(
      "PAYMENT_STATUS_UPDATED",
      {
        orderId: "ord-1",
        paymentId: "pay-1",
        merchantId: "m-1",
        paymentStatus: "CAPTURED",
        amountUnits: 49900,
        amountCurrency: "INR",
        paymentMethod: "UPI",
      },
      "2026-12-07T00:00:06.000Z"
    ),
    makeWebhookEvent(
      "PAYMENT_INITIATED",
      {
        orderId: "ord-1",
        paymentId: "pay-1",
        merchantId: "m-1",
        paymentStatus: "AUTHORIZING",
        amountUnits: 49900,
        amountCurrency: "INR",
        paymentMethod: "UPI",
      },
      "2026-12-07T00:00:01.000Z"
    ),
  ];

  const res = applyWebhookEventsToWorkspace(state, events, "m-1");
  assert.equal(res.changed, true);
  assert.equal(res.updatedPayments, 1);
  assert.equal(res.updatedOrders, 1);
  assert.equal(res.nextState.payments[0].status, "CAPTURED");
  assert.equal(res.nextState.payments[0].capturedAt, "2026-12-07T00:00:06.000Z");
  assert.equal(res.nextState.orders[0].status, "PAID");
});

test("applyWebhookEventsToWorkspace applies REFUND_STATUS_UPDATED chronologically without regressing", () => {
  const state = makeWorkspaceState({
    orders: [
      {
        id: "ord-2",
        merchantId: "m-1",
        customerId: null,
        amount: { amountUnits: 10000, currency: "INR" },
        receipt: "rcpt_2",
        status: "ATTEMPTED",
        attempts: 1,
        notes: null,
        expiresAt: "2026-12-08T00:00:00.000Z",
        createdAt: "2026-12-07T00:00:00.000Z",
      },
    ],
    payments: [
      {
        id: "pay-2",
        orderId: "ord-2",
        merchantId: "m-1",
        amount: { amountUnits: 10000, currency: "INR" },
        status: "AUTHORIZING",
        method: "NET_BANKING",
        createdAt: "2026-12-07T00:00:01.000Z",
      },
    ],
    refunds: [
      {
        id: "ref-2",
        paymentId: "pay-2",
        merchantId: "m-1",
        amount: { amountUnits: 4000, currency: "INR" },
        status: "PENDING",
        reason: "Partial return",
        createdAt: "2026-12-07T00:00:10.000Z",
      },
    ],
  });

  // Newest-first
  const events: ReceivedWebhookEvent[] = [
    makeWebhookEvent(
      "REFUND_STATUS_UPDATED",
      {
        refundId: "ref-2",
        paymentId: "pay-2",
        orderId: "ord-2",
        merchantId: "m-1",
        refundStatus: "PROCESSED",
        amountUnits: 4000,
        amountCurrency: "INR",
        paymentStatus: "PARTIALLY_REFUNDED",
        bankReference: "SIM_RFND_BNK_123",
      },
      "2026-12-07T00:00:15.000Z"
    ),
    makeWebhookEvent(
      "PAYMENT_STATUS_UPDATED",
      {
        orderId: "ord-2",
        paymentId: "pay-2",
        merchantId: "m-1",
        paymentStatus: "CAPTURED",
        amountUnits: 10000,
        amountCurrency: "INR",
        paymentMethod: "NET_BANKING",
      },
      "2026-12-07T00:00:06.000Z"
    ),
  ];

  const res = applyWebhookEventsToWorkspace(state, events, "m-1");
  assert.equal(res.changed, true);
  assert.equal(res.nextState.payments[0].status, "PARTIALLY_REFUNDED");
  assert.equal(res.nextState.refunds[0].status, "PROCESSED");
  assert.equal(res.nextState.refunds[0].bankReference, "SIM_RFND_BNK_123");
  assert.equal(res.nextState.orders[0].status, "PAID");
});

test("applyWebhookEventsToWorkspace ignores foreign merchant events and incomplete dummy deliveries", () => {
  const state = makeWorkspaceState();
  const events: ReceivedWebhookEvent[] = [
    makeWebhookEvent("PAYMENT_STATUS_UPDATED", {
      paymentId: "00000000-0000-0000-0000-000000000001",
      paymentStatus: "CAPTURED",
      amountUnits: 49900,
      amountCurrency: "INR",
    }),
    makeWebhookEvent("PAYMENT_STATUS_UPDATED", {
      orderId: "ord-other",
      paymentId: "pay-other",
      merchantId: "m-other",
      paymentStatus: "CAPTURED",
      amountUnits: 1000,
      amountCurrency: "INR",
      paymentMethod: "UPI",
    }),
  ];

  const res = applyWebhookEventsToWorkspace(state, events, "m-1");
  assert.equal(res.changed, false);
  assert.equal(res.nextState.payments.length, 0);
});

test("applyWebhookEventsToWorkspace records FAILED payment error without marking order PAID", () => {
  const state = makeWorkspaceState({
    orders: [
      {
        id: "ord-fail",
        merchantId: "m-1",
        customerId: null,
        amount: { amountUnits: 5000, currency: "INR" },
        receipt: "rcpt_fail",
        status: "ATTEMPTED",
        attempts: 1,
        notes: null,
        expiresAt: "2026-12-08T00:00:00.000Z",
        createdAt: "2026-12-07T00:00:00.000Z",
      },
    ],
    payments: [
      {
        id: "pay-fail",
        orderId: "ord-fail",
        merchantId: "m-1",
        amount: { amountUnits: 5000, currency: "INR" },
        status: "AUTHORIZING",
        method: "UPI",
        createdAt: "2026-12-07T00:00:01.000Z",
      },
    ],
  });

  const events: ReceivedWebhookEvent[] = [
    makeWebhookEvent("PAYMENT_STATUS_UPDATED", {
      orderId: "ord-fail",
      paymentId: "pay-fail",
      merchantId: "m-1",
      paymentStatus: "FAILED",
      amountUnits: 5000,
      amountCurrency: "INR",
      paymentMethod: "UPI",
      errorCode: "SIMULATED_BANK_ERROR_CODE",
      errorDescription: "Simulated bank error message",
    }),
  ];

  const res = applyWebhookEventsToWorkspace(state, events, "m-1");
  assert.equal(res.changed, true);
  assert.equal(res.nextState.payments[0].status, "FAILED");
  assert.equal(res.nextState.payments[0].errorCode, "SIMULATED_BANK_ERROR_CODE");
  assert.equal(res.nextState.orders[0].status, "ATTEMPTED");
});

test("applyWebhookEventsToWorkspace does not overwrite mutually exclusive terminal statuses at the same rank", () => {
  const state = makeWorkspaceState({
    payments: [
      {
        id: "pay-cap",
        orderId: "ord-cap",
        merchantId: "m-1",
        amount: { amountUnits: 5000, currency: "INR" },
        status: "CAPTURED",
        method: "UPI",
        createdAt: "2026-12-07T00:00:01.000Z",
      },
    ],
    refunds: [
      {
        id: "ref-proc",
        paymentId: "pay-cap",
        merchantId: "m-1",
        amount: { amountUnits: 5000, currency: "INR" },
        status: "PROCESSED",
        createdAt: "2026-12-07T00:00:02.000Z",
      },
    ],
  });

  const events: ReceivedWebhookEvent[] = [
    makeWebhookEvent("PAYMENT_STATUS_UPDATED", {
      orderId: "ord-cap",
      paymentId: "pay-cap",
      merchantId: "m-1",
      paymentStatus: "FAILED",
      amountUnits: 5000,
      amountCurrency: "INR",
      paymentMethod: "UPI",
    }),
    makeWebhookEvent("REFUND_STATUS_UPDATED", {
      refundId: "ref-proc",
      paymentId: "pay-cap",
      orderId: "ord-cap",
      merchantId: "m-1",
      refundStatus: "FAILED",
      amountUnits: 5000,
      amountCurrency: "INR",
    }),
  ];

  const res = applyWebhookEventsToWorkspace(state, events, "m-1");
  assert.equal(res.changed, false);
  assert.equal(res.nextState.payments[0].status, "CAPTURED");
  assert.equal(res.nextState.refunds[0].status, "PROCESSED");
});

test("applyWebhookEventsToWorkspace advances AUTHORIZING payment and order on REFUND_INITIATED without paymentStatus", () => {
  const state = makeWorkspaceState({
    orders: [
      {
        id: "ord-ri",
        merchantId: "m-1",
        customerId: null,
        amount: { amountUnits: 12000, currency: "INR" },
        receipt: "rcpt_ri",
        status: "ATTEMPTED",
        attempts: 1,
        notes: null,
        expiresAt: "2026-12-08T00:00:00.000Z",
        createdAt: "2026-12-07T00:00:00.000Z",
      },
    ],
    payments: [
      {
        id: "pay-ri",
        orderId: "ord-ri",
        merchantId: "m-1",
        amount: { amountUnits: 12000, currency: "INR" },
        status: "AUTHORIZING",
        method: "UPI",
        createdAt: "2026-12-07T00:00:01.000Z",
      },
    ],
  });

  const events: ReceivedWebhookEvent[] = [
    makeWebhookEvent(
      "REFUND_INITIATED",
      {
        refundId: "ref-ri",
        paymentId: "pay-ri",
        orderId: "ord-ri",
        merchantId: "m-1",
        refundStatus: "PENDING",
        amountUnits: 5000,
        amountCurrency: "INR",
        reason: "Customer requested partial refund",
      },
      "2026-12-07T00:00:10.000Z"
    ),
  ];

  const res = applyWebhookEventsToWorkspace(state, events, "m-1");
  assert.equal(res.changed, true);
  assert.equal(res.nextState.payments[0].status, "CAPTURED");
  assert.equal(res.nextState.orders[0].status, "PAID");
  assert.equal(res.nextState.refunds.length, 1);
  assert.equal(res.nextState.refunds[0].status, "PENDING");
});

test("applyWebhookEventsToWorkspace handles ORDER_CANCELLED and ignores events missing merchantId when scoped", () => {
  const state = makeWorkspaceState({
    orders: [
      {
        id: "ord-c1",
        merchantId: "m-1",
        customerId: null,
        amount: { amountUnits: 5000, currency: "INR" },
        receipt: "rcpt_c1",
        status: "ATTEMPTED",
        attempts: 1,
        notes: null,
        expiresAt: "2026-12-08T00:00:00.000Z",
        createdAt: "2026-12-07T00:00:00.000Z",
      },
    ],
  });

  const unscoped = makeWebhookEvent("ORDER_CANCELLED", {
    orderId: "ord-c1",
    orderStatus: "CANCELLED",
  });
  assert.equal(applyWebhookEventsToWorkspace(state, [unscoped], "m-1").changed, false);

  const scoped = makeWebhookEvent("ORDER_CANCELLED", {
    orderId: "ord-c1",
    merchantId: "m-1",
    orderStatus: "CANCELLED",
  });
  const res = applyWebhookEventsToWorkspace(state, [scoped], "m-1");
  assert.equal(res.changed, true);
  assert.equal(res.nextState.orders[0].status, "CANCELLED");
});

test("applyRefundToWorkspace advances AUTHORIZING -> CAPTURED on PENDING refund and PARTIALLY_REFUNDED / REFUNDED on PROCESSED", () => {
  const base = makeWorkspaceState({
    orders: [
      {
        id: "ord-r",
        merchantId: "m-1",
        customerId: null,
        amount: { amountUnits: 10000, currency: "INR" },
        receipt: "rcpt_r",
        status: "ATTEMPTED",
        attempts: 1,
        notes: null,
        expiresAt: "2026-12-08T00:00:00.000Z",
        createdAt: "2026-12-07T00:00:00.000Z",
      },
    ],
    payments: [
      {
        id: "pay-r",
        orderId: "ord-r",
        merchantId: "m-1",
        amount: { amountUnits: 10000, currency: "INR" },
        status: "AUTHORIZING",
        method: "CARD",
        createdAt: "2026-12-07T00:00:01.000Z",
      },
    ],
  });

  const s1 = applyRefundToWorkspace(base, {
    id: "rf-1",
    paymentId: "pay-r",
    merchantId: "m-1",
    amount: { amountUnits: 4000, currency: "INR" },
    status: "PENDING",
    createdAt: "2026-12-07T00:00:07.000Z",
  });
  assert.equal(s1.payments[0].status, "CAPTURED");
  assert.equal(s1.orders[0].status, "PAID");

  const s2 = applyRefundToWorkspace(s1, {
    id: "rf-1",
    paymentId: "pay-r",
    merchantId: "m-1",
    amount: { amountUnits: 4000, currency: "INR" },
    status: "PROCESSED",
    createdAt: "2026-12-07T00:00:07.000Z",
    processedAt: "2026-12-07T00:00:12.000Z",
  });
  assert.equal(s2.payments[0].status, "PARTIALLY_REFUNDED");

  const s3 = applyRefundToWorkspace(s2, {
    id: "rf-2",
    paymentId: "pay-r",
    merchantId: "m-1",
    amount: { amountUnits: 6000, currency: "INR" },
    status: "PROCESSED",
    createdAt: "2026-12-07T00:00:15.000Z",
    processedAt: "2026-12-07T00:00:20.000Z",
  });
  assert.equal(s3.payments[0].status, "REFUNDED");
});

test("applyRefundToWorkspace promotes CAPTURING to CAPTURED without touching FAILED payments", () => {
  const state = makeWorkspaceState({
    orders: [
      {
        id: "ord-cap2",
        merchantId: "m-1",
        customerId: null,
        amount: { amountUnits: 5000, currency: "INR" },
        receipt: "rcpt_cap2",
        status: "ATTEMPTED",
        attempts: 1,
        notes: null,
        expiresAt: "2026-12-08T00:00:00.000Z",
        createdAt: "2026-12-07T00:00:00.000Z",
      },
    ],
    payments: [
      {
        id: "pay-cap2",
        orderId: "ord-cap2",
        merchantId: "m-1",
        amount: { amountUnits: 5000, currency: "INR" },
        status: "CAPTURING",
        method: "UPI",
        createdAt: "2026-12-07T00:00:01.000Z",
      },
      {
        id: "pay-failed2",
        orderId: "ord-cap2",
        merchantId: "m-1",
        amount: { amountUnits: 5000, currency: "INR" },
        status: "FAILED",
        method: "UPI",
        createdAt: "2026-12-07T00:00:00.000Z",
      },
    ],
  });

  const s1 = applyRefundToWorkspace(state, {
    id: "rf-cap2",
    paymentId: "pay-cap2",
    merchantId: "m-1",
    amount: { amountUnits: 2000, currency: "INR" },
    status: "PENDING",
    createdAt: "2026-12-07T00:00:10.000Z",
  });
  assert.equal(s1.payments[0].status, "CAPTURED");
  assert.equal(s1.orders[0].status, "PAID");

  const s2 = applyRefundToWorkspace(s1, {
    id: "rf-f2",
    paymentId: "pay-failed2",
    merchantId: "m-1",
    amount: { amountUnits: 2000, currency: "INR" },
    status: "PENDING",
    createdAt: "2026-12-07T00:00:11.000Z",
  });
  assert.equal(s2.payments[1].status, "FAILED");
});
