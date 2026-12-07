package dev.pawan.rupixo.payment_service.repository;

import dev.pawan.rupixo.common_lib.enums.OrderStatus;
import dev.pawan.rupixo.payment_service.entity.OrderRecord;
import jakarta.persistence.LockModeType;
import jakarta.validation.constraints.Size;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
@Repository
public interface OrderRepository extends JpaRepository<OrderRecord, UUID> {
    boolean existsByMerchantIdAndReceipt(UUID merchantId, @Size(max = 100) String receipt);

    Optional<OrderRecord> findByIdAndMerchantId(UUID orderId, UUID merchantId);

    List<OrderRecord> findByMerchantIdOrderByCreatedAtDesc(UUID merchantId);

    List<OrderRecord> findByMerchantIdAndOrderStatusOrderByCreatedAtDesc(UUID merchantId, OrderStatus orderStatus);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM OrderRecord o WHERE o.id = :orderId AND o.merchantId = :merchantId")
    Optional<OrderRecord> findByIdAndMerchantIdForUpdate(UUID orderId, UUID merchantId);
}
