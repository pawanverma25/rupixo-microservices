package dev.pawan.rupixo.payment_service.service.impl;


import dev.pawan.rupixo.common_lib.entity.Money;
import dev.pawan.rupixo.common_lib.enums.*;
import dev.pawan.rupixo.common_lib.exception.BusinessRuleViolationException;
import dev.pawan.rupixo.common_lib.exception.ResourceNotFoundException;
import dev.pawan.rupixo.common_lib.util.RandomizerUtil;
import dev.pawan.rupixo.payment_service.dto.request.CreateRefundRequest;
import dev.pawan.rupixo.payment_service.dto.response.RefundDetailResponse;
import dev.pawan.rupixo.payment_service.dto.response.RefundResponse;
import dev.pawan.rupixo.payment_service.dto.response.RefundTransitionResponse;
import dev.pawan.rupixo.payment_service.entity.Payment;
import dev.pawan.rupixo.payment_service.entity.Refund;
import dev.pawan.rupixo.payment_service.mapper.RefundMapper;
import dev.pawan.rupixo.payment_service.outbox.OutboxEventPublisher;
import dev.pawan.rupixo.payment_service.repository.PaymentRepository;
import dev.pawan.rupixo.payment_service.repository.RefundRepository;
import dev.pawan.rupixo.payment_service.repository.RefundTransitionLogRepository;
import dev.pawan.rupixo.payment_service.service.RefundService;
import dev.pawan.rupixo.payment_service.statemachine.PaymentTransitionLogService;
import dev.pawan.rupixo.payment_service.statemachine.RefundTransitionLogService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@Slf4j
@RequiredArgsConstructor
public class RefundServiceImpl implements RefundService {

    private final PaymentRepository paymentRepository;
    private final RefundRepository refundRepository;
    private final RefundTransitionLogRepository refundTransitionLogRepository;
    private final RefundTransitionLogService refundTransitionLogService;
    private final RefundMapper refundMapper;
    private final PaymentTransitionLogService paymentTransitionLogService;
    private final OutboxEventPublisher outboxEventPublisher;

