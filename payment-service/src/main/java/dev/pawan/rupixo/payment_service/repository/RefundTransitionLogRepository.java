package dev.pawan.rupixo.payment_service.repository;

import dev.pawan.rupixo.payment_service.entity.RefundTransitionLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface RefundTransitionLogRepository extends JpaRepository<RefundTransitionLog, UUID> {
    List<RefundTransitionLog> findByRefund_IdOrderByOccurredAtAsc(UUID refundId);
}
