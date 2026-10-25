package dev.pawan.rupixo.operations_service.repository;
import dev.pawan.rupixo.operations_service.entity.SettlementPayment;
import dev.pawan.rupixo.operations_service.entity.SettlementPaymentId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface SettlementPaymentRepository extends JpaRepository<SettlementPayment, SettlementPaymentId> {
}
