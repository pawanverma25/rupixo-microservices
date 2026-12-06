# syntax=docker/dockerfile:1.7
FROM eclipse-temurin:25-jdk AS build
WORKDIR /workspace

COPY pom.xml mvnw ./
COPY .mvn .mvn
COPY common-lib/pom.xml common-lib/pom.xml
COPY config-service/pom.xml config-service/pom.xml
COPY eureka-service/pom.xml eureka-service/pom.xml
COPY api-gateway-service/pom.xml api-gateway-service/pom.xml
COPY merchant-service/pom.xml merchant-service/pom.xml
COPY operations-service/pom.xml operations-service/pom.xml
COPY payment-service/pom.xml payment-service/pom.xml
COPY vault-service/pom.xml vault-service/pom.xml

RUN sed -i 's/\r$//' mvnw && chmod +x mvnw

COPY common-lib/src common-lib/src
COPY api-gateway-service/src api-gateway-service/src

RUN --mount=type=cache,target=/root/.m2 \
    ./mvnw -B -pl api-gateway-service -am package -DskipTests

FROM eclipse-temurin:25-jre AS runtime
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system appgroup \
    && useradd --system --gid appgroup appuser

COPY --from=build /workspace/api-gateway-service/target/*.jar /app/app.jar
RUN chown appuser:appgroup /app/app.jar

USER appuser
EXPOSE 8080

ENV JAVA_TOOL_OPTIONS="-XX:+UseContainerSupport -XX:MaxRAMPercentage=60.0 -XX:+ExitOnOutOfMemoryError"

HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --retries=5 \
    CMD curl -fsS http://localhost:8080/actuator/health || exit 1

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
