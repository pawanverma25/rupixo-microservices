package dev.pawan.rupixo.common_lib.dto;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;

@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, include = JsonTypeInfo.As.PROPERTY, property = "status")
@JsonSubTypes({
        @JsonSubTypes.Type(value = PaymentProcessorResponse.Pending.class, name = "PENDING"),
        @JsonSubTypes.Type(value = PaymentProcessorResponse.Success.class, name = "SUCCESS"),
        @JsonSubTypes.Type(value = PaymentProcessorResponse.Failure.class, name = "FAILURE")
})
public sealed interface PaymentProcessorResponse
        permits PaymentProcessorResponse.Pending, PaymentProcessorResponse.Failure, PaymentProcessorResponse.Success{

    record Pending(String processorRef) implements PaymentProcessorResponse {}
    record Success(String processorRef, String bankRef) implements PaymentProcessorResponse{}
    record Failure(String errorCode, String errorDescription) implements PaymentProcessorResponse{}

}
