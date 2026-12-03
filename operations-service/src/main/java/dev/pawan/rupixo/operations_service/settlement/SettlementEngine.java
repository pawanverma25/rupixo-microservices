package dev.pawan.rupixo.operations_service.settlement;

import dev.pawan.rupixo.operations_service.client.MerchantServiceClient;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

@Component
@Slf4j
@RequiredArgsConstructor
public class SettlementEngine {

    private final MerchantServiceClient merchantServiceClient;
    private final SettlementTransactionExecutor settlementTransactionExecutor;

    @Scheduled(cron = "0 0 23 * * ?")
    @SchedulerLock(name = "operations-settlement-engine", lockAtMostFor = "2h", lockAtLeastFor = "1m")
    public void runScheduledSettlement() {
        log.info("Running scheduled settlement process");
        run();
    }

    private void run() {
        List<UUID> activeMerchants = merchantServiceClient.listActiveMerchantIds();

        log.info("Found {} active merchants for settlement", activeMerchants.size());
        try (ExecutorService executorService = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<?>> futures = new ArrayList<>();
            for (UUID merchantId : activeMerchants) {
                futures.add(executorService.submit(() -> {
                    log.info("Running settlement for merchant {}", merchantId);

                    settlementTransactionExecutor.processForMerchant(merchantId, LocalDateTime.now());

                }));
            }

            for(Future<?> future : futures) {
                try {
                    future.get();
                } catch (InterruptedException | ExecutionException e){
                    log.error("Error while executing the settlement", e);
                    throw new RuntimeException(e);
                }
            }
        } catch (Exception e) {
            log.error("Error while running settlement process", e);
        }

        log.info("Settlement Batch has been completed.");
    }
}