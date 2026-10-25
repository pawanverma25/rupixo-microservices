package dev.pawan.rupixo.merchant_service.mapper;

import dev.pawan.rupixo.merchant_service.dto.request.MerchantSignupRequest;
import dev.pawan.rupixo.merchant_service.dto.response.MerchantResponse;
import dev.pawan.rupixo.merchant_service.entity.Merchant;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingConstants;

@Mapper(componentModel = MappingConstants.ComponentModel.SPRING)
public interface MerchantMapper {

    @Mapping(source = "status", target = "merchantStatus")
    MerchantResponse toResponse(Merchant merchant);

    Merchant toEntityFromSignUpRequest(MerchantSignupRequest merchantSignupRequest);
}
