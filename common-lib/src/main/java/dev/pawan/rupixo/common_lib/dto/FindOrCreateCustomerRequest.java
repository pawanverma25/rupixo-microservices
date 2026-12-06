package dev.pawan.rupixo.common_lib.dto;

import java.util.UUID;

public record FindOrCreateCustomerRequest(
        UUID merchantId,
        String name,
        String email,
        String phone
) {
}
