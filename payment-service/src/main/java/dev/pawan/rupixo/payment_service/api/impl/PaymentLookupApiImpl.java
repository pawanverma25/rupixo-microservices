package dev.pawan.rupixo.payment_service.api.impl;


import dev.pawan.rupixo.common_lib.enums.PaymentStatus;
import dev.pawan.rupixo.payment_service.api.PaymentLookupApi;
import dev.pawan.rupixo.payment_service.entity.Payment;
import dev.pawan.rupixo.payment_service.repository.PaymentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

@Component
@Slf4j
@RequiredArgsConstructor
public class PaymentLookupApiImpl implements PaymentLookupApi {

    private final PaymentRepository paymentRepository;

    @Override
    public List<Payment> getUnsettledPaymentsByMerchantId(UUID merchantId) {
        return paymentRepository.findAllByMerchantIdAndStatus(merchantId, PaymentStatus.CAPTURED);
    }
}
