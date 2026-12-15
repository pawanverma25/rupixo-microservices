---
name: rupixo-docker-deploy
description: >-
  Use this skill when building container images, validating docker-compose.prod.yml,
  or deploying rupixo-microservices to Docker or Oracle Cloud Infrastructure (OCI)
  Always Free Tier (Ampere A1 ARM64).
---

# Rupixo Container & OCI Deployment Runbook

Use this workflow to build, validate, and run the containerized `rupixo-microservices` stack with `docker-compose.prod.yml`.

## 1. Dockerfile & Build Context Rules

- Every microservice has its own Dockerfile (`<service>/Dockerfile`) using multi-stage builds (`eclipse-temurin:25-jdk` -> `eclipse-temurin:25-jre`), non-root `appuser`, `/actuator/health` `HEALTHCHECK`, and container-aware `JAVA_TOOL_OPTIONS`.
- **Important**: Every `<service>/Dockerfile` MUST be built with the **repository root (`.`)** as the Docker build context because `api-gateway-service`, `merchant-service`, `operations-service`, `payment-service`, and `vault-service` depend on the local `common-lib` module.
  ```bash
  docker build -f payment-service/Dockerfile -t rupixo-payment-service .
  ```
- When building on Windows for Linux/ARM64 targets, the Dockerfiles strip CRLF from `mvnw` (`sed -i 's/\r$//' mvnw`). Keep `.dockerignore` updated so `*/target` and `.env` are excluded from build contexts.

## 2. Environment Preparation

1. Copy `.env.example` to `.env` (never commit `.env`):
   ```bash
   cp .env.example .env
   ```
2. Populate all required secrets (`GITHUB_TOKEN`, `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `JWT_SECRET_KEY`, `VAULT_MASTER_KEY`, `WEBHOOK_SECRET_ENCRYPTION_KEY`, `GRAFANA_ADMIN_PASSWORD`) and per-service DB names (`MERCHANT_DB_NAME`, `OPERATIONS_DB_NAME`, `PAYMENT_DB_NAME`, `VAULT_DB_NAME`).
3. Ensure `rupixo-config` (or `prod` profile properties / env overrides) resolves the 4 dedicated Postgres service hostnames (`postgres-merchant:5432`, `postgres-operations:5432`, `postgres-payment:5432`, `postgres-vault:5432`), plus `redis:6379`, `kafka:9092`, and `eureka-service:8761` instead of `localhost`. Note that `docker-compose.prod.yml` already injects `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, and `*_DB_NAME` into each service.

## 3. Compose Validation & Startup

1. Validate Compose syntax and `.env` variable interpolation before starting:
   ```bash
   docker compose -f docker-compose.prod.yml config --quiet
   ```
2. Build and start the core stack (4 dedicated Postgres 18 containers, Redis 7, Confluent Kafka KRaft, Config, Eureka, 4 domain services, API Gateway):
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
3. Optional observability stack (`zipkin`, `prometheus`, `grafana`):
   ```bash
   docker compose -f docker-compose.prod.yml --profile monitoring up -d
   ```

## 4. Oracle Cloud Free Tier (Ampere A1) Checks

- Use `VM.Standard.A1.Flex` (`linux/arm64`)—all configured images (`eclipse-temurin:25-jdk/jre`, `postgres:18-alpine`, `redis:7-alpine`, `confluentinc/confluent-local:7.8.0`) support `linux/arm64`.
- Consider adding a 4 GB swapfile on the OCI host (`fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile`) as a safety net against burst memory spikes.
- Confirm container health and memory ceilings:
  ```bash
  docker compose -f docker-compose.prod.yml ps
  docker stats --no-stream
  ```
- `api-gateway-service` (`8080`), `eureka-service` (`8761`), and monitoring UIs (`3000`, `9090`, `9411`) bind to `127.0.0.1` only.
- Use `Caddyfile.example` (copy to `/etc/caddy/Caddyfile` with your API domain) to terminate Let's Encrypt TLS on ports `80`/`443` and reverse-proxy to `127.0.0.1:8080`, after opening ports `80`/`443` in both the **OCI VCN Security List / NSG** and the **VM OS firewall** (`iptables`/`ufw`).
- Deploy `frontend/` to Vercel with **Root Directory = `frontend`** (`frontend/vercel.json`) and `RUPIXO_GATEWAY_URL=https://<your-oci-api-domain>`. Access OCI-tunneled monitoring UIs (`ssh -N -L 3000:127.0.0.1:3000 -L 9090:127.0.0.1:9090 -L 9411:127.0.0.1:9411 -L 8761:127.0.0.1:8761 <user>@<oci-host>`) via the unlisted `/maintenance` route.
