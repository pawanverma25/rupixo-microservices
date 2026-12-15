# Architecture & Core Flows

This document explains how `rupixo-microservices` orchestrates authentication, distributed idempotency, atomic rate limiting, multi-rail payment processing, refunds, PCI-style card vaulting, event-driven webhook delivery, and daily settlements across its bounded services.

---

## Table of Contents

1. [Gateway Authentication, Header Sanitization & Rate Limiting](#1-gateway-authentication-header-sanitization--rate-limiting)
2. [7-Phase End-to-End Payment Lifecycle](#2-7-phase-end-to-end-payment-lifecycle)
3. [UML & Architecture Diagrams (Mermaid)](#3-uml--architecture-diagrams-mermaid)
   - [End-to-End Payment Sequence](#31-end-to-end-payment-sequence-diagram)
   - [Payment Finite State Machine (FSM)](#32-payment-finite-state-machine-fsm)
   - [Refund Finite State Machine (FSM)](#33-refund-finite-state-machine-fsm)
   - [Card Vault Envelope Encryption Sequence](#34-card-vault-envelope-encryption-sequence)
   - [Transactional Outbox Pattern Flow](#35-transactional-outbox-pattern-flow)
   - [Resilient Webhook Delivery & DLQ Pipeline](#36-resilient-webhook-delivery--dlq-pipeline)
   - [Merchant Settlement Engine Sequence](#37-merchant-settlement-engine-sequence)
   - [Multi-Database Entity-Relationship Diagram (ERD)](#38-multi-database-entity-relationship-diagram-erd)
4. [Core Technical Innovations](#4-core-technical-innovations)
   - [Distributed Idempotency Engine](#41-distributed-idempotency-engine)
   - [Atomic Sliding-Window Lua Rate Limiter](#42-atomic-sliding-window-lua-rate-limiter)
   - [Zero-Downtime API Key Rotation](#43-zero-downtime-api-key-rotation)
   - [Banking & Refund Simulator with Chaos Monkey Engine](#44-banking--refund-simulator-with-chaos-monkey-engine)

---

## 1. Gateway Authentication, Header Sanitization & Rate Limiting

All external traffic enters through `api-gateway-service` (`:8080`, Spring Cloud Gateway Server WebMVC).

- **Servlet Filter Ordering**:
  1. `RequestContextFilter` (`Ordered.HIGHEST_PRECEDENCE`): Initializes Spring's `RequestContextHolder` before `@RequestScope` beans are resolved.
  2. `GatewayAuthFilter` (`Ordered.HIGHEST_PRECEDENCE + 1`, `api-gateway-service`): Wraps every request in `HeaderAugmentingRequestWrapper`, which **strips any client-supplied protected identity headers** (`X-Merchant-Id`, `X-Key-Id`, `X-User-Role`, `X-Environment`) case-insensitively before routing, and rejects any `/internal/**` path (including `*/internal/*`) with `403 Forbidden`.
  3. `MerchantContextFilter` (`Ordered.HIGHEST_PRECEDENCE + 2`, `common-lib`): Reconstructs `@RequestScope MerchantContext` in downstream services from trusted gateway headers when `app.security.trust-inbound-headers=true` (`api-gateway-service` explicitly sets `app.security.trust-inbound-headers: false`).
  4. `IdempotencyFilter` (`Ordered.HIGHEST_PRECEDENCE + 3`, `common-lib`): Runs after `MerchantContextFilter` so `merchantId` is available for `{merchantId}:{X-Idempotency-Key}` scoping (`api-gateway-service` sets `app.idempotency.enabled: false` so idempotency is enforced at the downstream domain services).
- **Public Routes & Auth-Mode Enforcement (`GatewayAuthFilter` + `RoutesMatcher`)**: `/v1/checkout/**`, `/v1/auth/signup`, and `/v1/auth/login` (built-in) plus any paths configured in `app.security.public-routes` (`SecurityRouteProperties`) bypass authentication while still stripping spoofed headers. `GatewayAuthFilter` (`isJwtAllowed` / `isApiKeyAllowed`, backed by `RoutesMatcher.isJwtProtected`, `isApiKeyProtected`, `hasJwtRoutes`, and `hasApiKeyRoutes`) enforces `jwt-routes` and `api-key-routes`: presenting a `Basic` API key on a JWT-only route or a `Bearer` JWT on an API-key-only route is rejected with `403 Forbidden`.
- **Explicit Gateway Routing (`GatewayRoutesConfig`)**: Routes `/v1/auth/**` & `/v1/merchants/**` → `merchant-service`, `/v1/vault/**` → `vault-service`, `/v1/operations/**` → `operations-service`, and `/v1/orders/**`, `/v1/payment/**`, `/v1/payments/**`, `/v1/checkout/**` → `payment-service` via Eureka load-balancing.
- **Bearer Auth (`JwtAuthHandler` + `JwtVerifier`)**: Verifies HMAC-SHA JWTs signed with `${jwt.secret-key}` and injects `X-Merchant-Id` and `X-User-Role`.
- **Basic Auth (`ApiKeyAuthHandler`)**:
  - Decodes `Basic base64(keyId:keySecret)`.
  - Looks up key metadata in Redis (`api-key:<keyId>`, 5-minute TTL), falling back to `ApiKeyLookupClient`.
  - Verifies `enabled` status and BCrypt secret (or `previousKeySecretHash` while `gracePeriodExpiresAt` is active, caching verified `(keyId, hash, sha256(secret))` in Redis `apikey:secret-verified:*` for 30s).
  - Injects `X-Merchant-Id`, `X-Environment`, and `X-Key-Id`.
- **Sliding-Window Rate Limiting**: Evaluated only on **API-key authenticated requests** using `RateLimiter` key `"apikey:" + keyId` (default `60` requests per 60s via `app.rate-limit.use-case.api-key.requests-per-minute`). Sets `X-RateLimit-Limit` and `X-RateLimit-Remaining`, and throws `RateLimitExceededException` (`429 Too Many Requests` with `Retry-After` normalized in whole seconds) when exceeded.
- **Unified Exception Handling (`GlobalExceptionHandler`)**: Auto-configured as a `@RestControllerAdvice` `@Bean` from `common-lib` so all domain services share a consistent `ErrorResponse` contract.

---

## 2. 7-Phase End-to-End Payment Lifecycle

### Phase 1: Customer Onboarding & Order Creation
1. **Order Intent**: Merchant backend (or Next.js Console) calls `POST /v1/orders` with `amount: { amountUnits, currency }`, `receipt`, optional `notes`, and optional `customerDetails`.
2. **Idempotency & Resilience**: `IdempotencyFilter` claims `merchantId:X-Idempotency-Key` in Redis; `OrderServiceImpl.create` runs outside a DB transaction (`Propagation.NOT_SUPPORTED`) with Resilience4j `@CircuitBreaker(name = "merchant-service")` and `@Retry(name = "merchant-service")`.
3. **Customer Resolution**: If `customerDetails` is provided, `CustomerServiceClient.findOrCreate` resolves or creates the customer in `merchant-service` before opening a DB transaction.
4. **Atomic Persistence & Outbox**: `OrderPersistenceService.persist` saves `OrderRecord` (`CREATED`, default 30m expiry) and an `ORDER_CREATED` `OutboxEvent` in the **same PostgreSQL transaction**.
5. **Hosted Checkout (Optional)**: Calling `POST /v1/orders/{orderId}/checkout-session` mints an HMAC-signed token `<orderId>.<merchantId>.<expEpochSec>.<hmacSig>` via `CheckoutTokenService` for the light-themed public `/pay` and `/checkout/[orderId]` Customer Checkout UI.

### Phase 2: Card Tokenization & PCI-DSS Envelope Encryption
1. **Tokenize Request**: Card details are sent to `POST /v1/vault/tokenize` (or `POST /v1/checkout/{orderId}/tokenize?token=...`).
2. **Envelope Encryption**:
   - A fresh 32-byte **Data Encryption Key (DEK)** is generated via `KeyGenerators.secureRandom(32)`.
   - The PAN is encrypted with the DEK using AES-GCM.
   - The DEK itself is encrypted using `vault.master-key` (`VaultEncryptionConfig`).
3. **Vault Storage**: `VaultCard` stores `lastFour`, `bin`, `brand`, `encryptedPan`, and `encryptedDek`; `CardToken` stores an opaque `tok_<random>` linked to the merchant and optional customer.

### Phase 3: Payment Initiation & Non-Blocking Saga
`PaymentServiceImpl.initiate` separates database transactions from external calls so DB row locks are never held over network I/O:
1. **DB Idempotency Check**: Verifies whether `(merchantId, idempotencyKey)` already exists in `payment_db` (complementing Redis `IdempotencyFilter`).
2. **TX1 (`recordPayment`)**: Acquires a pessimistic write lock (`findByIdAndMerchantIdForUpdate`) on `OrderRecord`, rejects `PAID` or `CANCELLED` orders, updates order status to `ATTEMPTED` (`attempts++`), creates `Payment` (`CREATED`), and transitions `CREATED -> AUTHORIZING` via `PaymentTransitionLogService.apply` (`PaymentStateMachine` + `PaymentTransitionLog`).
3. **External Adapter Dispatch**: Outside any DB transaction, `PaymentGatewayAdapterRouter` selects:
   - **`CardPaymentAdapter`** (`CARD`, guarded by `@CircuitBreaker` + `@Retry` on `vault-service`): Calls `VaultServiceClient.charge` with `VaultChargeRequest(paymentId, merchantId, token, amount, methodDetails)`. `VaultServiceImpl.charge` requires `merchantId` and queries `findByTokenAndMerchantAndRevokedAtIsNull(token, merchantId)` to prevent cross-merchant card token IDOR, decrypts DEK → PAN, submits to `CardPaymentProcessor` under a Resilience4j thread-pool `@Bulkhead` (5s timeout), and **zeros `panBytes` in memory (`Arrays.fill(panBytes, (byte) 0)`)** inside `finally`.
   - **`UPIPaymentAdapter`** (`UPI`): Routes to `UPIPaymentProcessor` (reads `methodDetails.vpa`).
   - **`NetBankingPaymentAdapter`** (`NET_BANKING`): Routes to `NetBankingPaymentProcessor` (reads `methodDetails.BANK`, e.g., `{ "BANK": "HDFC" }`).
4. **TX2 (`applyGatewayResponse`) / Compensation**: Persists `processorReference` and emits `PAYMENT_INITIATED` to `OutboxEvent` (or calls `compensateForPaymentFailure` to mark `AUTHORIZING -> FAILED` on adapter exception).

### Phase 4: Processor Routing & Bank Authorization
- Standard sandbox requests return `PaymentProcessorResponse.Pending(processorRef)` while the payment remains in `AUTHORIZING`.
- In production, this awaits an external 3D-Secure / UPI / NetBanking bank callback; in sandbox, `BankCallbackSimulator` polls `AUTHORIZING` payments created >1s ago every `5s` under ShedLock (`payment-bank-callback-simulator`) respecting `SimulatorConfig` (`ChaosMode`).

### Phase 5: Auto-Capture & Transactional Outbox Publishing
1. **Authorization Resolution**: `BankCallbackSimulator` invokes `PaymentServiceImpl.resolveAuthorization()`, locking `Payment` (`findByIdForUpdate`) and transitioning `AUTHORIZING -> AUTHORIZED`.
2. **Immediate Auto-Capture & Manual Capture**: `resolveAuthorization` immediately transitions `AUTHORIZED -> CAPTURING`, calls `paymentAdapterRouter.capture()`, transitions to `CAPTURED`, marks `OrderRecord` as `PAID`, and writes `PAYMENT_STATUS_UPDATED` to `OutboxEvent`. Manual capture (`POST /v1/payment/{paymentId}/capture` → `PaymentServiceImpl.capture`) acquires a pessimistic lock (`findByIdAndMerchantIdForUpdate`), performs the same `AUTHORIZED -> CAPTURING -> CAPTURED` flow, and also marks `OrderRecord` as `PAID`.
3. **Outbox Poller (`OutboxPoller`)**: Runs every `5s` (`app.kafka.outbox.poll-interval-ms`, ShedLock `payment-outbox-poller`), queries `PENDING` rows, publishes `{eventId, eventType, aggregateType, aggregateId, payload}` to Kafka keyed by `merchantId` (guaranteeing **partition-level FIFO ordering per merchant**), and marks rows `PUBLISHED` (or `FAILED` after 3 attempts via `OutboxEventHandler`, which safely guards null `errorMessage` values as `"Unknown error"`).

### Phase 6: Kafka Ingestion & Resilient Webhook Delivery
1. **Kafka Listener**: `WebhookKafkaConsumer` (`operations-service`) consumes `payment.events`, `order.events`, `refund.events`, and `settlement.events` with manual `Acknowledgment`.
2. **Subscription & Signing**: Fetches matching targets from `merchant-service` (`/internal/merchants/{merchantId}/webhook-targets`), signs `{"event": eventType, "payload": data}` with HMAC-SHA256 (`SignerUtil`) into `X-Rupixo-Signature`, inserts `WebhookEvent` (`PENDING`), and pushes the ID into Redis Sorted Set `webhook-retry`.
3. **Virtual Thread Delivery & Concurrency Safety**: `WebhookDeliveryScheduler` (`1s` ShedLock) pops due items atomically from Redis ZSET `webhook-retry` via a Lua script (`WebhookRetryQueue.pollDue`: `ZRANGEBYSCORE` + `ZREM`) and dispatches them via Java 25 virtual threads (`WebhookDeliveryExecutor`). `WebhookDeliveryExecutor` acquires a **per-event `ReentrantLock`** (`ConcurrentHashMap<UUID, ReentrantLock>`), skips events already in a terminal state (`DELIVERED` or `DEAD`), and runs `WebhookUrlValidator` (SSRF check with secure defaults `require-https=true`, `allow-private-targets=false`) before posting.
4. **Exponential Backoff & DLQ**: Non-2xx responses or timeouts retry with backoff `[1m, 5m, 30m, 2h, 8h, 24h]`. After **7 failed attempts** (or SSRF block), the event moves to `DEAD` + `DlqEvent` and can be replayed via `POST /v1/operations/dlq/{dlqEventId}/replay`.
5. **Self-Healing DB Reconciliation**: `WebhookDeliveryScheduler.reconcileFromDB` runs every `60s` to re-enqueue due `PENDING` and `FAILED` rows missing from Redis (`enqueueIfAbsent`).

### Phase 7: Nightly & Sandbox Settlement Engine
1. **Trigger**: `SettlementEngine` runs daily at `23:00` (`0 0 23 * * ?`) under ShedLock (`operations-settlement-engine`), spawning virtual threads per active merchant. `POST /v1/operations/settlements/trigger` runs the same logic synchronously for sandbox testing.
2. **Financial Calculation (`SettlementTransactionExecutor`)**: Fetches unsettled `CAPTURED` and `PARTIALLY_REFUNDED` payments (with processed refund amounts) from `payment-service` and computes:
   $$\text{Gross Amount} = \sum \text{Payment Amounts}, \quad \text{Refund Amount} = \sum \text{Processed Refunds}$$
   $$\text{Settleable} = \max(0, \text{Gross} - \text{Refunds})$$
   $$\text{Fee Amount (2\%)} = \text{round}(\text{Settleable} \times 0.02)$$
   $$\text{GST Amount (18\% of Fee)} = \text{round}(\text{Fee} \times 0.18)$$
   $$\text{Net Payout} = \max(0, \text{Settleable} - \text{Fee} - \text{GST})$$
3. **Deduplication, Transfer & Resolution**: `SettlementTransactionExecutor` filters out already-claimed `paymentId`s and relies on a unique constraint on `settlement_payment.payment_id` (`uk_settlement_payment_payment_id`) so concurrent runs roll back cleanly on `DataIntegrityViolationException`. It persists `Settlement` (`INITIATED` → `TRANSFER_PENDING`, storing `grossAmount`, `refundAmount`, `feeAmount`, `gstAmount`, and `netAmount`) and `SettlementPayment` rows, fetches `SettlementBankDetails` from `merchant-service`, and calls `BankTransferProcessor` (marking `Settlement` `FAILED` with truncated `failureReason` on transfer initiation errors). `BankSettlementCallbackSimulator` (`5s` ShedLock) resolves `TRANSFER_PENDING` batches to `PROCESSED`, calls `POST /internal/payments/mark-settled`, and emits `SETTLEMENT_PROCESSED` (with `settlementId` as a `String`) to `OutboxEvent`.

---

## 3. UML & Architecture Diagrams (Mermaid)

### 3.1 End-to-End Payment Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    actor Customer as Customer / Browser
    actor Merchant as Merchant Backend
    participant GW as api-gateway-service
    participant OrderSvc as payment-service (Order)
    participant VaultSvc as vault-service
    participant PaySvc as payment-service (Payment)
    participant SM as PaymentStateMachine
    participant DB as PostgreSQL (service DBs)
    participant Outbox as OutboxPoller
    participant Kafka as Apache Kafka
    participant Sim as BankCallbackSimulator
    participant Ops as operations-service (Webhook)
    actor Target as Merchant Webhook URL

    %% Step 1: Order Creation
    Merchant->>GW: POST /v1/orders (Basic Key / JWT, X-Idempotency-Key)
    GW->>GW: Strip spoofed headers, verify auth & rate limit
    GW->>OrderSvc: Forward with X-Merchant-Id
    OrderSvc->>DB: Save OrderRecord (CREATED) + OutboxEvent (ORDER_CREATED)
    OrderSvc-->>Merchant: 200 OK (OrderResponse)

    %% Step 2: Card Tokenization
    Customer->>GW: POST /v1/vault/tokenize (PAN, CVV, Expiry)
    GW->>VaultSvc: Forward with X-Merchant-Id
    VaultSvc->>VaultSvc: Gen 32B DEK -> Encrypt PAN (DEK) -> Encrypt DEK (MasterKey)
    VaultSvc->>DB: Save VaultCard & CardToken in vault_db
    VaultSvc-->>Customer: 201 Created (token: tok_..., lastFour)

    %% Step 3: Payment Initiation (Non-Blocking Saga)
    Customer->>GW: POST /v1/payment (orderId, CARD, token, X-Idempotency-Key)
    GW->>PaySvc: Forward with X-Merchant-Id
    PaySvc->>DB: TX1: Lock OrderRecord, save Payment (CREATED -> AUTHORIZING)
    PaySvc->>VaultSvc: Feign /internal/vault/charge (outside DB TX)
    VaultSvc->>VaultSvc: Verify merchantId -> Decrypt DEK -> Decrypt PAN -> Charge -> Zero panBytes
    VaultSvc-->>PaySvc: PaymentProcessorResponse.Pending(processorRef)
    PaySvc->>DB: TX2: Save processorReference + OutboxEvent (PAYMENT_INITIATED)
    PaySvc-->>Customer: 201 Created (PaymentResponse AUTHORIZING)

    %% Step 4: Async Bank Callback & Auto-Capture
    Sim->>DB: Poll AUTHORIZING payments (>1s old, ShedLock)
    Sim->>PaySvc: resolveAuthorization(paymentId, success=true)
    PaySvc->>DB: Lock Payment -> AUTHORIZED -> CAPTURING
    PaySvc->>PaySvc: paymentAdapterRouter.capture()
    PaySvc->>SM: apply(CAPTURE_SUCCESS) -> CAPTURED
    PaySvc->>DB: Update OrderRecord (PAID) + OutboxEvent (PAYMENT_STATUS_UPDATED)

    %% Step 5: Outbox & Kafka
    Outbox->>DB: Poll PENDING OutboxEvents (5s ShedLock)
    Outbox->>Kafka: Produce to payment.events (key = merchantId)
    Outbox->>DB: Mark OutboxEvent PUBLISHED

    %% Step 6: Webhook Delivery
    Kafka->>Ops: Consume payment.events
    Ops->>Ops: Fetch targets, sign X-Rupixo-Signature (HMAC-SHA256)
    Ops->>DB: Save WebhookEvent (PENDING) & enqueue Redis ZSET
    Ops->>Target: POST payload + X-Rupixo-Signature (Virtual Thread)
    Target-->>Ops: 200 OK
    Ops->>DB: Update WebhookEvent (DELIVERED)
```

---

### 3.2 Payment Finite State Machine (FSM)

```mermaid
stateDiagram-v2
    [*] --> CREATED: Payment initialized

    CREATED --> AUTHORIZING: AUTHORIZE_ATTEMPT
    CREATED --> CANCELLED: CANCEL

    AUTHORIZING --> AUTHORIZED: AUTHORIZE_SUCCESS
    AUTHORIZING --> FAILED: AUTHORIZE_FAIL
    AUTHORIZING --> CANCELLED: CANCEL

    AUTHORIZED --> CAPTURING: CAPTURE_REQUEST
    AUTHORIZED --> CANCELLED: CANCEL

    CAPTURING --> CAPTURED: CAPTURE_SUCCESS
    CAPTURING --> FAILED: CAPTURE_FAIL

    CAPTURED --> SETTLED: SETTLE
    CAPTURED --> PARTIALLY_REFUNDED: REFUND_INIT
    CAPTURED --> REFUNDED: REFUND_COMPLETE

    SETTLED --> PARTIALLY_REFUNDED: REFUND_INIT

    PARTIALLY_REFUNDED --> REFUNDED: REFUND_COMPLETE

    FAILED --> [*]
    CANCELLED --> [*]
    REFUNDED --> [*]
    SETTLED --> [*]
```

#### Transition Matrix (`PaymentStateMachine.java`)

| From Status | Event Trigger | Next Status | Actor | Description |
| :--- | :--- | :--- | :--- | :--- |
| `CREATED` | `AUTHORIZE_ATTEMPT` | `AUTHORIZING` | `MERCHANT` / `CUSTOMER` | Submitted to payment gateway adapter |
| `AUTHORIZING` | `AUTHORIZE_SUCCESS` | `AUTHORIZED` | `SYSTEM` | Bank authorized transaction |
| `AUTHORIZING` | `AUTHORIZE_FAIL` | `FAILED` | `SYSTEM` | Declined or unreachable adapter |
| `AUTHORIZED` | `CAPTURE_REQUEST` | `CAPTURING` | `MERCHANT` / `SYSTEM` | Capture requested (auto or manual) |
| `CAPTURING` | `CAPTURE_SUCCESS` | `CAPTURED` | `SYSTEM` | Funds captured; order marked `PAID` |
| `CAPTURING` | `CAPTURE_FAIL` | `FAILED` | `SYSTEM` | Capture rejected by processor |
| `CAPTURED` | `SETTLE` | `SETTLED` | `SYSTEM` | Marked settled by `operations-service` |
| `CAPTURED` | `REFUND_INIT` | `PARTIALLY_REFUNDED` | `MERCHANT` / `SYSTEM` | Partial refund processed |
| `CAPTURED` | `REFUND_COMPLETE` | `REFUNDED` | `MERCHANT` / `SYSTEM` | Full refund processed |
| `SETTLED` | `REFUND_INIT` | `PARTIALLY_REFUNDED` | `MERCHANT` / `SYSTEM` | Partial refund on settled payment |
| `PARTIALLY_REFUNDED` | `REFUND_COMPLETE` | `REFUNDED` | `MERCHANT` / `SYSTEM` | Remaining balance fully refunded |
| `CREATED` / `AUTHORIZING` / `AUTHORIZED` | `CANCEL` | `CANCELLED` | `MERCHANT` / `CUSTOMER` | Cancelled prior to capture |

---

### 3.3 Refund Finite State Machine (FSM)

```mermaid
stateDiagram-v2
    [*] --> PENDING: Refund created (createRefund)

    PENDING --> PROCESSING: PROCESS_ATTEMPT (RefundProcessor)
    PROCESSING --> PROCESSED: PROCESS_SUCCESS (BankRefundCallbackSimulator)
    PROCESSING --> FAILED: PROCESS_FAIL (Bank Declined)

    PROCESSED --> [*]
    FAILED --> [*]
```

| From Status | Event Trigger | Next Status | Description |
| :--- | :--- | :--- | :--- |
| `PENDING` | `PROCESS_ATTEMPT` | `PROCESSING` | Dispatched by `RefundProcessor` (`5s` ShedLock) with `gatewayReference`. |
| `PROCESSING` | `PROCESS_SUCCESS` | `PROCESSED` | Resolved by `BankRefundCallbackSimulator`; updates payment to `PARTIALLY_REFUNDED` or `REFUNDED`. |
| `PROCESSING` | `PROCESS_FAIL` | `FAILED` | Refund declined; persists `errorCode` and `errorDescription`. |

---

### 3.4 Card Vault Envelope Encryption Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Client as Client / Checkout
    participant VC as VaultController
    participant VS as VaultServiceImpl
    participant KG as KeyGenerators
    participant ENC as AES-GCM BytesEncryptor
    participant DB as vault_db (VaultCard, CardToken)

    Client->>VC: POST /v1/vault/tokenize (pan, cvv, expiryMonth, expiryYear)
    VC->>VS: tokenize(merchantId, request)
    VS->>KG: secureRandom(32).generateKey()
    KG-->>VS: Plaintext 32-byte DEK
    VS->>ENC: panEncryptor(DEK).encrypt(panBytes)
    ENC-->>VS: encryptedPan
    VS->>ENC: dekEncryptor(vault.master-key).encrypt(DEK)
    ENC-->>VS: encryptedDek
    VS->>DB: Save VaultCard (lastFour, bin, brand, encryptedPan, encryptedDek)
    VS->>DB: Save CardToken (tok_..., merchant, customer, vaultCard)
    VS-->>Client: 201 Created (token, lastFour, brand, expiry)

    Note over VS,DB: Internal Card Charge Flow (/internal/vault/charge)
    VS->>DB: findByTokenAndMerchantAndRevokedAtIsNull(token, merchantId)
    VS->>ENC: dekEncryptor.decrypt(encryptedDek)
    ENC-->>VS: Plaintext DEK
    VS->>ENC: panEncryptor(DEK).decrypt(encryptedPan)
    ENC-->>VS: panBytes
    VS->>VS: CardPaymentProcessor.charge() (@Bulkhead THREADPOOL)
    Note over VS: Clear sensitive PAN from RAM in finally
    VS->>VS: Arrays.fill(panBytes, (byte) 0)
```

---

### 3.5 Transactional Outbox Pattern Flow

```mermaid
flowchart LR
    subgraph AppTX["Atomic DB Transaction (payment_db / operations_db)"]
        Mut["1. Mutate Entity (Order / Payment / Refund / Settlement)"]
        OB["2. Insert OutboxEvent (status: PENDING, attempts: 0)"]
        Mut --> OB
    end

    subgraph Worker["OutboxPoller (5s ShedLock)"]
        Query["Query PENDING events ORDER BY createdAt ASC"]
        Topic["Resolve topic via KafkaProperties.topicFor(aggregateType)"]
        Key["Partition key = merchantId"]
        Query --> Topic --> Key
    end

    subgraph Kafka["Apache Kafka (KRaft)"]
        Topics["payment.events / order.events / refund.events / settlement.events"]
    end

    subgraph Result["OutboxEventHandler"]
        OK["handleSuccessfulEvent() -> PUBLISHED"]
        ERR["handleFailedEvent() -> attempts++, guard null error, FAILED after 3 attempts"]
    end

    OB -.->|Read PENDING| Query
    Key -->|5s send timeout| Topics
    Topics -->|ACK| OK
    Topics -->|Timeout / Error| ERR
    OK --> OB
    ERR --> OB
```

---

### 3.6 Resilient Webhook Delivery & DLQ Pipeline

```mermaid
flowchart TD
    Kafka["Kafka Topics (payment/order/refund/settlement.events)"] --> Consumer["WebhookKafkaConsumer"]
    Consumer --> Targets{"MerchantServiceClient\nActive Targets Found?"}
    Targets -- No --> AckSkip["Acknowledge Kafka & Skip"]
    Targets -- Yes --> Sign["Sign payload with decrypted secret\nHeader: X-Rupixo-Signature"]
    Sign --> Save["Save WebhookEvent (PENDING)"]
    Save --> Enqueue["Enqueue ID into Redis ZSET (webhook-retry)"]
    Enqueue --> Ack["Acknowledge Kafka Offset"]

    subgraph Dispatcher["Virtual Thread Dispatcher"]
        Sched["WebhookDeliveryScheduler (1s ShedLock)"] --> Pop["Lua ZRANGEBYSCORE + ZREM (pollDue)"]
        Pop --> VT["Virtual Thread -> WebhookDeliveryExecutor\n(Per-event ReentrantLock + terminal state guard)"]
        VT --> SSRF["WebhookUrlValidator (SSRF check)"]
        SSRF --> Post["HTTP POST to targetUrl"]
        Post --> Resp{HTTP 2xx?}
        Resp -- Yes --> Delivered["Mark WebhookEvent DELIVERED"]
        Resp -- No / Error --> Retry{"attempts >= 7?"}
        Retry -- No --> Backoff["Schedule backoff: 1m, 5m, 30m, 2h, 8h, 24h\nRe-enqueue in Redis ZSET"]
        Retry -- Yes --> Dead["Mark DEAD + Insert DlqEvent"]
    end

    subgraph Reconcile["Self-Healing Reconciliation"]
        Cron["reconcileFromDB (60s ShedLock)"] --> Scan["Find due PENDING/FAILED rows missing from Redis"]
        Scan --> Enqueue
    end
```

---

### 3.7 Merchant Settlement Engine Sequence

```mermaid
sequenceDiagram
    autonumber
    participant Cron as SettlementEngine (23:00 Cron / Manual Trigger)
    participant VT as Virtual Thread Executor
    participant Exec as SettlementTransactionExecutor
    participant MS as merchant-service (Feign)
    participant PS as payment-service (Feign)
    participant DB as operations_db
    participant Bank as BankTransferProcessor
    participant Sim as BankSettlementCallbackSimulator
    participant Outbox as OutboxEventPublisher

    Cron->>MS: GET /internal/merchants/active-ids
    MS-->>Cron: List<UUID> activeMerchants

    loop Each Active Merchant (Virtual Threads)
        Cron->>VT: submit(() -> processForMerchant(merchantId))
        VT->>Exec: processForMerchant(merchantId, settlementDate)
        Exec->>PS: GET /internal/payments/unsettled-captured?merchantId=
        PS-->>Exec: List<PaymentSettlementView>
        Exec->>DB: Filter claimed paymentIds (findExistingPaymentIds)
        alt Has Unclaimed Payments
            Exec->>Exec: Settleable = Gross - Refunds
            Exec->>Exec: Fee = round(Settleable * 0.02), GST = round(Fee * 0.18)
            Exec->>Exec: Net = Settleable - Fee - GST
            Exec->>DB: Save Settlement (INITIATED) + SettlementPayment rows (UK payment_id)
            Exec->>MS: GET /internal/merchants/{id}/settlement-bank-details
            Exec->>Bank: initiate(settlementId, netAmount, bankDetails)
            Bank-->>Exec: bankRegistrationRef
            Exec->>DB: Update Settlement (TRANSFER_PENDING, bankReference) or FAILED
        end
    end

    Sim->>DB: Poll TRANSFER_PENDING settlements (5s ShedLock)
    Sim->>Exec: resolveTransfer(settlementId, errorCode=null)
    Exec->>DB: Update Settlement (PROCESSED)
    Exec->>PS: POST /internal/payments/mark-settled
    Exec->>Outbox: Publish SETTLEMENT_PROCESSED to OutboxEvent
```

---

### 3.8 Multi-Database Entity-Relationship Diagram (ERD)

Each domain microservice owns a dedicated PostgreSQL 18 database (`merchant_db`, `vault_db`, `payment_db`, `operations_db`) backed by its own isolated PostgreSQL 18 container (`postgres-merchant`, `postgres-vault`, `postgres-payment`, `postgres-operations`) in both `services.docker-compose.yaml` and `docker-compose.prod.yml`. Cross-service references store UUID identifiers logically without cross-database foreign keys.

```mermaid
erDiagram
    %% merchant_db
    MERCHANT ||--o{ APP_USER : "has users"
    MERCHANT ||--o{ API_KEY : "owns keys"
    MERCHANT ||--o{ CUSTOMER : "manages"
    MERCHANT ||--o{ MERCHANT_WEBHOOK_CONFIG : "configures"

    %% vault_db
    VAULT_CARD ||--o{ CARD_TOKEN : "tokenized as"

    %% payment_db
    ORDER_RECORD ||--o{ PAYMENT : "paid via"
    PAYMENT ||--o{ PAYMENT_TRANSITION_LOG : "audited by"
    PAYMENT ||--o{ REFUND : "refunded via"

    %% operations_db
    SETTLEMENT ||--o{ SETTLEMENT_PAYMENT : "composed of"
    WEBHOOK_EVENT ||--o| DLQ_EVENT : "escalated to"

    MERCHANT {
        uuid id PK
        string name
        string email UK
        string business_type
        string business_name
        string status
        string gst_id
        string pan_id
        string settlement_bank_account
        string settlement_bank_ifsc
    }

    APP_USER {
        uuid id PK
        uuid merchant_id FK
        string email UK
        string password_hash
        string role
    }

    API_KEY {
        uuid id PK
        uuid merchant_id FK
        string key_id UK
        string key_secret_hash
        string previous_key_secret_hash
        string environment
        boolean enabled
        timestamp rotated_at
        timestamp grace_period_expires_at
    }

    CUSTOMER {
        uuid id PK
        uuid merchant_id FK
        string name
        string email
        string phone
        timestamp deleted_at
    }

    MERCHANT_WEBHOOK_CONFIG {
        uuid id PK
        uuid merchant_id FK
        string target_url
        string webhook_secret
        string event_types
        boolean enabled
    }

    VAULT_CARD {
        uuid id PK
        string last_four
        string bin
        bytea encrypted_pan
        bytea encrypted_dek
        string brand
        string expiry_month
        string expiry_year
    }

    CARD_TOKEN {
        uuid id PK
        string token UK
        uuid vault_card_id FK
        uuid customer
        uuid merchant
        timestamp revoked_at
    }

    ORDER_RECORD {
        uuid id PK
        uuid merchant_id
        uuid customer_id
        bigint amount_units
        string currency
        string receipt
        string order_status
        int attempts
        jsonb notes
        timestamp expires_at
    }

    PAYMENT {
        uuid id PK
        uuid order_id FK
        uuid merchant_id
        bigint amount_units
        string currency
        string idempotency_key
        string status
        string method
        jsonb method_details
        string processor_reference
        string bank_reference
    }

    PAYMENT_TRANSITION_LOG {
        uuid id PK
        uuid payment_id FK
        string from_status
        string event
        string to_status
        string actor
        timestamp occurred_at
    }

    REFUND {
        uuid id PK
        uuid payment_id FK
        uuid merchant_id
        bigint amount_units
        string currency
        string status
        string gateway_reference
        string bank_reference
    }

    SETTLEMENT {
        uuid id PK
        uuid merchant_id
        bigint gross_amount_units
        bigint refund_amount_units
        bigint fee_amount_units
        bigint gst_amount_units
        bigint net_amount_units
        string status
        string bank_reference
        string failure_reason
    }

    SETTLEMENT_PAYMENT {
        uuid settlement_id PK, FK
        uuid payment_id PK, UK
    }

    WEBHOOK_EVENT {
        uuid id PK
        uuid merchant_id
        string event_type
        jsonb payload
        string target_url
        string signature
        string status
        int attempts
        timestamp next_retry_at
    }

    DLQ_EVENT {
        uuid id PK
        uuid merchant_id
        uuid webhook_event_id FK
        string final_error
        jsonb payload
        timestamp moved_at
        timestamp replayed_at
    }
```

---

## 4. Core Technical Innovations

### 4.1 Distributed Idempotency Engine
Implemented in [IdempotencyFilter.java](../common-lib/src/main/java/dev/pawan/rupixo/common_lib/idempotency/IdempotencyFilter.java) backed by `RedisIdempotencyStore`:
- **Order & Scope**: Registered at `Ordered.HIGHEST_PRECEDENCE + 3` (after `MerchantContextFilter`) on domain services (`api-gateway-service` sets `app.idempotency.enabled: false`). Guards `POST`, `PUT`, and `PATCH` requests carrying `X-Idempotency-Key`, scoped by `{merchantId}:{X-Idempotency-Key}` when `merchantId` is present.
- **In-Progress Lock**: Claims `SETNX` with an `IN_PROGRESS` sentinel and **30-second TTL**. Concurrent duplicates receive `409 Conflict` (`IDEMPOTENCY_CONFLICT`).
- **Deterministic Replay**: When the response status is `< 400` and has a non-empty body, `status || body` is stored in Redis for **24 hours** and replayed immediately on retries. If `replay()` encounters a malformed entry missing the `||` separator, it delegates `IdempotencyConflictException` to `HandlerExceptionResolver` and returns immediately without writing a duplicate response.
- **Automatic Failure Cleanup**: Responses with status `>= 400` delete the Redis key immediately so callers can fix validation/business errors and retry with the same key.
- **DB Fallback**: `PaymentServiceImpl.initiate` additionally checks `(merchantId, idempotencyKey)` in `payment_db`.

### 4.2 Atomic Sliding-Window Lua Rate Limiter
`SharedResilienceAutoConfiguration` supports `fixed-window`, `sliding-window`, and `sliding-window-lua` (`app.rate-limiter.strategy`). [SlidingWindowLuaRateLimiter.java](../common-lib/src/main/java/dev/pawan/rupixo/common_lib/ratelimit/SlidingWindowLuaRateLimiter.java) executes atomically in Redis using a Sorted Set (`rate-limit:sliding-window:<key>`):

```lua
local key      = KEYS[1]
local now      = tonumber(ARGV[1])
local floor    = tonumber(ARGV[2])
local limit    = tonumber(ARGV[3])
local ttl      = tonumber(ARGV[4])
local member   = ARGV[5]

-- prune expired members
redis.call('ZREMRANGEBYSCORE', key, '-inf', floor)

-- count current members
local count = redis.call('ZCARD', key)

if count >= limit then
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    local oldestScore = 0
    if #oldest > 0 then
        oldestScore = tonumber(oldest[2])
    end
    return {0, 0, oldestScore}
end

-- add this request and reset TTL atomically
redis.call('ZADD', key, now, member)
redis.call('EXPIRE', key, ttl)

local remaining = limit - count - 1
return {1, remaining, 0}
```

- **Fail-Open Resilience**: If Redis throws `DataAccessException` or returns null, `SlidingWindowLuaRateLimiter` logs a warning and fails open (`RateLimitResult.allowed(maxRequestsAllowed)`) so payment traffic is never dropped due to a cache outage.
- **HTTP Headers**: Returns `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `Retry-After` (normalized to whole seconds, minimum `1`) on `429`.

### 4.3 Zero-Downtime API Key Rotation
Merchants can rotate API credentials without downtime via `POST /v1/merchants/api-keys/{keyId}/rotate`:
- Acquires a pessimistic lock (`findByMerchant_IdAndIdForUpdate`), rejects disabled keys (`API_KEY_DISABLED`), preserves the previous BCrypt hash in `previousKeySecretHash`, sets a **24-hour grace period** (`gracePeriodExpiresAt`), and returns the new raw `keySecret` once.
- During the grace window, `ApiKeyAuthHandler` in `api-gateway-service` accepts requests authenticated with **either the old secret or the new secret**.
- Immediately evicts stale key metadata and populates the updated `ApiKeyCacheEntry` in Redis `ApiKeyCache` (with `/internal/api-keys/{keyId}` as fallback).

### 4.4 Banking & Refund Simulator with Chaos Monkey Engine
`BankCallbackSimulator` and `BankRefundCallbackSimulator` in `payment-service` are driven by `SimulatorConfig` (`payment.simulator.*`):

| `ChaosMode` | Behavior |
| :--- | :--- |
| `NORMAL` | Probabilistic approvals using per-method `successRate` (default `90%`) and `minDelaySeconds`–`maxDelaySeconds` (`1s`–`5s`). |
| `SLOW` | Doubles simulated latency to test timeout handling and polling UIs. |
| `SUCCESS` | Forces `100%` approval across all payment methods. |
| `FAILURE` | Forces `100%` decline across all payment methods. |
| `TIMEOUT` | Drops callbacks completely to test stuck-payment / timeout behaviors. |

Deterministic test inputs (`4000000000003`, `4000000000002`, `fail@oksbi`, `BANK_CODE_FAIL`) are documented in [deployment.md](deployment.md).

### 4.5 Webhook Delivery Payload & `X-Rupixo-Signature` Verification
- **HTTP Request Body** ([WebhookDeliveryExecutor.java](../operations-service/src/main/java/dev/pawan/rupixo/operations_service/webhook/WebhookDeliveryExecutor.java)):
  ```json
  {
    "eventType": "PAYMENT_STATUS_UPDATED",
    "data": {
      "merchantId": "9c2e...",
      "paymentId": "4f8a...",
      "status": "CAPTURED"
    }
  }
  ```
- **Signature Format** ([SignerUtil.java](../common-lib/src/main/java/dev/pawan/rupixo/common_lib/util/SignerUtil.java) + [WebhookKafkaConsumer.java](../operations-service/src/main/java/dev/pawan/rupixo/operations_service/webhook/WebhookKafkaConsumer.java)):
  - `X-Rupixo-Signature` contains a **lowercase hexadecimal** HMAC-SHA256 digest (`HexFormat.of().formatHex(digest)`, with no `sha256=` prefix).
  - `WebhookKafkaConsumer` computes the HMAC over `{"event": "<eventType>", "payload": <data>}` serialized with Jackson using the merchant's decrypted webhook secret. See [route.ts](../frontend/src/app/api/webhook-receiver/route.ts) for a reference Node.js constant-time (`timingSafeEqual`) verifier.
