package dev.pawan.rupixo.merchant_service.dto.response;

import java.time.LocalDateTime;
import java.util.UUID;

public record CustomerResponse(
        UUID id,
        UUID merchantId,
        String name,
        String email,
        String phone,
        LocalDateTime createdAt
) {
}
