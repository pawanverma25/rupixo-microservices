package dev.pawan.rupixo.merchant_service.service;

import java.util.UUID;

public interface CustomerService {
    public UUID findOrCreateCustomer(UUID merchantId, String name, String email, String phone);
}
