package dev.pawan.rupixo.common_lib.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import dev.pawan.rupixo.common_lib.enums.EventAggregateType;
import dev.pawan.rupixo.common_lib.enums.OutboxStatus;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record OutboxEventView(
        UUID id,
        String sourceService,
        EventAggregateType aggregateType,
        UUID aggregateId,
        String eventType,
        OutboxStatus status,
        Integer attempts,
        String lastError,
        LocalDateTime publishedAt,
        LocalDateTime createdAt,
        Map<String, Object> payload
) {
}
