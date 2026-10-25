package dev.pawan.rupixo.payment_service.gateway.adapter;


import dev.pawan.rupixo.common_lib.enums.PaymentMethod;
import dev.pawan.rupixo.payment_service.gateway.PaymentAdapter;
import dev.pawan.rupixo.payment_service.gateway.dto.PaymentRequest;
import dev.pawan.rupixo.payment_service.gateway.dto.PaymentResult;
import dev.pawan.rupixo.payment_service.processor.PaymentProcessorRouter;
import dev.pawan.rupixo.payment_service.processor.dto.PaymentProcessorRequest;
import dev.pawan.rupixo.payment_service.processor.dto.PaymentProcessorResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
@Slf4j
@RequiredArgsConstructor
public class NetBankingPaymentAdapter implements PaymentAdapter {

    private final PaymentProcessorRouter paymentProcessorRouter;

    @Override
    public PaymentMethod getPaymentMethod() {
        return PaymentMethod.NET_BANKING;
    }

    @Override
    public PaymentResult initiate(PaymentRequest paymentRequest) {
        log.info("Initiate Payment with NetBankingAdapter, paymentId: {}", paymentRequest.paymentId());

        try{
            PaymentProcessorRequest paymentProcessorRequest = new PaymentProcessorRequest.NonCard(
                    paymentRequest.paymentId(),
                    getPaymentMethod(),
                    paymentRequest.amount(),
                    paymentRequest.methodDetails()
            );

            PaymentProcessorResponse paymentProcessorResponse = paymentProcessorRouter.charge(paymentProcessorRequest);

            return switch (paymentProcessorResponse){
                case PaymentProcessorResponse.Failure failure -> new PaymentResult.Failed(failure.errorCode(), failure.errorDescription());
                case PaymentProcessorResponse.Pending pending -> new PaymentResult.Pending(pending.processorRef());
                case PaymentProcessorResponse.Success success -> new PaymentResult.Success(success.bankRef());
            };
        } catch (Exception e) {
            log.warn("NetBanking Failed, paymentId: {}", paymentRequest.paymentId());
            return new PaymentResult.Failed("NET_BANKING_FAILED", e.getMessage());
        }
    }

    @Override
    public PaymentResult capture(UUID paymentId) {
        return new PaymentResult.Success("NBK_SUCCESS");
    }
}
