package dev.pawan.rupixo.operations_service.settlement;

import dev.pawan.rupixo.common_lib.dto.PaymentSettlementView;
import dev.pawan.rupixo.common_lib.dto.SettlementBankDetails;
import dev.pawan.rupixo.common_lib.dto.WebhookTarget;
import dev.pawan.rupixo.operations_service.client.MerchantServiceClient;
import dev.pawan.rupixo.operations_service.client.PaymentServiceClient;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;

import java.util.List;
import java.util.UUID;

@Component
@RequiredArgsConstructor
public class SettlementIntegrationGateway {
    private final PaymentServiceClient paymentServiceClient;
    private final MerchantServiceClient merchantServiceClient;

    @CircuitBreaker(name = "payment-service")
    @Retry(name = "payment-service")
    List<PaymentSettlementView> findUnsettledCaptured(@RequestParam UUID merchantId){
        return paymentServiceClient.findUnsettledCaptured(merchantId);
    }

    @CircuitBreaker(name = "payment-service")
    @Retry(name = "payment-service")
    void markSettled(@RequestBody List<UUID> paymentIds){
        paymentServiceClient.markSettled(paymentIds);
    }

    @CircuitBreaker(name = "merchant-service")
    @Retry(name = "merchant-service")
    List<WebhookTarget> getActiveConfigsForEvent(@PathVariable UUID merchantId, @RequestParam String eventType){
        return merchantServiceClient.getActiveConfigsForEvent(merchantId, eventType);
    }

    @CircuitBreaker(name = "merchant-service")
    @Retry(name = "merchant-service")
    List<UUID> listActiveMerchantIds(){
        return merchantServiceClient.listActiveMerchantIds();
    }

    @CircuitBreaker(name = "merchant-service")
    @Retry(name = "merchant-service")
    SettlementBankDetails getSettlementBankDetails(@PathVariable UUID merchantId){
        return merchantServiceClient.getSettlementBankDetails(merchantId);
    }

}
