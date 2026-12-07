package dev.pawan.rupixo.merchant_service.service;

import dev.pawan.rupixo.merchant_service.dto.response.CustomerResponse;

import java.util.List;
import java.util.UUID;

public interface CustomerService {
    public UUID findOrCreateCustomer(UUID merchantId, String name, String email, String phone);

    List<CustomerResponse> listByMerchant(UUID merchantId);
}
