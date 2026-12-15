package dev.pawan.rupixo.operations_service.repository;

import dev.pawan.rupixo.common_lib.enums.OutboxStatus;
import dev.pawan.rupixo.operations_service.entity.OutboxEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface OutboxEventRepository extends JpaRepository<OutboxEvent, UUID> {
    List<OutboxEvent> findByStatusOrderByCreatedAtAsc(OutboxStatus outboxStatus);

    @Query(
            value = "SELECT * FROM outbox_event WHERE payload ->> 'merchantId' = :merchantId ORDER BY created_at DESC LIMIT 200",
            nativeQuery = true
    )
    List<OutboxEvent> findByMerchantIdOrderByCreatedAtDesc(@Param("merchantId") String merchantId);
}
