package dev.pawan.rupixo.operations_service.dto.response;

import dev.pawan.rupixo.common_lib.enums.WebhookEventStatus;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

public record WebhookDeliveryLogResponse(
        UUID id,
        UUID merchantId,
        String eventType,
        String targetUrl,
        WebhookEventStatus status,
        Integer attempts,
        LocalDateTime nextRetryAt,
        LocalDateTime lastAttemptAt,
        Integer lastResponseCode,
        String lastResponseBody,
        LocalDateTime deliveredAt,
        LocalDateTime createdAt,
        Map<String, Object> payload
) {
}
