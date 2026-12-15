# End-to-End Payment Flow Walkthrough (`curl`)

This walkthrough demonstrates an end-to-end merchant onboarding, order creation, card tokenization, payment execution, and refund flow against `api-gateway-service` (`http://localhost:8080`).

> [!NOTE]
> All request payloads below match the current `rupixo-microservices` DTOs. Make sure the infrastructure and all microservices are running (see [deployment.md](deployment.md)).

---

## 1. Sign Up a Merchant

```bash
curl -X POST http://localhost:8080/v1/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Pawan Sharma",
    "email": "merchant@rupixo.dev",
    "password": "SecurePassword123!",
    "businessName": "Pawan Retail Store",
    "businessType": "PRIVATE_LIMITED"
  }'
```
Supported `businessType` values: `LLP`, `PROPRIETORSHIP`, `PARTNERSHIP`, `PRIVATE_LIMITED`, `PUBLIC_LIMITED`, `TRUST`.

---

## 2. Login & Acquire JWT

```bash
curl -X POST http://localhost:8080/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "merchant@rupixo.dev",
    "password": "SecurePassword123!"
  }'
```
Save the returned `accessToken` from the response.

---

## 3. Activate Sandbox KYC

New merchants start in `PENDING_KYC`. Activate the merchant for sandbox payments and settlements:

```bash
curl -X POST http://localhost:8080/v1/merchants/me/activate-sandbox \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

---

## 4. Generate an API Key

```bash
curl -X POST http://localhost:8080/v1/merchants/api-keys \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "environment": "TEST"
  }'
```
Supported `environment` values: `TEST`, `LIVE`.

Take the returned `keyId` and one-time `keySecret`, then Base64-encode `keyId:keySecret` to form `Authorization: Basic <BASE64_CREDENTIALS>`.

---

## 5. Register a Webhook Listener (Optional)

You can register an HTTPS webhook endpoint (validated against `https?://.+` and SSRF rules with `app.webhook.require-https=true` and `app.webhook.allow-private-targets=false` by default). For local testing against `operations-service`'s built-in sink (`POST http://localhost:9020/webhook/success` directly on `operations-service`, since `GatewayRoutesConfig` does not map `/webhook/**` by default) or the Next.js receiver (`http://localhost:3000/api/webhook-receiver`), set `app.webhook.require-https=false` and `app.webhook.allow-private-targets=true` in your local config:

```bash
curl -X POST http://localhost:8080/v1/merchants/webhooks \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "targetUrl": "https://example.com/webhooks/rupixo",
    "eventTypes": "ALL"
  }'
```
Save the one-time `webhookSecret` to verify the `X-Rupixo-Signature` HMAC-SHA256 header on incoming deliveries.

---

## 6. Create an Order

```bash
curl -X POST http://localhost:8080/v1/orders \
  -H "Authorization: Basic <BASE64_CREDENTIALS>" \
  -H "X-Idempotency-Key: order-req-001" \
  -H "Content-Type: application/json" \
  -d '{
    "receipt": "REC_98765",
    "amount": {
      "amountUnits": 50000,
      "currency": "INR"
    },
    "notes": {
      "product": "Mechanical Keyboard"
    },
    "customerDetails": {
      "name": "Aarav Verma",
      "email": "aarav@example.com",
      "phone": "+919876543210"
    }
  }'
```
*(Optional)* To generate a public hosted checkout URL (`/checkout/[orderId]?token=...`, also openable via `/pay`), call:
```bash
curl -X POST http://localhost:8080/v1/orders/<ORDER_ID>/checkout-session \
  -H "Authorization: Basic <BASE64_CREDENTIALS>"
```

---

## 7. Tokenize a Test Card

```bash
curl -X POST http://localhost:8080/v1/vault/tokenize \
  -H "Authorization: Basic <BASE64_CREDENTIALS>" \
  -H "Content-Type: application/json" \
  -d '{
    "pan": "4111111111111111",
    "cvv": "123",
    "expiryMonth": 12,
    "expiryYear": 2028,
    "cardHolderName": "Aarav Verma"
  }'
```
Copy the returned `token` (e.g., `tok_...`).

---

## 8. Initiate Payment (Requires `X-Idempotency-Key`)

```bash
curl -X POST http://localhost:8080/v1/payment \
  -H "Authorization: Basic <BASE64_CREDENTIALS>" \
  -H "X-Idempotency-Key: pay-req-001" \
  -H "Content-Type: application/json" \
  -d '{
    "orderId": "<ORDER_ID>",
    "paymentMethod": "CARD",
    "methodDetails": {
      "token": "<TOKEN_FROM_STEP_7>"
    }
  }'
```
- Alternative `paymentMethod` / `methodDetails` payloads:
  - **UPI**: `"paymentMethod": "UPI", "methodDetails": { "vpa": "customer@okicici" }`
  - **NetBanking**: `"paymentMethod": "NET_BANKING", "methodDetails": { "BANK": "HDFC" }` (note uppercase `"BANK"` key)
- Within 1–5 seconds (under `ChaosMode.NORMAL`), `BankCallbackSimulator` transitions the payment through `AUTHORIZING` → `AUTHORIZED` → `CAPTURING` → `CAPTURED` and marks the order `PAID` (manual capture via `POST /v1/payment/{paymentId}/capture` also marks the order `PAID`).
- `OutboxPoller` publishes `PAYMENT_STATUS_UPDATED` to Kafka (`payment.events`), and `operations-service` delivers signed webhooks.

Inspect the state transition audit trail at any time:
```bash
curl http://localhost:8080/v1/payments/<PAYMENT_ID> \
  -H "Authorization: Basic <BASE64_CREDENTIALS>"
```

---

## 9. Issue a Refund & Trigger Sandbox Settlement (Optional)

### Issue a Partial or Full Refund
```bash
curl -X POST http://localhost:8080/v1/payments/<PAYMENT_ID>/refund \
  -H "Authorization: Basic <BASE64_CREDENTIALS>" \
  -H "Content-Type: application/json" \
  -d '{
    "amountUnits": 10000,
    "reason": "Customer requested partial refund"
  }'
```

### Trigger Sandbox Settlement
```bash
curl -X POST http://localhost:8080/v1/operations/settlements/trigger \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```
