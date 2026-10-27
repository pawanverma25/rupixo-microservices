package dev.pawan.rupixo.merchant_service.controller;

import dev.pawan.rupixo.common_lib.dto.FIndOrCreateCustomerRequest;
import dev.pawan.rupixo.common_lib.dto.SettlementBankDetails;
import dev.pawan.rupixo.common_lib.dto.WebhookTarget;
import dev.pawan.rupixo.merchant_service.api.MerchantLookupApi;
import dev.pawan.rupixo.merchant_service.service.CustomerService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@Slf4j
@RequiredArgsConstructor
@RequestMapping("/internal/customers")
public class InternalCustomerController {

    private final CustomerService customerService;

    @PostMapping("/find-or-create")
    UUID findOrCreate(@RequestBody FIndOrCreateCustomerRequest request) {
        return customerService.findOrCreateCustomer(
                request.merchantId(),
                request.name(),
                request.email(),
                request.phone()
        );
    }
}
