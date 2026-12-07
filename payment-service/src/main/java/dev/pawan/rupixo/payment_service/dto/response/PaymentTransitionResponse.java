package dev.pawan.rupixo.payment_service.dto.response;

import dev.pawan.rupixo.common_lib.enums.PaymentActor;
import dev.pawan.rupixo.common_lib.enums.PaymentEvent;
import dev.pawan.rupixo.common_lib.enums.PaymentStatus;

import java.time.LocalDateTime;
import java.util.UUID;

public record PaymentTransitionResponse(
        UUID id,
        PaymentStatus fromStatus,
        PaymentEvent event,
        PaymentStatus toStatus,
        PaymentActor actor,
        LocalDateTime occurredAt
) {
}
