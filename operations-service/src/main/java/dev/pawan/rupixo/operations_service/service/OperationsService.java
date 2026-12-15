package dev.pawan.rupixo.operations_service.service;

import dev.pawan.rupixo.common_lib.dto.OutboxEventView;
import dev.pawan.rupixo.common_lib.enums.EventAggregateType;
import dev.pawan.rupixo.common_lib.enums.OutboxStatus;
import dev.pawan.rupixo.operations_service.dto.response.DlqEventResponse;
import dev.pawan.rupixo.operations_service.dto.response.SandboxSettlementTriggerResponse;
import dev.pawan.rupixo.operations_service.dto.response.SettlementResponse;
import dev.pawan.rupixo.operations_service.dto.response.WebhookDeliveryLogResponse;

import java.util.List;
import java.util.UUID;

public interface OperationsService {
    List<SettlementResponse> listSettlements(UUID merchantId);

    SettlementResponse getSettlement(UUID merchantId, UUID settlementId);

    SandboxSettlementTriggerResponse triggerSandboxSettlement(UUID merchantId);

    List<WebhookDeliveryLogResponse> listWebhookDeliveries(UUID merchantId);

    List<DlqEventResponse> listDlqEvents(UUID merchantId);

    DlqEventResponse replayDlqEvent(UUID merchantId, UUID dlqEventId);

    List<OutboxEventView> listOutboxEvents(UUID merchantId, OutboxStatus status, EventAggregateType aggregateType);
}
