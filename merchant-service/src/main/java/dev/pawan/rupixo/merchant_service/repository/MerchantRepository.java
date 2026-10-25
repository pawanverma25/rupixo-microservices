package dev.pawan.rupixo.merchant_service.repository;

import dev.pawan.rupixo.common_lib.enums.MerchantStatus;
import dev.pawan.rupixo.merchant_service.entity.Merchant;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface MerchantRepository extends JpaRepository<Merchant, UUID> {
    boolean existsByEmail(String email);

    List<Merchant> findByStatus(MerchantStatus merchantStatus);
}
