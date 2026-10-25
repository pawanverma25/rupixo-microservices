package dev.pawan.rupixo.merchant_service.service;

import dev.pawan.rupixo.merchant_service.dto.request.LoginRequest;
import dev.pawan.rupixo.merchant_service.dto.request.MerchantSignupRequest;
import dev.pawan.rupixo.merchant_service.dto.response.LoginResponse;
import dev.pawan.rupixo.merchant_service.dto.response.MerchantResponse;

public interface AuthService {
    MerchantResponse signup(MerchantSignupRequest request);
    LoginResponse login(LoginRequest request);
}
