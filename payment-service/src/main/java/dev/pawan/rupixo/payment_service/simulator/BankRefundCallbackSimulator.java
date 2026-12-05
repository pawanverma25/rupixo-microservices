package dev.pawan.rupixo.payment_service.simulator;

import dev.pawan.rupixo.common_lib.enums.ChaosMode;
import dev.pawan.rupixo.common_lib.enums.RefundStatus;
import dev.pawan.rupixo.common_lib.util.RandomizerUtil;
import dev.pawan.rupixo.payment_service.config.SimulatorConfig;
import dev.pawan.rupixo.payment_service.entity.Refund;
import dev.pawan.rupixo.payment_service.repository.RefundRepository;
import dev.pawan.rupixo.payment_service.service.RefundService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.List;

@Component
@Slf4j
@RequiredArgsConstructor
public class BankRefundCallbackSimulator {

    private final RefundRepository refundRepository;
    private final RefundService refundService;
    private final SimulatorConfig simulatorConfig;

    @Scheduled(fixedDelayString = "${payment.refund.simulator.poll-interval-ms:5000}")
    @SchedulerLock(name = "bank-refund-callback-simulator", lockAtMostFor = "1m", lockAtLeastFor = "1s")
    public void processRefundCallbacks() {
        LocalDateTime window = LocalDateTime.now().minusSeconds(1);
        List<Refund> processingRefunds = refundRepository
                .findByStatusAndCreatedAtBefore(RefundStatus.PROCESSING, window);

        if (processingRefunds.isEmpty()) {
            return;
        }

        log.info("Found {} refunds eligible for bank callback simulation", processingRefunds.size());
        for (Refund refund : processingRefunds) {
            simulateCallback(refund);
        }
    }

    private void simulateCallback(Refund refund) {
        LocalDateTime dueAt = dueAt(refund);
        if (LocalDateTime.now().isBefore(dueAt)) {
            log.debug("Refund {} is not due for callback yet. Due at: {}", refund.getId(), dueAt);
            return;
        }

        switch (simulatorConfig.getChaosMode()) {
            case SUCCESS -> resolve(refund, true);
            case FAILURE -> resolve(refund, false);
            case TIMEOUT -> log.warn("Simulating timeout for refund {}. No bank callback will be sent.", refund.getId());
            case NORMAL, SLOW -> resolve(refund, shouldApprove(refund));
        }
    }

    private boolean shouldApprove(Refund refund) {
        int successRate = 95;
        if (refund.getPayment() != null && refund.getPayment().getMethod() != null) {
            SimulatorConfig.MethodSimulatorConfig methodConfig = simulatorConfig.configFor(refund.getPayment().getMethod());
            if (methodConfig != null && methodConfig.getSuccessRate() != null) {
                successRate = methodConfig.getSuccessRate();
            }
        }
        int randomValue = Math.abs(refund.getId().hashCode()) % 100;
        return randomValue < successRate;
    }

    private void resolve(Refund refund, boolean isSuccessful) {
        if (isSuccessful) {
            String bankRef = "SIM_RFND_BNK_" + RandomizerUtil.randomBase64(8);
            refundService.resolveRefund(refund.getId(), true, bankRef, null, null);
        } else {
            refundService.resolveRefund(refund.getId(), false, null, "SIMULATED_REFUND_DECLINED", "Banking network declined the refund request");
        }
    }

    private LocalDateTime dueAt(Refund refund) {
        int delaySeconds = 2 + Math.abs(refund.getId().hashCode()) % 4; // 2 to 5 seconds
        if (simulatorConfig.getChaosMode() == ChaosMode.SLOW) {
            delaySeconds *= 2;
        }
        return refund.getCreatedAt().plusSeconds(delaySeconds);
    }
}
