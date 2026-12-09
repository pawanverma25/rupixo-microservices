package dev.pawan.rupixo.merchant_service.service;


import dev.pawan.rupixo.common_lib.cache.ApiKeyCacheEntry;
import dev.pawan.rupixo.merchant_service.dto.request.CreateApiKeyRequest;
import dev.pawan.rupixo.merchant_service.dto.response.ApiKeyCreateResponse;
import dev.pawan.rupixo.merchant_service.dto.response.ApiKeyResponse;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ApiKeyService {

    ApiKeyCreateResponse create(UUID merchantId, CreateApiKeyRequest request);

    List<ApiKeyResponse> listByMerchant(UUID merchantId);

    void revoke(UUID merchantId, UUID keyId);

    ApiKeyCreateResponse rotate(UUID merchantId, UUID keyId);

    Optional<ApiKeyCacheEntry> findCacheEntryByKeyId(String keyId);
}
