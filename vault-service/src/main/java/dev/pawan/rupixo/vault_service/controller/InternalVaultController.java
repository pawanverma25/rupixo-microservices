package dev.pawan.rupixo.vault_service.controller;

import dev.pawan.rupixo.common_lib.dto.PaymentProcessorResponse;
import dev.pawan.rupixo.common_lib.dto.VaultChargeRequest;
import dev.pawan.rupixo.vault_service.service.VaultService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;


@Slf4j
@RestController
@RequestMapping("/internal/vault")
@RequiredArgsConstructor
public class InternalVaultController {

    private final VaultService vaultService;

    @PostMapping("/charge")
    PaymentProcessorResponse charge(@RequestBody VaultChargeRequest request) {
        return vaultService.charge(
                request.paymentId(),
                request.token(),
                request.amount(),
                request.methodDetails()
        );
    }
}
