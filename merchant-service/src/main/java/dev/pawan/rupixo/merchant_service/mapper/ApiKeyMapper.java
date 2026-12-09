package dev.pawan.rupixo.merchant_service.mapper;

import dev.pawan.rupixo.merchant_service.dto.response.ApiKeyResponse;
import dev.pawan.rupixo.merchant_service.entity.ApiKey;
import org.mapstruct.Mapper;
import org.mapstruct.MappingConstants;

import java.util.List;

@Mapper(componentModel = MappingConstants.ComponentModel.SPRING)
public interface ApiKeyMapper {

    ApiKeyResponse toResponse(ApiKey apiKey);

    List<ApiKeyResponse> toResponseList(List<ApiKey> apiKeys);
}
