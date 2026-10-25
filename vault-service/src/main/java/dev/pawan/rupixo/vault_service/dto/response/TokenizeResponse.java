package dev.pawan.rupixo.vault_service.dto.response;

import dev.pawan.rupixo.common_lib.enums.CardBrand;

public record TokenizeResponse(
        String token,
        String lastFour,
        CardBrand brand,
        Integer expiryMonth,
        Integer expiryYear
) {
}

