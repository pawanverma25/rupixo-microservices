package dev.pawan.rupixo.merchant_service.controller;

import dev.pawan.rupixo.common_lib.dto.FindOrCreateCustomerRequest;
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
@RequestMapping("/internal/merchants")
public class InternalMerchantController {

    private final MerchantLookupApi merchantLookupApi;
    private final CustomerService customerService;

    @GetMapping("/{merchantId}/webhook-targets")
    List<WebhookTarget> getActiveConfigsForEvent(@PathVariable UUID merchantId, @RequestParam String eventType) {
        return merchantLookupApi.getActiveWebhookConfigByEventType(merchantId, eventType);
    }

    @GetMapping("/active-ids")
    List<UUID> listActiveMerchantIds() {
        return merchantLookupApi.getActiveMerchantIds();
    }

    @GetMapping("/{merchantId}/settlement-bank-details")
    SettlementBankDetails getSettlementBankDetails(@PathVariable UUID merchantId) {
        return merchantLookupApi.fetchSettlementBankDetails(merchantId);
    }

    @PostMapping("/find-or-create")
    UUID findOrCreate(@RequestBody FindOrCreateCustomerRequest request) {
        return customerService.findOrCreateCustomer(
                request.merchantId(),
                request.name(),
                request.email(),
                request.phone()
        );
    }
}
