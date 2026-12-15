package dev.pawan.rupixo.payment_service.controller;


import dev.pawan.rupixo.common_lib.context.MerchantContext;
import dev.pawan.rupixo.payment_service.dto.request.CreateRefundRequest;
import dev.pawan.rupixo.payment_service.dto.response.RefundDetailResponse;
import dev.pawan.rupixo.payment_service.dto.response.RefundResponse;
import dev.pawan.rupixo.payment_service.service.RefundService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/v1/payments")
@RequiredArgsConstructor
public class RefundController {

    private final RefundService refundService;
    private final MerchantContext merchantContext;

    @PostMapping("/{paymentId}/refund")
    public ResponseEntity<RefundResponse> createRefund(
            @PathVariable UUID paymentId,
            @RequestBody(required = false) @Valid CreateRefundRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(refundService.createRefund(merchantContext.getMerchantId(), paymentId, request));
    }

    @GetMapping("/refunds")
    public ResponseEntity<List<RefundResponse>> listRefunds() {
        return ResponseEntity.ok(refundService.listRefunds(merchantContext.getMerchantId()));
    }

    @GetMapping("/refunds/{refundId}")
    public ResponseEntity<RefundDetailResponse> getRefundById(@PathVariable UUID refundId) {
        return ResponseEntity.ok(refundService.getRefundById(merchantContext.getMerchantId(), refundId));
    }

    @GetMapping("/{paymentId}/refunds")
    public ResponseEntity<List<RefundResponse>> listRefundsByPayment(@PathVariable UUID paymentId) {
        return ResponseEntity.ok(refundService.listRefundsByPayment(merchantContext.getMerchantId(), paymentId));
    }
}
