package dev.pawan.rupixo.common_lib.util;

import dev.pawan.rupixo.common_lib.exception.BusinessRuleViolationException;
import org.junit.jupiter.api.Test;

import java.net.InetAddress;
import java.net.UnknownHostException;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

class WebhookUrlValidatorTest {

    @Test
    void prodValidatorRejectsPrivateMetadataLoopbackAndHttpUrls() {
        WebhookUrlValidator validator = new WebhookUrlValidator(
                true,
                false,
                host -> switch (host) {
                    case "webhooks.example.com" -> new InetAddress[]{InetAddress.getByAddress(host, new byte[]{93, (byte) 184, (byte) 216, 34})};
                    case "rebind.example.com" -> new InetAddress[]{InetAddress.getByAddress(host, new byte[]{10, 0, 0, 5})};
                    default -> throw new UnknownHostException(host);
                }
        );

        assertDoesNotThrow(() -> validator.validate("https://webhooks.example.com/hook"));

        assertThrows(BusinessRuleViolationException.class, () -> validator.validate("http://webhooks.example.com/hook"));
        assertThrows(BusinessRuleViolationException.class, () -> validator.validate("https://user:pass@webhooks.example.com/hook"));
        assertThrows(BusinessRuleViolationException.class, () -> validator.validate("https://localhost/hook"));
        assertThrows(BusinessRuleViolationException.class, () -> validator.validate("https://127.0.0.1/hook"));
        assertThrows(BusinessRuleViolationException.class, () -> validator.validate("https://169.254.169.254/opc/v2/instance/"));
        assertThrows(BusinessRuleViolationException.class, () -> validator.validate("https://192.168.1.10/hook"));
        assertThrows(BusinessRuleViolationException.class, () -> validator.validate("https://100.64.0.1/hook"));
        assertThrows(BusinessRuleViolationException.class, () -> validator.validate("https://[::1]/hook"));
        assertThrows(BusinessRuleViolationException.class, () -> validator.validate("https://[fe80::1]/hook"));
        assertThrows(BusinessRuleViolationException.class, () -> validator.validate("https://[fc00::1]/hook"));
        assertThrows(BusinessRuleViolationException.class, () -> validator.validate("https://rebind.example.com/hook"));
    }

    @Test
    void devValidatorPermitsLocalhostHttp() {
        WebhookUrlValidator validator = new WebhookUrlValidator(false, true);
        assertDoesNotThrow(() -> validator.validate("http://localhost:9020/webhook/success"));
    }
}
