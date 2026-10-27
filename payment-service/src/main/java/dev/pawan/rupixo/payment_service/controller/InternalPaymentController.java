package dev.pawan.rupixo.payment_service.controller;

import dev.pawan.rupixo.common_lib.dto.PaymentSettlementView;
import dev.pawan.rupixo.payment_service.api.PaymentLookupApi;
import dev.pawan.rupixo.payment_service.entity.Payment;
import dev.pawan.rupixo.payment_service.mapper.PaymentMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@Slf4j
@RestController
@RequiredArgsConstructor
@RequestMapping("/internal/payments")
public class InternalPaymentController {

    private final PaymentLookupApi paymentLookupApi;

    @GetMapping("/unsettled-captured")
    List<PaymentSettlementView> findUnsettledCaptured(@RequestParam UUID merchantId){
        return paymentLookupApi.getUnsettledPaymentsByMerchantId(merchantId);
    }

    @PostMapping("/mark-settled")
    void markSettled(@RequestBody List<UUID> paymentIds){
        paymentLookupApi.markSettled(paymentIds);
    }
}
