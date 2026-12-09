package dev.pawan.rupixo.vault_service.service.impl;


import dev.pawan.rupixo.common_lib.dto.PaymentProcessorRequest;
import dev.pawan.rupixo.common_lib.entity.Money;
import dev.pawan.rupixo.common_lib.enums.CardBrand;
import dev.pawan.rupixo.common_lib.enums.PaymentMethod;
import dev.pawan.rupixo.common_lib.exception.ResourceNotFoundException;
import dev.pawan.rupixo.common_lib.dto.PaymentProcessorResponse;
import dev.pawan.rupixo.common_lib.util.RandomizerUtil;
import dev.pawan.rupixo.vault_service.config.VaultEncryptionConfig;
import dev.pawan.rupixo.vault_service.dto.request.TokenizeRequest;
import dev.pawan.rupixo.vault_service.dto.response.CardTokenResponse;
import dev.pawan.rupixo.vault_service.dto.response.TokenizeResponse;
import dev.pawan.rupixo.vault_service.entity.CardToken;
import dev.pawan.rupixo.vault_service.entity.VaultCard;
import dev.pawan.rupixo.vault_service.processor.CardPaymentProcessor;
import dev.pawan.rupixo.vault_service.repository.CardTokenRepository;
import dev.pawan.rupixo.vault_service.repository.VaultCardRepository;
import dev.pawan.rupixo.vault_service.service.VaultService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.encrypt.BytesEncryptor;
import org.springframework.security.crypto.keygen.KeyGenerators;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

@Service
@Slf4j
@RequiredArgsConstructor
public class VaultServiceImpl implements VaultService {

    private final VaultCardRepository vaultCardRepository;
    private final CardTokenRepository cardTokenRepository;
    private final BytesEncryptor dekEncryptor;
    private final CardPaymentProcessor paymentProcessor;

    @Override
    @Transactional
    public TokenizeResponse tokenize(UUID merchantId, TokenizeRequest tokenizeRequest) {

        String lastFour = tokenizeRequest.pan().substring(tokenizeRequest.pan().length() - 4);
        String bin = tokenizeRequest.pan().substring(0, 6);
        CardBrand cardBrand = detectCardBrand(tokenizeRequest.pan());

        byte[] dek = KeyGenerators.secureRandom(32).generateKey();
        byte[] encryptedPan = VaultEncryptionConfig.panEncryptor(dek).encrypt(
                tokenizeRequest.pan().getBytes(StandardCharsets.UTF_8)
        );
        byte[] encryptedDek = dekEncryptor.encrypt(dek);

        VaultCard vaultCard = vaultCardRepository.save(VaultCard.builder()
                .brand(cardBrand)
                .cardHolderName(tokenizeRequest.cardHolderName())
                .lastFour(lastFour)
                .bin(bin)
                .expiryMonth(tokenizeRequest.expiryMonth().toString())
                .expiryYear(tokenizeRequest.expiryYear().toString())
                .encryptedPan(encryptedPan)
                .encryptedDek(encryptedDek)
                .build());

        String token = "tok_" + RandomizerUtil.randomBase64(32);
        CardToken cardToken = CardToken.builder()
                .token(token)
                .merchant(merchantId)
                .vaultCard(vaultCard)
                .customer(tokenizeRequest.customerId())
                .build();

        cardTokenRepository.save(cardToken);

        return new TokenizeResponse(token, lastFour, cardBrand, tokenizeRequest.expiryMonth(), tokenizeRequest.expiryYear());
    }

    @Override
    @Transactional(readOnly = true)
    public List<CardTokenResponse> listTokens(UUID merchantId) {
        return cardTokenRepository.findByMerchantAndRevokedAtIsNullOrderByCreatedAtDesc(merchantId)
                .stream()
                .map(ct -> {
                    VaultCard vc = ct.getVaultCard();
                    return new CardTokenResponse(
                            ct.getId(),
                            ct.getToken(),
                            vc.getLastFour(),
                            vc.getBin(),
                            vc.getBrand(),
                            vc.getExpiryMonth(),
                            vc.getExpiryYear(),
                            vc.getCardHolderName(),
                            ct.getCustomer(),
                            ct.getCreatedAt()
                    );
                })
                .toList();
    }

    @Override
    @Transactional
    public PaymentProcessorResponse charge(UUID paymentId, UUID merchantId, String token, Money amount, Map<String, Object> methodDetails) {
        if (merchantId == null) {
            throw new IllegalArgumentException("merchantId is required for vault charge");
        }
        CardToken cardToken = cardTokenRepository.findByTokenAndMerchantAndRevokedAtIsNull(token, merchantId)
                .orElseThrow(() -> new ResourceNotFoundException("CardToken", token));

        String tokenPrefix = token != null && token.length() >= 4 ? token.substring(0, 4) : "****";
        VaultCard vaultCard = cardToken.getVaultCard();

        byte[] panBytes = null;

        try {
            byte[] dek = dekEncryptor.decrypt(vaultCard.getEncryptedDek());
            panBytes = VaultEncryptionConfig.panEncryptor(dek).decrypt(vaultCard.getEncryptedPan());

            String pan = new String(panBytes, StandardCharsets.UTF_8);
            String expiry = vaultCard.getExpiryMonth() + "/" + vaultCard.getExpiryYear();

            PaymentProcessorRequest paymentProcessorRequest = new PaymentProcessorRequest.Card(
                    paymentId,
                    PaymentMethod.CARD,
                    amount,
                    pan,
                    expiry,
                    methodDetails
            );
            PaymentProcessorResponse response = paymentProcessor.charge(paymentProcessorRequest)
                    .get(5, TimeUnit.SECONDS);

            log.info("Vault charge registered, token={}******", tokenPrefix);
            return response;
        } catch (Exception e) {
            log.warn("Vault charge failed, token={}******", tokenPrefix);
            return new PaymentProcessorResponse.Failure("VAULT_CHARGE_FAILED", e.getMessage());
        } finally {
            if(panBytes != null) Arrays.fill(panBytes, (byte)0);
        }
    }

    private CardBrand detectCardBrand(String pan) {
        if(pan.startsWith("4")) return CardBrand.VISA;
        if(pan.startsWith("5") || pan.startsWith("2")) return CardBrand.MASTERCARD;
        if(pan.startsWith("37") || pan.startsWith("34")) return CardBrand.AMEX;
        return CardBrand.RUPAY;
    }
}
