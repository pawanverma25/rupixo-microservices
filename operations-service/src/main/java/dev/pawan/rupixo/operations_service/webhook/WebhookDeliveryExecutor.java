package dev.pawan.rupixo.operations_service.webhook;

import dev.pawan.rupixo.common_lib.enums.WebhookEventStatus;
import dev.pawan.rupixo.common_lib.exception.BusinessRuleViolationException;
import dev.pawan.rupixo.common_lib.util.WebhookUrlValidator;
import dev.pawan.rupixo.operations_service.entity.WebhookEvent;
import dev.pawan.rupixo.operations_service.repository.WebhookEventRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;

@Component
@Slf4j
@RequiredArgsConstructor
public class WebhookDeliveryExecutor {

    private final WebhookEventRepository webhookEventRepository;
    private  final WebhookRetryQueue webhookRetryQueue;
    private final RestClient restClient;
    private final DlqEventRecorder dlqEventRecorder;
    private final WebhookUrlValidator webhookUrlValidator;

    @Value("${app.webhook.delivery.client.signature-header:X-Rupixo-Signature}")
    private String REST_CLIENT_SIGNATURE_HEADER;

    private final List<Duration> BACKOFF = List.of(
            Duration.ofMinutes(1),
            Duration.ofMinutes(5),
            Duration.ofMinutes(30),
            Duration.ofHours(2),
            Duration.ofHours(8),
            Duration.ofHours(24)
    );

    private static final int MAX_RETRIES = 7;

    private final ConcurrentHashMap<UUID, ReentrantLock> deliveryLocks = new ConcurrentHashMap<>();

    public void deliverWebhook(UUID webhookEventId) {
        ReentrantLock lock = deliveryLocks.computeIfAbsent(webhookEventId, ignored -> new ReentrantLock());
        lock.lock();
        try {
            deliverWebhookInternal(webhookEventId);
        } finally {
            lock.unlock();
            if (!lock.hasQueuedThreads()) {
                deliveryLocks.remove(webhookEventId, lock);
            }
        }
    }

    private void deliverWebhookInternal(UUID webhookEventId) {
        Optional<WebhookEvent> webhookEventOpt = webhookEventRepository.findById(webhookEventId);
        if (webhookEventOpt.isEmpty()) {
            log.warn("Webhook event with ID {} not found", webhookEventId);
            return;
        }

        var event = webhookEventOpt.get();
        if (event.getStatus() == WebhookEventStatus.DELIVERED || event.getStatus() == WebhookEventStatus.DEAD) {
            log.debug("Skipping webhook event {} with terminal status {}", webhookEventId, event.getStatus());
            return;
        }

        event.setAttempts(event.getAttempts() + 1);
        event.setLastAttemptAt(LocalDateTime.now());

        try {
            webhookUrlValidator.validate(event.getTargetUrl());

            var response = restClient.post()
                    .uri(event.getTargetUrl())
                    .contentType(MediaType.APPLICATION_JSON)
                    .header(REST_CLIENT_SIGNATURE_HEADER, event.getSignature())
                    .body(Map.of(
                            "eventType", event.getEventType(),
                            "data", event.getPayload()
                    ))
                    .retrieve()
                    .toBodilessEntity();

            event.setLastResponseCode(response.getStatusCode().value());

            if(response.getStatusCode().is2xxSuccessful()) {
                event.setStatus(WebhookEventStatus.DELIVERED);
                event.setDeliveredAt(LocalDateTime.now());
                webhookEventRepository.save(event);
                return;
            }

            handleAttemptFailed(event, "HTTP " + response.getStatusCode());

        } catch (BusinessRuleViolationException e) {
            log.warn("Blocked disallowed webhook target for event ID {}: {}", webhookEventId, e.getMessage());
            event.setLastResponseBody(e.getMessage());
            dlqEventRecorder.recordWebhookEventAfterExhaustion(event, e.getMessage());
        } catch (RestClientException e) {
            log.error("Failed to deliver webhook event with ID {}", webhookEventId, e);
            handleAttemptFailed(event, e.getMessage());
        }
    }

    private void handleAttemptFailed(WebhookEvent event, String error) {
        event.setLastResponseBody(error);

        if(event.getAttempts() >= MAX_RETRIES) {
            event.setStatus(WebhookEventStatus.DEAD);
            log.warn("Max retries reached for webhook event with ID {}. Marking as dead.", event.getId());

            dlqEventRecorder.recordWebhookEventAfterExhaustion(event, error);

            return;
        }

        event.setNextRetryAt(LocalDateTime.now().plus(BACKOFF.get(event.getAttempts() - 1)));
        event.setStatus(WebhookEventStatus.FAILED);

        webhookEventRepository.save(event);

        webhookRetryQueue.enqueue(event.getId(), event.getNextRetryAt());
    }
}
