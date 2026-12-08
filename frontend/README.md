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
| `/dashboard/observability` | `GET /api/health` → `/actuator/health` + Grafana, Prometheus, Zipkin, Eureka quick-launch & per-browser URL overrides |
| `/dashboard/playground` | Custom gateway request runner & HTTP call log |

## Deploying to Vercel

1. **Import Repository**: Connect the `rupixo-microservices` GitHub repository in Vercel and set **Root Directory** to `frontend`. `frontend/vercel.json` configures Next.js and a 30s `maxDuration` for `/api/gateway/[...path]/route.ts`.
2. **Environment Variables** (in Vercel Project Settings):
   - `RUPIXO_GATEWAY_URL=https://<your-oci-api-domain>` (required — server-side BFF target)
   - `RUPIXO_COOKIE_SECURE=true` (optional — auto-detected from HTTPS / `x-forwarded-proto`)
   - `NEXT_PUBLIC_GRAFANA_URL`, `NEXT_PUBLIC_PROMETHEUS_URL`, `NEXT_PUBLIC_ZIPKIN_URL`, `NEXT_PUBLIC_EUREKA_URL` (optional — default to `http://localhost:3000`, `:9090`, `:9411`, `:8761` for SSH-tunneled access)
3. **OCI TLS Reverse Proxy**: In `docker-compose.prod.yml`, `api-gateway-service` remains bound to `127.0.0.1:8080`. Use the root `Caddyfile.example` on your OCI host to terminate Let's Encrypt TLS on ports 80/443 and reverse-proxy to `127.0.0.1:8080`.
4. **SSH-Tunneled Observability**: Because Grafana (`:3000`), Prometheus (`:9090`), Zipkin (`:9411`), and Eureka (`:8761`) bind to `127.0.0.1` on OCI, forward them from your workstation:
   ```bash
   ssh -N -L 3000:127.0.0.1:3000 -L 9090:127.0.0.1:9090 -L 9411:127.0.0.1:9411 -L 8761:127.0.0.1:8761 <user>@<oci-host>
   ```
   Then launch them directly from `/dashboard/observability` or the sidebar quick links (or customize URLs per-browser in `localStorage`).
5. **Webhook Receiver Note**: `/api/webhook-receiver` uses an in-memory `globalThis` buffer suitable for single-process local dev. On Vercel serverless functions, use the Postgres-backed **Delivery Logs** (`GET /v1/operations/webhook-deliveries`) and **DLQ** tabs on `/dashboard/webhooks`.
