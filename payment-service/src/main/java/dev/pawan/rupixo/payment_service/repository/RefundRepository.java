package dev.pawan.rupixo.payment_service.repository;

import dev.pawan.rupixo.common_lib.enums.RefundStatus;
import dev.pawan.rupixo.payment_service.entity.Refund;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface RefundRepository extends JpaRepository<Refund, UUID> {

    Optional<Refund> findByIdAndMerchantId(UUID id, UUID merchantId);

    List<Refund> findByPayment_IdAndMerchantId(UUID paymentId, UUID merchantId);

    List<Refund> findByMerchantIdOrderByCreatedAtDesc(UUID merchantId);

    List<Refund> findByPayment_Id(UUID paymentId);

    List<Refund> findByStatusOrderByCreatedAtAsc(RefundStatus status);

    @EntityGraph(attributePaths = "payment")
    List<Refund> findByStatusAndCreatedAtBefore(RefundStatus status, LocalDateTime window);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM Refund r WHERE r.id = :id")
    Optional<Refund> findByIdForUpdate(@Param("id") UUID id);

    @Query("SELECT COALESCE(SUM(r.amount.amountUnits), 0) FROM Refund r " +
           "WHERE r.payment.id = :paymentId AND r.status IN ('PENDING', 'PROCESSING', 'PROCESSED')")
    Long sumActiveRefundAmountUnitsByPaymentId(@Param("paymentId") UUID paymentId);

    @Query("SELECT COALESCE(SUM(r.amount.amountUnits), 0) FROM Refund r " +
           "WHERE r.payment.id = :paymentId AND r.status = 'PROCESSED'")
    Long sumProcessedRefundAmountUnitsByPaymentId(@Param("paymentId") UUID paymentId);
}
