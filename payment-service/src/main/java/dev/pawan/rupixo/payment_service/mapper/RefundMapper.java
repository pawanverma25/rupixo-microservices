package dev.pawan.rupixo.payment_service.mapper;


import dev.pawan.rupixo.payment_service.dto.response.RefundResponse;
import dev.pawan.rupixo.payment_service.entity.Refund;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingConstants;

import java.util.List;

@Mapper(componentModel = MappingConstants.ComponentModel.SPRING)
public interface RefundMapper {

    @Mapping(source = "payment.id", target = "paymentId")
    RefundResponse toResponse(Refund refund);

    List<RefundResponse> toResponseList(List<Refund> refunds);
}
