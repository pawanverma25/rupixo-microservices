package dev.pawan.rupixo.merchant_service.dto.request;

import dev.pawan.rupixo.common_lib.enums.Environment;

public record CreateApiKeyRequest(
        Environment environment
) {
}
