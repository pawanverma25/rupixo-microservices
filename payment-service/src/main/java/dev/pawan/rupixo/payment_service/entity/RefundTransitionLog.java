package dev.pawan.rupixo.payment_service.entity;

import dev.pawan.rupixo.common_lib.entity.BaseEntity;
import dev.pawan.rupixo.common_lib.enums.PaymentActor;
import dev.pawan.rupixo.common_lib.enums.RefundEvent;
import dev.pawan.rupixo.common_lib.enums.RefundStatus;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "refund_transition_log",
        indexes = {
                @Index(name = "idx_refund_transition_log_refund_id", columnList = "refund_id")
        })
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RefundTransitionLog extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "refund_id", nullable = false)
    private Refund refund;

    @Enumerated(EnumType.STRING)
    @Column(name = "from_status", length = 30)
    private RefundStatus fromStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "event", nullable = false, length = 30)
    private RefundEvent event;

    @Enumerated(EnumType.STRING)
    @Column(name = "to_status", nullable = false, length = 30)
    private RefundStatus toStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "actor", length = 100)
    private PaymentActor actor;

    @Column(name = "occurred_at", nullable = false)
    private LocalDateTime occurredAt;
}
