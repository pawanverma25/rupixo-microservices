package dev.pawan.rupixo.payment_service.processor;


import dev.pawan.rupixo.common_lib.enums.PaymentMethod;
import dev.pawan.rupixo.common_lib.dto.PaymentProcessorRequest;
import dev.pawan.rupixo.common_lib.dto.PaymentProcessorResponse;

public interface PaymentProcessor {
    PaymentMethod getPaymentMethod();
    PaymentProcessorResponse charge(PaymentProcessorRequest request);
}
