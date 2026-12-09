package dev.pawan.rupixo.payment_service.saga;

import dev.pawan.rupixo.common_lib.enums.EventAggregateType;
import dev.pawan.rupixo.common_lib.enums.OrderStatus;
import dev.pawan.rupixo.common_lib.enums.PaymentEvent;
import dev.pawan.rupixo.common_lib.enums.PaymentStatus;
import dev.pawan.rupixo.common_lib.exception.BusinessRuleViolationException;
import dev.pawan.rupixo.common_lib.exception.ResourceNotFoundException;
import dev.pawan.rupixo.payment_service.dto.request.PaymentInitRequest;
import dev.pawan.rupixo.payment_service.dto.response.PaymentResponse;
import dev.pawan.rupixo.payment_service.entity.OrderRecord;
import dev.pawan.rupixo.payment_service.entity.Payment;
import dev.pawan.rupixo.payment_service.gateway.dto.PaymentRequest;
import dev.pawan.rupixo.payment_service.gateway.dto.PaymentResult;
import dev.pawan.rupixo.payment_service.mapper.PaymentMapper;
import dev.pawan.rupixo.payment_service.outbox.OutboxEventPublisher;
import dev.pawan.rupixo.payment_service.repository.OrderRepository;
import dev.pawan.rupixo.payment_service.repository.PaymentRepository;
import dev.pawan.rupixo.payment_service.statemachine.PaymentTransitionLogService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Component
@Slf4j
@RequiredArgsConstructor
public class PaymentAuthorizationRecoder {

    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;
    private final PaymentTransitionLogService paymentTransitionLogService;
    private final OutboxEventPublisher outboxEventPublisher;
    private final PaymentMapper paymentMapper;

    @Transactional
    public Payment recordPayment(UUID merchantId, PaymentInitRequest paymentInitRequest, String idempotencyKey) {
        OrderRecord order = orderRepository.findByIdAndMerchantIdForUpdate(paymentInitRequest.orderId(), merchantId)
                .orElseThrow(() -> new ResourceNotFoundException("Order", paymentInitRequest.orderId()));

        if (order.getOrderStatus() == OrderStatus.PAID || order.getOrderStatus() == OrderStatus.CANCELLED) {
            throw new BusinessRuleViolationException("ORDER_NOT_PAYABLE", "Order cannot accept payment in status: " + order.getOrderStatus());
        }

        //attempts set
        order.setOrderStatus(OrderStatus.ATTEMPTED);
        order.setAttempts(order.getAttempts() + 1);
        order = orderRepository.save(order);

        Payment payment = Payment.builder()
                .order(order)
                .amount(order.getAmount())
                .status(PaymentStatus.CREATED)
                .merchantId(merchantId)
                .idempotencyKey(idempotencyKey)
                .method(paymentInitRequest.paymentMethod())
                .methodDetails(paymentInitRequest.methodDetails())
                .build();
        payment = paymentRepository.save(payment);
        paymentTransitionLogService.apply(payment, PaymentEvent.AUTHORIZE_ATTEMPT);
        return  payment;
    }

    @Transactional
    public PaymentResponse applyGatewayResponse(UUID paymentId, PaymentResult result) {
        Payment payment = paymentRepository.findById(paymentId).orElseThrow(() -> new ResourceNotFoundException("Payment", paymentId));

        switch (result) {
            case PaymentResult.Failed failed -> {
                paymentTransitionLogService.apply(payment, PaymentEvent.AUTHORIZE_FAIL);
                payment.setErrorCode(failed.errorCode());
                payment.setErrorDescription(failed.errorDescription());
                payment.setFailedAt(LocalDateTime.now());
            }
            case PaymentResult.Pending pending -> {
                payment.setProcessorReference(pending.paymentRegistrationRef());
            }
            case PaymentResult.Success success -> {
                paymentTransitionLogService.apply(payment, PaymentEvent.AUTHORIZE_SUCCESS);
                payment.setBankReference(success.bankReference());
            }
        }

        payment = paymentRepository.save(payment);

        publishStatusEvent(payment, "PAYMENT_INITIATED");

        return paymentMapper.toResponse(payment);
    }

    @Transactional
    public PaymentResponse compensateForPaymentFailure(UUID paymentId, String errorCode, String errorDescription) {
        Payment payment = paymentRepository.findById(paymentId).orElseThrow(() -> new ResourceNotFoundException("Payment", paymentId));
        paymentTransitionLogService.apply(payment, PaymentEvent.AUTHORIZE_FAIL);
        payment.setErrorCode(errorCode);
        payment.setErrorDescription(errorDescription);
        payment.setFailedAt(LocalDateTime.now());
        paymentRepository.save(payment);
        return paymentMapper.toResponse(payment);
    }

    public void publishStatusEvent(Payment payment, String eventType) {
        outboxEventPublisher.publish(EventAggregateType.PAYMENT, payment.getId(), eventType,
                Map.of(
                        "orderId", payment.getOrder().getId().toString(),
                        "paymentId", payment.getId().toString(),
                        "merchantId", payment.getMerchantId().toString(),
                        "paymentStatus", payment.getStatus().name(),
                        "amountUnits", payment.getAmount().getAmountUnits(),
                        "amountCurrency", payment.getAmount().getCurrency(),
                        "paymentMethod", payment.getMethod().name()
                ));
    }

    @Transactional(readOnly = true)
    public Optional<Payment> findExistingPaymentWithItempotencyKey(UUID merchantId, String idempotencyKey) {
        return paymentRepository.findByMerchantIdAndIdempotencyKey(merchantId, idempotencyKey);
    }
}
