package dev.pawan.rupixo.operations_service.settlement;

import dev.pawan.rupixo.common_lib.entity.Money;
import dev.pawan.rupixo.common_lib.util.RandomizerUtil;
import dev.pawan.rupixo.operations_service.settlement.dto.BankTransferResult;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
public class DummyBankTransferProcessorImpl implements BankTransferProcessor{
    @Override
    public BankTransferResult initiate(UUID settlementId, UUID merchantId, Money amount, String bankAccount, String bankIfsc, String bankAccountHolderName) {

        //call bank transfer api here and return the result

        String bankRegistrationRef = "TXN_" + RandomizerUtil.randomBase64(32);
        log.debug("Bank transfer completed for settlement: {}, merchant: {}, bankRegistrationRef: {}", settlementId, merchantId, bankRegistrationRef);

        return new BankTransferResult(bankRegistrationRef);
    }
}
