package dev.pawan.rupixo.operations_service.entity;

import jakarta.persistence.Embeddable;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.UUID;

@Embeddable
@AllArgsConstructor
@Getter
@Setter
@NoArgsConstructor
public class SettlementPaymentId {

    private UUID settlementId;

    private UUID paymentId;
}
