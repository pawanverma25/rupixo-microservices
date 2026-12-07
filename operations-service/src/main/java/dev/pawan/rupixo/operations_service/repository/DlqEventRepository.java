package dev.pawan.rupixo.operations_service.repository;

import dev.pawan.rupixo.operations_service.entity.DlqEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface DlqEventRepository extends JpaRepository<DlqEvent, UUID> {
    List<DlqEvent> findByMerchantIdOrderByMovedAtDesc(UUID merchantId);

    Optional<DlqEvent> findByIdAndMerchantId(UUID id, UUID merchantId);
}
