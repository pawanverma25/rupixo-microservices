package dev.pawan.rupixo.operations_service.outbox;

import dev.pawan.rupixo.common_lib.enums.OutboxStatus;
import dev.pawan.rupixo.operations_service.entity.OutboxEvent;
import dev.pawan.rupixo.operations_service.repository.OutboxEventRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Component
@Slf4j
@RequiredArgsConstructor
public class OutboxEventHandler {

    private final OutboxEventRepository outboxEventRepository;
    public static final int MAX_ATTEMPTS = 3;

    @Transactional
    public void handleSuccessfulEvent(OutboxEvent event) {
        event.setStatus(OutboxStatus.PUBLISHED);
        event.setPublishedAt(LocalDateTime.now());
        outboxEventRepository.save(event);
    }

    @Transactional
    public void handleFailedEvent(OutboxEvent event, String errorMessage) {
        event.setAttempts(event.getAttempts() + 1);
        if (errorMessage != null) {
            event.setLastError(errorMessage.substring(0, Math.min(errorMessage.length(), 1000)));
        } else {
            event.setLastError("Unknown error");
        }
        if (event.getAttempts() >= MAX_ATTEMPTS) {
            event.setStatus(OutboxStatus.FAILED);
        }
        outboxEventRepository.save(event);
    }
}
