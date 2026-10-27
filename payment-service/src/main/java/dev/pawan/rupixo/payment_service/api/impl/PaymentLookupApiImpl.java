package dev.pawan.rupixo.payment_service.api.impl;


import dev.pawan.rupixo.common_lib.dto.PaymentSettlementView;
import dev.pawan.rupixo.common_lib.enums.PaymentStatus;
import dev.pawan.rupixo.payment_service.api.PaymentLookupApi;
import dev.pawan.rupixo.payment_service.entity.Payment;
import dev.pawan.rupixo.payment_service.repository.PaymentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static java.util.stream.Collectors.toList;

@Component
@Slf4j
@RequiredArgsConstructor
public class PaymentLookupApiImpl implements PaymentLookupApi {

    private final PaymentRepository paymentRepository;

    @Override
    @Transactional
    public List<PaymentSettlementView> getUnsettledPaymentsByMerchantId(UUID merchantId) {
        return paymentRepository.findAllByMerchantIdAndStatus(merchantId, PaymentStatus.CAPTURED)
                .stream()
                .map(p -> new PaymentSettlementView(
                        p.getId(),
                        p.getAmount().getAmountUnits(),
                        0L, // TODO: replace with actual refund values from RefundRepository
                        p.getAmount().getCurrency()))
                .toList();
    }

    @Override
    @Transactional
    public void markSettled(List<UUID> paymentIds) {
        LocalDateTime now = LocalDateTime.now() ;
        List<Payment> payments = paymentRepository.findAllById(paymentIds);
        for (Payment payment : payments){
            payment.setStatus(PaymentStatus.SETTLED);
            payment.setSettledAt(now);
        }
        paymentRepository.saveAll(payments) ;
    }
}
