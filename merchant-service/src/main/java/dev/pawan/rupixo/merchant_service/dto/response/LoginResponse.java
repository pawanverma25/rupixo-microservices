package dev.pawan.rupixo.merchant_service.dto.response;

public record LoginResponse(
        String accessToken,
        String refreshToken
) {
}
