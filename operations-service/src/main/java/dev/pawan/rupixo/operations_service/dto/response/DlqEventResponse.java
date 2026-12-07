package dev.pawan.rupixo.operations_service.dto.response;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

public record DlqEventResponse(
        UUID id,
        UUID merchantId,
        UUID webhookEventId,
        String finalError,
        Map<String, Object> payload,
        LocalDateTime movedAt,
        LocalDateTime replayedAt,
        LocalDateTime createdAt
) {
}
