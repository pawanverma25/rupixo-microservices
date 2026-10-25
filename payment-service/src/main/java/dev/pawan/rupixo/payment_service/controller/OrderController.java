package dev.pawan.rupixo.payment_service.controller;


import dev.pawan.rupixo.common_lib.context.MerchantContext;
import dev.pawan.rupixo.payment_service.dto.request.CreateOrderRequest;
import dev.pawan.rupixo.payment_service.dto.response.OrderResponse;
import dev.pawan.rupixo.payment_service.service.OrderService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/v1/orders")
@RequiredArgsConstructor
@Slf4j
public class OrderController {

    private final MerchantContext merchantContext;
    private final OrderService orderService;

    @PostMapping
    public ResponseEntity<OrderResponse> create(@RequestBody CreateOrderRequest orderRequest){
        return ResponseEntity.ok(orderService.create(merchantContext.getMerchantId(), orderRequest));
    }


}
