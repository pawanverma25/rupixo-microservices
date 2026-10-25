package dev.pawan.rupixo.merchant_service.api;


import dev.pawan.rupixo.common_lib.dto.SettlementBankDetails;
import dev.pawan.rupixo.common_lib.dto.WebhookTarget;

import java.util.List;
import java.util.UUID;

public interface MerchantLookupApi {
    List<WebhookTarget> getActiveWebhookConfigByEventType(UUID merchantId, String eventType);

    List<UUID> getActiveMerchantIds();

    SettlementBankDetails fetchSettlementBankDetails(UUID merchantId);
}
