package dev.pawan.rupixo.payment_service.service;

import dev.pawan.rupixo.common_lib.dto.OutboxEventView;
import dev.pawan.rupixo.common_lib.enums.EventAggregateType;
import dev.pawan.rupixo.common_lib.enums.OutboxStatus;
import dev.pawan.rupixo.common_lib.enums.PaymentStatus;
import dev.pawan.rupixo.payment_service.dto.request.PaymentInitRequest;
import dev.pawan.rupixo.payment_service.dto.response.PaymentDetailResponse;
import dev.pawan.rupixo.payment_service.dto.response.PaymentResponse;
import dev.pawan.rupixo.payment_service.dto.response.PaymentTransitionResponse;

import java.util.List;
import java.util.UUID;

public interface PaymentService {
    PaymentResponse initiate(UUID merchantId, PaymentInitRequest paymentInitRequest, String idempotencyKey);

    PaymentResponse capture(UUID merchantId, UUID paymentId);

    void resolveAuthorization(UUID paymentId, boolean isSuccessful, String bankRef, String errorCode, String errorMessage);

    List<PaymentResponse> listPayments(UUID merchantId, PaymentStatus status, UUID orderId);

    PaymentDetailResponse getPaymentDetail(UUID merchantId, UUID paymentId);

    List<PaymentTransitionResponse> getTransitions(UUID merchantId, UUID paymentId);

    List<OutboxEventView> listOutboxEvents(UUID merchantId, OutboxStatus status, EventAggregateType aggregateType);
}
