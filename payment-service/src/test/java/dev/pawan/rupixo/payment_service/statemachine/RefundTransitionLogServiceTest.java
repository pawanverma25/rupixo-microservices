package dev.pawan.rupixo.payment_service.statemachine;

import dev.pawan.rupixo.common_lib.context.MerchantContext;
import dev.pawan.rupixo.common_lib.entity.Money;
import dev.pawan.rupixo.common_lib.enums.PaymentActor;
import dev.pawan.rupixo.common_lib.enums.RefundEvent;
import dev.pawan.rupixo.common_lib.enums.RefundStatus;
import dev.pawan.rupixo.common_lib.exception.InvalidStateTransitionException;
import dev.pawan.rupixo.payment_service.entity.Refund;
import dev.pawan.rupixo.payment_service.entity.RefundTransitionLog;
import dev.pawan.rupixo.payment_service.repository.RefundTransitionLogRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class RefundTransitionLogServiceTest {

    private RefundTransitionLogRepository logRepository;
    private RefundTransitionLogService service;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        logRepository = mock(RefundTransitionLogRepository.class);
        when(logRepository.save(any(RefundTransitionLog.class))).thenAnswer(inv -> inv.getArgument(0));
        ObjectProvider<MerchantContext> provider = mock(ObjectProvider.class);
        service = new RefundTransitionLogService(new RefundStateMachine(), logRepository, provider);
    }

    @Test
    void recordCreatedAndApplyTransitionsPersistLogs() {
        Refund refund = Refund.builder()
                .id(UUID.randomUUID())
                .merchantId(UUID.randomUUID())
                .amount(new Money(15000L, "INR"))
                .status(RefundStatus.PENDING)
                .build();

        service.recordCreated(refund);
        assertEquals(RefundStatus.PROCESSING, service.apply(refund, RefundEvent.PROCESS_ATTEMPT));
        assertEquals(RefundStatus.PROCESSED, service.apply(refund, RefundEvent.PROCESS_SUCCESS));

        ArgumentCaptor<RefundTransitionLog> captor = ArgumentCaptor.forClass(RefundTransitionLog.class);
        verify(logRepository, times(3)).save(captor.capture());

        var logs = captor.getAllValues();
        assertNull(logs.get(0).getFromStatus());
        assertEquals(RefundEvent.CREATED, logs.get(0).getEvent());
        assertEquals(RefundStatus.PENDING, logs.get(0).getToStatus());
        assertEquals(PaymentActor.SYSTEM, logs.get(0).getActor());

        assertEquals(RefundStatus.PENDING, logs.get(1).getFromStatus());
        assertEquals(RefundEvent.PROCESS_ATTEMPT, logs.get(1).getEvent());
        assertEquals(RefundStatus.PROCESSING, logs.get(1).getToStatus());

        assertEquals(RefundStatus.PROCESSING, logs.get(2).getFromStatus());
        assertEquals(RefundEvent.PROCESS_SUCCESS, logs.get(2).getEvent());
        assertEquals(RefundStatus.PROCESSED, logs.get(2).getToStatus());
    }

    @Test
    void applyRejectsIllegalRefundTransitionWithoutSaving() {
        Refund refund = Refund.builder()
                .id(UUID.randomUUID())
                .merchantId(UUID.randomUUID())
                .amount(new Money(5000L, "INR"))
                .status(RefundStatus.PENDING)
                .build();

        assertThrows(InvalidStateTransitionException.class,
                () -> service.apply(refund, RefundEvent.PROCESS_SUCCESS));
        verifyNoInteractions(logRepository);
    }
}
