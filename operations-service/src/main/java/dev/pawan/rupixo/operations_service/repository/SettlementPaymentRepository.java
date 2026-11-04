package dev.pawan.rupixo.operations_service.repository;
import dev.pawan.rupixo.operations_service.entity.Settlement;
import dev.pawan.rupixo.operations_service.entity.SettlementPayment;
import dev.pawan.rupixo.operations_service.entity.SettlementPaymentId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface SettlementPaymentRepository extends JpaRepository<SettlementPayment, SettlementPaymentId> {
    List<SettlementPayment> findBySettlement(Settlement settlement);
}
