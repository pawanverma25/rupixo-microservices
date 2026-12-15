# API Reference

All external API requests should go through `api-gateway-service` (`:8080`) or the Next.js BFF proxy (`/api/gateway/*`).

**Gateway Route Mappings (`GatewayRoutesConfig`):**
- `/v1/auth/**`, `/v1/merchants/**` → `merchant-service`
- `/v1/vault/**` → `vault-service`
- `/v1/operations/**` → `operations-service`
- `/v1/orders/**`, `/v1/payment/**`, `/v1/payments/**`, `/v1/checkout/**` → `payment-service`

**Authentication Modes:**
- **Public**: No `Authorization` header required (or uses signed `?token=` query parameter).
- **JWT**: `Authorization: Bearer <accessToken>` obtained from `POST /v1/auth/login`.
- **JWT / API Key**: Accepts either `Bearer <jwt>` or `Basic <base64(keyId:keySecret)>`. API Key requests are subject to sliding-window rate limiting (`429` with `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `Retry-After`).

---

## 1. `merchant-service`

### Authentication (`/v1/auth`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/v1/auth/signup` | Public | Register a new merchant (`PENDING_KYC`) and owner `AppUser` (`OWNER`). |
| `POST` | `/v1/auth/login` | Public | Authenticate via email/password (BCrypt) and return JWT `accessToken`. |

### Merchant Profile & Customers (`/v1/merchants`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/v1/merchants/me` | JWT / API Key | Get the authenticated merchant's profile and KYC status. |
| `PUT` | `/v1/merchants/me` | JWT / API Key | Update merchant business profile, KYC (`gstId`, `panId`), and settlement bank details. |
| `POST` | `/v1/merchants/me/activate-sandbox` | JWT / API Key | Transition a `PENDING_KYC` merchant to `ACTIVE` for sandbox testing (rejects `SUSPENDED`). |
| `GET` | `/v1/merchants/customers` | JWT / API Key | List non-deleted `Customer` records belonging to the merchant. |

### API Keys (`/v1/merchants/api-keys`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/v1/merchants/api-keys` | JWT / API Key | Create a new API key (`rzp_<env>_<random>`); returns raw `keySecret` once. |
| `GET` | `/v1/merchants/api-keys` | JWT / API Key | List API keys for the merchant. |
| `DELETE` | `/v1/merchants/api-keys/{keyId}` | JWT / API Key | Disable (`enabled=false`) an API key and evict it from Redis `ApiKeyCache`. |
| `POST` | `/v1/merchants/api-keys/{keyId}/rotate` | JWT / API Key | Rotate key secret (returns new raw `keySecret` once), set 24h grace period for previous secret, and refresh Redis `ApiKeyCache`. |

### Webhook Configurations (`/v1/merchants/webhooks`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/v1/merchants/webhooks` | JWT / API Key | Create an SSRF-validated (`https?://.+`, HTTPS-only & no private targets by default), AES-encrypted webhook endpoint; returns raw secret once. |
| `GET` | `/v1/merchants/webhooks` | JWT / API Key | List merchant webhook configurations (secrets masked/omitted). |
| `GET` | `/v1/merchants/webhooks/{id}` | JWT / API Key | Get a single webhook configuration by ID. |
| `PUT` | `/v1/merchants/webhooks/{id}` | JWT / API Key | Update `targetUrl` (`https?://.+`, SSRF-validated) and subscribed `eventTypes`. |
| `DELETE` | `/v1/merchants/webhooks/{id}` | JWT / API Key | Delete a webhook configuration. |

---

## 2. `payment-service`

### Orders (`/v1/orders`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/v1/orders` | JWT / API Key | Create an order (`CREATED`, 30m default expiry) and optionally find/create customer. |
| `GET` | `/v1/orders` | JWT / API Key | List merchant orders (optional `?status=` `OrderStatus` filter). |
| `GET` | `/v1/orders/{orderId}` | JWT / API Key | Get order details by ID. |
| `POST` | `/v1/orders/{orderId}/cancel` | JWT / API Key | Cancel an order (unless `PAID` or `CANCELLED`) and emit `ORDER_CANCELLED`. |
| `GET` | `/v1/orders/{orderId}/payments` | JWT / API Key | List all payment attempts associated with an order. |
| `POST` | `/v1/orders/{orderId}/checkout-session` | JWT / API Key | Mint an HMAC-signed checkout token and `checkoutPath` for a payable, non-expired order. |

### Hosted Checkout (`/v1/checkout`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/v1/checkout/{orderId}?token=` | Public (Signed Token) | Verify checkout token and return `CheckoutOrderResponse` with current payments. |
| `POST` | `/v1/checkout/{orderId}/tokenize?token=` | Public (Signed Token) | Tokenize a payment card via `vault-service` for a payable order. |
| `POST` | `/v1/checkout/{orderId}/pay?token=` | Public (Signed Token) | Initiate payment for a payable order (optional `X-Idempotency-Key` header). |

### Payments (`/v1/payment` & `/v1/payments`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/v1/payment` | JWT / API Key | Initiate a payment (`CARD`: `{ "token" }`, `UPI`: `{ "vpa" }`, or `NET_BANKING`: `{ "BANK": "HDFC" }`). Requires `X-Idempotency-Key` header. |
| `POST` | `/v1/payment/{paymentId}/capture` | JWT / API Key | Manually capture an `AUTHORIZED` payment, mark the parent order `PAID`, and emit `PAYMENT_STATUS_UPDATED`. |
| `GET` | `/v1/payments` | JWT / API Key | List merchant payments (optional `?status=` or `?orderId=` filters). |
| `GET` | `/v1/payments/{paymentId}` | JWT / API Key | Get `PaymentDetailResponse` including ordered state transitions. |
| `GET` | `/v1/payments/{paymentId}/transitions` | JWT / API Key | Get `PaymentTransitionLog` audit trail for a payment. |

### Refunds (`/v1/payments`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/v1/payments/{paymentId}/refund` | JWT / API Key | Issue a partial or full refund (`PENDING`) on a `CAPTURED`, `SETTLED`, or `PARTIALLY_REFUNDED` payment. |
| `GET` | `/v1/payments/refunds` | JWT / API Key | List all refunds for the merchant. |
| `GET` | `/v1/payments/refunds/{refundId}` | JWT / API Key | Get a single refund by ID. |
| `GET` | `/v1/payments/{paymentId}/refunds` | JWT / API Key | List all refunds for a specific payment. |

---

## 3. `vault-service`

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/v1/vault/tokenize` | JWT / API Key | Encrypt card PAN with a per-card AES-GCM DEK (wrapped by `vault.master-key`) and return a `tok_*` token. |
| `GET` | `/v1/vault/tokens` | JWT / API Key | List non-revoked vaulted card tokens (last 4 digits, BIN, brand, expiry) for the merchant. |

---

## 4. `operations-service`

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/v1/operations/settlements` | JWT / API Key | List merchant T+1 settlement batches. |
| `GET` | `/v1/operations/settlements/{settlementId}` | JWT / API Key | Get settlement batch details including settled `paymentIds`. |
| `POST` | `/v1/operations/settlements/trigger` | JWT / API Key | Synchronously trigger settlement processing for the authenticated merchant (sandbox testing). |
| `GET` | `/v1/operations/webhook-deliveries` | JWT / API Key | List `WebhookEvent` delivery logs and HTTP response statuses. |
| `GET` | `/v1/operations/dlq` | JWT / API Key | List Dead-Letter Queue (`DlqEvent`) records for the merchant. |
| `POST` | `/v1/operations/dlq/{dlqEventId}/replay` | JWT / API Key | Reset the linked `WebhookEvent` (`PENDING`, `attempts=0`) and attempt immediate redelivery. |
| `POST` | `/webhook/success` | Direct (`operations-service :9020`) | Local dummy webhook receiver returning `204 No Content` (not routed through `GatewayRoutesConfig` by default). |

---

## 5. Internal Service-to-Service Endpoints (`/internal/**`)

> [!CAUTION]
> `/internal/**` endpoints are intended strictly for OpenFeign service-to-service communication over the private Docker/VPC network. Never expose ports `9010`–`9040` publicly or route `/internal/**` through `api-gateway-service`. The Next.js BFF also explicitly blocks any path containing an `internal` segment.

| Service | Method | Path | Description |
| :--- | :--- | :--- | :--- |
| `merchant-service` | `GET` | `/internal/api-keys/{keyId}` | Return `ApiKeyCacheEntry` (hashes, grace period, enabled status) for gateway lookup. |
| `merchant-service` | `POST` | `/internal/customers/find-or-create` | Find customer by `(merchantId, email)` or create one; returns `UUID`. |
| `merchant-service` | `POST` | `/internal/merchants/find-or-create` | Alternate customer find-or-create endpoint delegating to `CustomerService`. |
| `merchant-service` | `GET` | `/internal/merchants/{merchantId}/webhook-targets` | Return enabled webhook targets with decrypted secrets for an `eventType`. |
| `merchant-service` | `GET` | `/internal/merchants/active-ids` | Return `List<UUID>` of merchants in `ACTIVE` status (used by `SettlementEngine`). |
| `merchant-service` | `GET` | `/internal/merchants/{merchantId}/settlement-bank-details` | Return settlement bank account and IFSC details for a merchant. |
| `payment-service` | `GET` | `/internal/payments/unsettled-captured` | Return `CAPTURED` payments ready for settlement for a `merchantId`. |
| `payment-service` | `POST` | `/internal/payments/mark-settled` | Mark a `List<UUID>` of payments as `SETTLED`. |
| `vault-service` | `POST` | `/internal/vault/tokenize` | Internal card tokenization endpoint used by `CheckoutController`. |
| `vault-service` | `POST` | `/internal/vault/charge` | Verify `merchantId` ownership of active `CardToken`, decrypt card PAN, and submit to `CardPaymentProcessor`. |

---

## 6. Standard Error Response Contract

All REST errors handled by [GlobalExceptionHandler.java](../common-lib/src/main/java/dev/pawan/rupixo/common_lib/exception/GlobalExceptionHandler.java) return a unified JSON payload ([ErrorResponse.java](../common-lib/src/main/java/dev/pawan/rupixo/common_lib/exception/ErrorResponse.java)), while edge rejections from [GatewayAuthFilter.java](../api-gateway-service/src/main/java/dev/pawan/rupixo/api_gateway_service/security/GatewayAuthFilter.java) (`401`/`403`/`429`) return `{ "errorCode", "errorDescription" }` without `timestamp`:

```json
{
  "errorCode": "VALIDATION_FAILED",
  "errorDescription": "email: Email is required",
  "timestamp": "2026-12-09T20:15:00.123456",
  "fieldErrors": [
    {
      "field": "email",
      "message": "Email is required"
    }
  ]
}
```
(`fieldErrors` is omitted via `@JsonInclude(NON_NULL)` for non-validation errors.)

| HTTP Status | `errorCode` | Trigger |
| :--- | :--- | :--- |
| `400 Bad Request` | `VALIDATION_FAILED`, `INVALID_ARGUMENT`, `INVALID_STATE_TRANSITION`, `MALFORMED_REQUEST_BODY`, `INVALID_PARAMETER`, or domain rule code | Bean validation failure, bad JSON/parameter, illegal FSM transition, or `BusinessRuleViolationException`. |
| `401 Unauthorized` | `UNAUTHORIZED` | Missing/invalid JWT or API key credentials at `api-gateway-service`. |
| `403 Forbidden` | `FORBIDDEN` | Attempted external access to `/internal/**`, or auth-mode mismatch (JWT on API-key-only route / API key on JWT-only route) at `api-gateway-service`. |
| `404 Not Found` | `<RESOURCE>_NOT_FOUND` | `ResourceNotFoundException` (e.g., `ORDER_NOT_FOUND`, `PAYMENT_NOT_FOUND`). |
| `409 Conflict` | `DUPLICATE_MERCHANT_EMAIL`, `ORDER_RECEIPT_DUPLICATE`, `IDEMPOTENCY_CONFLICT`, `DATA_INTEGRITY_VIOLATION` | Duplicate resource, in-flight `X-Idempotency-Key` collision, or DB constraint violation. |
| `429 Too Many Requests` | `RATE_LIMIT_EXCEEDED` | API key sliding-window quota exceeded (`GatewayAuthFilter` sets `Retry-After`; `GlobalExceptionHandler` sets `X-RateLimit-Remaining`, `Retry-After`, `X-RateLimit-Reset`). |
| `500 Internal Server Error` | `INTERNAL_ERROR` | Unhandled server exception. |
