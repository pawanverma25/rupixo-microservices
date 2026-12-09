package dev.pawan.rupixo.merchant_service.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateWebhookConfigRequest(
        @NotBlank(message = "Webhook URL is required")
        @Size(max = 500)
        @Pattern(regexp = "https?://.+", message = "Webhook URL must be a valid http(s) URL")
        String targetUrl,

        // comma separated event names i.e. "PAYMENT_STATUS_UPDATED,REFUND_CREATED"
        // NULL/BLANK/"ALL" subscribe to everything
        @Size(max = 1000)
        String eventTypes
) {
}
