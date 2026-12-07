package dev.pawan.rupixo.merchant_service.service;

import dev.pawan.rupixo.merchant_service.dto.request.UpdateMerchantProfileRequest;
import dev.pawan.rupixo.merchant_service.dto.response.MerchantProfileResponse;

import java.util.UUID;

public interface MerchantProfileService {
    MerchantProfileResponse getProfile(UUID merchantId);

    MerchantProfileResponse updateProfile(UUID merchantId, UpdateMerchantProfileRequest request);

    MerchantProfileResponse activateSandbox(UUID merchantId);
}
