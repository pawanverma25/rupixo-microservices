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
2. Populate all required secrets (`GITHUB_TOKEN`, `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `JWT_SECRET_KEY`, `VAULT_MASTER_KEY`, `WEBHOOK_SECRET_ENCRYPTION_KEY`, `GRAFANA_ADMIN_PASSWORD`).
3. Ensure `rupixo-config` (or `prod` profile properties / env overrides) resolves container service names (`postgres:5432`, `redis:6379`, `kafka:9092`, `eureka-service:8761`) instead of `localhost`.

## 3. Compose Validation & Startup

1. Validate Compose syntax and `.env` variable interpolation before starting:
   ```bash
   docker compose -f docker-compose.prod.yml config --quiet
   ```
2. Build and start the core stack (Postgres, Redis, Confluent Kafka KRaft, Config, Eureka, 4 domain services, API Gateway):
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
- `api-gateway-service` (`8080`), `eureka-service` (`8761`), and monitoring UIs (`3000`, `9090`, `9411`) bind to `127.0.0.1` only. Expose `80`/`443` publicly only via a reverse proxy (Nginx/Caddy) after opening ports in both the **OCI VCN Security List** and the **VM OS firewall** (`iptables`/`ufw`).
