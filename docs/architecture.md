# Architecture & Core Flows

This document details how `rupixo-microservices` handles authentication, request idempotency, payment orchestration, refunds, card tokenization, event-driven webhooks, and daily settlements.

---

## 1. Gateway Authentication, Header Sanitization & Rate Limiting

All external traffic enters through `api-gateway-service` (`:8080`, Spring Cloud Gateway Server WebMVC).

- **Filter (`GatewayAuthFilter`)**: Runs at `Ordered.HIGHEST_PRECEDENCE + 1` and wraps every request in `HeaderAugmentingRequestWrapper`, which **strips any client-supplied protected identity headers** (`X-Merchant-Id`, `X-Key-Id`, `X-User-Role`, `X-Environment`) case-insensitively before forwarding.
- **Public Routes**: `/v1/checkout/**` and any paths configured in `app.security.public-routes` (`SecurityRouteProperties`) bypass authentication (while still stripping spoofed headers).
- **Bearer Auth (`JwtAuthHandler` + `JwtVerifier`)**: Verifies HMAC-SHA JWTs signed with `${jwt.secret-key}` and injects `X-Merchant-Id` and `X-User-Role`.
- **Basic Auth (`ApiKeyAuthHandler`)**:
  - Decodes `Basic base64(keyId:rawSecret)`.
  - Looks up key metadata in Redis (`api-key:<keyId>`, 5-minute TTL), falling back to `ApiKeyLookupClient`.
  - Verifies `enabled` status and BCrypt secret (or `previousKeySecretHash` while `gracePeriodExpiresAt` is active, caching verified `(keyId, hash, sha256(secret))` in Redis `apikey:secret-verified:*` for 30s).
  - Injects `X-Merchant-Id`, `X-Environment`, and `X-Key-Id`.
- **Sliding-Window Rate Limiting**: Applied only to **API-key authenticated requests** using `RateLimiter` key `"apikey:" + keyId` (default `60` requests per 60s via `app.rate-limit.use-case.api-key.requests-per-minute`). Sets `X-RateLimit-Limit` and `X-RateLimit-Remaining`, and throws `RateLimitExceededException` (`429 Too Many Requests` with `Retry-After`) when exceeded. `SharedResilienceAutoConfiguration` selects `FixedWindowRateLimiter`, `SlidingWindowRateLimiter`, or `SlidingWindowLuaRateLimiter` (Redis ZSET Lua script, fails open on Redis errors) via `app.rate-limiter.strategy`.
- **Downstream Context**: Downstream services reconstruct `@RequestScope MerchantContext` via `MerchantContextFilter` (`common-lib`) from the trusted gateway headers.

---

## 2. Request Idempotency

Implemented in `IdempotencyFilter` (`common-lib`) backed by `RedisIdempotencyStore`:
- Applies to `POST`, `PUT`, and `PATCH` requests carrying the `X-Idempotency-Key` header (scoped by `merchantId` when present).
- Claims a **30-second in-progress lock** in Redis; concurrent duplicates receive `409 Conflict` (`IDEMPOTENCY_CONFLICT`).
- Caches responses with HTTP status `< 400` for **24 hours** for deterministic replay.
- `PaymentServiceImpl.initiate` also performs a database idempotency check (`findExistingPaymentWithItempotencyKey(merchantId, idempotencyKey)`) as a secondary guard.

---

## 3. Order Creation & Hosted Checkout

- **Order Creation (`OrderServiceImpl` + `OrderPersistenceService`)**:
  - Runs outside a DB transaction (`Propagation.NOT_SUPPORTED`) with Resilience4j `@CircuitBreaker(name = "merchant-service")` and `@Retry(name = "merchant-service")`.
  - Rejects duplicate `(merchantId, receipt)` pairs with `DuplicateResourceException` (`409`).
  - Optionally resolves or creates the `Customer` via `CustomerServiceClient.findOrCreate` before opening a DB transaction.
  - Persists `OrderRecord` (`CREATED`, default expiry 30 minutes) and an `ORDER_CREATED` `OutboxEvent` atomically in `OrderPersistenceService.persist`.
- **Hosted Checkout (`CheckoutTokenService` + `CheckoutController`)**:
  - `POST /v1/orders/{orderId}/checkout-session` validates that the order is payable and non-expired, then mints an HMAC-signed token `<orderId>.<merchantId>.<expEpochSec>.<hmacSig>` using `SignerUtil` (`app.checkout.token-secret`, default TTL 60 minutes bounded by `order.expiresAt`).
  - `CheckoutController` (`/v1/checkout/{orderId}?token=...`) verifies token order match, constant-time HMAC signature (`MessageDigest.isEqual`), and expiry before serving order details, tokenizing a card via `VaultServiceClient`, or initiating payment.

