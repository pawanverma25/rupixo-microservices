package dev.pawan.rupixo.payment_service.controller;

import dev.pawan.rupixo.common_lib.context.MerchantContext;
import dev.pawan.rupixo.common_lib.dto.OutboxEventView;
import dev.pawan.rupixo.common_lib.enums.EventAggregateType;
import dev.pawan.rupixo.common_lib.enums.OutboxStatus;
import dev.pawan.rupixo.common_lib.enums.PaymentStatus;
import dev.pawan.rupixo.payment_service.dto.response.PaymentDetailResponse;
import dev.pawan.rupixo.payment_service.dto.response.PaymentResponse;
import dev.pawan.rupixo.payment_service.dto.response.PaymentTransitionResponse;
import dev.pawan.rupixo.payment_service.service.PaymentService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/v1/payments")
@RequiredArgsConstructor
public class PaymentQueryController {

    private final PaymentService paymentService;
    private final MerchantContext merchantContext;

    @GetMapping
    public ResponseEntity<List<PaymentResponse>> list(
            @RequestParam(required = false) PaymentStatus status,
            @RequestParam(required = false) UUID orderId) {
        return ResponseEntity.ok(paymentService.listPayments(merchantContext.getMerchantId(), status, orderId));
    }

    @GetMapping("/outbox")
    public ResponseEntity<List<OutboxEventView>> listOutbox(
            @RequestParam(required = false) OutboxStatus status,
            @RequestParam(required = false) EventAggregateType aggregateType) {
        return ResponseEntity.ok(paymentService.listOutboxEvents(merchantContext.getMerchantId(), status, aggregateType));
    }

    @GetMapping("/{paymentId}")
    public ResponseEntity<PaymentDetailResponse> getDetail(@PathVariable UUID paymentId) {
        return ResponseEntity.ok(paymentService.getPaymentDetail(merchantContext.getMerchantId(), paymentId));
    }

    @GetMapping("/{paymentId}/transitions")
    public ResponseEntity<List<PaymentTransitionResponse>> getTransitions(@PathVariable UUID paymentId) {
        return ResponseEntity.ok(paymentService.getTransitions(merchantContext.getMerchantId(), paymentId));
    }
}
