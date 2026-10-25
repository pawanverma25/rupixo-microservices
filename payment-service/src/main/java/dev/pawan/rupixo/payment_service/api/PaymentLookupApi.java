package dev.pawan.rupixo.payment_service.api;


import dev.pawan.rupixo.payment_service.entity.Payment;

import java.util.List;
import java.util.UUID;

public interface PaymentLookupApi {
    List<Payment> getUnsettledPaymentsByMerchantId(UUID merchantId);
}
