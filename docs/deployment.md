# Local Setup, Deployment & Operations

This guide covers running `rupixo-microservices` locally, deploying the containerized stack to Docker / Oracle Cloud Infrastructure (OCI Ampere A1 ARM64), environment variables, sandbox test values, and operational notes.

---

## 1. Local Development

### Prerequisites
- **JDK 25**
- **Node.js 20+** (for `frontend/`)
- **Docker & Docker Compose**
- **GitHub Personal Access Token (`GITHUB_TOKEN`)** with read access to `https://github.com/pawanverma25/rupixo-config`

### Step 1: Start Local Infrastructure
```bash
docker compose -f services.docker-compose.yaml up -d
```
This starts dedicated PostgreSQL 18 containers per service alongside Redis 7 and Confluent Kafka:
- `postgres-merchant` (`localhost:5432`, `merchant_db`)
- `postgres-operations` (`localhost:5433`, `operations_db`)
- `postgres-payment` (`localhost:5434`, `payment_db`)
- `postgres-vault` (`localhost:5435`, `vault_db`)

Optionally start the local observability stack (Zipkin `:9411`, Prometheus `:9090`, Grafana `:3000`):
```bash
docker compose -f observablity/docker-compose.yml up -d
```

### Step 2: Build All Backend Modules
Always run the Maven wrapper from the repository root so `common-lib` resolves from the reactor:
```bash
# Linux / macOS
./mvnw -B clean package -DskipTests

# Windows PowerShell
.\mvnw.cmd -B clean package -DskipTests
```

### Step 3: Start Microservices in Order
Export `GITHUB_TOKEN` (used by `config-service`), then start services in strict dependency order:
1. `config-service` (`8888`)
2. `eureka-service` (`8761`)
3. `merchant-service` (`9010`), `vault-service` (`9040`), `payment-service` (`9030`), `operations-service` (`9020`)
4. `api-gateway-service` (`8080`)

### Step 4: Start the Next.js Frontend
```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) (note: if Grafana is also running on `:3000`, run Next.js on another port such as `npx next dev -p 3001`).

---

## 2. Containerized & OCI Ampere A1 Deployment (`docker-compose.prod.yml`)

Every microservice has a multi-stage `Dockerfile` (`eclipse-temurin:25-jdk` build → `eclipse-temurin:25-jre` non-root `appuser` runtime, `/actuator/health` `HEALTHCHECK`, multi-arch `linux/amd64` + `linux/arm64`).

> [!IMPORTANT]
> Always build service Dockerfiles with the **repository root (`.`)** as the build context (e.g., `docker build -f payment-service/Dockerfile -t rupixo-payment-service .`) because services depend on `common-lib`.

1. **Create `.env` from the template** and fill in strong secrets:
   ```bash
   cp .env.example .env
   ```
   Generate Base64-encoded AES-256 keys (required by `VaultEncryptionConfig`, which Base64-decodes `VAULT_MASTER_KEY` and `WEBHOOK_SECRET_ENCRYPTION_KEY`) and a strong JWT secret:
   ```bash
   openssl rand -base64 32   # Use for VAULT_MASTER_KEY, WEBHOOK_SECRET_ENCRYPTION_KEY, and JWT_SECRET_KEY
   ```
   For `KAFKA_CLUSTER_ID`, generate a 22-character Base64 UUID (e.g., `docker run --rm confluentinc/confluent-local:7.8.0 kafka-storage random-uuid`).
2. **Validate the Compose configuration**:
   ```bash
   docker compose -f docker-compose.prod.yml config --quiet
   ```
3. **Build and start the core stack** (4 dedicated PostgreSQL 18 containers — `postgres-merchant`, `postgres-operations`, `postgres-payment`, `postgres-vault` — Redis 7, Kafka KRaft, Config, Eureka, 4 domain services, API Gateway):
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
4. **Optionally enable observability** (`zipkin`, `prometheus` using `observablity/prometheus.prod.yml`, `grafana`):
   ```bash
   docker compose -f docker-compose.prod.yml --profile monitoring up -d
   ```

### TLS Reverse Proxy (`Caddyfile.example`), OCI Security & Vercel Frontend
- `docker-compose.prod.yml` binds `api-gateway-service` (`8080`), `eureka-service` (`8761`), and monitoring UIs (`3000`, `9090`, `9411`) to **`127.0.0.1` only**.
- Use [Caddyfile.example](../Caddyfile.example) (or Nginx) to terminate HTTPS and reverse-proxy public traffic to `127.0.0.1:8080`.
- Deploy `frontend/` to Vercel with **Root Directory = `frontend`** (`frontend/vercel.json`) and `RUPIXO_GATEWAY_URL=https://<your-oci-api-domain>`.
- On **Oracle Cloud Infrastructure (OCI) Free Tier (`VM.Standard.A1.Flex`, `linux/arm64`)**:
  - Open ports `80`/`443` in both the **OCI VCN Security List** and the **VM OS firewall** (`iptables`/`ufw`).
  - Access Grafana/Prometheus/Zipkin/Eureka securely over SSH port forwarding (e.g., `ssh -N -L 3000:127.0.0.1:3000 -L 9090:127.0.0.1:9090 -L 9411:127.0.0.1:9411 -L 8761:127.0.0.1:8761 ubuntu@<vm-ip>`) and launch them from the unlisted `/maintenance` page on the frontend.
  - Consider adding a 4 GB swapfile on the OCI host as a safety net against JVM burst memory spikes.

