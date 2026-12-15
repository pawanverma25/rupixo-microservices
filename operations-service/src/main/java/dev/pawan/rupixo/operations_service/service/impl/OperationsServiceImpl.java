package dev.pawan.rupixo.operations_service.service.impl;

import dev.pawan.rupixo.common_lib.dto.OutboxEventView;
import dev.pawan.rupixo.common_lib.enums.EventAggregateType;
import dev.pawan.rupixo.common_lib.enums.OutboxStatus;
import dev.pawan.rupixo.common_lib.enums.WebhookEventStatus;
import dev.pawan.rupixo.common_lib.exception.BusinessRuleViolationException;
import dev.pawan.rupixo.common_lib.exception.ResourceNotFoundException;
import dev.pawan.rupixo.operations_service.dto.response.DlqEventResponse;
import dev.pawan.rupixo.operations_service.dto.response.SandboxSettlementTriggerResponse;
import dev.pawan.rupixo.operations_service.dto.response.SettlementResponse;
import dev.pawan.rupixo.operations_service.dto.response.WebhookDeliveryLogResponse;
import dev.pawan.rupixo.operations_service.entity.DlqEvent;
import dev.pawan.rupixo.operations_service.entity.Settlement;
import dev.pawan.rupixo.operations_service.entity.SettlementPayment;
import dev.pawan.rupixo.operations_service.entity.SettlementPaymentId;
import dev.pawan.rupixo.operations_service.entity.WebhookEvent;
import dev.pawan.rupixo.operations_service.repository.DlqEventRepository;
import dev.pawan.rupixo.operations_service.repository.OutboxEventRepository;
import dev.pawan.rupixo.operations_service.repository.SettlementPaymentRepository;
import dev.pawan.rupixo.operations_service.repository.SettlementRepository;
import dev.pawan.rupixo.operations_service.repository.WebhookEventRepository;
import dev.pawan.rupixo.operations_service.service.OperationsService;
import dev.pawan.rupixo.operations_service.settlement.SettlementTransactionExecutor;
import dev.pawan.rupixo.operations_service.webhook.WebhookDeliveryExecutor;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
@Slf4j
@RequiredArgsConstructor
public class OperationsServiceImpl implements OperationsService {

    private final SettlementRepository settlementRepository;
    private final SettlementPaymentRepository settlementPaymentRepository;
    private final WebhookEventRepository webhookEventRepository;
    private final DlqEventRepository dlqEventRepository;
    private final OutboxEventRepository outboxEventRepository;
    private final SettlementTransactionExecutor settlementTransactionExecutor;
    private final WebhookDeliveryExecutor webhookDeliveryExecutor;
    private final TransactionTemplate transactionTemplate;

