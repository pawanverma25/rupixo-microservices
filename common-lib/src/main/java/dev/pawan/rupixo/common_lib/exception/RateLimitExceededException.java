package dev.pawan.rupixo.common_lib.exception;

import lombok.Getter;

@Getter
public class RateLimitExceededException extends RuntimeException {

    private final long resetTimeMillis;

    public RateLimitExceededException(long resetTimeMillis, String message) {
        super(message + " Please try again after " + resetTimeMillis + " seconds.");
        this.resetTimeMillis = resetTimeMillis;
    }
}
