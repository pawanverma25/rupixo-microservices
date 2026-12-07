# Rupixo Microservices

A payment gateway and merchant operations platform built with **Java 25**, **Spring Boot 4.1.2**, and **Spring Cloud 2025.1.4**.

---

## Architecture Overview

```mermaid
flowchart LR
    Client([Merchant / Client]) -->|HTTP/HTTPS| GW[api-gateway-service :8080]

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

    subgraph Infrastructure
        PG[(PostgreSQL 18)]
        RD[(Redis 7)]
        KF[(Kafka KRaft)]
    end

    GW -->|Eureka + Feign| MS
    GW --> PS
    GW --> VS
    GW --> RD

    PS -->|Feign| MS
    PS -->|Feign| VS
    OS -->|Feign| MS
    OS -->|Feign| PS

    MS & PS & VS & OS --> PG
    MS & PS & VS & OS --> RD
    MS & PS & OS --> KF

    GW & MS & PS & VS & OS -.-> CS
    GW & MS & PS & VS & OS -.-> EU
```

### Services & Modules

| Module | Default Port | Role | Key Dependencies / Datastores |
| :--- | :---: | :--- | :--- |
| `common-lib` | — | Shared DTOs, exceptions, idempotency, rate limiting, crypto, Kafka & web filters | Redis, JPA, Actuator, Micrometer, Zipkin |
| `config-service` | `8888` | Centralized Spring Cloud Config Server backed by `rupixo-config` Git repo | Spring Cloud Config Server, Eureka Client |
| `eureka-service` | `8761` | Service registry and discovery server | Netflix Eureka Server |
| `api-gateway-service` | `8080` | Edge gateway (`spring-cloud-starter-gateway-server-webmvc`), JWT & API key auth, rate limiting | Redis, OpenFeign (`merchant-service`), JJWT |
| `merchant-service` | `9010` | Merchant signup/login (JWT), API key lifecycle & rotation, customer records, webhook configs | PostgreSQL, Redis, Kafka, MapStruct |
| `operations-service` | `9020` | Kafka event consumer, HMAC-signed webhook delivery/retries, DLQ recording, daily settlements | PostgreSQL, Redis, Kafka, ShedLock, OpenFeign |
| `payment-service` | `9030` | Orders, payment initiation & capture, refunds, payment adapters (Card, UPI, NetBanking), outbox | PostgreSQL, Redis, Kafka, ShedLock, Resilience4j, OpenFeign |
| `vault-service` | `9040` | PCI-style card tokenization & envelope encryption (`DEK` + `vault.master-key`) | PostgreSQL, Redis, MapStruct |

---

## Key Architectural Patterns