---

## 3. Environment Variables Reference

### Backend & Production Compose (`.env.example`)

| Variable | Used By | Description |
| :--- | :--- | :--- |
| `GITHUB_TOKEN` | `config-service` | GitHub PAT with read access to `rupixo-config`. |
| `SPRING_PROFILES_ACTIVE` | All services | Active Spring profile (`prod` in production Compose). |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` | `postgres-*` containers & services | Shared credentials for the 4 per-service Postgres 18 containers (`postgres-merchant`, `postgres-operations`, `postgres-payment`, `postgres-vault`). |
| `MERCHANT_DB_NAME` / `OPERATIONS_DB_NAME` / `PAYMENT_DB_NAME` / `VAULT_DB_NAME` | `postgres-*` & domain services | Per-service database names (`merchant_db`, `operations_db`, `payment_db`, `vault_db`). |
| `REDIS_PASSWORD` | `redis`, services | Redis `--requirepass` authentication secret. |
| `KAFKA_CLUSTER_ID` | `kafka` | KRaft cluster UUID (22-char base64). |
| `JWT_SECRET_KEY` | `api-gateway-service`, `merchant-service`, `payment-service` | HMAC secret for signing/verifying JWTs. |
| `VAULT_MASTER_KEY` | `vault-service`, `common-lib` | Base64-encoded AES-256 master key for DEK encryption. |
| `WEBHOOK_SECRET_ENCRYPTION_KEY` | `merchant-service`, `operations-service`, `common-lib` | Base64-encoded AES-256 key for webhook secrets. |
| `GRAFANA_ADMIN_USER` / `GRAFANA_ADMIN_PASSWORD` | `grafana` | Grafana admin credentials (`monitoring` profile). |

### Frontend (`frontend/.env.example`)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `RUPIXO_GATEWAY_URL` | `http://localhost:8080` | Server-side BFF target URL for `api-gateway-service`. |
| `RUPIXO_COOKIE_SECURE` | Auto-detected | Optional `"true"` / `"false"` override for the `rupixo_jwt` cookie `Secure` flag. |
| `NEXT_PUBLIC_GRAFANA_URL` | `http://localhost:3000` | Grafana URL shown on `/maintenance`. |
| `NEXT_PUBLIC_PROMETHEUS_URL` | `http://localhost:9090` | Prometheus URL shown on `/maintenance`. |
| `NEXT_PUBLIC_ZIPKIN_URL` | `http://localhost:9411` | Zipkin URL shown on `/maintenance`. |
| `NEXT_PUBLIC_EUREKA_URL` | `http://localhost:8761` | Eureka URL shown on `/maintenance`. |

---

## 4. Sandbox Test Values & Operational Notes

### Sandbox Magic Values (Simulated Processors)
- **Card (`vault-service` `CardPaymentProcessor`)**:
  - PAN `4000000000003` → `CARD_DECLINED`
  - PAN `4000000000002` → `CARD_EXPIRED`
  - Any other valid Luhn PAN → `Pending` (`CARD_PROCESSOR_*`), auto-authorized & captured by `BankCallbackSimulator` (`5s`).
