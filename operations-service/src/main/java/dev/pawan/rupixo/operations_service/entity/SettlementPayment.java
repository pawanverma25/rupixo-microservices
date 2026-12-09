package dev.pawan.rupixo.operations_service.entity;

import dev.pawan.rupixo.common_lib.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(
        name = "settlement_payment",
        uniqueConstraints = @UniqueConstraint(name = "uk_settlement_payment_payment_id", columnNames = "payment_id")
)
@Builder
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class SettlementPayment extends BaseEntity {

    @EmbeddedId
    private SettlementPaymentId id;

    @MapsId("settlementId")
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "settlement_id", nullable = false)
    private Settlement settlement;
}
