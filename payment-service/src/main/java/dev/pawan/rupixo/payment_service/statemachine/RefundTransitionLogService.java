package dev.pawan.rupixo.payment_service.statemachine;

import dev.pawan.rupixo.common_lib.context.MerchantContext;
import dev.pawan.rupixo.common_lib.enums.PaymentActor;
import dev.pawan.rupixo.common_lib.enums.RefundEvent;
import dev.pawan.rupixo.common_lib.enums.RefundStatus;
import dev.pawan.rupixo.payment_service.entity.Refund;
import dev.pawan.rupixo.payment_service.entity.RefundTransitionLog;
import dev.pawan.rupixo.payment_service.repository.RefundTransitionLogRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.RequestContextHolder;

import java.time.LocalDateTime;

@Service
@Slf4j
@RequiredArgsConstructor
public class RefundTransitionLogService {
    private final RefundStateMachine refundStateMachine;
    private final RefundTransitionLogRepository refundTransitionLogRepository;
    private final ObjectProvider<MerchantContext> merchantContextProvider;

    public void recordCreated(Refund refund) {
        RefundTransitionLog entry = RefundTransitionLog.builder()
                .refund(refund)
                .fromStatus(null)
                .event(RefundEvent.CREATED)
                .toStatus(refund.getStatus())
                .actor(getActor())
                .occurredAt(LocalDateTime.now())
                .build();
        refundTransitionLogRepository.save(entry);
    }

    public RefundStatus apply(Refund refund, RefundEvent refundEvent) {
        RefundStatus previous = refund.getStatus();
        RefundStatus next = refundStateMachine.transition(previous, refundEvent);

        RefundTransitionLog entry = RefundTransitionLog.builder()
                .refund(refund)
                .fromStatus(previous)
                .event(refundEvent)
                .toStatus(next)
                .actor(getActor())
                .occurredAt(LocalDateTime.now())
                .build();
        refund.setStatus(next);
        refundTransitionLogRepository.save(entry);

        return next;
    }

    private PaymentActor getActor() {
        if (RequestContextHolder.getRequestAttributes() == null) {
            return PaymentActor.SYSTEM;
        }
        MerchantContext ctx = merchantContextProvider.getIfAvailable();
        return (ctx != null && ctx.getMerchantId() != null)
                ? PaymentActor.MERCHANT
                : PaymentActor.SYSTEM;
    }
}
