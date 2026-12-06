package dev.pawan.rupixo.merchant_service.controller;

import dev.pawan.rupixo.common_lib.dto.FindOrCreateCustomerRequest;
import dev.pawan.rupixo.merchant_service.service.CustomerService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@Slf4j
@RequiredArgsConstructor
@RequestMapping("/internal/customers")
public class InternalCustomerController {

    private final CustomerService customerService;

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
