package dev.pawan.rupixo.payment_service.service.impl;

import dev.pawan.rupixo.common_lib.dto.FindOrCreateCustomerRequest;
import dev.pawan.rupixo.common_lib.enums.EventAggregateType;
import dev.pawan.rupixo.common_lib.enums.OrderStatus;
import dev.pawan.rupixo.common_lib.exception.BusinessRuleViolationException;
import dev.pawan.rupixo.common_lib.exception.DuplicateResourceException;
import dev.pawan.rupixo.common_lib.exception.ResourceNotFoundException;
import dev.pawan.rupixo.payment_service.client.CustomerServiceClient;
import dev.pawan.rupixo.payment_service.dto.request.CreateOrderRequest;
import dev.pawan.rupixo.payment_service.dto.response.CheckoutSessionResponse;
import dev.pawan.rupixo.payment_service.dto.response.OrderResponse;
import dev.pawan.rupixo.payment_service.dto.response.PaymentResponse;
import dev.pawan.rupixo.payment_service.entity.OrderRecord;
import dev.pawan.rupixo.payment_service.entity.Payment;
import dev.pawan.rupixo.payment_service.mapper.OrderMapper;
import dev.pawan.rupixo.payment_service.mapper.PaymentMapper;
import dev.pawan.rupixo.payment_service.outbox.OutboxEventPublisher;
import dev.pawan.rupixo.payment_service.repository.OrderRepository;
import dev.pawan.rupixo.payment_service.repository.PaymentRepository;
import dev.pawan.rupixo.payment_service.service.CheckoutTokenService;
import dev.pawan.rupixo.payment_service.service.OrderService;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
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
    private final OrderPersistenceService orderPersistenceService;
    private final CheckoutTokenService checkoutTokenService;

    @Value("${payment_service.order.defaulr-order-expiry-minutes: 30}")
    private Integer defaultOrderExpiryMinutes;

    @Override
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @CircuitBreaker(name = "merchant-service")
    @Retry(name = "merchant-service")
    public OrderResponse create(UUID merchantId, CreateOrderRequest request) {
        if (request.receipt() != null && orderRepository.existsByMerchantIdAndReceipt(merchantId, request.receipt())) {
            throw new DuplicateResourceException("ORDER_RECEIPT_DUPLICATE", "Order with receipt already exists: " + request.receipt());
        }

        UUID customerId = null;
        if (request.customerDetails() != null) {
            customerId = customerServiceClient.findOrCreate(
                    new FindOrCreateCustomerRequest(merchantId,
                            request.customerDetails().name(),
                            request.customerDetails().email(),
                            request.customerDetails().phone())
            );
        }

        return orderPersistenceService.persist(merchantId, request, customerId, defaultOrderExpiryMinutes);
    }

    @Override
    public List<OrderResponse> listOrders(UUID merchantId, OrderStatus status) {
        List<OrderRecord> orders = status != null
                ? orderRepository.findByMerchantIdAndOrderStatusOrderByCreatedAtDesc(merchantId, status)
                : orderRepository.findByMerchantIdOrderByCreatedAtDesc(merchantId);
        return orders.stream().map(orderMapper::toResponse).toList();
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

    @Override
    public CheckoutSessionResponse createCheckoutSession(UUID merchantId, UUID orderId) {
        OrderRecord order = orderRepository.findByIdAndMerchantId(orderId, merchantId)
                .orElseThrow(() -> new ResourceNotFoundException("Order", orderId));

        if (order.getOrderStatus() == OrderStatus.CANCELLED || order.getOrderStatus() == OrderStatus.PAID) {
            throw new BusinessRuleViolationException(
                    "ORDER_NOT_PAYABLE",
                    "Cannot create checkout session for order in status: " + order.getOrderStatus().name()
            );
        }
        if (order.getExpiresAt() != null && order.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new BusinessRuleViolationException(
                    "ORDER_EXPIRED",
                    "Cannot create checkout session for expired order."
            );
        }

        CheckoutTokenService.IssuedCheckoutToken issued = checkoutTokenService.createToken(order);
        String checkoutPath = "/checkout/" + order.getId() + "?token=" + issued.token();
        return new CheckoutSessionResponse(order.getId(), issued.token(), issued.expiresAt(), checkoutPath);
    }
}
