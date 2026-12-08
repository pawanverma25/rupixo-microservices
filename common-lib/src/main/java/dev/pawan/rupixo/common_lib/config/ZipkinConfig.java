package dev.pawan.rupixo.common_lib.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import zipkin2.reporter.BytesMessageSender;
import zipkin2.reporter.urlconnection.URLConnectionSender;

@AutoConfiguration
@ConditionalOnProperty(name = "management.tracing.export.zipkin.endpoint")
public class ZipkinConfig {

    @Bean
    public BytesMessageSender zipkinSender(
            @Value("${management.tracing.export.zipkin.endpoint}") String endpoint) {
        return URLConnectionSender.create(endpoint);
    }
}
