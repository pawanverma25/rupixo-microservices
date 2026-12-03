package dev.pawan.rupixo.operations_service.outbox;


import dev.pawan.rupixo.common_lib.config.KafkaProperties;
import dev.pawan.rupixo.common_lib.enums.OutboxStatus;
import dev.pawan.rupixo.operations_service.entity.OutboxEvent;
import dev.pawan.rupixo.operations_service.repository.OutboxEventRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

@Component
@Slf4j
@RequiredArgsConstructor
public class OutboxPoller {

    private final OutboxEventRepository outboxEventRepository;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final KafkaProperties kafkaProperties;
    private final OutboxEventHandler outboxEventHandler;

    //TODO: schedule this method to run periodically using @Scheduled annotation
    @Scheduled(fixedDelayString = "${app.kafka.outbox.poll-interval-ms:5000}")
    @SchedulerLock(name = "operations-outbox-poller", lockAtMostFor = "1m", lockAtLeastFor = "1s")
    public void poll(){
        List<OutboxEvent> events = outboxEventRepository.findByStatusOrderByCreatedAtAsc(OutboxStatus.PENDING);

        for (OutboxEvent event : events) {
            String topic = kafkaProperties.topicFor(event.getAggregateType());
            String key = extractMerchantIdFromPayload(event.getPayload());
            try {
                Map<String, Object> envelopedPayload = Map.of(
                        "eventId", event.getId().toString(),
                        "eventType", event.getEventType(),
                        "aggregateType", event.getAggregateType().name(),
                        "aggregateId", event.getAggregateId().toString(),
                        "payload", event.getPayload()
                );

                kafkaTemplate.send(topic, key, envelopedPayload).get(5, TimeUnit.SECONDS);

                log.info("Successfully sent outbox event with id: {}", event.getId());
                outboxEventHandler.handleSuccessfulEvent(event);

            } catch (Exception e) {
                log.error("Failed to send outbox event with id: {}, attempts: {}", event.getId(), event.getAttempts(), e);
                outboxEventHandler.handleFailedEvent(event, e.getMessage());
            }
        }
    }

    private String extractMerchantIdFromPayload(Map<String, Object> payload) {
        Object key = payload.get("merchantId");
        return key != null ? key.toString() : "unknown";
    }
}
