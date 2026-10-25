package dev.pawan.rupixo.merchant_service.dto.request;

public record LoginRequest(
        String email,
        String password
) {
}
