package dev.pawan.rupixo.merchant_service.dto.response;

import dev.pawan.rupixo.common_lib.enums.Environment;

import java.util.UUID;

public record ApiKeyCreateResponse(
        UUID id,
        String keyId,
        String keySecret,
        Environment environment
) {
}
