package dev.pawan.rupixo.common_lib.dto;

import java.util.UUID;

public record VaultTokenizeRequest(
        UUID merchantId,
        String pan,
        String cvv,
        Integer expiryMonth,
        Integer expiryYear,
        UUID customerId,
        String cardHolderName
) {
}