### 1. Gateway Authentication & Context Propagation
- Implemented in [GatewayAuthFilter.java](file:///d:/developement/SpringBoot/rupixo-microservices/api-gateway-service/src/main/java/dev/pawan/rupixo/api_gateway_service/security/GatewayAuthFilter.java).
- Routes configured under `app.security.public-routes` bypass auth; protected routes accept either:
  - `Authorization: Bearer <jwt>` verified via [JwtAuthHandler.java](file:///d:/developement/SpringBoot/rupixo-microservices/api-gateway-service/src/main/java/dev/pawan/rupixo/api_gateway_service/security/handler/JwtAuthHandler.java) (injects `X-Merchant-Id` and `X-User-Role`).
  - `Authorization: Basic <base64(keyId:secret)>` verified via [ApiKeyAuthHandler.java](file:///d:/developement/SpringBoot/rupixo-microservices/api-gateway-service/src/main/java/dev/pawan/rupixo/api_gateway_service/security/handler/ApiKeyAuthHandler.java) using Redis `ApiKeyCache`, Feign lookup (`ApiKeyLookupClient`), BCrypt verification, and sliding-window rate limiting (`X-RateLimit-Limit`, `X-RateLimit-Remaining`, injects `X-Merchant-Id`, `X-Environment`, `X-Key-Id`).
- Downstream services reconstruct `MerchantContext` via [MerchantContextFilter.java](file:///d:/developement/SpringBoot/rupixo-microservices/common-lib/src/main/java/dev/pawan/rupixo/common_lib/web/MerchantContextFilter.java).

### 2. Request Idempotency
- Implemented in [IdempotencyFilter.java](file:///d:/developement/SpringBoot/rupixo-microservices/common-lib/src/main/java/dev/pawan/rupixo/common_lib/idempotency/IdempotencyFilter.java) backed by `RedisIdempotencyStore`.
- Guards `POST`, `PUT`, and `PATCH` requests carrying `X-Idempotency-Key` (scoped by `merchantId` when present), claiming a 30-second in-progress lock and caching `<400` responses for 24 hours for deterministic replay.

### 3. Transactional Outbox, Webhooks & DLQ
- Services emit domain events via `OutboxEvent` tables and publish to Kafka topics configured under `app.kafka.topics` (`payment.events`, `order.events`, `refund.events`, `settlement.events`).
- [WebhookKafkaConsumer.java](file:///d:/developement/SpringBoot/rupixo-microservices/operations-service/src/main/java/dev/pawan/rupixo/operations_service/webhook/WebhookKafkaConsumer.java) consumes events, looks up active merchant targets, signs payloads with HMAC-SHA256 ([SignerUtil.java](file:///d:/developement/SpringBoot/rupixo-microservices/common-lib/src/main/java/dev/pawan/rupixo/common_lib/util/SignerUtil.java)) into `X-Rupixo-Signature`, and enqueues deliveries.
- [WebhookDeliveryScheduler.java](file:///d:/developement/SpringBoot/rupixo-microservices/operations-service/src/main/java/dev/pawan/rupixo/operations_service/webhook/WebhookDeliveryScheduler.java) and [WebhookDeliveryExecutor.java](file:///d:/developement/SpringBoot/rupixo-microservices/operations-service/src/main/java/dev/pawan/rupixo/operations_service/webhook/WebhookDeliveryExecutor.java) dispatch deliveries on Java virtual threads with ShedLock coordination and exponential backoff (`1m`, `5m`, `30m`, `2h`, `8h`, `24h`, up to 7 attempts before moving to `DlqEvent`).

### 4. Scheduled Settlements & Card Vault
- [SettlementEngine.java](file:///d:/developement/SpringBoot/rupixo-microservices/operations-service/src/main/java/dev/pawan/rupixo/operations_service/settlement/SettlementEngine.java) runs daily at `23:00` (`0 0 23 * * ?`) under ShedLock (`operations-settlement-engine`) using virtual threads to settle unsettled captured payments per merchant.
- [VaultEncryptionConfig.java](file:///d:/developement/SpringBoot/rupixo-microservices/vault-service/src/main/java/dev/pawan/rupixo/vault_service/config/VaultEncryptionConfig.java) uses AES-GCM envelope encryption (`vault.master-key` base64-decoded key encrypts per-card Data Encryption Keys, which encrypt PAN data).

---

## API Surface Summary

| Service | Base Path | Key Endpoints |
| :--- | :--- | :--- |
| `merchant-service` | `/v1/auth` | `POST /signup`, `POST /login` |
| `merchant-service` | `/v1/merchants/api-keys` | `POST /`, `GET /`, `DELETE /{keyId}`, `POST /{keyId}/rotate` |
| `merchant-service` | `/v1/merchants/webhooks` | `POST /`, `GET /`, `GET /{id}`, `PUT /{id}`, `DELETE /{id}` |
| `payment-service` | `/v1/orders` | `POST /` |
| `payment-service` | `/v1/payment` | `POST /` (requires `X-Idempotency-Key`), `POST /{paymentId}/capture` |
| `payment-service` | `/v1/payments` | `POST /{paymentId}/refund`, `GET /refunds/{refundId}`, `GET /{paymentId}/refunds` |
| `vault-service` | `/v1/vault` | `POST /tokenize` |
| `operations-service` | `/webhook` | `POST /success` (local test receiver) |
| Internal (service-to-service only) | `/internal/**` | `/internal/customers/**`, `/internal/merchants/**`, `/internal/payments/**`, `/internal/vault/**` |

> **Security Note:** `/internal/**` endpoints rely on network isolation and gateway filtering. Never expose service ports `9010`–`9040` or route `/internal/**` publicly.

---

## Repository Structure

```text
rupixo-microservices/
├── pom.xml                        # Root Maven reactor aggregator
├── mvnw / mvnw.cmd                # Maven Wrapper (Maven 3.10.0)
├── docker-compose.prod.yml        # Unified production Compose (infra + 7 services + monitoring profile)
├── services.docker-compose.yaml   # Local dev infra (Postgres, Redis, Confluent Kafka + Control Center)
├── .env.example                   # Environment variable template for production Compose
├── .dockerignore
├── common-lib/                    # Shared auto-configured library (1.0.0)
├── config-service/                # Spring Cloud Config Server + Dockerfile
├── eureka-service/                # Netflix Eureka Server + Dockerfile
├── api-gateway-service/           # API Gateway + Auth filters + Dockerfile
├── merchant-service/              # Merchant, Auth, API Keys, Webhooks + Dockerfile
├── operations-service/            # Webhook delivery, DLQ, Settlements + Dockerfile
├── payment-service/               # Orders, Payments, Refunds, Outbox + Dockerfile
├── vault-service/                 # Card tokenization & encryption + Dockerfile
└── observablity/                  # Zipkin, Prometheus, Grafana Compose & provisioning
```

---

## Getting Started (Local Development)

### Prerequisites
- **JDK 25**
- **Docker & Docker Compose**
- GitHub Personal Access Token (`GITHUB_TOKEN`) with read access to `https://github.com/pawanverma25/rupixo-config`

### 1. Start Local Infrastructure
```bash
docker compose -f services.docker-compose.yaml up -d
```
This starts a dedicated PostgreSQL 18 container per service alongside Redis and Confluent Kafka:
- `postgres-merchant` (`localhost:5432`, `merchant_db`)
- `postgres-operations` (`localhost:5433`, `operations_db`)
- `postgres-payment` (`localhost:5434`, `payment_db`)
- `postgres-vault` (`localhost:5435`, `vault_db`)

Optionally start local observability (Zipkin `:9411`, Prometheus `:9090`, Grafana `:3000`):
```bash
docker compose -f observablity/docker-compose.yml up -d
```

### 2. Build All Modules
```bash
# Linux / macOS
./mvnw -B clean package -DskipTests

# Windows PowerShell
.\mvnw.cmd -B clean package -DskipTests
```

### 3. Run Services in Startup Order
Set `GITHUB_TOKEN` (for `config-service`), then start services in order:
1. `config-service` (`8888`)
2. `eureka-service` (`8761`)
3. `merchant-service` (`9010`), `vault-service` (`9040`), `payment-service` (`9030`), `operations-service` (`9020`)
4. `api-gateway-service` (`8080`)

---

## Containerized Deployment (`docker-compose.prod.yml`)

Each service has its own multi-stage `Dockerfile` (`eclipse-temurin:25-jdk` build + `eclipse-temurin:25-jre` non-root runtime, multi-arch `linux/amd64` + `linux/arm64` compatible for Oracle Cloud Ampere A1).

1. Create `.env` from the template and fill in strong secrets:
   ```bash
   cp .env.example .env
   ```
2. Validate the resolved Compose configuration:
   ```bash
   docker compose -f docker-compose.prod.yml config --quiet
   ```
3. Build and start the core stack:
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
4. Optionally enable Zipkin, Prometheus, and Grafana via the `monitoring` profile:
   ```bash
   docker compose -f docker-compose.prod.yml --profile monitoring up -d
   ```

> **Note:** `docker-compose.prod.yml` binds `api-gateway-service` (`8080`), `eureka-service` (`8761`), and monitoring UIs (`3000`, `9090`, `9411`) to `127.0.0.1`. Place a TLS reverse proxy (Nginx or Caddy) in front of `127.0.0.1:8080` and access admin UIs over SSH tunnels.

---

## Environment Variables Reference

| Variable | Used By | Description |
| :--- | :--- | :--- |
| `GITHUB_TOKEN` | `config-service` | GitHub token for `rupixo-config` repository |
| `SPRING_PROFILES_ACTIVE` | All services | Active Spring profile (default `prod` in prod Compose) |
| `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` | `postgres` | PostgreSQL database name and credentials |
| `REDIS_PASSWORD` | `redis` | Redis `--requirepass` authentication secret |
| `KAFKA_CLUSTER_ID` | `kafka` | KRaft cluster UUID (22-char base64) |
| `JWT_SECRET_KEY` | `api-gateway-service`, `merchant-service`, `payment-service` | HMAC secret for signing/verifying JWTs |
| `VAULT_MASTER_KEY` | `vault-service`, `common-lib` | Base64-encoded AES-256 master key for DEK encryption |
| `WEBHOOK_SECRET_ENCRYPTION_KEY` | `merchant-service`, `operations-service`, `common-lib` | Base64-encoded AES-256 key for webhook secrets |
| `GRAFANA_ADMIN_USER` / `GRAFANA_ADMIN_PASSWORD` | `grafana` | Grafana admin credentials (`monitoring` profile) |
