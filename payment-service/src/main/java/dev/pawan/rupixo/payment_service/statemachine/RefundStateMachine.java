package dev.pawan.rupixo.payment_service.statemachine;

import dev.pawan.rupixo.common_lib.enums.RefundEvent;
import dev.pawan.rupixo.common_lib.enums.RefundStatus;
import dev.pawan.rupixo.common_lib.exception.InvalidStateTransitionException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@Slf4j
@RequiredArgsConstructor
public class RefundStateMachine {

    public record Transition(
            RefundStatus fromStatus,
            RefundEvent event
    ) {}

    public static final Map<Transition, RefundStatus> TRANSITIONS = Map.of(
            new Transition(RefundStatus.PENDING, RefundEvent.PROCESS_ATTEMPT), RefundStatus.PROCESSING,
            new Transition(RefundStatus.PROCESSING, RefundEvent.PROCESS_SUCCESS), RefundStatus.PROCESSED,
            new Transition(RefundStatus.PROCESSING, RefundEvent.PROCESS_FAIL), RefundStatus.FAILED
    );

    public RefundStatus transition(RefundStatus from, RefundEvent event) {
        RefundStatus nextStatus = TRANSITIONS.get(new Transition(from, event));
        if (nextStatus == null) {
            throw new InvalidStateTransitionException(from.name(), event.name());
        }
        return nextStatus;
    }
}
