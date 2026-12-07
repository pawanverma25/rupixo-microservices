package dev.pawan.rupixo.merchant_service.dto.response;

import dev.pawan.rupixo.common_lib.enums.BusinessType;
import dev.pawan.rupixo.common_lib.enums.MerchantStatus;

import java.time.LocalDateTime;
import java.util.UUID;

public record MerchantProfileResponse(
        UUID id,
        String name,
        String email,
        String contactNumber,
        String businessName,
        BusinessType businessType,
        String websiteUrl,
        MerchantStatus merchantStatus,
        String gstId,
        String panId,
        String settlementBankAccount,
        String settlementBankIfsc,
        String settlementBankAccountHolderName,
        LocalDateTime createdAt
) {
}
