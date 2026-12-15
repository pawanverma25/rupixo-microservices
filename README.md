# Rupixo Microservices

[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-4.1.2-brightgreen.svg)](https://spring.io/projects/spring-boot)
[![Spring Cloud](https://img.shields.io/badge/Spring%20Cloud-2025.1.4-brightgreen.svg)](https://spring.io/projects/spring-cloud)
[![Java](https://img.shields.io/badge/Java-25%20(Virtual%20Threads)-orange.svg)](https://openjdk.org/)
[![Next.js](https://img.shields.io/badge/Next.js-16.5.0-black.svg)](https://nextjs.org/)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL%2018-blue.svg)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Cache%20%26%20Queue-Redis%207-red.svg)](https://redis.io/)
[![Apache Kafka](https://img.shields.io/badge/Streaming-Apache%20Kafka%20KRaft-black.svg)](https://kafka.apache.org/)
[![PCI-DSS](https://img.shields.io/badge/Security-PCI--DSS%20Envelope%20Encryption-purple.svg)](#features-at-a-glance)

A full-stack distributed payment gateway, PCI-style card vault, and merchant operations platform built with **Java 25 (Virtual Threads)**, **Spring Boot 4.1.2**, **Spring Cloud 2025.1.4**, and a **Next.js 16.5.0** merchant console & hosted checkout UI.

---

## Documentation Index

| Guide | What It Covers |
| :--- | :--- |
| **[Architecture & Core Flows](docs/architecture.md)** | 7-phase payment lifecycle, UML sequence/FSM/ERD diagrams, gateway auth & Lua rate limiting, idempotency, payment saga, card vault encryption, outbox, Kafka webhooks, DLQ, Chaos Monkey simulator, and settlements. |
| **[API Reference](docs/api-reference.md)** | Complete endpoint tables across `merchant-service`, `payment-service`, `vault-service`, `operations-service`, and `/internal/**`. |
| **[End-to-End Payment Walkthrough](docs/payment-walkthrough.md)** | Step-by-step `curl` guide from merchant signup, sandbox KYC, and API key creation through order creation, card tokenization, payment, and refund. |
| **[Frontend Console & BFF](docs/frontend.md)** | Next.js 16 BFF proxy, `HttpOnly` JWT vs. API Key auth modes, Merchant Console (`/dashboard/*`), Customer Checkout (`/pay`, `/checkout/[orderId]`), unlisted `/maintenance` ops hub, Vercel deployment, and `/api/webhook-receiver` (also see [frontend/README.md](frontend/README.md)). |
| **[Local Setup, Deployment & Ops](docs/deployment.md)** | Local Docker infrastructure, Maven build & startup order, `docker-compose.prod.yml` for OCI Ampere A1 ARM64, Caddy TLS, `.env` reference, and sandbox test values. |

---

## Features at a Glance

- **Merchant Onboarding & Zero-Downtime Key Rotation**: Merchant signup/login (JWT), KYC & settlement bank configuration, one-click sandbox KYC activation, customer directory, and revocable/rotatable API keys (`rzp_<env>_...`) with a **24-hour rotation grace period** where both old and new secrets work.
- **Orders & Public Customer Checkout**: Order lifecycle with expiry, HMAC-signed checkout sessions (`/v1/checkout/**`), and a dedicated light-themed Customer Checkout UI (`/pay` and `/checkout/[orderId]`) requiring no merchant login.
- **Multi-Rail Payments, Saga & Chaos Simulator**: Card (tokenized), UPI, and NetBanking (`{ BANK: bankCode }`) rails orchestrated via a non-blocking payment saga, finite state machine (`PaymentTransitionLog`), manual/auto capture, Chaos Monkey bank/refund simulators (`NORMAL`, `SLOW`, `SUCCESS`, `FAILURE`, `TIMEOUT`), and partial/full refunds.
- **Gateway Security & Hardening**: Strict servlet filter ordering (`RequestContextFilter` → `GatewayAuthFilter` +1 → `MerchantContextFilter` +2 → `IdempotencyFilter` +3), inbound identity header stripping, `/internal/**` blocking (`403 Forbidden`), JWT vs. API-key route-mode enforcement, and cross-merchant card token ownership verification (`VaultServiceImpl.charge`).
- **PCI-Style Card Vault**: Two-layer AES-256-GCM envelope encryption (per-card random 32-byte DEK encrypted by `vault.master-key`) with immediate in-memory PAN byte zeroing (`Arrays.fill`) and strict `merchantId` token scoping.
- **Reliability & High-Throughput Concurrency**: Java 25 Virtual Threads, Redis + DB request idempotency (`X-Idempotency-Key`), atomic Redis Lua sliding-window rate limiting (fail-open resilience, `Retry-After` in seconds), Resilience4j circuit breakers/retries/bulkheads, and ShedLock-coordinated schedulers.
- **Event-Driven Webhooks & DLQ**: Transactional outbox → Kafka (`payment.events`, `order.events`, `refund.events`, `settlement.events`) → SSRF-validated (`require-https=true`, `allow-private-targets=false` by default), HMAC-SHA256-signed (`X-Rupixo-Signature`) delivery on virtual threads with atomic Lua queue popping, per-event `ReentrantLock` + terminal-state guards, exponential backoff (`1m`–`24h`), 60s `PENDING`/`FAILED` DB reconciliation, and Dead-Letter Queue (DLQ) replay.
- **T+1 Settlements**: Automated daily (`23:00`) and on-demand sandbox settlement batches with refund deduction, 2% platform fee + 18% GST calculation, unique `settlement_payment.payment_id` claim enforcement, and `SETTLEMENT_PROCESSED`/`SETTLEMENT_FAILED` outbox events.
- **Separated Next.js 16 Portals**: BFF-proxied **Merchant Console** (`/login`, `/signup`, `/dashboard/*`), light-themed **Customer Checkout** (`/pay`, `/checkout/[orderId]`), and an unlisted **Maintenance & Observability Hub** (`/maintenance`), deployable to Vercel behind an OCI Caddy TLS reverse proxy.

---

## Architecture Overview

```mermaid
flowchart LR
    User([Merchant / Customer]) -->|HTTPS| FE[Next.js 16 Frontend & BFF :3000]
    FE -->|/api/gateway/*| GW[api-gateway-service :8080]
    API([Direct API Client]) -->|Bearer JWT / Basic Key| GW

    subgraph Platform
        CS[config-service :8888]
        EU[eureka-service :8761]
    end

    subgraph Core Services
        MS[merchant-service :9010]
        PS[payment-service :9030]
        VS[vault-service :9040]
        OS[operations-service :9020]
    end

    subgraph Infrastructure & Observability
        PG[(PostgreSQL 18)]
        RD[(Redis 7)]
        KF[(Kafka KRaft)]
        OBS[Prometheus / Grafana / Zipkin]
    end

    GW -->|Eureka + Feign| MS & PS & VS & OS
    GW --> RD

    PS -->|Feign| MS & VS
    OS -->|Feign| MS & PS

    MS & PS & VS & OS --> PG & RD
    MS & PS & OS --> KF

    GW & MS & PS & VS & OS -.-> CS & EU & OBS
```

### Modules & Services

| Module | Port | Role | Key Dependencies / Datastores |
| :--- | :---: | :--- | :--- |
| `common-lib` | — | Shared DTOs, exceptions, idempotency, rate limiters, crypto, Kafka & web filters | Redis, JPA, Actuator, Micrometer, Zipkin |
| `config-service` | `8888` | Centralized Spring Cloud Config Server backed by `rupixo-config` Git repo | Spring Cloud Config Server, Eureka Client |
| `eureka-service` | `8761` | Service registry and discovery server | Netflix Eureka Server |
| `api-gateway-service` | `8080` | Edge gateway (`gateway-server-webmvc`), JWT & API key auth, rate limiting, explicit `/v1/**` routes | Redis, OpenFeign, JJWT |
| `merchant-service` | `9010` | Merchant signup/login, KYC, API key lifecycle, customer records, webhook configs | `postgres-merchant` (`merchant_db`), Redis, Kafka, MapStruct |
| `operations-service` | `9020` | Kafka consumer, HMAC webhook delivery & retries, DLQ replay, T+1 settlements | `postgres-operations` (`operations_db`), Redis, Kafka, ShedLock, OpenFeign |
| `payment-service` | `9030` | Orders, hosted checkout, payment saga & capture, refunds, adapters, outbox | `postgres-payment` (`payment_db`), Redis, Kafka, ShedLock, Resilience4j |
| `vault-service` | `9040` | PCI-style card tokenization & AES-GCM envelope encryption (`DEK` + master key) | `postgres-vault` (`vault_db`), Redis, MapStruct, Resilience4j |
| `frontend` | `3000` | Next.js 16.5.0 / React 19.3.1 Merchant Console, Customer Checkout (`/pay`, `/checkout/[orderId]`), `/maintenance` hub & BFF | Next.js, Tailwind CSS 4, `lucide-react` |

---

## Repository Structure

```text
rupixo-microservices/
├── pom.xml                        # Root Maven reactor aggregator (8 Java modules)
├── mvnw / mvnw.cmd                # Maven Wrapper
├── services.docker-compose.yaml   # Local dev infra (4x Postgres 18, Redis 7, Confluent Kafka)
├── docker-compose.prod.yml        # Production Compose (infra + 7 services + monitoring profile)
├── .env.example                   # Environment variable template for production Compose
├── Caddyfile.example              # Caddy TLS reverse-proxy template for OCI / production
├── AGENTS.md                      # Repository instructions & conventions for coding agents
├── .agents/skills/                # Project-specific runbook skills (dev & Docker/OCI deploy)
├── postgres-init/                 # Legacy single-DB SQL init script (Compose uses 4 dedicated Postgres containers)
├── docs/                          # Detailed architecture, API, frontend & deployment guides
├── common-lib/                    # Shared auto-configured Spring Boot library (1.0.0)
├── config-service/                # Spring Cloud Config Server + Dockerfile
├── eureka-service/                # Netflix Eureka Server + Dockerfile
├── api-gateway-service/           # API Gateway + Auth filters + Dockerfile
├── merchant-service/              # Merchant, Auth, API Keys, Webhooks + Dockerfile
├── operations-service/            # Webhook delivery, DLQ, Settlements + Dockerfile
├── payment-service/               # Orders, Checkout, Payments, Refunds, Outbox + Dockerfile
├── vault-service/                 # Card tokenization & envelope encryption + Dockerfile
├── frontend/                      # Next.js 16 Merchant Console, Customer Checkout, /maintenance & BFF
└── observablity/                  # Zipkin, Prometheus & Grafana Compose + provisioning
```

---

## Quick Start (Local Development)

1. **Start infrastructure** (PostgreSQL 18, Redis 7, Kafka):
   ```bash
   docker compose -f services.docker-compose.yaml up -d
   ```
2. **Build all Java modules** from the repository root:
   ```bash
   ./mvnw -B clean package -DskipTests      # Linux / macOS
   .\mvnw.cmd -B clean package -DskipTests  # Windows PowerShell
   ```
3. **Export `GITHUB_TOKEN`** (for `config-service`) and start services in order:
   `config-service` (`8888`) → `eureka-service` (`8761`) → `merchant-service` (`9010`), `vault-service` (`9040`), `payment-service` (`9030`), `operations-service` (`9020`) → `api-gateway-service` (`8080`).
4. **Start the Next.js frontend**:
   ```bash
   cd frontend && cp .env.example .env.local && npm install && npm run dev
   ```

For full local setup, Docker/OCI Ampere A1 deployment, environment variables, troubleshooting, and sandbox test values, see **[docs/deployment.md](docs/deployment.md)**.

---

## Testing & Verification

```bash
# Compile & run backend tests across all 8 Maven modules
./mvnw -B test            # Linux / macOS
.\mvnw.cmd -B test        # Windows PowerShell

# Run frontend unit tests, lint, and production build
cd frontend
npm test
npm run lint
npm run build
```

---

## License

This project is open-source. Add a root `LICENSE` file (e.g., MIT) if distributing publicly.
