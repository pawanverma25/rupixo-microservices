package dev.pawan.rupixo.vault_service.controller;

import dev.pawan.rupixo.common_lib.context.MerchantContext;
import dev.pawan.rupixo.vault_service.dto.request.TokenizeRequest;
import dev.pawan.rupixo.vault_service.dto.response.CardTokenResponse;
import dev.pawan.rupixo.vault_service.dto.response.TokenizeResponse;
import dev.pawan.rupixo.vault_service.service.VaultService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Slf4j
@RestController
@RequiredArgsConstructor
@RequestMapping("/v1/vault")
public class VaultController {

    private final VaultService vaultService;
    private final MerchantContext merchantContext;

    @PostMapping("/tokenize")
    public ResponseEntity<TokenizeResponse> tokenize(@RequestBody @Valid TokenizeRequest tokenizeRequest){
        return ResponseEntity.status(HttpStatus.CREATED).body(vaultService.tokenize(merchantContext.getMerchantId(), tokenizeRequest));
    }

    @GetMapping("/tokens")
    public ResponseEntity<List<CardTokenResponse>> listTokens() {
        return ResponseEntity.ok(vaultService.listTokens(merchantContext.getMerchantId()));
    }
}
