package dev.pawan.rupixo.vault_service.repository;


import dev.pawan.rupixo.vault_service.entity.CardToken;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CardTokenRepository extends JpaRepository<CardToken, UUID> {
    Optional<CardToken> findByTokenAndRevokedAtIsNull(String token);

    Optional<CardToken> findByTokenAndMerchantAndRevokedAtIsNull(String token, UUID merchant);

    @EntityGraph(attributePaths = "vaultCard")
    List<CardToken> findByMerchantAndRevokedAtIsNullOrderByCreatedAtDesc(UUID merchant);
}
