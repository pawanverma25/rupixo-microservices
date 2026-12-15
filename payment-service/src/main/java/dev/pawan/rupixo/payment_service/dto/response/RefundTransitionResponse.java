package dev.pawan.rupixo.payment_service.dto.response;

import dev.pawan.rupixo.common_lib.enums.PaymentActor;
import dev.pawan.rupixo.common_lib.enums.RefundEvent;
import dev.pawan.rupixo.common_lib.enums.RefundStatus;

import java.time.LocalDateTime;
import java.util.UUID;

public record RefundTransitionResponse(
        UUID id,
        RefundStatus fromStatus,
        RefundEvent event,
        RefundStatus toStatus,
        PaymentActor actor,
        LocalDateTime occurredAt
) {
}
