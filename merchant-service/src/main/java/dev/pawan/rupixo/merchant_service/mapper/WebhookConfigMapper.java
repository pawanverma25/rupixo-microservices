package dev.pawan.rupixo.merchant_service.mapper;

import dev.pawan.rupixo.merchant_service.dto.response.WebhookConfigResponse;
import dev.pawan.rupixo.merchant_service.entity.MerchantWebhookConfig;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingConstants;

@Mapper(componentModel = MappingConstants.ComponentModel.SPRING)
public interface WebhookConfigMapper {

    @Mapping(source = "rawSecret", target = "webhookSecret")
    WebhookConfigResponse toResponse(MerchantWebhookConfig config, String rawSecret);

}