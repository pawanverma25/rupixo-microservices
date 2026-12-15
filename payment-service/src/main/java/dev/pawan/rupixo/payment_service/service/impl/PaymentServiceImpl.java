package dev.pawan.rupixo.payment_service.service.impl;

import dev.pawan.rupixo.common_lib.dto.OutboxEventView;
import dev.pawan.rupixo.common_lib.enums.EventAggregateType;
import dev.pawan.rupixo.common_lib.enums.OrderStatus;
import dev.pawan.rupixo.common_lib.enums.OutboxStatus;
import dev.pawan.rupixo.common_lib.enums.PaymentEvent;
import dev.pawan.rupixo.common_lib.enums.PaymentStatus;
import dev.pawan.rupixo.common_lib.exception.ResourceNotFoundException;
import dev.pawan.rupixo.payment_service.dto.request.PaymentInitRequest;
import dev.pawan.rupixo.payment_service.dto.response.PaymentDetailResponse;
import dev.pawan.rupixo.payment_service.dto.response.PaymentResponse;
import dev.pawan.rupixo.payment_service.dto.response.PaymentTransitionResponse;
import dev.pawan.rupixo.payment_service.entity.OrderRecord;
import dev.pawan.rupixo.payment_service.entity.Payment;
import dev.pawan.rupixo.payment_service.gateway.PaymentGatewayAdapterRouter;
import dev.pawan.rupixo.payment_service.gateway.dto.PaymentRequest;
import dev.pawan.rupixo.payment_service.gateway.dto.PaymentResult;
import dev.pawan.rupixo.payment_service.mapper.PaymentMapper;
import dev.pawan.rupixo.payment_service.outbox.OutboxEventPublisher;
import dev.pawan.rupixo.payment_service.repository.OrderRepository;
import dev.pawan.rupixo.payment_service.repository.OutboxEventRepository;
import dev.pawan.rupixo.payment_service.repository.PaymentRepository;
import dev.pawan.rupixo.payment_service.repository.PaymentTransitionLogRepository;
import dev.pawan.rupixo.payment_service.saga.PaymentAuthorizationRecoder;
import dev.pawan.rupixo.payment_service.service.PaymentService;
import dev.pawan.rupixo.payment_service.statemachine.PaymentTransitionLogService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
@Slf4j
@RequiredArgsConstructor
public class PaymentServiceImpl implements PaymentService {

    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;
    private final PaymentGatewayAdapterRouter paymentAdapterRouter;
    private final PaymentMapper paymentMapper;
    private final PaymentTransitionLogService paymentTransitionLogService;
    private final PaymentAuthorizationRecoder paymentAuthorizationRecoder;
    private final PaymentTransitionLogRepository paymentTransitionLogRepository;
    private final OutboxEventRepository outboxEventRepository;

    private final OutboxEventPublisher outboxEventPublisher;

    @Override
    public PaymentResponse initiate(UUID merchantId, PaymentInitRequest paymentInitRequest, String idempotencyKey) {

        //saga orchestration
        if(idempotencyKey != null) {
            // Check if a payment with the same idempotency key already exists
            Optional<Payment> existingPayment = paymentAuthorizationRecoder.findExistingPaymentWithItempotencyKey(merchantId, idempotencyKey);
            if (existingPayment.isPresent()) {
                log.info("Payment with idempotency key {} already exists, returning existing payment", existingPayment.get().getId());
                return paymentMapper.toResponse(existingPayment.get());
            }
        }

        Payment payment = paymentAuthorizationRecoder.recordPayment(merchantId, paymentInitRequest, idempotencyKey);

        PaymentRequest paymentRequest = paymentMapper.toPaymentRequest(payment);


        PaymentResult result = null;
        try {
            result = paymentAdapterRouter.initiate(paymentRequest);
            return paymentAuthorizationRecoder.applyGatewayResponse(payment.getId(), result);
        } catch (Exception e) {
            return paymentAuthorizationRecoder.compensateForPaymentFailure(payment.getId(), "PAYMENT_GATEWAY_ROUTER_UNREACHABLE", e.getMessage());

        }
    }

