package dev.pawan.rupixo.payment_service.processor;

import dev.pawan.rupixo.common_lib.enums.RefundStatus;
import dev.pawan.rupixo.payment_service.entity.Refund;
import dev.pawan.rupixo.payment_service.repository.RefundRepository;
import dev.pawan.rupixo.payment_service.service.RefundService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
@Slf4j
@RequiredArgsConstructor
public class RefundProcessor {

    private final RefundRepository refundRepository;
    private final RefundService refundService;

    @Scheduled(fixedDelayString = "${payment.refund.poll-interval-ms:5000}")
    @SchedulerLock(name = "payment-refund-simulator", lockAtMostFor = "1m", lockAtLeastFor = "1s")
    public void processPendingRefunds() {
        List<Refund> pendingRefunds = refundRepository.findByStatusOrderByCreatedAtAsc(RefundStatus.PENDING);
        if (pendingRefunds.isEmpty()) {
            return;
        }

        log.info("Found {} pending refunds to initiate with gateway", pendingRefunds.size());
        for (Refund refund : pendingRefunds) {
            try {
                refundService.initiateRefundProcessing(refund.getId());
            } catch (Exception e) {
                log.error("Failed to initiate processing for refund {}: {}", refund.getId(), e.getMessage(), e);
            }
        }
    }
}
