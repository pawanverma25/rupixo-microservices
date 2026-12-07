import type {
  OrderStatus,
  PaymentMethod,
  PaymentResponse,
  PaymentStatus,
  ReceivedWebhookEvent,
  RefundResponse,
  RefundStatus,
} from "./types";
import type { MerchantWorkspaceState } from "./workspace-store";

const VALID_PAYMENT_STATUSES = new Set<PaymentStatus>([
  "CREATED",
  "AUTHORIZING",
  "AUTHORIZED",
  "CAPTURING",
  "CAPTURED",
  "FAILED",
  "CANCELLED",
  "REFUNDED",
  "PARTIALLY_REFUNDED",
  "SETTLED",
  "AUTH_EXPIRED",
]);

const VALID_REFUND_STATUSES = new Set<RefundStatus>([
  "PENDING",
  "PROCESSING",
  "PROCESSED",
  "FAILED",
]);

const VALID_PAYMENT_METHODS = new Set<PaymentMethod>([
  "CARD",
  "NET_BANKING",
  "UPI",
  "WALLET",
]);

function paymentStatusRank(status: PaymentStatus): number {
  switch (status) {
    case "CREATED":
      return 0;
    case "AUTHORIZING":
      return 1;
    case "AUTHORIZED":
      return 2;
    case "CAPTURING":
      return 3;
    case "CAPTURED":
    case "FAILED":
    case "CANCELLED":
    case "AUTH_EXPIRED":
      return 4;
    case "SETTLED":
      return 5;
    case "PARTIALLY_REFUNDED":
      return 6;
    case "REFUNDED":
      return 7;
  }
}

function refundStatusRank(status: RefundStatus): number {
  switch (status) {
    case "PENDING":
      return 0;
    case "PROCESSING":
      return 1;
    case "PROCESSED":
    case "FAILED":
      return 2;
  }
}

function orderStatusRank(status: OrderStatus): number {
  switch (status) {
    case "CREATED":
      return 0;
    case "ATTEMPTED":
      return 1;
    case "PAID":
    case "CANCELLED":
      return 2;
  }
}

function asNonEmptyString(val: unknown): string | undefined {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : undefined;
}

function asPaymentStatus(val: unknown): PaymentStatus | undefined {
  return typeof val === "string" && VALID_PAYMENT_STATUSES.has(val as PaymentStatus)
    ? (val as PaymentStatus)
    : undefined;
}

function asRefundStatus(val: unknown): RefundStatus | undefined {
  return typeof val === "string" && VALID_REFUND_STATUSES.has(val as RefundStatus)
    ? (val as RefundStatus)
    : undefined;
}

function asPaymentMethod(val: unknown): PaymentMethod | undefined {
  return typeof val === "string" && VALID_PAYMENT_METHODS.has(val as PaymentMethod)
    ? (val as PaymentMethod)
    : undefined;
}

function isCapturedOrLater(status: PaymentStatus): boolean {
  return (
    status === "CAPTURED" ||
    status === "SETTLED" ||
    status === "PARTIALLY_REFUNDED" ||
    status === "REFUNDED"
  );
}

export interface WebhookSyncResult {
  nextState: MerchantWorkspaceState;
  changed: boolean;
  updatedPayments: number;
  updatedOrders: number;
  updatedRefunds: number;
}

