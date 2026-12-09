package dev.pawan.rupixo.operations_service.webhook;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Component
@RequiredArgsConstructor
public class WebhookRetryQueue {
    private static final DefaultRedisScript<List> POLL_DUE_SCRIPT = new DefaultRedisScript<>(
            """
            local items = redis.call('ZRANGEBYSCORE', KEYS[1], 0, tonumber(ARGV[1]), 'LIMIT', 0, tonumber(ARGV[2]))
            for i = 1, #items do
                redis.call('ZREM', KEYS[1], items[i])
            end
            return items
            """,
            List.class
    );

    private final StringRedisTemplate redis;

    @Value("${app.webhook.delivery.redis-key:webhook-retry}")
    private String key;

    public void enqueue(UUID webhookEventId, LocalDateTime retryAt){
        long time = getTime(retryAt);
        redis.opsForZSet().add(
                key,
                webhookEventId.toString(),
                time
        );
    }

    @SuppressWarnings("unchecked")
    public Set<UUID> pollDue(int batchSize){
        long now = getTime(LocalDateTime.now());
        List<String> dues = redis.execute(
                POLL_DUE_SCRIPT,
                Collections.singletonList(key),
                String.valueOf(now),
                String.valueOf(batchSize)
        );
        if(dues == null || dues.isEmpty()){
            return Set.of();
        }

        return dues.stream()
                .map(UUID::fromString)
                .collect(Collectors.toSet());
    }

    public void enqueueIfAbsent(UUID id, LocalDateTime nextRetryAt) {
        long nextRetryAtTime = getTime(nextRetryAt);
        redis.opsForZSet().addIfAbsent(key, id.toString(), nextRetryAtTime);
    }

    private static long getTime(LocalDateTime time) {
        return time.toInstant(ZoneOffset.UTC).toEpochMilli();
    }
}
