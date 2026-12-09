package dev.pawan.rupixo.merchant_service.controller;

import dev.pawan.rupixo.common_lib.cache.ApiKeyCacheEntry;
import dev.pawan.rupixo.merchant_service.service.ApiKeyService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
@RequestMapping("/internal/api-keys")
public class InternalApiKeyController {

    private final ApiKeyService apiKeyService;

    @GetMapping("/{keyId}")
    public ResponseEntity<ApiKeyCacheEntry> findByKeyId(@PathVariable String keyId) {
        return apiKeyService.findCacheEntryByKeyId(keyId)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }
}