- **UPI (`payment-service` `UPIPaymentProcessor`)**:
  - `vpa: "fail@oksbi"` → `UPI_REJECTED`
  - Any other VPA → `Pending` (`UPI_PROCESSOR_*`), resolved by `BankCallbackSimulator`.
- **NetBanking (`payment-service` `NetBankingPaymentProcessor`)**:
  - `BANK: "BANK_CODE_FAIL"` → `BANK_REJECTED`
  - Any other bank code → `Pending` (`NBK_PROCESSOR_*`), resolved by `BankCallbackSimulator`.
- **Webhook Test Receiver**: Use `POST /webhook/success` directly on `operations-service` (`http://localhost:9020/webhook/success`, returns `204`; note `GatewayRoutesConfig` does not map `/webhook/**` by default) or the Next.js receiver at `/api/webhook-receiver` (supports `?secret=` HMAC verification). Because `WebhookUrlValidator` defaults to `app.webhook.require-https=true` and `app.webhook.allow-private-targets=false`, override both to `false`/`true` respectively in local dev config when targeting `http://localhost`.

### Operational Notes
- **External Config Repo & Gateway Routing**: Services import configuration from `config-service` (`https://github.com/pawanverma25/rupixo-config`). Ensure `GITHUB_TOKEN` is set and `prod` properties resolve Docker service names (`postgres-merchant`, `postgres-operations`, `postgres-payment`, `postgres-vault`, `redis`, `kafka`, `eureka-service`) when running in Compose (`docker-compose.prod.yml` also passes `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, and `*_DB_NAME` explicitly to each domain service). [GatewayRoutesConfig.java](../api-gateway-service/src/main/java/dev/pawan/rupixo/api_gateway_service/config/GatewayRoutesConfig.java) defines explicit routes for `merchant-service` (`/v1/auth/**`, `/v1/merchants/**`), `vault-service` (`/v1/vault/**`), `operations-service` (`/v1/operations/**`), and `payment-service` (`/v1/orders/**`, `/v1/payment/**`, `/v1/payments/**`, `/v1/checkout/**`), while `GatewayAuthFilter` blocks `/internal/**` externally with `403 Forbidden`.
- **Observability Directory (`observablity/`)**: Note the directory spelling `observablity/` in the repo. `observablity/grafana/provisioning/datasources/datasource.yml` auto-provisions Prometheus, while `observablity/grafana/provisioning/dashboards/` currently contains `dashboards.yml` without pre-built `.json` dashboard files.

### Troubleshooting Common Issues
- **`config-service` fails to start**: Verify `GITHUB_TOKEN` is exported and has read access to `pawanverma25/rupixo-config`.
- **Downstream services fail with `Connection refused` or unknown host**: Confirm services started in strict dependency order (`config-service` → `eureka-service` → domain services → `api-gateway-service`) and wait for Eureka registration (~15–30s).
- **Port `3000` conflict locally**: Both `grafana` (`observablity/docker-compose.yml`) and Next.js (`frontend/`) default to port `3000`. Run Next.js on a different port (e.g., `npx next dev -p 3001`) when running Grafana locally.
- **Docker build fails resolving `common-lib`**: Always run `docker build` from the repository root (`.`), not inside a service subdirectory.
- **Vault fails on startup with `IllegalKeySize` / `InvalidKeyException`**: `VAULT_MASTER_KEY` must be a valid Base64-encoded 16/24/32-byte key (use `openssl rand -base64 32`).

### Key Application Configuration Properties (`rupixo-config`)
```yaml
payment:
  simulator:
    poll-interval-ms: 2000
    chaos-mode: NORMAL              # NORMAL, SLOW, SUCCESS, FAILURE, TIMEOUT
    methods:
      CARD:
        min-delay-seconds: 1
        max-delay-seconds: 5
        success-rate: 90

app:
  rate-limiter:
    strategy: sliding-window-lua    # fixed-window, sliding-window, sliding-window-lua
  kafka:
    topics:
      payments: payment.events
      orders: order.events
      refunds: refund.events
      settlements: settlement.events
    outbox:
      poll-interval-ms: 5000
  webhook:
    require-https: true               # Override to false for local http:// testing
    allow-private-targets: false      # Override to true for local localhost/private testing
    delivery:
      redis-key: webhook-retry
```

For a step-by-step `curl` test flow across signup, API key creation, order creation, card tokenization, payment, and refund, see **[payment-walkthrough.md](payment-walkthrough.md)**.
