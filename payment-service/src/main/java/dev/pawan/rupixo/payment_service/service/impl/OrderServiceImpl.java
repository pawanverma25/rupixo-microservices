package dev.pawan.rupixo.payment_service.service.impl;

import dev.pawan.rupixo.common_lib.dto.FIndOrCreateCustomerRequest;
import dev.pawan.rupixo.common_lib.enums.EventAggregateType;
import dev.pawan.rupixo.common_lib.enums.OrderStatus;
import dev.pawan.rupixo.common_lib.exception.BusinessRuleViolationException;
import dev.pawan.rupixo.common_lib.exception.DuplicateResourceException;
import dev.pawan.rupixo.common_lib.exception.ResourceNotFoundException;
import dev.pawan.rupixo.payment_service.client.CustomerServiceClient;
import dev.pawan.rupixo.payment_service.dto.request.CreateOrderRequest;
import dev.pawan.rupixo.payment_service.dto.response.OrderResponse;
import dev.pawan.rupixo.payment_service.dto.response.PaymentResponse;
import dev.pawan.rupixo.payment_service.entity.OrderRecord;
import dev.pawan.rupixo.payment_service.entity.Payment;
import dev.pawan.rupixo.payment_service.mapper.OrderMapper;
import dev.pawan.rupixo.payment_service.mapper.PaymentMapper;
import dev.pawan.rupixo.payment_service.outbox.OutboxEventPublisher;
import dev.pawan.rupixo.payment_service.repository.OrderRepository;
import dev.pawan.rupixo.payment_service.repository.PaymentRepository;
import dev.pawan.rupixo.payment_service.service.OrderService;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class OrderServiceImpl implements OrderService {

    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;
    private final PaymentMapper paymentMapper;
    private final OrderMapper orderMapper;

    private final CustomerServiceClient customerServiceClient;
    private final OutboxEventPublisher outboxEventPublisher;

    @Value("${payment_service.order.defaulr-order-expiry-minutes: 30}")
    private Integer defaultOrderExpiryMinutes;

    @Override
    @Transactional
    @CircuitBreaker(name = "merchant-service")
    @Retry(name = "merchant-service")
    public OrderResponse create(UUID merchantId, CreateOrderRequest orderRequest) {
        if (orderRequest.receipt() != null && orderRepository.existsByMerchantIdAndReceipt(merchantId, orderRequest.receipt())) {
            throw new DuplicateResourceException("ORDER_RECEIPT_DUPLICATE", "Order with receipt already exists: " + orderRequest.receipt());
        }

        UUID customerId = null;
        if (orderRequest.customerDetails() != null) {
            customerId = customerServiceClient.findOrCreate(new FIndOrCreateCustomerRequest(
                    merchantId,
                    orderRequest.customerDetails().name(),
                    orderRequest.customerDetails().email(),
                    orderRequest.customerDetails().phone())
            );
        }

        OrderRecord order = OrderRecord.builder()
                .receipt(orderRequest.receipt())
                .amount(orderRequest.amount())
                .notes(orderRequest.notes())
                .merchantId(merchantId)
                .customerId(customerId)
                .orderStatus(OrderStatus.CREATED)
                .expiresAt(orderRequest.expiresAt() != null ? orderRequest.expiresAt() :
                        LocalDateTime.now().plusMinutes(defaultOrderExpiryMinutes))
                .build();

        order = orderRepository.save(order);

        //publish webhook order event here
        outboxEventPublisher.publish(EventAggregateType.ORDER, order.getId(), "ORDER_CREATED",
                Map.of("orderId", order.getId().toString(),
                        "merchantId", merchantId.toString(),
                        "orderStatus", order.getOrderStatus().name(),
                        "amountUnits", order.getAmount().getAmountUnits(),
                        "amountCurrency", order.getAmount().getCurrency()
                ));

        return orderMapper.toResponse(order);
    }

    @Override
    public OrderResponse getOrderById(UUID merchantId, UUID orderId) {
        OrderRecord order = orderRepository.findByIdAndMerchantId(orderId, merchantId)
                .orElseThrow(() -> new ResourceNotFoundException("Order", orderId));
        return orderMapper.toResponse(order);
    }

    @Override
    @Transactional
    public OrderResponse cancel(UUID merchantId, UUID orderId) {
        OrderRecord order = orderRepository.findByIdAndMerchantId(orderId, merchantId)
                .orElseThrow(() -> new ResourceNotFoundException("Order", orderId));

        // already paid or already canceled orders cannot be marked canceled.
        if (order.getOrderStatus() == OrderStatus.CANCELLED || order.getOrderStatus() == OrderStatus.PAID)
            throw new BusinessRuleViolationException("ORDER_CANNOT_CANCEL", "cannot cancel the order in status: " + order.getOrderStatus().name());

        order.setOrderStatus(OrderStatus.CANCELLED);
        order = orderRepository.save(order);

        //outbox event for order canceled
        outboxEventPublisher.publish(EventAggregateType.ORDER, order.getId(), "ORDER_CANCELLED",
                Map.of("orderId", order.getId().toString(),
                        "merchantId", merchantId.toString(),
                        "orderStatus", order.getOrderStatus().name(),
                        "amountUnits", order.getAmount().getAmountUnits(),
                        "amountCurrency", order.getAmount().getCurrency()
                ));

        return orderMapper.toResponse(order);
    }

    @Override
    public List<PaymentResponse> listPayment(UUID merchantId, UUID orderId) {
        OrderRecord order = orderRepository.findByIdAndMerchantId(orderId, merchantId)
                .orElseThrow(() -> new ResourceNotFoundException("Order", orderId));

        List<Payment> paymentsList = paymentRepository.findByOrder(order);

        return paymentMapper.toResponseList(paymentsList);
    }
}
