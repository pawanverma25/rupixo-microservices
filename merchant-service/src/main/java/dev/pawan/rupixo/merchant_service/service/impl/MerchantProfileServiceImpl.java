package dev.pawan.rupixo.merchant_service.service.impl;

import dev.pawan.rupixo.common_lib.enums.MerchantStatus;
import dev.pawan.rupixo.common_lib.exception.BusinessRuleViolationException;
import dev.pawan.rupixo.common_lib.exception.ResourceNotFoundException;
import dev.pawan.rupixo.merchant_service.dto.request.UpdateMerchantProfileRequest;
import dev.pawan.rupixo.merchant_service.dto.response.MerchantProfileResponse;
import dev.pawan.rupixo.merchant_service.entity.Merchant;
import dev.pawan.rupixo.merchant_service.repository.MerchantRepository;
import dev.pawan.rupixo.merchant_service.service.MerchantProfileService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@Slf4j
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MerchantProfileServiceImpl implements MerchantProfileService {

    private final MerchantRepository merchantRepository;

    @Override
    public MerchantProfileResponse getProfile(UUID merchantId) {
        Merchant merchant = merchantRepository.findById(merchantId)
                .orElseThrow(() -> new ResourceNotFoundException("Merchant", merchantId));
        return toProfileResponse(merchant);
    }

    @Override
    @Transactional
    public MerchantProfileResponse updateProfile(UUID merchantId, UpdateMerchantProfileRequest request) {
        Merchant merchant = merchantRepository.findById(merchantId)
                .orElseThrow(() -> new ResourceNotFoundException("Merchant", merchantId));

        if (request.name() != null && !request.name().isBlank()) {
            merchant.setName(request.name().trim());
        }
        if (request.contactNumber() != null) {
            merchant.setContactNumber(emptyToNull(request.contactNumber()));
        }
        if (request.businessName() != null) {
            merchant.setBusinessName(emptyToNull(request.businessName()));
        }
        if (request.businessType() != null) {
            merchant.setBusinessType(request.businessType());
        }
        if (request.websiteUrl() != null) {
            merchant.setWebsiteUrl(emptyToNull(request.websiteUrl()));
        }
        if (request.gstId() != null) {
            merchant.setGstId(emptyToNull(request.gstId()));
        }
        if (request.panId() != null) {
            merchant.setPanId(emptyToNull(request.panId()));
        }
        if (request.settlementBankAccount() != null) {
            merchant.setSettlementBankAccount(emptyToNull(request.settlementBankAccount()));
        }
        if (request.settlementBankIfsc() != null) {
            merchant.setSettlementBankIfsc(emptyToNull(request.settlementBankIfsc()));
        }
        if (request.settlementBankAccountHolderName() != null) {
            merchant.setSettlementBankAccountHolderName(emptyToNull(request.settlementBankAccountHolderName()));
        }

        merchant = merchantRepository.save(merchant);
        log.info("Updated merchant profile for merchantId={}", merchantId);
        return toProfileResponse(merchant);
    }

    @Override
    @Transactional
    public MerchantProfileResponse activateSandbox(UUID merchantId) {
        Merchant merchant = merchantRepository.findById(merchantId)
                .orElseThrow(() -> new ResourceNotFoundException("Merchant", merchantId));

        if (merchant.getStatus() == MerchantStatus.SUSPENDED) {
            throw new BusinessRuleViolationException(
                    "MERCHANT_SUSPENDED",
                    "Suspended merchants cannot be activated in sandbox mode."
            );
        }

        if (merchant.getStatus() == MerchantStatus.PENDING_KYC) {
            merchant.setStatus(MerchantStatus.ACTIVE);
            merchant = merchantRepository.save(merchant);
            log.info("Activated sandbox KYC for merchantId={}", merchantId);
        }

        return toProfileResponse(merchant);
    }

    private String emptyToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private MerchantProfileResponse toProfileResponse(Merchant merchant) {
        return new MerchantProfileResponse(
                merchant.getId(),
                merchant.getName(),
                merchant.getEmail(),
                merchant.getContactNumber(),
                merchant.getBusinessName(),
                merchant.getBusinessType(),
                merchant.getWebsiteUrl(),
                merchant.getStatus(),
                merchant.getGstId(),
                merchant.getPanId(),
                merchant.getSettlementBankAccount(),
                merchant.getSettlementBankIfsc(),
                merchant.getSettlementBankAccountHolderName(),
                merchant.getCreatedAt()
        );
    }
}
