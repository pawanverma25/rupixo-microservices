# Frontend Console & BFF Architecture

The `frontend/` application is a **Next.js 16.5.0** (React `19.3.1`, Tailwind CSS `4.3.3`, TypeScript) application cleanly separated into three distinct UI personas:

1. **Merchant Console** (`/`, `/login`, `/signup`, `/dashboard/*`) — dark-themed developer & merchant operations portal without infrastructure/observability clutter.
2. **Customer Checkout** (`/pay`, `/checkout/[orderId]`) — light-themed (`bg-slate-50`) public payer portal for Card, UPI, and NetBanking payments without login.
3. **Maintenance & Observability Hub** (`/maintenance`) — unlisted direct-URL ops console for live gateway actuator probes, Grafana/Prometheus/Zipkin/Eureka quick-launch cards, per-browser URL overrides, and OCI SSH tunnel setup.

---

## 1. Backend-for-Frontend (BFF) Proxy

Browser code never calls `api-gateway-service` directly. All requests go through `frontend/src/lib/gateway-client.ts` (`callGateway()`) to Next.js API route handlers:

- **`/api/gateway/[...path]`** (`frontend/src/app/api/gateway/[...path]/route.ts`):
  - Proxies `GET`, `POST`, `PUT`, `PATCH`, and `DELETE` to `${RUPIXO_GATEWAY_URL}` with `cache: "no-store"` and a 30s `AbortSignal.timeout`.
  - Enforces `isAllowedGatewayPath()` (`frontend/src/lib/server/gateway-config.ts`): rejects path traversal/special characters (`..`, `://`, `//`, `\`, `?`, `#`, `;`, `%`, control chars), blocks any path segment equal to `internal`, and allows only:
    - `/v1/auth`, `/v1/merchants`, `/v1/orders`, `/v1/payment`, `/v1/payments`, `/v1/vault`, `/v1/operations`, `/v1/checkout`, `/webhook`, `/actuator/health` (note: `/webhook/**` requires explicit gateway mapping in `rupixo-config`, as `GatewayRoutesConfig` only maps `/v1/**`).
  - Forwards `Content-Type`, `Accept`, `X-Idempotency-Key`, and upstream rate-limit headers (`x-ratelimit-limit`, `x-ratelimit-remaining`, `x-ratelimit-reset`, `retry-after`, `x-retry-after`).
- **`/api/health`**: Probes `${RUPIXO_GATEWAY_URL}/actuator/health` (3s timeout) and returns reachability, HTTP status, and latency.

---

## 2. Authentication Modes & Storage

`AuthContext` (`frontend/src/components/AuthContext.tsx`) supports switching between JWT and API Key authentication from the sidebar (`AppShell.tsx`):

| Mode | Where Credentials Live | How Requests Are Authenticated |
| :--- | :--- | :--- |
| **`jwt`** (default) | `HttpOnly`, `SameSite=Lax` cookie named `rupixo_jwt` (never readable by browser JS) | `/api/session/login` & `/api/session/signup` set `rupixo_jwt`. `/api/gateway/*` reads the cookie server-side and attaches `Authorization: Bearer <jwt>`. `/api/session/me` checks claims/expiry; `/api/session/logout` clears it. |
| **`apikey`** | Browser `localStorage` (`rupixo_workspace_v1_${merchantId}`) | `callGateway()` sends `X-Rupixo-Auth-Mode: apikey`, `X-Rupixo-Api-Key-Id`, and `X-Rupixo-Api-Key-Secret` to `/api/gateway/*`, which converts them server-side to `Authorization: Basic base64(keyId:keySecret)`. |
| **`public`** | None (uses signed `?token=` query param) | Used by `/checkout/[orderId]` (and `/webhook/success` if exposed via `rupixo-config`); no `Authorization` header is attached. |

---

## 3. Application Routes & Features

### Public Entry, Merchant Auth & Hosted Customer Checkout Routes
- **`/`**: Public landing page presenting the two primary entry portals (**Merchant Console** via `/signup` & `/login`, and **Customer Checkout** via `/pay`).
- **`/login`**: Merchant sign-in form (`/api/session/login` → `/dashboard`).
- **`/signup`**: Merchant registration (`name`, `email`, `password`, `businessName`, `businessType`) that creates the merchant, logs in immediately, and redirects to `/dashboard`.
- **`/pay`**: Light-themed (`bg-slate-50`) public Customer Pay entry portal (`frontend/src/app/pay/page.tsx`). Allows payers to paste a full hosted checkout URL or enter `Order ID` + `Checkout Token` manually (validated via `parseCheckoutLinkInput()` / `buildCheckoutPath()` in `frontend/src/lib/portal-routing.ts`) and jump straight to `/checkout/[orderId]?token=...` with no login required.
- **`/checkout/[orderId]`**: Light-themed (`bg-slate-50`) public hosted checkout page driven by `?token=<hmac-signed-token>`. Fetches `/v1/checkout/{orderId}?token=...`, renders `CheckoutWidget` in `"public"` mode (`Card` live tokenize, `UPI / QR` with `{ vpa }`, `NetBanking` with `{ BANK: bankCode }`, and `StatusBadge variant="light"`), polls every 2.5s while `AUTHORIZING`/`CAPTURING`, and shows a customer-friendly completion receipt once `order.status === "PAID"`.

### Merchant Dashboard (`/dashboard/*`)
Protected by `DashboardLayout` (redirects unauthenticated users to `/login`) and wrapped in `AppShell` (which includes a quick link to the Customer Pay Portal `/pay`, `JWT` vs `API Key` auth switcher, and live `Logs` telemetry drawer — without observability/infrastructure clutter):
- **`/dashboard`**: Overview with KYC status banner (one-click `Activate Sandbox KYC`), 4 KPI cards (Captured Volume, Orders, Settled Net, Active Keys/Webhooks), `TelemetryCharts` (payment volume by rail, status distribution, success rate), and recent orders/payments.
- **`/dashboard/orders`**: Create orders (`POST /v1/orders`), filter by status (`ALL`, `CREATED`, `ATTEMPTED`, `PAID`, `CANCELLED`), inspect JSON, cancel orders, generate public checkout links (`POST /v1/orders/{id}/checkout-session` with `Open as Customer` link), or run the in-console `CheckoutWidget` simulator.
- **`/dashboard/payments`**: Tabbed `Payments` and `Refunds` views. Slide-over inspector displays the `PaymentTransitionLog` state-machine timeline, `Capture Authorized Payment`, `Issue Refund`, and raw JSON.
- **`/dashboard/customers`**: Searchable customer directory (`GET /v1/merchants/customers`) with JSON inspector.
- **`/dashboard/vault`**: List vaulted card tokens (`GET /v1/vault/tokens`), copy token IDs, and tokenize new cards (`POST /v1/vault/tokenize`) with live card preview, Luhn/CVV validation, and brand detection (`VISA`, `MASTERCARD`, `AMEX`, `RUPAY`).
- **`/dashboard/settlements`**: View T+1 settlement batches (gross, fee+GST, net payout, bank ref), trigger sandbox settlements (`POST /v1/operations/settlements/trigger`, guarded by `ConfirmDialog`), and inspect settled `paymentIds`.
- **`/dashboard/webhooks`**: 4 tabs — `Endpoints` (create/delete webhook configs), `Delivery Logs` (`/v1/operations/webhook-deliveries`), `DLQ` (inspect & replay `/v1/operations/dlq/{id}/replay`, guarded by `ConfirmDialog`), and `Local Receiver` (`/api/webhook-receiver` + `Test /webhook/success`).
- **`/dashboard/api-keys`**: Create (`TEST`/`LIVE`), rotate, and revoke API keys (rotate/revoke guarded by `ConfirmDialog`); displays the one-time `keySecret` and loads it into `workspace.activeApiKey` for testing `apikey` mode.
- **`/dashboard/settings`**: Update merchant business profile, GST/PAN, and settlement bank account/IFSC (`GET/PUT /v1/merchants/me`), or activate sandbox KYC.
- **`/dashboard/playground`**: Interactive API runner against `/api/gateway/*` with preset endpoints, optional `X-Idempotency-Key`, JSON body editor, and session telemetry logs.

### Unlisted Maintenance & Observability Hub (`/maintenance`)
- **`/maintenance`**: Unlisted direct-URL operations page (`frontend/src/app/maintenance/page.tsx`) kept separate from merchant navigation. Provides a live `/api/health` → `/actuator/health` gateway probe, quick-launch cards for Grafana (`:3000`), Prometheus (`:9090`), Zipkin (`:9411`), and Eureka (`:8761`), per-browser `localStorage` URL overrides (`frontend/src/lib/observability.ts`, sanitized to `http://`/`https://`), and a copyable OCI SSH port-forward command.

---

## 4. Built-In Local Webhook Receiver & Workspace Sync

- **`/api/webhook-receiver`** (`frontend/src/app/api/webhook-receiver/route.ts`): An in-memory receiver (`globalThis.__rupixoWebhookEvents`, capped at 50 events) supporting `POST`, `GET`, and `DELETE`. When `?secret=<webhookSecret>` is provided, it verifies the `X-Rupixo-Signature` HMAC-SHA256 header.
- **Workspace Sync (`src/lib/workspace-sync.ts`)**: `syncFromWebhooks()` reconciles captured webhook events into the browser's per-merchant `localStorage` workspace using monotonic status ranks so the dashboard updates seamlessly during local testing.

---

## 5. Testing, Local Port Conflicts & Vercel Deployment

- **Checks & Unit Tests**:
  ```bash
  cd frontend
  npm test        # node --test src/lib/__tests__/frontend-core.test.ts
  npm run lint    # ESLint
  npm run build   # Next.js production build
  ```
  - **Unit test coverage (`src/lib/__tests__/frontend-core.test.ts`)**: Covers Luhn/CVV/UUID validation, card brand detection, `isAllowedGatewayPath()`, `shouldUseSecureCookie()`, `decodeJwtPayload()`, monotonic `workspace-sync`, `observability.ts` sanitization & `localStorage` overrides, and `portal-routing.ts` (`parseCheckoutLinkInput` / `buildCheckoutPath`).
- **Local Port `3000` Conflict**: Both Grafana (`observablity/docker-compose.yml`) and Next.js (`npm run dev`) default to port `3000`. Run Next.js on a separate port (`npx next dev -p 3001`) if Grafana is active.
- **Deploying to Vercel** (see [frontend/README.md](../frontend/README.md)):
  - Set the Vercel **Root Directory** to `frontend` (`frontend/vercel.json` configures a 30s `maxDuration` for `/api/gateway/[...path]`).
  - Set `RUPIXO_GATEWAY_URL=https://<your-oci-api-domain>` (and optionally `RUPIXO_COOKIE_SECURE=true`) in Vercel environment variables.
  - Access SSH-tunneled monitoring UIs via the unlisted `/maintenance` route (`NEXT_PUBLIC_GRAFANA_URL`, `NEXT_PUBLIC_PROMETHEUS_URL`, `NEXT_PUBLIC_ZIPKIN_URL`, `NEXT_PUBLIC_EUREKA_URL` or browser overrides).
  - **Serverless Caveat**: Because `/api/webhook-receiver` stores events in an in-memory `globalThis` buffer, it is intended for single-process local development only. In Vercel serverless production, inspect webhook attempts via Postgres-backed **Delivery Logs** (`GET /v1/operations/webhook-deliveries`) and **DLQ** (`GET /v1/operations/dlq`) on `/dashboard/webhooks`.
