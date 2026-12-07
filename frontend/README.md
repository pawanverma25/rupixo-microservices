# Rupixo Merchant Console & Payment Sandbox (Next.js 16)

A Next.js App Router frontend for **`rupixo-microservices`**, built with TypeScript, Tailwind CSS v4, and a server-side Backend-for-Frontend (BFF) proxy to `api-gateway-service`.

## Why a BFF Proxy (`/api/gateway/*`)?

`api-gateway-service` (`:8080`) enforces JWT / Basic API-Key checks inside `GatewayAuthFilter` without CORS preflight (`OPTIONS`) bypass rules. By proxying requests through Next.js Route Handlers:
1. Browser requests stay same-origin (no CORS failures).
2. Merchant JWT tokens from `POST /v1/auth/login` are stored in an `HttpOnly`, `SameSite=Lax` cookie (`rupixo_jwt`).
3. Requests can switch dynamically between **JWT Session** (`Bearer`) and **API Key** (`Basic keyId:keySecret`) while exposing `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-Idempotency-Key` telemetry.
4. `/internal/**` routes are explicitly blocked by the BFF allowlist.

## Prerequisites

1. Start the Rupixo backend infrastructure and Spring Boot services so `api-gateway-service` is reachable (default `http://localhost:8080`).
2. Configure environment variables (optional if gateway is on `http://localhost:8080`):
   ```bash
   cp .env.example .env.local
   ```

## Running Locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Features & Backend Mapping

| Console Page | Backend Endpoints Used |
| :--- | :--- |
| `/signup` & `/login` | `POST /v1/auth/signup`, `POST /v1/auth/login` |
| `/dashboard/api-keys` | `GET`, `POST`, `DELETE /{keyId}`, `POST /{keyId}/rotate` on `/v1/merchants/api-keys` |
| `/dashboard/webhooks` | `GET`, `POST`, `PUT /{id}`, `DELETE /{id}` on `/v1/merchants/webhooks` + built-in `/api/webhook-receiver` with `X-Rupixo-Signature` HMAC-SHA256 verification |
| `/dashboard/vault` | `POST /v1/vault/tokenize` (with client-side Luhn check & BIN brand preview) |
| `/dashboard/orders` | `POST /v1/orders`, `POST /v1/payment` (with `X-Idempotency-Key`), `POST /v1/payment/{id}/capture` |
| `/dashboard/payments` | `POST /v1/payment/{id}/capture`, `POST /v1/payments/{id}/refund`, `GET /v1/payments/{id}/refunds`, `GET /v1/payments/refunds/{refundId}` |
| `/dashboard/playground` | Custom gateway request runner & HTTP call log |
