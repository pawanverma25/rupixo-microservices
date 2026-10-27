package dev.pawan.rupixo.payment_service.mapper;


import dev.pawan.rupixo.common_lib.dto.PaymentSettlementView;
import dev.pawan.rupixo.payment_service.dto.response.PaymentResponse;
import dev.pawan.rupixo.payment_service.entity.Payment;
import dev.pawan.rupixo.payment_service.gateway.dto.PaymentRequest;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingConstants;

import java.util.List;

@Mapper(componentModel = MappingConstants.ComponentModel.SPRING)
public interface PaymentMapper {

    @Mapping(source = "order.id", target = "orderId")
    PaymentResponse toResponse(Payment payment);

    List<PaymentResponse> toResponseList(List<Payment> paymentList);

    @Mapping(source = "order.id", target = "orderId")
    @Mapping(source = "id", target = "paymentId")
    PaymentRequest toPaymentRequest(Payment payment);
}
