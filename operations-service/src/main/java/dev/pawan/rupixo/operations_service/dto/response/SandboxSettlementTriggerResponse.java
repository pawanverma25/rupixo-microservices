package dev.pawan.rupixo.operations_service.dto.response;

import java.time.LocalDateTime;
import java.util.List;

public record SandboxSettlementTriggerResponse(
        boolean triggered,
        LocalDateTime triggeredAt,
        List<SettlementResponse> settlements
) {
}
