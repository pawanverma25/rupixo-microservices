package dev.pawan.rupixo.payment_service.controller;


import dev.pawan.rupixo.common_lib.context.MerchantContext;
import dev.pawan.rupixo.payment_service.dto.request.PaymentInitRequest;
import dev.pawan.rupixo.payment_service.dto.response.PaymentResponse;
import dev.pawan.rupixo.payment_service.service.PaymentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RequestMapping("/v1/payment")
@RestController
@Slf4j
@RequiredArgsConstructor
public class PaymentController {

    private final PaymentService paymentService;
    private final MerchantContext merchantContext;

    @PostMapping
    public ResponseEntity<PaymentResponse> create(@RequestBody @Valid PaymentInitRequest paymentInitRequest,
                                                  @RequestHeader("X-Idempotency-Key") String idempotencyKey) {
        return ResponseEntity.status(HttpStatus.CREATED).body(
                paymentService.initiate(merchantContext.getMerchantId(), paymentInitRequest, idempotencyKey));
    }

    @PostMapping("/{paymentId}/capture")
    public ResponseEntity<PaymentResponse> capture(@PathVariable UUID paymentId){
        return ResponseEntity.ok(
                paymentService.capture(merchantContext.getMerchantId(), paymentId));
    }

}
