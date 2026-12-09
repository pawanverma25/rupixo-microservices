# Rupixo Microservices

A full-stack payment gateway, card vault, and merchant operations platform built with **Java 25**, **Spring Boot 4.1.2**, **Spring Cloud 2025.1.4**, and a **Next.js 16.5.0** merchant console & hosted checkout UI.

---

## Documentation Index

| Guide | What It Covers |
| :--- | :--- |
| **[Architecture & Core Flows](docs/architecture.md)** | Gateway auth & rate limiting, idempotency, payment saga & state machine, refunds, card vault encryption, transactional outbox, Kafka webhooks, DLQ, and settlements. |
| **[API Reference](docs/api-reference.md)** | Complete endpoint tables across `merchant-service`, `payment-service`, `vault-service`, `operations-service`, and `/internal/**`. |
| **[Frontend Console & BFF](docs/frontend.md)** | Next.js 16 BFF proxy, `HttpOnly` JWT vs. API Key auth modes, dashboard routes, hosted `/checkout/[orderId]`, and `/api/webhook-receiver`. |
| **[Local Setup, Deployment & Ops](docs/deployment.md)** | Local Docker infrastructure, Maven build & startup order, `docker-compose.prod.yml` for OCI Ampere A1 ARM64, Caddy TLS, `.env` reference, and sandbox test values. |

---

## Features at a Glance

- **Merchant Onboarding & Dual Auth**: Merchant signup/login (JWT), KYC & settlement bank configuration, one-click sandbox KYC activation, customer directory, and revocable/rotatable API keys (`rzp_<env>_...`) with a 24-hour rotation grace period.
- **Orders & Hosted Checkout**: Order lifecycle with expiry, HMAC-signed public checkout sessions (`/checkout/[orderId]`), and an embeddable checkout widget.
- **Multi-Rail Payments & Refunds**: Card (tokenized), UPI, and NetBanking rails orchestrated via a non-blocking payment saga, state machine (`PaymentTransitionLog`), manual/auto capture, simulated bank callbacks (`ChaosMode`), and partial/full refunds.
- **PCI-Style Card Vault**: Two-layer AES-256-GCM envelope encryption (per-card random DEK encrypted by `vault.master-key`) with in-memory PAN byte zeroing.
- **Reliability & Concurrency**: Redis + DB request idempotency (`X-Idempotency-Key`), sliding-window API key rate limiting, Resilience4j circuit breakers/retries/bulkheads, and ShedLock-coordinated schedulers.
- **Event-Driven Webhooks & DLQ**: Transactional outbox → Kafka (`payment.events`, `order.events`, `refund.events`, `settlement.events`) → SSRF-validated, HMAC-SHA256-signed (`X-Rupixo-Signature`) delivery on virtual threads with exponential backoff retries and Dead-Letter Queue (DLQ) replay.
- **T+1 Settlements**: Automated daily (`23:00`) and on-demand sandbox settlement batches with 2% platform fee + 18% GST calculation.
- **Next.js 16 Merchant Console**: Full BFF-proxied dashboard with live gateway health, telemetry charts, interactive API playground, and a built-in webhook receiver.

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
| `api-gateway-service` | `8080` | Edge gateway (`gateway-server-webmvc`), JWT & API key auth, rate limiting | Redis, OpenFeign, JJWT |
| `merchant-service` | `9010` | Merchant signup/login, KYC, API key lifecycle, customer records, webhook configs | PostgreSQL, Redis, Kafka, MapStruct |
| `operations-service` | `9020` | Kafka consumer, HMAC webhook delivery & retries, DLQ replay, T+1 settlements | PostgreSQL, Redis, Kafka, ShedLock, OpenFeign |
| `payment-service` | `9030` | Orders, hosted checkout, payment saga & capture, refunds, adapters, outbox | PostgreSQL, Redis, Kafka, ShedLock, Resilience4j |
| `vault-service` | `9040` | PCI-style card tokenization & AES-GCM envelope encryption (`DEK` + master key) | PostgreSQL, Redis, MapStruct, Resilience4j |
| `frontend` | `3000` | Next.js 16.5.0 / React 19.3.1 merchant console, BFF proxy, hosted checkout UI | Next.js, Tailwind CSS 4, `lucide-react` |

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
├── postgres-init/                 # init-databases.sql creating service DBs
├── docs/                          # Detailed architecture, API, frontend & deployment guides
├── common-lib/                    # Shared auto-configured Spring Boot library (1.0.0)
├── config-service/                # Spring Cloud Config Server + Dockerfile
├── eureka-service/                # Netflix Eureka Server + Dockerfile
├── api-gateway-service/           # API Gateway + Auth filters + Dockerfile
├── merchant-service/              # Merchant, Auth, API Keys, Webhooks + Dockerfile
├── operations-service/            # Webhook delivery, DLQ, Settlements + Dockerfile
├── payment-service/               # Orders, Checkout, Payments, Refunds, Outbox + Dockerfile
├── vault-service/                 # Card tokenization & envelope encryption + Dockerfile
├── frontend/                      # Next.js 16 Merchant Dashboard, BFF & Hosted Checkout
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

For full local setup, Docker/OCI Ampere A1 deployment, environment variables, and sandbox test values, see **[docs/deployment.md](docs/deployment.md)**.
