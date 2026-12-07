package dev.pawan.rupixo.operations_service.repository;


import dev.pawan.rupixo.common_lib.enums.SettlementStatus;
import dev.pawan.rupixo.operations_service.entity.Settlement;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface SettlementRepository extends JpaRepository<Settlement, UUID> {
    List<Settlement> findByStatus(SettlementStatus settlementStatus);

    List<Settlement> findByMerchantIdOrderByCreatedAtDesc(UUID merchantId);

    Optional<Settlement> findByIdAndMerchantId(UUID id, UUID merchantId);
}