---

## 4. Payment Saga, State Machine & Simulators

`PaymentServiceImpl.initiate` coordinates a non-blocking saga so external processor/vault calls never hold database locks:

```mermaid
sequenceDiagram
    autonumber
    participant C as Client / Checkout
    participant PS as payment-service
    participant DB as payment_db
    participant AD as Adapter (Card/UPI/NBK)
    participant SIM as BankCallbackSimulator

    C->>PS: POST /v1/payment (X-Idempotency-Key)
    PS->>DB: Check DB idempotency
    PS->>DB: TX1: Lock Order, save Payment (CREATED -> AUTHORIZING)
    PS->>AD: Initiate payment (outside DB TX)
    alt Adapter returns Pending (UPI / NetBanking / Card)
        PS->>DB: TX2: Store processorReference, emit PAYMENT_INITIATED outbox
        PS-->>C: 201/200 PaymentResponse (AUTHORIZING)
        SIM->>DB: Poll AUTHORIZING (>1s old, ShedLock)
        SIM->>PS: resolveAuthorization()
        PS->>DB: Lock Payment -> AUTHORIZED -> CAPTURING
        PS->>AD: capture()
        PS->>DB: CAPTURED + Order PAID + PAYMENT_STATUS_UPDATED outbox
    else Adapter throws / fails
        PS->>DB: Compensate: AUTHORIZING -> FAILED
    end
```

### Payment State Transitions

```mermaid
stateDiagram-v2
    [*] --> CREATED
    CREATED --> AUTHORIZING: INITIATE
    AUTHORIZING --> AUTHORIZED: AUTHORIZE_SUCCESS
    AUTHORIZING --> FAILED: AUTHORIZE_FAIL
    AUTHORIZED --> CAPTURING: CAPTURE_REQUEST
    CAPTURING --> CAPTURED: CAPTURE_SUCCESS
    CAPTURING --> FAILED: CAPTURE_FAIL
    CAPTURED --> PARTIALLY_REFUNDED: REFUND_INIT
    CAPTURED --> REFUNDED: REFUND_COMPLETE
    CAPTURED --> SETTLED: SETTLE
    PARTIALLY_REFUNDED --> REFUNDED: REFUND_COMPLETE
    SETTLED --> PARTIALLY_REFUNDED: REFUND_INIT
    SETTLED --> REFUNDED: REFUND_COMPLETE
```

- **Adapters (`PaymentGatewayAdapterRouter`)**:
  - `CardPaymentAdapter` (`CARD`): Protected by `@CircuitBreaker(name = "vault-service")` and `@Retry(name = "vault-service")`; calls `VaultServiceClient.charge` with the vaulted card token.
  - `UPIPaymentAdapter` (`UPI`): Delegates to `UPIPaymentProcessor` via `PaymentProcessorRouter`.
  - `NetBankingPaymentAdapter` (`NET_BANKING`): Delegates to `NetBankingPaymentProcessor`.
- **Audit Trail**: Every transition is validated by `PaymentStateMachine` and recorded in `PaymentTransitionLog` (`MERCHANT`, `CUSTOMER`, or `SYSTEM`).
- **Bank Callback Simulation (`BankCallbackSimulator`)**: Runs every `5s` under ShedLock (`payment-bank-callback-simulator`), applies `SimulatorConfig` (`ChaosMode`: `NORMAL`, `SUCCESS`, `FAILURE`, `TIMEOUT`, `SLOW`), resolves `AUTHORIZING` payments, and auto-captures `AUTHORIZED` payments (marking the parent `OrderRecord` as `PAID`). Manual capture is also available via `POST /v1/payment/{paymentId}/capture`.

---

## 5. Refund Lifecycle

- `RefundServiceImpl.createRefund` acquires a pessimistic lock on `Payment`, verifies status is `CAPTURED`, `SETTLED`, or `PARTIALLY_REFUNDED`, ensures `amount <= payment.amount - activeRefundsSum`, persists `Refund` (`PENDING`), and emits `REFUND_INITIATED` to `OutboxEvent`.
- `RefundProcessor` (`@Scheduled` every `5s`, ShedLock `payment-refund-simulator`) moves `PENDING` refunds to `PROCESSING` with a `gatewayReference`.
- `BankRefundCallbackSimulator` (`@Scheduled` every `5s`, ShedLock `bank-refund-callback-simulator`) simulates 2–5s banking callbacks (respecting `ChaosMode`) and calls `RefundServiceImpl.resolveRefund`.
- `resolveRefund` locks both `Refund` and `Payment`: on success (`PROCESSING -> PROCESSED`), transitions the payment to `REFUNDED` or `PARTIALLY_REFUNDED` based on cumulative processed refunds; on failure, marks the refund `FAILED`. Both outcomes emit `REFUND_STATUS_UPDATED`.

