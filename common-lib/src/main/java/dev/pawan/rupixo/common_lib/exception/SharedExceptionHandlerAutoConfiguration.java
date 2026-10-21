package dev.pawan.rupixo.common_lib.exception;

import org.springframework.boot.autoconfigure.AutoConfiguration;

@AutoConfiguration
public class SharedExceptionHandlerAutoConfiguration {
    public GlobalExceptionHandler globalExceptionHandler() {
        return new GlobalExceptionHandler();
    }
}