export function applyWebhookEventsToWorkspace(
  state: MerchantWorkspaceState,
  events: ReceivedWebhookEvent[],
  merchantId?: string | null
): WebhookSyncResult {
  if (!events.length) {
    return {
      nextState: state,
      changed: false,
      updatedPayments: 0,
      updatedOrders: 0,
      updatedRefunds: 0,
    };
  }

  let orders = state.orders;
  let payments = state.payments;
  let refunds = state.refunds;

  const updatedPaymentIds = new Set<string>();
  const updatedOrderIds = new Set<string>();
  const updatedRefundIds = new Set<string>();

  const ensureOrdersCopied = () => {
    if (orders === state.orders) orders = [...state.orders];
  };
  const ensurePaymentsCopied = () => {
    if (payments === state.payments) payments = [...state.payments];
  };
  const ensureRefundsCopied = () => {
    if (refunds === state.refunds) refunds = [...state.refunds];
  };

  const advanceOrderStatus = (orderId: string | undefined, targetStatus: OrderStatus) => {
    if (!orderId) return;
    const idx = orders.findIndex((o) => o.id === orderId);
    if (idx === -1) return;
    const existing = orders[idx];
    if (orderStatusRank(targetStatus) > orderStatusRank(existing.status)) {
      ensureOrdersCopied();
      orders[idx] = { ...existing, status: targetStatus };
      updatedOrderIds.add(orderId);
    }
  };

  // GET /api/webhook-receiver returns newest-first; apply oldest-to-newest.
  for (let i = events.length - 1; i >= 0; i--) {
    const ev = events[i];
    const eventType = typeof ev.body?.eventType === "string" ? ev.body.eventType : "";
    const data = ev.body?.data;
    if (!eventType || !data || typeof data !== "object") continue;

    const eventMerchantId = asNonEmptyString(data.merchantId);
    if (merchantId && (!eventMerchantId || eventMerchantId !== merchantId)) {
      continue;
    }

    if (eventType === "ORDER_CANCELLED") {
      const orderId = asNonEmptyString(data.orderId);
      const orderStatus = asNonEmptyString(data.orderStatus);
      if (orderId && orderStatus === "CANCELLED") {
        advanceOrderStatus(orderId, "CANCELLED");
      }
      continue;
    }

    if (eventType === "PAYMENT_STATUS_UPDATED" || eventType === "PAYMENT_INITIATED") {
      const paymentId = asNonEmptyString(data.paymentId);
      const paymentStatus = asPaymentStatus(data.paymentStatus);
      const orderId = asNonEmptyString(data.orderId);
      const amountUnits = typeof data.amountUnits === "number" ? data.amountUnits : undefined;
      const amountCurrency = asNonEmptyString(data.amountCurrency);
      const paymentMethod = asPaymentMethod(data.paymentMethod);
      const errorCode = asNonEmptyString(data.errorCode);
      const errorDescription = asNonEmptyString(data.errorDescription);

      if (paymentId && paymentStatus) {
        const idx = payments.findIndex((p) => p.id === paymentId);
        if (idx !== -1) {
          const existing = payments[idx];
          const incomingRank = paymentStatusRank(paymentStatus);
          const existingRank = paymentStatusRank(existing.status);
          const shouldUpdateStatus = incomingRank > existingRank;
          const shouldAddError =
            paymentStatus === "FAILED" &&
            ((errorCode && !existing.errorCode) ||
              (errorDescription && !existing.errorDescription));

          if (shouldUpdateStatus || shouldAddError) {
            ensurePaymentsCopied();
            payments[idx] = {
              ...existing,
              status: shouldUpdateStatus ? paymentStatus : existing.status,
              capturedAt:
                paymentStatus === "CAPTURED" && !existing.capturedAt
                  ? ev.receivedAt
                  : existing.capturedAt,
              errorCode: errorCode ?? existing.errorCode,
              errorDescription: errorDescription ?? existing.errorDescription,
            };
            updatedPaymentIds.add(paymentId);
          }
        } else if (
          eventMerchantId &&
          (!merchantId || eventMerchantId === merchantId) &&
          orderId &&
          amountUnits !== undefined &&
          amountCurrency &&
          paymentMethod
        ) {
          const created: PaymentResponse = {
            id: paymentId,
            orderId,
            merchantId: eventMerchantId,
            amount: { amountUnits, currency: amountCurrency },
            status: paymentStatus,
            method: paymentMethod,
            errorCode,
            errorDescription,
            capturedAt: paymentStatus === "CAPTURED" ? ev.receivedAt : undefined,
            createdAt: ev.receivedAt,
          };
          ensurePaymentsCopied();
          payments.unshift(created);
          updatedPaymentIds.add(paymentId);
        }

        if (isCapturedOrLater(paymentStatus)) {
          advanceOrderStatus(orderId, "PAID");
        } else if (
          paymentStatus === "AUTHORIZING" ||
          paymentStatus === "AUTHORIZED" ||
          paymentStatus === "FAILED"
        ) {
          advanceOrderStatus(orderId, "ATTEMPTED");
        }
      }
      continue;
    }

    if (eventType === "REFUND_STATUS_UPDATED" || eventType === "REFUND_INITIATED") {
      const refundId = asNonEmptyString(data.refundId);
      const paymentId = asNonEmptyString(data.paymentId);
      const orderId = asNonEmptyString(data.orderId);
      const refundStatus = asRefundStatus(data.refundStatus);
      const paymentStatus = asPaymentStatus(data.paymentStatus);
      const amountUnits = typeof data.amountUnits === "number" ? data.amountUnits : undefined;
      const amountCurrency = asNonEmptyString(data.amountCurrency);
      const bankReference = asNonEmptyString(data.bankReference);
      const errorCode = asNonEmptyString(data.errorCode);
      const errorDescription = asNonEmptyString(data.errorDescription);
      const reason = asNonEmptyString(data.reason);

      if (refundId && refundStatus) {
        const idx = refunds.findIndex((r) => r.id === refundId);
        if (idx !== -1) {
          const existing = refunds[idx];
          const incomingRank = refundStatusRank(refundStatus);
          const existingRank = refundStatusRank(existing.status);
          const shouldUpdateStatus = incomingRank > existingRank;
          const shouldMergeMeta =
            (bankReference && bankReference !== existing.bankReference) ||
            (errorCode && errorCode !== existing.errorCode) ||
            (errorDescription && errorDescription !== existing.errorDescription);

          if (shouldUpdateStatus || shouldMergeMeta) {
            ensureRefundsCopied();
            refunds[idx] = {
              ...existing,
              status: shouldUpdateStatus ? refundStatus : existing.status,
              bankReference: bankReference ?? existing.bankReference,
              errorCode: errorCode ?? existing.errorCode,
              errorDescription: errorDescription ?? existing.errorDescription,
              processedAt:
                refundStatus === "PROCESSED" && !existing.processedAt
                  ? ev.receivedAt
                  : existing.processedAt,
            };
            updatedRefundIds.add(refundId);
          }
        } else if (
          eventMerchantId &&
          (!merchantId || eventMerchantId === merchantId) &&
          paymentId &&
          amountUnits !== undefined &&
          amountCurrency
        ) {
          const created: RefundResponse = {
            id: refundId,
            paymentId,
            merchantId: eventMerchantId,
            amount: { amountUnits, currency: amountCurrency },
            status: refundStatus,
            bankReference,
            errorCode,
            errorDescription,
            reason,
            processedAt: refundStatus === "PROCESSED" ? ev.receivedAt : undefined,
            createdAt: ev.receivedAt,
          };
          ensureRefundsCopied();
          refunds.unshift(created);
          updatedRefundIds.add(refundId);
        }
      }

      const inferredPaymentStatus: PaymentStatus | undefined =
        paymentStatus ?? (refundId && refundStatus ? "CAPTURED" : undefined);

      if (paymentId && inferredPaymentStatus) {
        const pIdx = payments.findIndex((p) => p.id === paymentId);
        if (pIdx !== -1) {
          const existing = payments[pIdx];
          if (paymentStatusRank(inferredPaymentStatus) > paymentStatusRank(existing.status)) {
            ensurePaymentsCopied();
            payments[pIdx] = {
              ...existing,
              status: inferredPaymentStatus,
              capturedAt:
                isCapturedOrLater(inferredPaymentStatus) && !existing.capturedAt
                  ? ev.receivedAt
                  : existing.capturedAt,
            };
            updatedPaymentIds.add(paymentId);
          }
        }
      }

      if (orderId && inferredPaymentStatus && isCapturedOrLater(inferredPaymentStatus)) {
        advanceOrderStatus(orderId, "PAID");
      }
    }
  }

  const changed =
    orders !== state.orders || payments !== state.payments || refunds !== state.refunds;

  return {
    nextState: changed ? { ...state, orders, payments, refunds } : state,
    changed,
    updatedPayments: updatedPaymentIds.size,
    updatedOrders: updatedOrderIds.size,
    updatedRefunds: updatedRefundIds.size,
  };
}

