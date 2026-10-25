package dev.pawan.rupixo.merchant_service.api.impl;

import dev.pawan.rupixo.common_lib.dto.SettlementBankDetails;
import dev.pawan.rupixo.common_lib.dto.WebhookTarget;
import dev.pawan.rupixo.common_lib.enums.MerchantStatus;
import dev.pawan.rupixo.merchant_service.api.MerchantLookupApi;
import dev.pawan.rupixo.merchant_service.entity.Merchant;
import dev.pawan.rupixo.merchant_service.repository.MerchantRepository;
import dev.pawan.rupixo.merchant_service.repository.WebhookConfigRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.encrypt.BytesEncryptor;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@Component
@RequiredArgsConstructor
public class MerchantLookupApiImpl implements MerchantLookupApi {

    private final WebhookConfigRepository webhookConfigRepository;
    private final MerchantRepository merchantRepository;
    private final BytesEncryptor masterKeyEncryptor;

    @Override
    public List<WebhookTarget> getActiveWebhookConfigByEventType(UUID merchantId, String eventType) {
        return webhookConfigRepository.findByMerchant_IdAndEnabledTrue(merchantId).stream()
                .filter(config -> config.isSubscribedToEventType(eventType))
                .map(config -> {
                    byte[] encryptedSecretBytes = Base64.getDecoder().decode(config.getWebhookSecret());
                    byte[] decryptedSecretBytes = masterKeyEncryptor.decrypt(encryptedSecretBytes);
                    return new WebhookTarget(config.getId(), config.getTargetUrl(),
                            new String(decryptedSecretBytes, StandardCharsets.UTF_8));
                })
                .collect(Collectors.toList());
    }

    @Override
    public List<UUID> getActiveMerchantIds() {
        return merchantRepository.findByStatus(MerchantStatus.ACTIVE)
                .stream()
                .map(Merchant::getId)
                .collect(Collectors.toList());
    }

    @Override
    public SettlementBankDetails fetchSettlementBankDetails(UUID merchantId) {
        Merchant merchant = merchantRepository.findById(merchantId)
                .orElseThrow(() -> new RuntimeException("Merchant not found with ID: " + merchantId));

        return new SettlementBankDetails(
                merchant.getSettlementBankAccount(),
                merchant.getSettlementBankIfsc(),
                merchant.getSettlementBankAccountHolderName()
        );
    }
}
