---
name: rupixo-microservices-dev
description: >-
  Use this skill when developing, modifying, building, or troubleshooting the
  rupixo-microservices Spring Boot 4 / Java 25 payment platform locally—including
  adding endpoints, modifying common-lib auto-configurations, or running the
  multi-module Maven reactor build.
---

# Rupixo Microservices Development Runbook

Follow these project-specific conventions and workflows when working inside `rupixo-microservices`.

## 1. Module Dependency & Build Order

- `common-lib` (`1.0.0`) is a shared library (`spring-boot-maven-plugin` `skip=true`) consumed by `api-gateway-service`, `merchant-service`, `operations-service`, `payment-service`, and `vault-service`.
- Always build from the repository root using the Maven wrapper so `common-lib` resolves from the reactor:
  ```bash
  # Build all modules
  ./mvnw -B clean package -DskipTests

  # Build a single service plus common-lib
  ./mvnw -B -pl payment-service -am package -DskipTests
  ```
- On Windows PowerShell, use `.\mvnw.cmd` instead of `./mvnw`.

## 2. `common-lib` Auto-Configuration Conventions

`common-lib` registers shared beans via `common-lib/src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`:
- `SharedResilienceAutoConfiguration`: `IdempotencyFilter`, `RedisIdempotencyStore`, rate limiters.
- `SharedSecurityAutoConfiguration`: `SignerUtil`, `BCryptPasswordEncoder(12)`, `@RequestScope MerchantContext`, conditional `masterKeyEncryptor` (`vault.master-key`) and `webhookSecretEncryptor` (`webhook.secret-encryption-key`).
- `SharedWebFilterAutoConfiguration`: `MerchantContextFilter`.
- `SharedKafkaAutoConfiguration`: `KafkaProperties` (`app.kafka.topics`).
- `SharedExceptionHandlerAutoConfiguration`: `GlobalExceptionHandler`.
- `SharedAuditAutoConfiguration`: JPA auditing.

When adding shared filters, properties, or utilities to `common-lib`:
1. Guard optional beans with `@ConditionalOnProperty` or `@ConditionalOnMissingBean` so services that don't configure those properties (e.g., `api-gateway-service` has no JPA/DB) do not fail at startup.
2. Note that `ZipkinConfig` (`@Value("${management.zipkin.tracing.endpoint}")`) requires `management.zipkin.tracing.endpoint` whenever active.

## 3. Security & Inter-Service Boundaries

- **Gateway (`api-gateway-service`)**: `GatewayAuthFilter` validates `Bearer` (JWT) or `Basic` (API key) credentials, enforces Redis sliding-window rate limits on API keys, and injects `X-Merchant-Id`, `X-Key-Id`, `X-User-Role`, and `X-Environment`.
- **Downstream Services**: `MerchantContextFilter` reads `X-Merchant-Id` and `X-Key-Id` directly from request headers without re-verifying tokens.
- **Internal Controllers**: `/internal/customers/**`, `/internal/merchants/**`, `/internal/payments/**`, and `/internal/vault/**` are for Feign service-to-service calls only. Never expose `/internal/**` through gateway public/protected route mappings.

## 4. Local Infrastructure & Startup Sequence

1. Start Postgres (`5432`), Redis (`6379`), and Confluent Kafka (`9092` / `29092`):
   ```bash
   docker compose -f services.docker-compose.yaml up -d
   ```
2. Export `GITHUB_TOKEN` (required by `config-service` to clone `https://github.com/pawanverma25/rupixo-config`).
3. Start Spring Boot apps in strict order:
   1. `config-service` (`8888`)
   2. `eureka-service` (`8761`)
   3. `merchant-service` (`9010`), `vault-service` (`9040`), `payment-service` (`9030`), `operations-service` (`9020`)
   4. `api-gateway-service` (`8080`)

## 5. Validation Checklist

- After editing `common-lib` or any `pom.xml`, run `.\mvnw.cmd -B clean test-compile` (or `./mvnw -B clean test-compile`) from the root to verify all 8 modules compile together.
- Verify no hardcoded `localhost` credentials or real secrets are introduced into tracked YAML or Java files.
