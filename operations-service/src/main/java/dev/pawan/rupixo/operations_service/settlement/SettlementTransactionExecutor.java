package dev.pawan.rupixo.operations_service.settlement;


import dev.pawan.rupixo.common_lib.dto.PaymentSettlementView;
import dev.pawan.rupixo.common_lib.dto.SettlementBankDetails;
import dev.pawan.rupixo.common_lib.entity.Money;
import dev.pawan.rupixo.common_lib.enums.EventAggregateType;
import dev.pawan.rupixo.common_lib.enums.SettlementStatus;
import dev.pawan.rupixo.common_lib.exception.ResourceNotFoundException;
import dev.pawan.rupixo.operations_service.entity.Settlement;
import dev.pawan.rupixo.operations_service.entity.SettlementPayment;
import dev.pawan.rupixo.operations_service.entity.SettlementPaymentId;
import dev.pawan.rupixo.operations_service.outbox.OutboxEventPublisher;
import dev.pawan.rupixo.operations_service.repository.SettlementPaymentRepository;
import dev.pawan.rupixo.operations_service.repository.SettlementRepository;
import dev.pawan.rupixo.operations_service.settlement.dto.BankTransferResult;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Component
@Slf4j
@RequiredArgsConstructor
public class SettlementTransactionExecutor {
    private final SettlementRepository settlementRepository;
    private final SettlementPaymentRepository settlementPaymentRepository;
    private final BankTransferProcessor bankTransferProcessor;
    private final OutboxEventPublisher outboxEventPublisher;
    private  final SettlementIntegrationGateway settlementIntegrationGateway;

    private static final Double FEE = 0.02; // 2% fee
    private static final Double GST = 0.18; // 18% tax

    @Transactional
    public void processForMerchant(UUID merchantId, LocalDateTime settlementDate) {
        List<PaymentSettlementView> unsettledPayments = settlementIntegrationGateway.findUnsettledCaptured(merchantId);

        if (unsettledPayments.isEmpty()) {
            log.info("No unsettled payments found for merchant {} on date {}", merchantId, settlementDate);
            return;
        }

        List<UUID> candidateIds = unsettledPayments.stream()
                .map(PaymentSettlementView::paymentId)
                .toList();
        Set<UUID> alreadyClaimedIds = settlementPaymentRepository.findExistingPaymentIds(candidateIds);
        List<PaymentSettlementView> paymentsToSettle = unsettledPayments.stream()
                .filter(p -> !alreadyClaimedIds.contains(p.paymentId()))
                .toList();

        if (paymentsToSettle.isEmpty()) {
            log.info("All unsettled payments for merchant {} are already claimed by an existing settlement", merchantId);
            return;
        }

        String currency = paymentsToSettle.getFirst().currency();

        long totalAmountUnits = paymentsToSettle.stream()
                .mapToLong(p -> p.amountUnits() != null ? p.amountUnits() : 0L)
                .sum();
        long totalRefundUnits = paymentsToSettle.stream()
                .mapToLong(p -> p.refundedAmountUnits() != null ? p.refundedAmountUnits() : 0L)
                .sum();

        long settleableAmountUnits = Math.max(0L, totalAmountUnits - totalRefundUnits);
        long fee = Math.round(settleableAmountUnits * FEE);
        long gst = Math.round(fee * GST);
        long netUnits = Math.max(0L, settleableAmountUnits - fee - gst);

        Money totalAmount = Money.of(totalAmountUnits, currency);
        Money refundAmount = Money.of(totalRefundUnits, currency);
        Money feeAmount = new Money(fee, currency);
        Money gstAmount = new Money(gst, currency);
        Money netAmount = new Money(netUnits, currency);

        Settlement settlement = Settlement.builder()
                .merchantId(merchantId)
                .grossAmount(totalAmount)
                .refundAmount(refundAmount)
                .feeAmount(feeAmount)
                .gstAmount(gstAmount)
                .netAmount(netAmount)
                .status(SettlementStatus.INITIATED)
                .build();

        settlementRepository.save(settlement);

        try {
            List<SettlementPayment> settlementPayments = paymentsToSettle.stream()
                    .map(payment -> SettlementPayment.builder()
                            .id(new SettlementPaymentId(settlement.getId(), payment.paymentId()))
                            .settlement(settlement)
                            .build())
                    .toList();

            settlementPaymentRepository.saveAllAndFlush(settlementPayments);



            SettlementBankDetails settlementBankDetails = settlementIntegrationGateway.getSettlementBankDetails(merchantId);

            BankTransferResult bankTransferResult = bankTransferProcessor.initiate(
                    settlement.getId(),
                    merchantId,
                    netAmount,
                    settlementBankDetails.bankAccountNumber(),
                    settlementBankDetails.bankIfsc(),
                    settlementBankDetails.bankAccountHolderName()
            );

            settlement.setBankReference(bankTransferResult.bankRegistrationRef());
            settlement.setStatus(SettlementStatus.TRANSFER_PENDING);
            settlementRepository.save(settlement);
        } catch (DataIntegrityViolationException e) {
            log.warn("Concurrent settlement detected for merchant {}, rolling back duplicate claim", merchantId, e);
            throw e;
        } catch (Exception e) {
            log.error("Error while processing settlement for merchant {}: {} on date: {}", merchantId, e.getMessage(), settlementDate, e);
            settlement.setStatus(SettlementStatus.FAILED);
            String reason = e.getMessage();
            if (reason != null && reason.length() > 255) {
                reason = reason.substring(0, 255);
            }
            settlement.setFailureReason(reason);
            settlementRepository.save(settlement);
        }
    }

