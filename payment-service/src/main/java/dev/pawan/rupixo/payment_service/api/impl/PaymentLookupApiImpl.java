package dev.pawan.rupixo.payment_service.api.impl;


import dev.pawan.rupixo.common_lib.dto.PaymentSettlementView;
import dev.pawan.rupixo.common_lib.enums.PaymentStatus;
import dev.pawan.rupixo.payment_service.api.PaymentLookupApi;
import dev.pawan.rupixo.payment_service.entity.Payment;
import dev.pawan.rupixo.payment_service.repository.PaymentRepository;
import dev.pawan.rupixo.payment_service.repository.RefundRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Component
@Slf4j
@RequiredArgsConstructor
public class PaymentLookupApiImpl implements PaymentLookupApi {

    private final PaymentRepository paymentRepository;
    private final RefundRepository refundRepository;

    @Override
    @Transactional
    public List<PaymentSettlementView> getUnsettledPaymentsByMerchantId(UUID merchantId) {
        return paymentRepository.findAllUnsettledByMerchantIdAndStatuses(
                        merchantId, List.of(PaymentStatus.CAPTURED, PaymentStatus.PARTIALLY_REFUNDED))
                .stream()
                .map(p -> {
                    Long refunded = refundRepository.sumProcessedRefundAmountUnitsByPaymentId(p.getId());
                    return new PaymentSettlementView(
                            p.getId(),
                            p.getAmount().getAmountUnits(),
                            refunded != null ? refunded : 0L,
                            p.getAmount().getCurrency());
                })
                .toList();
    }

    @Override
    @Transactional
    public void markSettled(List<UUID> paymentIds) {
        LocalDateTime now = LocalDateTime.now();
        List<Payment> payments = paymentRepository.findAllById(paymentIds);
        for (Payment payment : payments) {
            if (payment.getStatus() == PaymentStatus.CAPTURED) {
                payment.setStatus(PaymentStatus.SETTLED);
            }
            payment.setSettledAt(now);
        }
        paymentRepository.saveAll(payments);
    }
}
