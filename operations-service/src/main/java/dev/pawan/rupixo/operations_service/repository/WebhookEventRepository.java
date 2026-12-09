package dev.pawan.rupixo.operations_service.repository;


import dev.pawan.rupixo.common_lib.enums.WebhookEventStatus;
import dev.pawan.rupixo.operations_service.entity.WebhookEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface WebhookEventRepository extends JpaRepository<WebhookEvent, UUID> {
    List<WebhookEvent> findByStatusAndNextRetryAtBefore(WebhookEventStatus webhookEventStatus, LocalDateTime now);

    List<WebhookEvent> findByStatusInAndNextRetryAtBefore(Collection<WebhookEventStatus> statuses, LocalDateTime now);

    List<WebhookEvent> findByMerchantIdOrderByCreatedAtDesc(UUID merchantId);

    Optional<WebhookEvent> findByIdAndMerchantId(UUID id, UUID merchantId);
}
