package dev.pawan.rupixo.common_lib.dto;

public record SettlementBankDetails(
        String bankAccountNumber,
        String bankIfsc,
        String bankAccountHolderName
) {
}
