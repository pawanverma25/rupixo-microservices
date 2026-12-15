# AGENTS.md — Rupixo Microservices

Repository-wide guidance for coding agents working in `rupixo-microservices`.

## 1. Architecture & Module Map

- **Java / Spring Boot Reactor (`pom.xml`)**: Java 25 (Virtual Threads), Spring Boot 4.1.2, Spring Cloud 2025.1.4.
  - `common-lib` (`1.0.0`): Shared DTOs, exceptions (`GlobalExceptionHandler`), Redis `IdempotencyFilter`, Lua rate limiters, AES-GCM/HMAC crypto (`SignerUtil`), `MerchantContextFilter`, and Kafka properties (`spring-boot-maven-plugin` `skip=true`).
  - `config-service` (`8888`): Spring Cloud Config Server backed by `https://github.com/pawanverma25/rupixo-config` (`GITHUB_TOKEN` required).
  - `eureka-service` (`8761`): Netflix Eureka service registry.
  - `api-gateway-service` (`8080`): Spring Cloud Gateway WebMVC (`GatewayRoutesConfig`, `GatewayAuthFilter`, `RoutesMatcher`), JWT (`Bearer`) & API key (`Basic`) auth, sliding-window rate limiting.
  - `merchant-service` (`9010`): Auth (`/v1/auth/**`), merchant profiles/KYC, API key rotation (24h grace period), customers, webhook configs (`postgres-merchant` / `merchant_db`).
  - `operations-service` (`9020`): Kafka webhook consumer, virtual-thread HMAC delivery, exponential-backoff retries, DLQ replay, T+1 & sandbox settlements (`postgres-operations` / `operations_db`).
  - `payment-service` (`9030`): Orders, HMAC-signed hosted checkout (`/v1/checkout/**`), non-blocking payment saga, capture, refunds, Card/UPI/NetBanking processors, outbox (`postgres-payment` / `payment_db`).
  - `vault-service` (`9040`): Card tokenization & two-layer AES-256-GCM envelope encryption (`postgres-vault` / `vault_db`).
- **Next.js Frontend (`frontend/`)**: Next.js 16.5.0, React 19.3.1, Tailwind CSS 4.3.3, TypeScript. See `frontend/AGENTS.md` for Next.js-specific rules.

## 2. Critical Conventions & Invariants

- **Build from Repo Root**: Always run `./mvnw` (or `.\mvnw.cmd` on Windows PowerShell) and `docker build -f <service>/Dockerfile ... .` from the **repository root (`.`)** so `common-lib` resolves properly.
- **Database Isolation**: Both `services.docker-compose.yaml` (local ports `5432`–`5435`) and `docker-compose.prod.yml` (internal hostnames `postgres-merchant`, `postgres-operations`, `postgres-payment`, `postgres-vault` on port `5432`) run **4 dedicated PostgreSQL 18 containers**. Never assume a shared `postgres` container in Compose.
- **Gateway Routing & Security**:
  - `GatewayRoutesConfig` explicitly maps `/v1/auth/**`, `/v1/merchants/**`, `/v1/vault/**`, `/v1/operations/**`, `/v1/orders/**`, `/v1/payment/**`, `/v1/payments/**`, and `/v1/checkout/**`.
  - `RoutesMatcher` treats `/v1/checkout/**`, `/v1/auth/signup`, and `/v1/auth/login` as built-in public routes.
  - `GatewayAuthFilter` strips client-supplied `X-Merchant-Id`, `X-Key-Id`, `X-User-Role`, and `X-Environment` headers and rejects `/internal/**` with `403 Forbidden`.
  - Frontend BFF (`frontend/src/lib/server/gateway-config.ts`) mirrors this via `isAllowedGatewayPath()`.
- **Frontend Persona Separation**:
  - **Merchant Console**: `/`, `/login`, `/signup`, `/dashboard/*` (dark UI; do not add observability clutter back into `/dashboard/*`).
  - **Customer Checkout**: `/pay`, `/checkout/[orderId]` (light-themed `bg-slate-50` public UI; NetBanking expects `{ BANK: bankCode }`).
  - **Maintenance & Observability Hub**: `/maintenance` (unlisted ops page for `/api/health`, Grafana/Prometheus/Zipkin/Eureka launch cards, `localStorage` overrides, and OCI SSH tunnel snippet).
- **Project Skills**: Read `.agents/skills/rupixo-microservices-dev/SKILL.md` for backend development/auto-configuration rules and `.agents/skills/rupixo-docker-deploy/SKILL.md` for Docker/OCI deployment rules.

## 3. Verification Commands

- **Backend**:
  ```bash
  ./mvnw -B test            # or .\mvnw.cmd -B test on Windows PowerShell
  ```
- **Frontend** (run inside `frontend/`):
  ```bash
  npm test                  # node --test src/lib/__tests__/frontend-core.test.ts
  npm run lint              # ESLint
  npm run build             # Next.js production build
  ```
- **Production Compose**:
  ```bash
  docker compose -f docker-compose.prod.yml config --quiet
  ```