export function applyRefundToWorkspace(
  state: MerchantWorkspaceState,
  refund: RefundResponse
): MerchantWorkspaceState {
  const refunds = [refund, ...state.refunds.filter((r) => r.id !== refund.id)];
  const processedUnits = refunds
    .filter((r) => r.paymentId === refund.paymentId && r.status === "PROCESSED")
    .reduce((acc, r) => acc + r.amount.amountUnits, 0);

  let affectedOrderId: string | undefined;
  const payments = state.payments.map((p) => {
    if (p.id !== refund.paymentId) return p;
    affectedOrderId = p.orderId;

    let targetStatus: PaymentStatus | null = null;
    if (processedUnits > 0 && p.amount.amountUnits > 0 && processedUnits >= p.amount.amountUnits) {
      targetStatus = "REFUNDED";
    } else if (processedUnits > 0) {
      targetStatus = "PARTIALLY_REFUNDED";
    } else if (paymentStatusRank(p.status) < paymentStatusRank("CAPTURED")) {
      targetStatus = "CAPTURED";
    }

    if (targetStatus && paymentStatusRank(targetStatus) > paymentStatusRank(p.status)) {
      return {
        ...p,
        status: targetStatus,
        capturedAt: p.capturedAt ?? new Date().toISOString(),
      };
    }
    return p;
  });

  const orders = affectedOrderId
    ? state.orders.map((o) =>
        o.id === affectedOrderId && (o.status === "CREATED" || o.status === "ATTEMPTED")
          ? { ...o, status: "PAID" as const }
          : o
      )
    : state.orders;

  return {
    ...state,
    orders,
    payments,
    refunds,
  };
}
