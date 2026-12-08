package dev.pawan.rupixo.common_lib.dto;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;

class PaymentProcessorResponseTest {

    private final JsonMapper mapper = JsonMapper.builder().build();

    @Test
    void roundTripsAllPermittedSubtypes() {
        PaymentProcessorResponse pending = new PaymentProcessorResponse.Pending("proc_123");
        String pendingJson = mapper.writeValueAsString(pending);
        PaymentProcessorResponse pendingRead = mapper.readValue(pendingJson, PaymentProcessorResponse.class);
        assertInstanceOf(PaymentProcessorResponse.Pending.class, pendingRead);
        assertEquals(pending, pendingRead);

        PaymentProcessorResponse success = new PaymentProcessorResponse.Success("proc_456", "bank_789");
        String successJson = mapper.writeValueAsString(success);
        PaymentProcessorResponse successRead = mapper.readValue(successJson, PaymentProcessorResponse.class);
        assertInstanceOf(PaymentProcessorResponse.Success.class, successRead);
        assertEquals(success, successRead);

        PaymentProcessorResponse failure = new PaymentProcessorResponse.Failure("CARD_DECLINED", "Insufficient funds");
        String failureJson = mapper.writeValueAsString(failure);
        PaymentProcessorResponse failureRead = mapper.readValue(failureJson, PaymentProcessorResponse.class);
        assertInstanceOf(PaymentProcessorResponse.Failure.class, failureRead);
        assertEquals(failure, failureRead);
    }
}