    @Override
    @Transactional
    public RefundResponse createRefund(UUID merchantId, UUID paymentId, CreateRefundRequest request) {
        Payment payment = paymentRepository.findByIdAndMerchantIdForUpdate(paymentId, merchantId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment", paymentId));

        if (payment.getStatus() == PaymentStatus.REFUNDED) {
            throw new BusinessRuleViolationException("PAYMENT_ALREADY_REFUNDED",
                    "Payment " + paymentId + " has already been fully refunded.");
        }

        if (payment.getStatus() != PaymentStatus.CAPTURED &&
            payment.getStatus() != PaymentStatus.SETTLED &&
            payment.getStatus() != PaymentStatus.PARTIALLY_REFUNDED) {
            throw new BusinessRuleViolationException("PAYMENT_NOT_REFUNDABLE",
                    "Payment cannot be refunded in status: " + payment.getStatus());
        }

        long totalPaymentUnits = payment.getAmount().getAmountUnits();
        Long activeRefundsUnits = refundRepository.sumActiveRefundAmountUnitsByPaymentId(paymentId);
        long remainingUnits = totalPaymentUnits - (activeRefundsUnits != null ? activeRefundsUnits : 0L);

        if (remainingUnits <= 0) {
            throw new BusinessRuleViolationException("NO_REMAINING_REFUNDABLE_AMOUNT",
                    "No remaining refundable balance for payment: " + paymentId);
        }

        long requestedUnits = (request != null && request.amountUnits() != null)
                ? request.amountUnits()
                : remainingUnits;

        if (requestedUnits <= 0) {
            throw new BusinessRuleViolationException("INVALID_REFUND_AMOUNT",
                    "Refund amount must be greater than zero.");
        }

        if (requestedUnits > remainingUnits) {
            throw new BusinessRuleViolationException("REFUND_AMOUNT_EXCEEDED",
                    "Requested refund amount (" + requestedUnits + ") exceeds remaining refundable balance (" + remainingUnits + ").");
        }

        Refund refund = Refund.builder()
                .payment(payment)
                .merchantId(merchantId)
                .amount(new Money(requestedUnits, payment.getAmount().getCurrency()))
                .status(RefundStatus.PENDING)
                .reason(request != null ? request.reason() : null)
                .notes(request != null ? request.notes() : null)
                .build();

        refund = refundRepository.save(refund);
        refundTransitionLogService.recordCreated(refund);

        Map<String, Object> payload = Map.of(
                "refundId", refund.getId().toString(),
                "paymentId", payment.getId().toString(),
                "orderId", payment.getOrder().getId().toString(),
                "merchantId", merchantId.toString(),
                "refundStatus", refund.getStatus().name(),
                "amountUnits", refund.getAmount().getAmountUnits(),
                "amountCurrency", refund.getAmount().getCurrency(),
                "reason", refund.getReason()
        );

        outboxEventPublisher.publish(
                EventAggregateType.REFUND,
                refund.getId(),
                "REFUND_INITIATED",
                payload
        );

        log.info("Created refund {} for payment {} with amount {}",
                refund.getId(), paymentId, refund.getAmount().getAmountUnits());

        return refundMapper.toResponse(refund);
    }

    @Override
    @Transactional(readOnly = true)
    public RefundDetailResponse getRefundById(UUID merchantId, UUID refundId) {
        Refund refund = refundRepository.findByIdAndMerchantId(refundId, merchantId)
                .orElseThrow(() -> new ResourceNotFoundException("Refund", refundId));
        List<RefundTransitionResponse> transitions = refundTransitionLogRepository
                .findByRefund_IdOrderByOccurredAtAsc(refundId)
                .stream()
                .map(entry -> new RefundTransitionResponse(
                        entry.getId(),
                        entry.getFromStatus(),
                        entry.getEvent(),
                        entry.getToStatus(),
                        entry.getActor(),
                        entry.getOccurredAt()
                ))
                .toList();
        return new RefundDetailResponse(
                refund.getId(),
                refund.getPayment().getId(),
                refund.getMerchantId(),
                refund.getAmount(),
                refund.getStatus(),
                refund.getGatewayReference(),
                refund.getBankReference(),
                refund.getErrorCode(),
                refund.getErrorDescription(),
                refund.getReason(),
                refund.getNotes(),
                refund.getProcessedAt(),
                refund.getCreatedAt(),
                transitions
        );
    }

    @Override
    @Transactional(readOnly = true)
    public List<RefundResponse> listRefundsByPayment(UUID merchantId, UUID paymentId) {
        paymentRepository.findByIdAndMerchantId(paymentId, merchantId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment", paymentId));

        List<Refund> refunds = refundRepository.findByPayment_IdAndMerchantId(paymentId, merchantId);
        return refundMapper.toResponseList(refunds);
    }

    @Override
    @Transactional(readOnly = true)
    public List<RefundResponse> listRefunds(UUID merchantId) {
        List<Refund> refunds = refundRepository.findByMerchantIdOrderByCreatedAtDesc(merchantId);
        return refundMapper.toResponseList(refunds);
    }

    @Override
    @Transactional
    public void initiateRefundProcessing(UUID refundId) {
        Refund refund = refundRepository.findByIdForUpdate(refundId)
                .orElseThrow(() -> new ResourceNotFoundException("Refund", refundId));

        if (refund.getStatus() != RefundStatus.PENDING) {
            log.debug("Refund {} is not in PENDING state. Current state: {}", refundId, refund.getStatus());
            return;
        }

        refundTransitionLogService.apply(refund, RefundEvent.PROCESS_ATTEMPT);
        refund.setGatewayReference("RFND_GW_" + RandomizerUtil.randomBase64(16));

        refundRepository.save(refund);
        log.info("Refund {} moved to PROCESSING with gatewayReference {}",
                refundId, refund.getGatewayReference());
    }

    @Override
    @Transactional
    public void resolveRefund(UUID refundId, boolean isSuccessful, String bankRef, String errorCode, String errorDesc) {
        Refund refund = refundRepository.findByIdForUpdate(refundId)
                .orElseThrow(() -> new ResourceNotFoundException("Refund", refundId));

        if (refund.getStatus() != RefundStatus.PROCESSING) {
            log.warn("Refund {} is not in PROCESSING state. Current state: {}", refundId, refund.getStatus());
            return;
        }

        Payment payment = paymentRepository.findByIdForUpdate(refund.getPayment().getId())
                .orElseThrow(() -> new ResourceNotFoundException("Payment", refund.getPayment().getId()));

        if (isSuccessful) {
            refundTransitionLogService.apply(refund, RefundEvent.PROCESS_SUCCESS);
            refund.setBankReference(bankRef != null ? bankRef : "RFND_BNK_" + RandomizerUtil.randomBase64(16));
            refund.setProcessedAt(LocalDateTime.now());
            refundRepository.save(refund);

            Long totalProcessedUnits = refundRepository.sumProcessedRefundAmountUnitsByPaymentId(payment.getId());
            long totalPaymentUnits = payment.getAmount().getAmountUnits();

            if (totalProcessedUnits != null && totalProcessedUnits >= totalPaymentUnits) {
                paymentTransitionLogService.apply(payment, PaymentEvent.REFUND_COMPLETE);
                payment.setRefundedAt(LocalDateTime.now());
            } else {
                if (payment.getStatus() == PaymentStatus.CAPTURED || payment.getStatus() == PaymentStatus.SETTLED) {
                    paymentTransitionLogService.apply(payment, PaymentEvent.REFUND_INIT);
                }
            }
            paymentRepository.save(payment);
            log.info("Refund {} PROCESSED successfully for payment {}. Payment status is now {}",
                    refundId, payment.getId(), payment.getStatus());
        } else {
            refundTransitionLogService.apply(refund, RefundEvent.PROCESS_FAIL);
            refund.setErrorCode(errorCode != null ? errorCode : "REFUND_REJECTED");
            refund.setErrorDescription(errorDesc != null ? errorDesc : "Refund declined by banking network");
            refundRepository.save(refund);
            log.warn("Refund {} FAILED for payment {}. Error: {} - {}",
                    refundId, payment.getId(), refund.getErrorCode(), refund.getErrorDescription());
        }

        Map<String, Object> payload = new HashMap<>();
        payload.put("refundId", refund.getId().toString());
        payload.put("paymentId", payment.getId().toString());
        payload.put("orderId", payment.getOrder().getId().toString());
        payload.put("merchantId", refund.getMerchantId().toString());
        payload.put("refundStatus", refund.getStatus().name());
        payload.put("amountUnits", refund.getAmount().getAmountUnits());
        payload.put("amountCurrency", refund.getAmount().getCurrency());
        payload.put("paymentStatus", payment.getStatus().name());
        if (refund.getBankReference() != null) {
            payload.put("bankReference", refund.getBankReference());
        }
        if (refund.getErrorCode() != null) {
            payload.put("errorCode", refund.getErrorCode());
            payload.put("errorDescription", refund.getErrorDescription());
        }

        outboxEventPublisher.publish(
                EventAggregateType.REFUND,
                refund.getId(),
                "REFUND_STATUS_UPDATED",
                payload
        );
    }
}
