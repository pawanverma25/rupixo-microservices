package dev.pawan.rupixo.payment_service.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import dev.pawan.rupixo.common_lib.entity.Money;
import dev.pawan.rupixo.common_lib.enums.RefundStatus;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record RefundResponse(
        UUID id,
        UUID paymentId,
        UUID merchantId,
        Money amount,
        RefundStatus status,
        String gatewayReference,
        String bankReference,
        String errorCode,
        String errorDescription,
        String reason,
        Map<String, Object> notes,
        LocalDateTime processedAt,
        LocalDateTime createdAt
) {
}
