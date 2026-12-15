package dev.pawan.rupixo.operations_service.controller;

import dev.pawan.rupixo.common_lib.context.MerchantContext;
import dev.pawan.rupixo.common_lib.dto.OutboxEventView;
import dev.pawan.rupixo.common_lib.enums.EventAggregateType;
import dev.pawan.rupixo.common_lib.enums.OutboxStatus;
import dev.pawan.rupixo.operations_service.dto.response.DlqEventResponse;
import dev.pawan.rupixo.operations_service.dto.response.SandboxSettlementTriggerResponse;
import dev.pawan.rupixo.operations_service.dto.response.SettlementResponse;
import dev.pawan.rupixo.operations_service.dto.response.WebhookDeliveryLogResponse;
import dev.pawan.rupixo.operations_service.service.OperationsService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/v1/operations")
@RequiredArgsConstructor
public class OperationsController {

    private final OperationsService operationsService;
    private final MerchantContext merchantContext;

    @GetMapping("/settlements")
    public ResponseEntity<List<SettlementResponse>> listSettlements() {
        return ResponseEntity.ok(operationsService.listSettlements(merchantContext.getMerchantId()));
    }

    @GetMapping("/settlements/{settlementId}")
    public ResponseEntity<SettlementResponse> getSettlement(@PathVariable UUID settlementId) {
        return ResponseEntity.ok(operationsService.getSettlement(merchantContext.getMerchantId(), settlementId));
    }

    @PostMapping("/settlements/trigger")
    public ResponseEntity<SandboxSettlementTriggerResponse> triggerSandboxSettlement() {
        return ResponseEntity.ok(operationsService.triggerSandboxSettlement(merchantContext.getMerchantId()));
    }

    @GetMapping("/webhook-deliveries")
    public ResponseEntity<List<WebhookDeliveryLogResponse>> listWebhookDeliveries() {
        return ResponseEntity.ok(operationsService.listWebhookDeliveries(merchantContext.getMerchantId()));
    }

    @GetMapping("/dlq")
    public ResponseEntity<List<DlqEventResponse>> listDlqEvents() {
        return ResponseEntity.ok(operationsService.listDlqEvents(merchantContext.getMerchantId()));
    }

    @PostMapping("/dlq/{dlqEventId}/replay")
    public ResponseEntity<DlqEventResponse> replayDlqEvent(@PathVariable UUID dlqEventId) {
        return ResponseEntity.ok(operationsService.replayDlqEvent(merchantContext.getMerchantId(), dlqEventId));
    }

    @GetMapping("/outbox")
    public ResponseEntity<List<OutboxEventView>> listOutbox(
            @RequestParam(required = false) OutboxStatus status,
            @RequestParam(required = false) EventAggregateType aggregateType) {
        return ResponseEntity.ok(operationsService.listOutboxEvents(merchantContext.getMerchantId(), status, aggregateType));
    }
}
