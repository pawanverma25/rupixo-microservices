package dev.pawan.rupixo.payment_service.service;

import dev.pawan.rupixo.payment_service.dto.request.PaymentInitRequest;
import dev.pawan.rupixo.payment_service.dto.response.PaymentResponse;

import java.util.UUID;

public interface PaymentService {
    PaymentResponse initiate(UUID merchantId, PaymentInitRequest paymentInitRequest, String idempotencyKey);

    PaymentResponse capture(UUID merchantId, UUID paymentId);

    void resolveAuthorization(UUID paymentId, boolean isSuccessful, String bankRef, String errorCode, String errorMessage);
}