    @Transactional
    public void resolveTransfer(UUID settlementId,
                                String errorCode, String errorDescription) {

        Settlement settlement = settlementRepository.findById(settlementId).orElseThrow(
                () -> new ResourceNotFoundException("Settlement", settlementId));

        if (settlement.getStatus() != SettlementStatus.TRANSFER_PENDING) {
            log.info("Settlement resolved, skipping for id: {}", settlement.getId());
            return;
        }

        if (errorCode == null) {
            // success
            settlement.setStatus(SettlementStatus.PROCESSED);
            settlement.setProcessedAt(LocalDateTime.now());
            settlementRepository.save(settlement);

            List<UUID> paymentIds = settlementPaymentRepository.findBySettlement(settlement).stream()
                    .map(SettlementPayment::getId)
                    .map(SettlementPaymentId::getPaymentId).toList();
            settlementIntegrationGateway.markSettled(paymentIds);

            log.info("Settlement processed successfully, settlementId: {}", settlement.getId());
            outboxEventPublisher.publish(EventAggregateType.SETTLEMENT, settlementId,
                    "SETTLEMENT_PROCESSED", Map.of(
                            "settlementId", settlement.getId().toString(),
                            "merchantId", settlement.getMerchantId().toString(),
                            "status", settlement.getStatus().name(),
                            "settlementAmount", settlement.getNetAmount().getAmountUnits(),
                            "settlementCurrency", settlement.getNetAmount().getCurrency()
                    ));
        } else {
            // failed
            settlement.setStatus(SettlementStatus.FAILED);
            settlement.setFailureReason(errorCode + " : " + errorDescription);
            settlementRepository.save(settlement);
            log.warn("Settlement failed, settlementId: {}", settlement.getId());
            outboxEventPublisher.publish(EventAggregateType.SETTLEMENT, settlementId,
                    "SETTLEMENT_FAILED", Map.of(
                            "settlementId", settlement.getId().toString(),
                            "merchantId", settlement.getMerchantId().toString(),
                            "status", settlement.getStatus().name(),
                            "settlementAmount", settlement.getNetAmount().getAmountUnits(),
                            "settlementCurrency", settlement.getNetAmount().getCurrency()
                    ));
        }

    }
}
