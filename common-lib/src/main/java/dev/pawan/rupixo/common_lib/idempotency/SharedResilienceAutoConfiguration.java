package dev.pawan.rupixo.common_lib.idempotency;

import dev.pawan.rupixo.common_lib.cache.ApiKeyCache;
import dev.pawan.rupixo.common_lib.cache.RedisApiKeyCache;
import dev.pawan.rupixo.common_lib.context.MerchantContext;
import dev.pawan.rupixo.common_lib.ratelimit.FixedWindowRateLimiter;
import dev.pawan.rupixo.common_lib.ratelimit.RateLimiter;
import dev.pawan.rupixo.common_lib.ratelimit.SlidingWindowLuaRateLimiter;
import dev.pawan.rupixo.common_lib.ratelimit.SlidingWindowRateLimiter;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.core.Ordered;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.web.servlet.HandlerExceptionResolver;
import tools.jackson.databind.ObjectMapper;

@AutoConfiguration
public class SharedResilienceAutoConfiguration {

    @Bean
    public StringRedisTemplate getStringRedisTemplate(RedisConnectionFactory redisConnectionFactory) {
        return new StringRedisTemplate(redisConnectionFactory);
    }

    @Bean
    public ApiKeyCache apiKeyCache(StringRedisTemplate stringRedisTemplate, ObjectMapper objectMapper) {
        return new RedisApiKeyCache(stringRedisTemplate, objectMapper);
    }

    @Bean
    public IdempotencyStore getRedisIdempotencyStore(StringRedisTemplate stringRedisTemplate) {
        return new RedisIdempotencyStore(stringRedisTemplate);
    }

    @Bean
    @ConditionalOnProperty(name = "app.idempotency.enabled", havingValue = "true", matchIfMissing = true)
    public IdempotencyFilter getIdempotencyFilter(
            IdempotencyStore idempotencyStore,
            MerchantContext merchantContext,
            @Qualifier("handlerExceptionResolver") HandlerExceptionResolver handlerExceptionResolver
    ) {
        return new IdempotencyFilter(idempotencyStore, merchantContext, handlerExceptionResolver);
    }

    @Bean
    @ConditionalOnProperty(name = "app.rate-limiter.strategy", havingValue = "fixed-window")
    public RateLimiter getFixedWindowRateLimiter(StringRedisTemplate stringRedisTemplate) {
        return new FixedWindowRateLimiter(stringRedisTemplate);
    }
    @Bean
    @ConditionalOnProperty(name = "app.rate-limiter.strategy", havingValue = "sliding-window")
    public RateLimiter getSlidingWindowRateLimiter(StringRedisTemplate stringRedisTemplate) {
        return new SlidingWindowRateLimiter(stringRedisTemplate);
    }
    @Bean
    @ConditionalOnProperty(name = "app.rate-limiter.strategy", havingValue = "sliding-window-lua")
    public RateLimiter getSlidingWindowLuaRateLimiter(StringRedisTemplate stringRedisTemplate) {
        return new SlidingWindowLuaRateLimiter(stringRedisTemplate);
    }

    @Bean
    @ConditionalOnProperty(name = "app.idempotency.enabled", havingValue = "true", matchIfMissing = true)
    public FilterRegistrationBean<IdempotencyFilter> idempotencyFilterRegistration(IdempotencyFilter idempotencyFilter) {
        FilterRegistrationBean<IdempotencyFilter> registrationBean = new FilterRegistrationBean<>();
        registrationBean.setFilter(idempotencyFilter);
        registrationBean.addUrlPatterns("/*");
        registrationBean.setOrder(Ordered.HIGHEST_PRECEDENCE + 3);
        return registrationBean;
    }


}
