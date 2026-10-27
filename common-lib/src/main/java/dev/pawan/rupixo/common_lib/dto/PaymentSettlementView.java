package dev.pawan.rupixo.common_lib.dto;

import java.util.UUID;

public record PaymentSettlementView(
        UUID paymentId,
        Long amountUnits,
        Long refundedAmountUnits,
        String currency
) {
}

