package dev.pawan.rupixo.payment_service.dto.request;

import dev.pawan.rupixo.common_lib.enums.PaymentMethod;
import jakarta.validation.constraints.NotNull;

import java.util.Map;

public record CheckoutPayRequest(
        @NotNull(message = "Payment method is required")
        PaymentMethod paymentMethod,
        Map<String, Object> methodDetails
) {
}
