package dev.pawan.rupixo.common_lib.audit;


import dev.pawan.rupixo.common_lib.context.MerchantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.AuditorAware;

import java.util.Optional;
import java.util.UUID;

@RequiredArgsConstructor
public class AuditorAwareImpl implements AuditorAware<String> {

    private final MerchantContext merchantContext;

    @Override
    public Optional<String> getCurrentAuditor() {
        try {
            String keyId = merchantContext.getKeyId();
            if (keyId != null && !keyId.isBlank()) {
                return Optional.of(keyId);
            }
            UUID merchantId = merchantContext.getMerchantId();
            if (merchantId != null) {
                return Optional.of("merchant_id: " + merchantId.toString());
            }
        } catch (Exception ignored) {
        }
        return Optional.of("SYSTEM");
    }
}
