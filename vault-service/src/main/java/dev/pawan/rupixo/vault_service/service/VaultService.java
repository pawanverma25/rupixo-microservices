package dev.pawan.rupixo.vault_service.service;

import dev.pawan.rupixo.common_lib.dto.PaymentProcessorResponse;
import dev.pawan.rupixo.common_lib.entity.Money;
import dev.pawan.rupixo.vault_service.dto.request.TokenizeRequest;
import dev.pawan.rupixo.vault_service.dto.response.CardTokenResponse;
import dev.pawan.rupixo.vault_service.dto.response.TokenizeResponse;
import jakarta.validation.Valid;

import java.util.List;
import java.util.Map;
import java.util.UUID;

public interface VaultService {
    TokenizeResponse tokenize(UUID merchantId, @Valid TokenizeRequest tokenizeRequest);

    List<CardTokenResponse> listTokens(UUID merchantId);

    PaymentProcessorResponse charge(UUID paymentId, UUID merchantId, String token, Money amount, Map<String, Object> methodDetails);
}
