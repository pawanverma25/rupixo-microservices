package dev.pawan.rupixo.payment_service.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import dev.pawan.rupixo.common_lib.entity.Money;
import dev.pawan.rupixo.common_lib.enums.PaymentMethod;
import dev.pawan.rupixo.common_lib.enums.PaymentStatus;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record PaymentDetailResponse(
        UUID id,
        UUID orderId,
        UUID merchantId,
        Money amount,
        PaymentStatus status,
        PaymentMethod method,
        Map<String, Object> methodDetails,
        String bankReference,
        String processorReference,
        String errorCode,
        String errorDescription,
        LocalDateTime authorizedAt,
        LocalDateTime capturedAt,
        LocalDateTime failedAt,
        LocalDateTime refundedAt,
        LocalDateTime settledAt,
        LocalDateTime createdAt,
        List<PaymentTransitionResponse> transitions
) {
}