---

## 6. Card Vault Envelope Encryption

`vault-service` (`:9040`) isolates sensitive card PAN data using two-layer AES-GCM envelope encryption (`VaultEncryptionConfig`):
1. On `POST /v1/vault/tokenize`, a fresh random 256-bit Data Encryption Key (`DEK`) is generated per card to encrypt the PAN.
2. The `DEK` itself is encrypted with the service's Base64-decoded AES-256 master key (`vault.master-key`) before persisting `VaultCard` and returning a non-sensitive `CardToken` (`tok_<random>`).
3. During `POST /internal/vault/charge`, `vault-service` decrypts the `DEK` and `PAN`, delegates to `CardPaymentProcessor` (guarded by `@Bulkhead(name = "vault-card-payment-processor", type = THREADPOOL)` with a 5s timeout), and **zeros `panBytes` in a `finally` block**.

---

## 7. Transactional Outbox, Kafka Webhooks & DLQ

```mermaid
flowchart LR
    SVC[payment-service / operations-service] -->|Same DB TX| OB[(OutboxEvent Table)]
    OP[OutboxPoller / 5s ShedLock] -->|Poll PENDING| OB
    OP -->|Publish Envelope| KF[(Kafka Topics)]
    KF -->|Consume| WKC[WebhookKafkaConsumer]
    WKC -->|Fetch Targets| MS[merchant-service]
    WKC -->|Save PENDING| WE[(WebhookEvent)]
    WKC -->|Enqueue Due Score| RZ[(Redis ZSET)]
    WDS[WebhookDeliveryScheduler / 1s] -->|Virtual Threads| WDE[WebhookDeliveryExecutor]
    WDE -->|POST + X-Rupixo-Signature| MT[Merchant Webhook URL]
    WDE -->|7 Retries Exhausted / Blocked| DLQ[(DlqEvent)]
```

- **Outbox (`OutboxPoller`)**: Polls `PENDING` outbox rows every `5s` under ShedLock, maps `aggregateType` to Kafka topics (`payment.events`, `order.events`, `refund.events`, `settlement.events`), publishes `{eventId, eventType, aggregateType, aggregateId, payload}` keyed by `merchantId`, and marks `PUBLISHED` (or `FAILED` after 3 attempts).
- **Webhook Signing & SSRF Protection**: `WebhookKafkaConsumer` fetches active targets from `merchant-service`, signs `{"event": eventType, "payload": data}` using HMAC-SHA256 (`SignerUtil`) into `X-Rupixo-Signature`, and enqueues delivery in Redis ZSET `WebhookRetryQueue`. `WebhookUrlValidator` blocks private/loopback/internal targets before dispatch.
- **Retries & DLQ**: `WebhookDeliveryExecutor` runs on Java virtual threads with exponential backoff (`1m`, `5m`, `30m`, `2h`, `8h`, `24h`, up to `7` attempts). Exhausted or blocked deliveries move to `DEAD` + `DlqEvent` and can be replayed via `POST /v1/operations/dlq/{dlqEventId}/replay`.
- **DB Reconciliation**: `WebhookDeliveryScheduler.reconcileFromDB` runs every `60s` to re-enqueue any due `PENDING` `WebhookEvent` rows missing from Redis.

---

## 8. Settlement Engine

- **Scheduled & Manual Runs**: `SettlementEngine` runs daily at `23:00` (`0 0 23 * * ?`) under ShedLock (`operations-settlement-engine`), iterating over active merchants on virtual threads. `POST /v1/operations/settlements/trigger` executes the same flow synchronously for sandbox testing.
- **Calculation**: `SettlementTransactionExecutor` fetches unsettled `CAPTURED` payments from `payment-service`, computes a **2% platform fee** (`Math.round(amount * 0.02)`) and **18% GST on the fee** (`Math.round(fee * 0.18)`), looks up `SettlementBankDetails` from `merchant-service`, and initiates a bank transfer (`TRANSFER_PENDING`).
- **Resolution**: `BankSettlementCallbackSimulator` (`5s` ShedLock) resolves `TRANSFER_PENDING` batches to `PROCESSED`, marks the included payments as `SETTLED` in `payment-service`, and emits `SETTLEMENT_PROCESSED` to the outbox.
