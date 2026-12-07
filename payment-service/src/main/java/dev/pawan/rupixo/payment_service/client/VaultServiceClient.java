package dev.pawan.rupixo.payment_service.client;

import dev.pawan.rupixo.common_lib.dto.PaymentProcessorResponse;
import dev.pawan.rupixo.common_lib.dto.VaultChargeRequest;
import dev.pawan.rupixo.common_lib.dto.VaultTokenizeRequest;
import dev.pawan.rupixo.common_lib.dto.VaultTokenizeResponse;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

@FeignClient(name = "vault-service", path = "/internal/vault")
public interface VaultServiceClient {
    @PostMapping("/charge")
    PaymentProcessorResponse charge(@RequestBody VaultChargeRequest request);

    @PostMapping("/tokenize")
    VaultTokenizeResponse tokenize(@RequestBody VaultTokenizeRequest request);
}
