package dev.pawan.rupixo.payment_service.service;

import dev.pawan.rupixo.common_lib.entity.Money;
import dev.pawan.rupixo.common_lib.enums.OrderStatus;
import dev.pawan.rupixo.common_lib.exception.BusinessRuleViolationException;
import dev.pawan.rupixo.common_lib.util.SignerUtil;
import dev.pawan.rupixo.payment_service.entity.OrderRecord;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.TimeZone;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class CheckoutTokenServiceTest {

    private CheckoutTokenService checkoutTokenService;

    @BeforeEach
    void setUp() {
        checkoutTokenService = new CheckoutTokenService(new SignerUtil());
        ReflectionTestUtils.setField(checkoutTokenService, "tokenSecret", "test-checkout-secret-123");
        ReflectionTestUtils.setField(checkoutTokenService, "defaultTtlMinutes", 60L);
    }

    @Test
    void createAndVerifyValidToken() {
        UUID orderId = UUID.randomUUID();
        UUID merchantId = UUID.randomUUID();
        OrderRecord order = OrderRecord.builder()
                .id(orderId)
                .merchantId(merchantId)
                .amount(new Money(10000L, "INR"))
                .orderStatus(OrderStatus.CREATED)
                .expiresAt(LocalDateTime.now().plusMinutes(30))
                .build();

        CheckoutTokenService.IssuedCheckoutToken issued = checkoutTokenService.createToken(order);
        assertNotNull(issued.token());

        CheckoutTokenService.VerifiedCheckoutToken verified = checkoutTokenService.verifyToken(orderId, issued.token());
        assertEquals(orderId, verified.orderId());
        assertEquals(merchantId, verified.merchantId());
    }

    @Test
    void rejectsWrongOrderIdAndTamperedSignature() {
        UUID orderId = UUID.randomUUID();
        OrderRecord order = OrderRecord.builder()
                .id(orderId)
                .merchantId(UUID.randomUUID())
                .amount(new Money(5000L, "INR"))
                .orderStatus(OrderStatus.CREATED)
                .expiresAt(LocalDateTime.now().plusMinutes(30))
                .build();

        String token = checkoutTokenService.createToken(order).token();

        assertThrows(BusinessRuleViolationException.class,
                () -> checkoutTokenService.verifyToken(UUID.randomUUID(), token));

        String tampered = token.substring(0, token.length() - 2) + "ff";
        assertThrows(BusinessRuleViolationException.class,
                () -> checkoutTokenService.verifyToken(orderId, tampered));
    }

    @Test
    void rejectsExpiredToken() {
        UUID orderId = UUID.randomUUID();
        UUID merchantId = UUID.randomUUID();
        long expiredEpoch = 1_600_000_000L;
        String payload = orderId + ":" + merchantId + ":" + expiredEpoch;
        String sig = new SignerUtil().sign(payload, "test-checkout-secret-123");
        String expiredToken = orderId + "." + merchantId + "." + expiredEpoch + "." + sig;

        BusinessRuleViolationException ex = assertThrows(BusinessRuleViolationException.class,
                () -> checkoutTokenService.verifyToken(orderId, expiredToken));
        assertEquals("CHECKOUT_TOKEN_EXPIRED", ex.getErrorCode());
    }

    @Test
    void tokenExpiryRespectsSystemTimezoneWithoutSkew() {
        TimeZone original = TimeZone.getDefault();
        try {
            TimeZone.setDefault(TimeZone.getTimeZone("America/New_York"));
            UUID orderId = UUID.randomUUID();
            UUID merchantId = UUID.randomUUID();
            LocalDateTime expectedExpiry = LocalDateTime.now().plusMinutes(30).withNano(0);
            OrderRecord order = OrderRecord.builder()
                    .id(orderId)
                    .merchantId(merchantId)
                    .amount(new Money(2500L, "INR"))
                    .orderStatus(OrderStatus.CREATED)
                    .expiresAt(expectedExpiry)
                    .build();

            CheckoutTokenService.IssuedCheckoutToken issued = checkoutTokenService.createToken(order);
            CheckoutTokenService.VerifiedCheckoutToken verified = checkoutTokenService.verifyToken(orderId, issued.token());

            long expectedEpoch = expectedExpiry.atZone(ZoneId.systemDefault()).toEpochSecond();
            long actualEpoch = verified.expiresAt().atZone(ZoneId.systemDefault()).toEpochSecond();
            assertEquals(expectedEpoch, actualEpoch);
            assertTrue(actualEpoch > Instant.now().getEpochSecond());
        } finally {
            TimeZone.setDefault(original);
        }
    }
}
