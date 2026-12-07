package dev.pawan.rupixo.operations_service.service.impl;

import dev.pawan.rupixo.common_lib.enums.WebhookEventStatus;
import dev.pawan.rupixo.common_lib.exception.BusinessRuleViolationException;
import dev.pawan.rupixo.operations_service.dto.response.DlqEventResponse;
import dev.pawan.rupixo.operations_service.entity.DlqEvent;
import dev.pawan.rupixo.operations_service.entity.WebhookEvent;
import dev.pawan.rupixo.operations_service.repository.DlqEventRepository;
import dev.pawan.rupixo.operations_service.repository.SettlementPaymentRepository;
import dev.pawan.rupixo.operations_service.repository.SettlementRepository;
import dev.pawan.rupixo.operations_service.repository.WebhookEventRepository;
import dev.pawan.rupixo.operations_service.settlement.SettlementTransactionExecutor;
import dev.pawan.rupixo.operations_service.webhook.WebhookDeliveryExecutor;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class OperationsServiceImplTest {

    private SettlementRepository settlementRepository;
    private SettlementPaymentRepository settlementPaymentRepository;
    private WebhookEventRepository webhookEventRepository;
    private DlqEventRepository dlqEventRepository;
    private SettlementTransactionExecutor settlementTransactionExecutor;
    private WebhookDeliveryExecutor webhookDeliveryExecutor;
    private PlatformTransactionManager transactionManager;
    private OperationsServiceImpl operationsService;

    @BeforeEach
    void setUp() {
        settlementRepository = mock(SettlementRepository.class);
        settlementPaymentRepository = mock(SettlementPaymentRepository.class);
        webhookEventRepository = mock(WebhookEventRepository.class);
        dlqEventRepository = mock(DlqEventRepository.class);
        settlementTransactionExecutor = mock(SettlementTransactionExecutor.class);
        webhookDeliveryExecutor = mock(WebhookDeliveryExecutor.class);
        transactionManager = mock(PlatformTransactionManager.class);
        when(transactionManager.getTransaction(any(TransactionDefinition.class)))
                .thenReturn(new SimpleTransactionStatus());

        operationsService = new OperationsServiceImpl(
                settlementRepository,
                settlementPaymentRepository,
                webhookEventRepository,
                dlqEventRepository,
                settlementTransactionExecutor,
                webhookDeliveryExecutor,
                new TransactionTemplate(transactionManager)
        );
    }

    @Test
    void replayDlqEventCommitsResetBeforeDeliveringWebhook() {
        UUID merchantId = UUID.randomUUID();
        UUID dlqEventId = UUID.randomUUID();
        UUID webhookEventId = UUID.randomUUID();

        WebhookEvent webhookEvent = WebhookEvent.builder()
                .id(webhookEventId)
                .merchantId(merchantId)
                .eventType("PAYMENT_STATUS_UPDATED")
                .targetUrl("https://example.com/hook")
                .payload(Map.of("paymentId", "123"))
                .signature("sig")
                .status(WebhookEventStatus.DEAD)
                .attempts(7)
                .build();

        DlqEvent dlqEvent = DlqEvent.builder()
                .id(dlqEventId)
                .merchantId(merchantId)
                .webhookEvent(webhookEvent)
                .finalError("HTTP 500")
                .payload(Map.of("paymentId", "123"))
                .movedAt(LocalDateTime.now().minusMinutes(5))
                .build();

        when(dlqEventRepository.findByIdAndMerchantId(dlqEventId, merchantId)).thenReturn(Optional.of(dlqEvent));
        when(webhookEventRepository.save(any(WebhookEvent.class))).thenAnswer(inv -> inv.getArgument(0));
        when(dlqEventRepository.save(any(DlqEvent.class))).thenAnswer(inv -> inv.getArgument(0));

        DlqEventResponse response = operationsService.replayDlqEvent(merchantId, dlqEventId);

        assertEquals(WebhookEventStatus.PENDING, webhookEvent.getStatus());
        assertEquals(0, webhookEvent.getAttempts());
        assertNotNull(dlqEvent.getReplayedAt());
        assertNotNull(response.replayedAt());

        InOrder inOrder = inOrder(transactionManager, webhookDeliveryExecutor);
        inOrder.verify(transactionManager).commit(any(TransactionStatus.class));
        inOrder.verify(webhookDeliveryExecutor).deliverWebhook(webhookEventId);
    }

    @Test
    void replayDlqEventThrowsWhenNoAssociatedWebhookEvent() {
        UUID merchantId = UUID.randomUUID();
        UUID dlqEventId = UUID.randomUUID();
        DlqEvent dlqEvent = DlqEvent.builder()
                .id(dlqEventId)
                .merchantId(merchantId)
                .webhookEvent(null)
                .finalError("Kafka consumer error")
                .payload(Map.of())
                .build();

        when(dlqEventRepository.findByIdAndMerchantId(dlqEventId, merchantId)).thenReturn(Optional.of(dlqEvent));

        assertThrows(BusinessRuleViolationException.class,
                () -> operationsService.replayDlqEvent(merchantId, dlqEventId));
        verifyNoInteractions(webhookDeliveryExecutor);
    }
}
