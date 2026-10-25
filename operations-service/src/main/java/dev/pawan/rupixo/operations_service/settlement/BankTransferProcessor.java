package dev.pawan.rupixo.operations_service.settlement;


import dev.pawan.rupixo.common_lib.entity.Money;
import dev.pawan.rupixo.operations_service.settlement.dto.BankTransferResult;

import java.util.UUID;

public interface BankTransferProcessor {
    BankTransferResult initiate(UUID settlementId, UUID merchantId, Money amount, String bankAccount, String bankIfsc, String bankAccountHolderName);
}
