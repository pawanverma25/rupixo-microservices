<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Rupixo Frontend Conventions

- **Persona Separation**:
  - **Merchant Console** (`/` + `/login` + `/signup` + `/dashboard/*`): Dark-themed (`#09090b`) merchant UI wrapped in `AppShell.tsx`. Keep observability/infrastructure clutter out of `/dashboard/*`. Use `ConfirmDialog.tsx` for destructive/settlement actions (API key rotate/revoke, DLQ replay, sandbox settlement trigger).
  - **Customer Checkout** (`/pay` + `/checkout/[orderId]`): Light-themed (`bg-slate-50`) public payer portal using `CheckoutWidget` in `"public"` mode, `StatusBadge` with `variant="light"`, and `src/lib/portal-routing.ts` (`parseCheckoutLinkInput` / `buildCheckoutPath`) for link parsing. No merchant login required.
  - **Unlisted Maintenance Hub** (`/maintenance`): Direct-URL ops page for gateway `/actuator/health` probes, Grafana/Prometheus/Zipkin/Eureka launch links, `localStorage` overrides (`src/lib/observability.ts`), and OCI SSH tunnel commands.
- **BFF Proxy Security (`src/app/api/gateway/[...path]/route.ts`, `src/lib/server/gateway-config.ts`)**:
  - Browser code must call `/api/gateway/*` via `gateway-client.ts`, never `api-gateway-service` directly.
  - `isAllowedGatewayPath()` enforces the path allowlist and blocks traversal and `/internal/**`.
- **Payment Rail Payloads (`CheckoutWidget.tsx`)**:
  - `CARD`: `{ token: "tok_..." }`
  - `UPI`: `{ vpa: "..." }`
  - `NET_BANKING`: `{ BANK: bankCode }` (key MUST be uppercase `BANK` to match `NetBankingPaymentProcessor`).
- **Verification**: Run `npm test`, `npm run lint`, and `npm run build` from `frontend/` after edits.
