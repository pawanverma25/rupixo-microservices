package dev.pawan.rupixo.merchant_service.dto.request;

import dev.pawan.rupixo.common_lib.enums.BusinessType;
import jakarta.validation.constraints.Size;

public record UpdateMerchantProfileRequest(
        @Size(max = 200) String name,
        @Size(max = 20) String contactNumber,
        @Size(max = 100) String businessName,
        BusinessType businessType,
        @Size(max = 200) String websiteUrl,
        @Size(max = 20) String gstId,
        @Size(max = 20) String panId,
        @Size(max = 200) String settlementBankAccount,
        @Size(max = 20) String settlementBankIfsc,
        @Size(max = 200) String settlementBankAccountHolderName
) {
}
