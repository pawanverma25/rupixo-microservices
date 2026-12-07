package dev.pawan.rupixo.merchant_service.controller;

import dev.pawan.rupixo.common_lib.context.MerchantContext;
import dev.pawan.rupixo.merchant_service.dto.request.UpdateMerchantProfileRequest;
import dev.pawan.rupixo.merchant_service.dto.response.CustomerResponse;
import dev.pawan.rupixo.merchant_service.dto.response.MerchantProfileResponse;
import dev.pawan.rupixo.merchant_service.service.CustomerService;
import dev.pawan.rupixo.merchant_service.service.MerchantProfileService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/v1/merchants")
@RequiredArgsConstructor
public class MerchantController {

    private final MerchantProfileService merchantProfileService;
    private final CustomerService customerService;
    private final MerchantContext merchantContext;

    @GetMapping("/me")
    public ResponseEntity<MerchantProfileResponse> getProfile() {
        return ResponseEntity.ok(merchantProfileService.getProfile(merchantContext.getMerchantId()));
    }

    @PutMapping("/me")
    public ResponseEntity<MerchantProfileResponse> updateProfile(
            @Valid @RequestBody UpdateMerchantProfileRequest request) {
        return ResponseEntity.ok(merchantProfileService.updateProfile(merchantContext.getMerchantId(), request));
    }

    @PostMapping("/me/activate-sandbox")
    public ResponseEntity<MerchantProfileResponse> activateSandbox() {
        return ResponseEntity.ok(merchantProfileService.activateSandbox(merchantContext.getMerchantId()));
    }

    @GetMapping("/customers")
    public ResponseEntity<List<CustomerResponse>> listCustomers() {
        return ResponseEntity.ok(customerService.listByMerchant(merchantContext.getMerchantId()));
    }
}