    @Override
    @Transactional(readOnly = true)
    public List<SettlementResponse> listSettlements(UUID merchantId) {
        return settlementRepository.findByMerchantIdOrderByCreatedAtDesc(merchantId)
                .stream()
                .map(s -> toSettlementResponse(s, List.of()))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public SettlementResponse getSettlement(UUID merchantId, UUID settlementId) {
        Settlement settlement = settlementRepository.findByIdAndMerchantId(settlementId, merchantId)
                .orElseThrow(() -> new ResourceNotFoundException("Settlement", settlementId));

        List<UUID> paymentIds = settlementPaymentRepository.findBySettlement(settlement)
                .stream()
                .map(SettlementPayment::getId)
                .map(SettlementPaymentId::getPaymentId)
                .toList();

        return toSettlementResponse(settlement, paymentIds);
    }

    @Override
    public SandboxSettlementTriggerResponse triggerSandboxSettlement(UUID merchantId) {
        LocalDateTime now = LocalDateTime.now();
        settlementTransactionExecutor.processForMerchant(merchantId, now);
        List<SettlementResponse> settlements = listSettlements(merchantId);
        return new SandboxSettlementTriggerResponse(true, now, settlements);
    }

    @Override
    @Transactional(readOnly = true)
    public List<WebhookDeliveryLogResponse> listWebhookDeliveries(UUID merchantId) {
        return webhookEventRepository.findByMerchantIdOrderByCreatedAtDesc(merchantId)
                .stream()
                .map(ev -> new WebhookDeliveryLogResponse(
                        ev.getId(),
                        ev.getMerchantId(),
                        ev.getEventType(),
                        ev.getTargetUrl(),
                        ev.getStatus(),
                        ev.getAttempts(),
                        ev.getNextRetryAt(),
                        ev.getLastAttemptAt(),
                        ev.getLastResponseCode(),
                        ev.getLastResponseBody(),
                        ev.getDeliveredAt(),
                        ev.getCreatedAt(),
                        ev.getPayload()
                ))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<DlqEventResponse> listDlqEvents(UUID merchantId) {
        return dlqEventRepository.findByMerchantIdOrderByMovedAtDesc(merchantId)
                .stream()
                .map(this::toDlqResponse)
                .toList();
    }

    private record ReplayPreparation(UUID webhookEventId, DlqEventResponse response) {
    }

    @Override
    public DlqEventResponse replayDlqEvent(UUID merchantId, UUID dlqEventId) {
        ReplayPreparation prepared = transactionTemplate.execute(status -> {
            DlqEvent dlqEvent = dlqEventRepository.findByIdAndMerchantId(dlqEventId, merchantId)
                    .orElseThrow(() -> new ResourceNotFoundException("DlqEvent", dlqEventId));

            WebhookEvent webhookEvent = dlqEvent.getWebhookEvent();
            if (webhookEvent == null) {
                throw new BusinessRuleViolationException(
                        "DLQ_NO_WEBHOOK_EVENT",
                        "DLQ event has no associated WebhookEvent to replay."
                );
            }

            webhookEvent.setStatus(WebhookEventStatus.PENDING);
            webhookEvent.setAttempts(0);
            webhookEvent.setNextRetryAt(LocalDateTime.now());
            webhookEventRepository.save(webhookEvent);

            dlqEvent.setReplayedAt(LocalDateTime.now());
            dlqEvent = dlqEventRepository.save(dlqEvent);

            return new ReplayPreparation(webhookEvent.getId(), toDlqResponse(dlqEvent));
        });

        if (prepared == null) {
            throw new IllegalStateException("Failed to prepare DLQ replay transaction.");
        }

        try {
            webhookDeliveryExecutor.deliverWebhook(prepared.webhookEventId());
        } catch (Exception e) {
            log.warn("Immediate DLQ replay delivery failed for dlqEventId={}: {}", dlqEventId, e.getMessage());
        }

        return prepared.response();
    }

    @Override
    @Transactional(readOnly = true)
    public List<OutboxEventView> listOutboxEvents(UUID merchantId, OutboxStatus status, EventAggregateType aggregateType) {
        return outboxEventRepository.findByMerchantIdOrderByCreatedAtDesc(merchantId.toString())
                .stream()
                .filter(ev -> status == null || ev.getStatus() == status)
                .filter(ev -> aggregateType == null || ev.getAggregateType() == aggregateType)
                .map(ev -> new OutboxEventView(
                        ev.getId(),
                        "operations-service",
                        ev.getAggregateType(),
                        ev.getAggregateId(),
                        ev.getEventType(),
                        ev.getStatus(),
                        ev.getAttempts(),
                        ev.getLastError(),
                        ev.getPublishedAt(),
                        ev.getCreatedAt(),
                        ev.getPayload()
                ))
                .toList();
    }

    private SettlementResponse toSettlementResponse(Settlement settlement, List<UUID> paymentIds) {
        return new SettlementResponse(
                settlement.getId(),
                settlement.getMerchantId(),
                settlement.getGrossAmount(),
                settlement.getRefundAmount(),
                settlement.getFeeAmount(),
                settlement.getGstAmount(),
                settlement.getNetAmount(),
                settlement.getStatus(),
                settlement.getBankReference(),
                settlement.getFailureReason(),
                settlement.getProcessedAt(),
                settlement.getCreatedAt(),
                paymentIds
        );
    }

    private DlqEventResponse toDlqResponse(DlqEvent dlqEvent) {
        return new DlqEventResponse(
                dlqEvent.getId(),
                dlqEvent.getMerchantId(),
                dlqEvent.getWebhookEvent() != null ? dlqEvent.getWebhookEvent().getId() : null,
                dlqEvent.getFinalError(),
                dlqEvent.getPayload(),
                dlqEvent.getMovedAt(),
                dlqEvent.getReplayedAt(),
                dlqEvent.getCreatedAt()
        );
    }
}
