package dev.pawan.rupixo.payment_service.dto.response;

import dev.pawan.rupixo.common_lib.entity.Money;
import dev.pawan.rupixo.common_lib.enums.OrderStatus;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record CheckoutOrderResponse(
        UUID orderId,
        UUID merchantId,
        Money amount,
        String receipt,
        OrderStatus status,
        Map<String, Object> notes,
        LocalDateTime expiresAt,
        LocalDateTime createdAt,
        List<PaymentResponse> payments
) {
}
