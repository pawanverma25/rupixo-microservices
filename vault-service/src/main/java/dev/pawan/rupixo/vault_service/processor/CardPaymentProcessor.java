package dev.pawan.rupixo.vault_service.processor;


import dev.pawan.rupixo.common_lib.dto.PaymentProcessorRequest;
import dev.pawan.rupixo.common_lib.enums.PaymentMethod;
import dev.pawan.rupixo.common_lib.util.RandomizerUtil;
import dev.pawan.rupixo.common_lib.dto.PaymentProcessorResponse;
import io.github.resilience4j.bulkhead.annotation.Bulkhead;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.concurrent.CompletableFuture;

@Component
@Slf4j
@RequiredArgsConstructor
public class CardPaymentProcessor {

    private static final String PAN_CARD_DECLINED = "4000000000003";
    private static final String PAN_CARD_EXPIRED = "4000000000002";

    public PaymentMethod getPaymentMethod() {
        return PaymentMethod.CARD;
    }

    // for threadpool bulkhead, we need to return a CompletableFuture
    @Bulkhead(name = "vault-card-payment-processor", type = Bulkhead.Type.THREADPOOL)
    public CompletableFuture<PaymentProcessorResponse> charge(PaymentProcessorRequest request) {
        if(request instanceof PaymentProcessorRequest.Card cardRequest){
            String pan = cardRequest.pan();
            if(PAN_CARD_DECLINED.equals(pan)){
                log.warn("Card declined");
                return CompletableFuture.completedFuture(new PaymentProcessorResponse.Failure("CARD_DECLINED", "Card declined by bank."));
            } else if(PAN_CARD_EXPIRED.equals(pan)){
                log.warn("Card expired");
                return CompletableFuture.completedFuture(new PaymentProcessorResponse.Failure("CARD_EXPIRED", "Card has expired."));
            }
        } else {
            throw new IllegalArgumentException("Noncard request sent to CardPaymentProcessor");
        }
        String processorRef = "CARD_PROCESSOR_" + RandomizerUtil.randomBase64(16);
        return CompletableFuture.completedFuture(new PaymentProcessorResponse.Pending(processorRef));
    }
}
