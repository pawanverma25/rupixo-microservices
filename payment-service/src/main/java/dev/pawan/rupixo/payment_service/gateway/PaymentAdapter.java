package dev.pawan.rupixo.payment_service.gateway;


import dev.pawan.rupixo.common_lib.enums.PaymentMethod;
import dev.pawan.rupixo.payment_service.gateway.dto.PaymentRequest;
import dev.pawan.rupixo.payment_service.gateway.dto.PaymentResult;

import java.util.UUID;

public interface PaymentAdapter {
    public PaymentMethod getPaymentMethod();
    public PaymentResult initiate(PaymentRequest paymentRequest);
    public PaymentResult capture(UUID paymentId);
}
