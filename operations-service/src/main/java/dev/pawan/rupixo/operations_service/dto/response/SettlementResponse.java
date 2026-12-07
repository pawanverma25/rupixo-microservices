package dev.pawan.rupixo.operations_service.dto.response;

import dev.pawan.rupixo.common_lib.entity.Money;
import dev.pawan.rupixo.common_lib.enums.SettlementStatus;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record SettlementResponse(
        UUID id,
        UUID merchantId,
        Money grossAmount,
        Money refundAmount,
        Money feeAmount,
        Money gstAmount,
        Money netAmount,
        SettlementStatus status,
        String bankReference,
        String failureReason,
        LocalDateTime processedAt,
        LocalDateTime createdAt,
        List<UUID> paymentIds
) {
}
