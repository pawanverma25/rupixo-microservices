package dev.pawan.rupixo.payment_service.controller;


import dev.pawan.rupixo.common_lib.context.MerchantContext;
import dev.pawan.rupixo.common_lib.enums.OrderStatus;
import dev.pawan.rupixo.payment_service.dto.request.CreateOrderRequest;
import dev.pawan.rupixo.payment_service.dto.response.CheckoutSessionResponse;
import dev.pawan.rupixo.payment_service.dto.response.OrderResponse;
import dev.pawan.rupixo.payment_service.dto.response.PaymentResponse;
import dev.pawan.rupixo.payment_service.service.OrderService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/v1/orders")
@RequiredArgsConstructor
@Slf4j
public class OrderController {

    private final MerchantContext merchantContext;
    private final OrderService orderService;

    @PostMapping
    public ResponseEntity<OrderResponse> create(@Valid @RequestBody CreateOrderRequest orderRequest){
        return ResponseEntity.ok(orderService.create(merchantContext.getMerchantId(), orderRequest));
    }

    @GetMapping
    public ResponseEntity<List<OrderResponse>> list(@RequestParam(required = false) OrderStatus status) {
        return ResponseEntity.ok(orderService.listOrders(merchantContext.getMerchantId(), status));
    }

    @GetMapping("/{orderId}")
    public ResponseEntity<OrderResponse> getById(@PathVariable UUID orderId) {
        return ResponseEntity.ok(orderService.getOrderById(merchantContext.getMerchantId(), orderId));
    }

    @PostMapping("/{orderId}/cancel")
    public ResponseEntity<OrderResponse> cancel(@PathVariable UUID orderId) {
        return ResponseEntity.ok(orderService.cancel(merchantContext.getMerchantId(), orderId));
    }

    @GetMapping("/{orderId}/payments")
    public ResponseEntity<List<PaymentResponse>> listPayments(@PathVariable UUID orderId) {
        return ResponseEntity.ok(orderService.listPayment(merchantContext.getMerchantId(), orderId));
    }

    @PostMapping("/{orderId}/checkout-session")
    public ResponseEntity<CheckoutSessionResponse> createCheckoutSession(@PathVariable UUID orderId) {
        return ResponseEntity.ok(orderService.createCheckoutSession(merchantContext.getMerchantId(), orderId));
    }

}
