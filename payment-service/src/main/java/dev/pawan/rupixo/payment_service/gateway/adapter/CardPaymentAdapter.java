package dev.pawan.rupixo.payment_service.gateway.adapter;


import dev.pawan.rupixo.common_lib.dto.PaymentProcessorResponse;
import dev.pawan.rupixo.common_lib.dto.VaultChargeRequest;
import dev.pawan.rupixo.common_lib.enums.PaymentMethod;
import dev.pawan.rupixo.common_lib.util.RandomizerUtil;
import dev.pawan.rupixo.payment_service.client.VaultServiceClient;
import dev.pawan.rupixo.payment_service.gateway.PaymentAdapter;
import dev.pawan.rupixo.payment_service.gateway.dto.PaymentRequest;
import dev.pawan.rupixo.payment_service.gateway.dto.PaymentResult;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
@Slf4j
@RequiredArgsConstructor
public class CardPaymentAdapter implements PaymentAdapter {

    private final VaultServiceClient vaultServiceClient;

    @Override
    public PaymentMethod getPaymentMethod() {
        return PaymentMethod.CARD;
    }

    @Override
    @CircuitBreaker(name = "vault-service")
    @Retry(name = "vault-service")
    public PaymentResult initiate(PaymentRequest paymentRequest) {
        String token = (String) paymentRequest.methodDetails().get("token");

        PaymentProcessorResponse paymentProcessorResponse = vaultServiceClient.charge(
                new VaultChargeRequest(
                    paymentRequest.paymentId(),
                    paymentRequest.merchantId(),
                    token,
                    paymentRequest.amount(),
                    paymentRequest.methodDetails()
                )
        );
        return switch (paymentProcessorResponse) {
            case PaymentProcessorResponse.Failure failure ->
                    new PaymentResult.Failed(failure.errorCode(), failure.errorDescription());
            case PaymentProcessorResponse.Success success -> new PaymentResult.Success(success.bankRef());
            case PaymentProcessorResponse.Pending pending -> new PaymentResult.Pending(pending.processorRef());
        };
    }

    @Override
    public PaymentResult capture(UUID paymentId) {
        return new PaymentResult.Success("CARD_REF_" + RandomizerUtil.randomBase64(16));
    }
}
