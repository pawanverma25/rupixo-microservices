package dev.pawan.rupixo.payment_service.service;

import dev.pawan.rupixo.payment_service.dto.request.CreateRefundRequest;
import dev.pawan.rupixo.payment_service.dto.response.RefundResponse;

import java.util.List;
import java.util.UUID;

public interface RefundService {

    RefundResponse createRefund(UUID merchantId, UUID paymentId, CreateRefundRequest request);

    RefundResponse getRefundById(UUID merchantId, UUID refundId);

    List<RefundResponse> listRefundsByPayment(UUID merchantId, UUID paymentId);

    List<RefundResponse> listRefunds(UUID merchantId);

    void initiateRefundProcessing(UUID refundId);

    void resolveRefund(UUID refundId, boolean isSuccessful, String bankRef, String errorCode, String errorDesc);
}
