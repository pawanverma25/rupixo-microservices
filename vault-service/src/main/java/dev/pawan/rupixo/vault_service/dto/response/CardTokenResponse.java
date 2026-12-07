package dev.pawan.rupixo.vault_service.dto.response;

import dev.pawan.rupixo.common_lib.enums.CardBrand;

import java.time.LocalDateTime;
import java.util.UUID;

public record CardTokenResponse(
        UUID id,
        String token,
        String lastFour,
        String bin,
        CardBrand brand,
        String expiryMonth,
        String expiryYear,
        String cardHolderName,
        UUID customerId,
        LocalDateTime createdAt
) {
}
