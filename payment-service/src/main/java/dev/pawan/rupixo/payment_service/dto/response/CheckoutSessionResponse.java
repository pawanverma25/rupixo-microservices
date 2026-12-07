package dev.pawan.rupixo.payment_service.dto.response;

import java.time.LocalDateTime;
import java.util.UUID;

public record CheckoutSessionResponse(
        UUID orderId,
        String token,
        LocalDateTime expiresAt,
        String checkoutPath
) {
}
