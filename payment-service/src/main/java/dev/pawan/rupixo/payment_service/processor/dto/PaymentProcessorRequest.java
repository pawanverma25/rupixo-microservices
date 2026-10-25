package dev.pawan.rupixo.payment_service.processor.dto;

import dev.pawan.rupixo.common_lib.entity.Money;
import dev.pawan.rupixo.common_lib.enums.PaymentMethod;

import java.util.Map;
import java.util.UUID;

public sealed interface PaymentProcessorRequest permits PaymentProcessorRequest.Card, PaymentProcessorRequest.NonCard {
    PaymentMethod paymentMethod();
    UUID paymentId();
    Money amount();
    Map<String, Object> methodDetails();
    record Card(
            UUID paymentId,
            PaymentMethod paymentMethod,
            Money amount,
            String pan,
            String expiry,
            Map<String, Object> methodDetails
    )  implements PaymentProcessorRequest {}

    record NonCard(
            UUID paymentId,
            PaymentMethod paymentMethod,
            Money amount,
            Map<String, Object> methodDetails
    ) implements PaymentProcessorRequest{}
}
