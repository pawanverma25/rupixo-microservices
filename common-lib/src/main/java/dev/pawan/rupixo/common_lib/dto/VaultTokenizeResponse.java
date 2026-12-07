package dev.pawan.rupixo.common_lib.dto;

import dev.pawan.rupixo.common_lib.enums.CardBrand;

public record VaultTokenizeResponse(
        String token,
        String lastFour,
        CardBrand brand,
        Integer expiryMonth,
        Integer expiryYear
) {
}
