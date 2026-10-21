package dev.pawan.rupixo.common_lib.ratelimit;

public interface RateLimiter {
    RateLimitResult checkRateLimit(String key, long maxRequestsAllowed, long timeWindowInSeconds);
}
