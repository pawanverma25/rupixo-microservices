package dev.pawan.rupixo.payment_service.api;


import dev.pawan.rupixo.common_lib.dto.PaymentSettlementView;
import dev.pawan.rupixo.payment_service.entity.Payment;

import java.util.List;
import java.util.UUID;

public interface PaymentLookupApi {
    List<PaymentSettlementView> getUnsettledPaymentsByMerchantId(UUID merchantId);
    void markSettled(List<UUID> paymentIds);
}
