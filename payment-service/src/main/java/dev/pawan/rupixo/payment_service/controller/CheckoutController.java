package dev.pawan.rupixo.payment_service.controller;

import dev.pawan.rupixo.common_lib.dto.VaultTokenizeRequest;
import dev.pawan.rupixo.common_lib.dto.VaultTokenizeResponse;
import dev.pawan.rupixo.common_lib.enums.OrderStatus;
import dev.pawan.rupixo.common_lib.exception.BusinessRuleViolationException;
import dev.pawan.rupixo.common_lib.exception.ResourceNotFoundException;
import dev.pawan.rupixo.payment_service.client.VaultServiceClient;
import dev.pawan.rupixo.payment_service.dto.request.CheckoutPayRequest;
import dev.pawan.rupixo.payment_service.dto.request.CheckoutTokenizeRequest;
import dev.pawan.rupixo.payment_service.dto.request.PaymentInitRequest;
import dev.pawan.rupixo.payment_service.dto.response.CheckoutOrderResponse;
import dev.pawan.rupixo.payment_service.dto.response.PaymentResponse;
import dev.pawan.rupixo.payment_service.entity.OrderRecord;
import dev.pawan.rupixo.payment_service.mapper.PaymentMapper;
import dev.pawan.rupixo.payment_service.repository.OrderRepository;
import dev.pawan.rupixo.payment_service.repository.PaymentRepository;
import dev.pawan.rupixo.payment_service.service.CheckoutTokenService;
import dev.pawan.rupixo.payment_service.service.PaymentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/v1/checkout")
@RequiredArgsConstructor
public class CheckoutController {

    private final CheckoutTokenService checkoutTokenService;
    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;
    private final PaymentMapper paymentMapper;
    private final PaymentService paymentService;
    private final VaultServiceClient vaultServiceClient;

    @GetMapping("/{orderId}")
    public ResponseEntity<CheckoutOrderResponse> getOrder(
            @PathVariable UUID orderId,
            @RequestParam("token") String token) {
        CheckoutTokenService.VerifiedCheckoutToken verified = checkoutTokenService.verifyToken(orderId, token);
        OrderRecord order = orderRepository.findByIdAndMerchantId(orderId, verified.merchantId())
                .orElseThrow(() -> new ResourceNotFoundException("Order", orderId));

        List<PaymentResponse> payments = paymentMapper.toResponseList(paymentRepository.findByOrder(order));

        return ResponseEntity.ok(new CheckoutOrderResponse(
                order.getId(),
                order.getMerchantId(),
                order.getAmount(),
                order.getReceipt(),
                order.getOrderStatus(),
                order.getNotes(),
                order.getExpiresAt(),
                order.getCreatedAt(),
                payments
        ));
    }

    @PostMapping("/{orderId}/tokenize")
    public ResponseEntity<VaultTokenizeResponse> tokenizeCard(
            @PathVariable UUID orderId,
            @RequestParam("token") String token,
            @Valid @RequestBody CheckoutTokenizeRequest request) {
        CheckoutTokenService.VerifiedCheckoutToken verified = checkoutTokenService.verifyToken(orderId, token);
        OrderRecord order = orderRepository.findByIdAndMerchantId(orderId, verified.merchantId())
                .orElseThrow(() -> new ResourceNotFoundException("Order", orderId));

        ensurePayable(order);

        VaultTokenizeResponse response = vaultServiceClient.tokenize(new VaultTokenizeRequest(
                order.getMerchantId(),
                request.pan(),
                request.cvv(),
                request.expiryMonth(),
                request.expiryYear(),
                order.getCustomerId(),
                request.cardHolderName()
        ));
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/{orderId}/pay")
    public ResponseEntity<PaymentResponse> pay(
            @PathVariable UUID orderId,
            @RequestParam("token") String token,
            @RequestHeader(value = "X-Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody CheckoutPayRequest request) {
        CheckoutTokenService.VerifiedCheckoutToken verified = checkoutTokenService.verifyToken(orderId, token);
        OrderRecord order = orderRepository.findByIdAndMerchantId(orderId, verified.merchantId())
                .orElseThrow(() -> new ResourceNotFoundException("Order", orderId));

        ensurePayable(order);

        String effectiveIdemKey = (idempotencyKey != null && !idempotencyKey.isBlank())
                ? idempotencyKey
                : "chk_" + orderId + "_" + UUID.randomUUID();

        Map<String, Object> methodDetails = request.methodDetails() != null ? request.methodDetails() : Map.of();
        PaymentResponse payment = paymentService.initiate(
                order.getMerchantId(),
                new PaymentInitRequest(order.getId(), request.paymentMethod(), methodDetails),
                effectiveIdemKey
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(payment);
    }

    private void ensurePayable(OrderRecord order) {
        if (order.getOrderStatus() == OrderStatus.PAID || order.getOrderStatus() == OrderStatus.CANCELLED) {
            throw new BusinessRuleViolationException(
                    "ORDER_NOT_PAYABLE",
                    "Order cannot be paid in status: " + order.getOrderStatus().name()
            );
        }
        if (order.getExpiresAt() != null && order.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new BusinessRuleViolationException(
                    "ORDER_EXPIRED",
                    "Order has expired."
            );
        }
    }
}
