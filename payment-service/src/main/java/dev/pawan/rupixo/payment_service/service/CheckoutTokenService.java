package dev.pawan.rupixo.payment_service.service;

import dev.pawan.rupixo.common_lib.exception.BusinessRuleViolationException;
import dev.pawan.rupixo.common_lib.util.SignerUtil;
import dev.pawan.rupixo.payment_service.entity.OrderRecord;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class CheckoutTokenService {

    private final SignerUtil signerUtil;

    @Value("${app.checkout.token-secret:rupixo-dev-checkout-signing-secret-change-me}")
    private String tokenSecret;

    @Value("${app.checkout.default-ttl-minutes:60}")
    private long defaultTtlMinutes;

    public record VerifiedCheckoutToken(UUID orderId, UUID merchantId, LocalDateTime expiresAt) {
    }

    public record IssuedCheckoutToken(String token, LocalDateTime expiresAt) {
    }

    public IssuedCheckoutToken createToken(OrderRecord order) {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime orderExpiry = order.getExpiresAt();
        LocalDateTime defaultExpiry = now.plusMinutes(defaultTtlMinutes);
        LocalDateTime expiresAt = (orderExpiry != null && orderExpiry.isAfter(now))
                ? orderExpiry
                : defaultExpiry;

        long expEpochSec = expiresAt.atZone(ZoneId.systemDefault()).toEpochSecond();
        String payload = order.getId() + ":" + order.getMerchantId() + ":" + expEpochSec;
        String sig = signerUtil.sign(payload, tokenSecret);
        String token = order.getId() + "." + order.getMerchantId() + "." + expEpochSec + "." + sig;
        return new IssuedCheckoutToken(token, expiresAt);
    }

    public VerifiedCheckoutToken verifyToken(UUID expectedOrderId, String token) {
        if (token == null || token.isBlank()) {
            throw new BusinessRuleViolationException("INVALID_CHECKOUT_TOKEN", "Checkout token is required.");
        }
        String[] parts = token.trim().split("\\.");
        if (parts.length != 4) {
            throw new BusinessRuleViolationException("INVALID_CHECKOUT_TOKEN", "Malformed checkout token.");
        }

        UUID tokenOrderId;
        UUID tokenMerchantId;
        long expEpochSec;
        try {
            tokenOrderId = UUID.fromString(parts[0]);
            tokenMerchantId = UUID.fromString(parts[1]);
            expEpochSec = Long.parseLong(parts[2]);
        } catch (IllegalArgumentException e) {
            throw new BusinessRuleViolationException("INVALID_CHECKOUT_TOKEN", "Invalid checkout token payload.");
        }

        if (!tokenOrderId.equals(expectedOrderId)) {
            throw new BusinessRuleViolationException("INVALID_CHECKOUT_TOKEN", "Checkout token does not match order.");
        }

        String payload = tokenOrderId + ":" + tokenMerchantId + ":" + expEpochSec;
        String expectedSig = signerUtil.sign(payload, tokenSecret);
        if (!MessageDigest.isEqual(
                expectedSig.getBytes(StandardCharsets.UTF_8),
                parts[3].getBytes(StandardCharsets.UTF_8))) {
            throw new BusinessRuleViolationException("INVALID_CHECKOUT_TOKEN", "Invalid checkout token signature.");
        }

        if (expEpochSec <= Instant.now().getEpochSecond()) {
            throw new BusinessRuleViolationException("CHECKOUT_TOKEN_EXPIRED", "Checkout link has expired.");
        }

        LocalDateTime expiresAt = LocalDateTime.ofInstant(Instant.ofEpochSecond(expEpochSec), ZoneId.systemDefault());
        return new VerifiedCheckoutToken(tokenOrderId, tokenMerchantId, expiresAt);
    }
}
