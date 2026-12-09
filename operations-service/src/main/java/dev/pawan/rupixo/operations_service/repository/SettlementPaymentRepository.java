package dev.pawan.rupixo.operations_service.repository;
import dev.pawan.rupixo.operations_service.entity.Settlement;
import dev.pawan.rupixo.operations_service.entity.SettlementPayment;
import dev.pawan.rupixo.operations_service.entity.SettlementPaymentId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Repository
public interface SettlementPaymentRepository extends JpaRepository<SettlementPayment, SettlementPaymentId> {
    List<SettlementPayment> findBySettlement(Settlement settlement);

    @Query("select sp.id.paymentId from SettlementPayment sp where sp.id.paymentId in :paymentIds")
    Set<UUID> findExistingPaymentIds(@Param("paymentIds") Collection<UUID> paymentIds);
}
