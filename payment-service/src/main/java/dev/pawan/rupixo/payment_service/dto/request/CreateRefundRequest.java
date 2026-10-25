package dev.pawan.rupixo.payment_service.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.util.Map;

public record CreateRefundRequest(

        @NotNull
        @Positive(message = "Refund amountUnits must be greater than zero")
        Long amountUnits,

        @NotNull
        @Size(max = 255, message = "Reason cannot exceed 255 characters")
        String reason,

        Map<String, Object> notes
) {
}
