package dev.pawan.rupixo.merchant_service.repository;

import dev.pawan.rupixo.merchant_service.entity.Customer;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CustomerRepository extends JpaRepository<Customer, UUID> {
    Optional<Customer> findByMerchant_IdAndEmail(UUID merchantId, String email);

    List<Customer> findByMerchant_IdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID merchantId);
}