    @Override
    @Transactional
    public PaymentResponse capture(UUID merchantId, UUID paymentId) {
//        Payment payment = paymentRepository.findByIdAndMerchantId(paymentId, merchantId)
//                .orElseThrow(() -> new ResourceNotFoundException("Payment", paymentId));

        Payment payment = paymentRepository.findByIdAndMerchantIdForUpdate(paymentId, merchantId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment", paymentId));

        paymentTransitionLogService.apply(payment, PaymentEvent.CAPTURE_REQUEST);

        PaymentResult paymentResult = paymentAdapterRouter.capture(payment.getMethod(), paymentId);

        switch (paymentResult) {
            case PaymentResult.Success success -> {
                paymentTransitionLogService.apply(payment, PaymentEvent.CAPTURE_SUCCESS);
                payment.setCapturedAt(LocalDateTime.now());
                OrderRecord order = payment.getOrder();
                order.setOrderStatus(OrderStatus.PAID);
                orderRepository.save(order);
                log.info("Payment captured, paymentId: {}", paymentId);
            }
            case PaymentResult.Failed failed -> {
                paymentTransitionLogService.apply(payment, PaymentEvent.CAPTURE_FAIL);
                payment.setErrorCode(failed.errorCode());
                payment.setErrorDescription(failed.errorDescription());
                payment.setFailedAt(LocalDateTime.now());
                log.info("Payment failed, paymentId: {}", paymentId);
            }
            case PaymentResult.Pending pending -> {
            }
        }

        payment = paymentRepository.save(payment);

        // send Kafka event for capture
        outboxEventPublisher.publish(EventAggregateType.PAYMENT, payment.getId(), "PAYMENT_STATUS_UPDATED",
                Map.of(
                        "orderId", payment.getOrder().getId().toString(),
                        "paymentId", payment.getId().toString(),
                        "merchantId", payment.getOrder().getMerchantId().toString(),
                        "paymentStatus", payment.getStatus().name(),
                        "amountUnits", payment.getAmount().getAmountUnits(),
                        "amountCurrency", payment.getAmount().getCurrency(),
                        "paymentMethod", payment.getMethod().name()
                ));

        return paymentMapper.toResponse(payment);
    }

    @Override
    @Transactional
    public void resolveAuthorization(UUID paymentId, boolean isSuccessful, String bankRef, String errorCode, String errorMessage) {
//        Payment payment = paymentRepository.findById(paymentId)
//                .orElseThrow(() -> new ResourceNotFoundException("Payment", paymentId));
        Payment payment = paymentRepository.findByIdForUpdate(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment", paymentId));

        // Implementation for resolving authorization

        if (payment.getStatus() != PaymentStatus.AUTHORIZING) {
            log.warn("Payment {} is not in AUTHORIZING state. Current state: {}", paymentId, payment.getStatus());
            return;
        }

        OrderRecord orderRecord = payment.getOrder();
        if (isSuccessful) {
            paymentTransitionLogService.apply(payment, PaymentEvent.AUTHORIZE_SUCCESS);
            payment.setBankReference(bankRef);
            payment.setAuthorizedAt(LocalDateTime.now());

            //Auto capture if the order is set to auto-capture
            paymentTransitionLogService.apply(payment, PaymentEvent.CAPTURE_REQUEST);
            PaymentResult captureResult = paymentAdapterRouter.capture(payment.getMethod(), paymentId);

            if (captureResult instanceof PaymentResult.Success) {
                paymentTransitionLogService.apply(payment, PaymentEvent.CAPTURE_SUCCESS);
                payment.setCapturedAt(LocalDateTime.now());
                orderRecord.setOrderStatus(OrderStatus.PAID);
            } else if (captureResult instanceof PaymentResult.Failed(String code, String errorDescription)) {
                paymentTransitionLogService.apply(payment, PaymentEvent.CAPTURE_FAIL);
                payment.setErrorCode(code);
                payment.setErrorDescription(errorDescription);
                payment.setFailedAt(LocalDateTime.now());
                log.info("Payment capture failed, paymentId: {}", paymentId);
            }
        } else {
            paymentTransitionLogService.apply(payment, PaymentEvent.AUTHORIZE_FAIL);
            payment.setErrorCode(errorCode);
            payment.setErrorDescription(errorMessage);
            payment.setFailedAt(LocalDateTime.now());
        }

        paymentRepository.save(payment);
        orderRepository.save(orderRecord);

        outboxEventPublisher.publish(EventAggregateType.PAYMENT, payment.getId(), "PAYMENT_STATUS_UPDATED",
                Map.of(
                        "orderId", payment.getOrder().getId().toString(),
                        "paymentId", payment.getId().toString(),
                        "merchantId", payment.getOrder().getMerchantId().toString(),
                        "paymentStatus", payment.getStatus().name(),
                        "amountUnits", payment.getAmount().getAmountUnits(),
                        "amountCurrency", payment.getAmount().getCurrency(),
                        "paymentMethod", payment.getMethod().name()
                ));
    }

    @Override
    @Transactional(readOnly = true)
    public List<PaymentResponse> listPayments(UUID merchantId, PaymentStatus status, UUID orderId) {
        List<Payment> payments;
        if (orderId != null) {
            payments = paymentRepository.findByMerchantIdAndOrder_IdOrderByCreatedAtDesc(merchantId, orderId);
        } else if (status != null) {
            payments = paymentRepository.findByMerchantIdAndStatusOrderByCreatedAtDesc(merchantId, status);
        } else {
            payments = paymentRepository.findByMerchantIdOrderByCreatedAtDesc(merchantId);
        }
        return paymentMapper.toResponseList(payments);
    }

    @Override
    @Transactional(readOnly = true)
    public PaymentDetailResponse getPaymentDetail(UUID merchantId, UUID paymentId) {
        Payment payment = paymentRepository.findByIdAndMerchantId(paymentId, merchantId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment", paymentId));

        List<PaymentTransitionResponse> transitions = mapTransitions(paymentId);

        return new PaymentDetailResponse(
                payment.getId(),
                payment.getOrder().getId(),
                payment.getMerchantId(),
                payment.getAmount(),
                payment.getStatus(),
                payment.getMethod(),
                payment.getMethodDetails(),
                payment.getBankReference(),
                payment.getProcessorReference(),
                payment.getErrorCode(),
                payment.getErrorDescription(),
                payment.getAuthorizedAt(),
                payment.getCapturedAt(),
                payment.getFailedAt(),
                payment.getRefundedAt(),
                payment.getSettledAt(),
                payment.getCreatedAt(),
                transitions
        );
    }

    @Override
    @Transactional(readOnly = true)
    public List<PaymentTransitionResponse> getTransitions(UUID merchantId, UUID paymentId) {
        paymentRepository.findByIdAndMerchantId(paymentId, merchantId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment", paymentId));
        return mapTransitions(paymentId);
    }

    private List<PaymentTransitionResponse> mapTransitions(UUID paymentId) {
        return paymentTransitionLogRepository.findByPayment_IdOrderByOccurredAtAsc(paymentId)
                .stream()
                .map(logEntry -> new PaymentTransitionResponse(
                        logEntry.getId(),
                        logEntry.getFromStatus(),
                        logEntry.getEvent(),
                        logEntry.getToStatus(),
                        logEntry.getActor(),
                        logEntry.getOccurredAt()
                ))
                .toList();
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
                        "payment-service",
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

    //TODO: add timeout feature. sweeper scheduler will mark the order as expired if no callback is received within a certain time frame
}
