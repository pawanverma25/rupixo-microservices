package dev.pawan.rupixo.api_gateway_service.security;

import dev.pawan.rupixo.api_gateway_service.security.handler.ApiKeyAuthHandler;
import dev.pawan.rupixo.api_gateway_service.security.handler.JwtAuthHandler;
import dev.pawan.rupixo.common_lib.exception.RateLimitExceededException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.util.Map;

@Slf4j
@Component
@RequiredArgsConstructor
@Order(Ordered.HIGHEST_PRECEDENCE + 1)
public class GatewayAuthFilter extends OncePerRequestFilter {

    private static final String BEARER_PREFIX = "Bearer ";
    private static final String BASIC_PREFIX = "Basic ";

    private final JwtAuthHandler jwtAuthHandler;
    private final ApiKeyAuthHandler apiKeyAuthHandler;
    private final RoutesMatcher publicRouteMatcher;
    private final ObjectMapper objectMapper;


    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {

        String requestUri = request.getRequestURI();
        log.info("Incoming request: {}", requestUri);

        if (isInternalPath(requestUri)) {
            reject(response, HttpStatus.FORBIDDEN, "FORBIDDEN", "Internal endpoints are not accessible externally");
            return;
        }

        if (publicRouteMatcher.isPublic(requestUri)) {
            filterChain.doFilter(new HeaderAugmentingRequestWrapper(request), response);
            return;
        }

        String authHeader = request.getHeader("Authorization");

        try {
            Map<String, String> identityHeaders = Map.of();
            if (authHeader != null && authHeader.startsWith(BASIC_PREFIX)) {
                if (!isApiKeyAllowed(requestUri)) {
                    reject(response, HttpStatus.FORBIDDEN, "FORBIDDEN", "API key authentication is not allowed for this route");
                    return;
                }
                identityHeaders = apiKeyAuthHandler.authenticate(authHeader, response);
            } else if (authHeader != null && authHeader.startsWith(BEARER_PREFIX)) {
                if (!isJwtAllowed(requestUri)) {
                    reject(response, HttpStatus.FORBIDDEN, "FORBIDDEN", "JWT authentication is not allowed for this route");
                    return;
                }
                identityHeaders = jwtAuthHandler.authenticate(authHeader.substring(BEARER_PREFIX.length()));
            } else {
                reject(response, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Missing or invalid Authorization header");
                return;
            }

            HeaderAugmentingRequestWrapper wrapped = new HeaderAugmentingRequestWrapper(request);
            identityHeaders.forEach(wrapped::putHeader);

            filterChain.doFilter(wrapped, response);
        } catch (RateLimitExceededException e) {
            response.setHeader("Retry-After", String.valueOf(e.getResetTimeMillis()));
            reject(response, HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMIT_EXCEEDED", e.getMessage());
        } catch (GatewayAuthenticationException e) {
            reject(response, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", e.getMessage());
        } catch (Exception e) {
            log.warn("Gateway auth failed for path={}", request.getRequestURI(), e);
            reject(response, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Invalid credentials");
        }

    }

    private boolean isApiKeyAllowed(String requestUri) {
        if (publicRouteMatcher.isApiKeyProtected(requestUri)) {
            return true;
        }
        return !publicRouteMatcher.isJwtProtected(requestUri) && !publicRouteMatcher.hasApiKeyRoutes();
    }

    private boolean isJwtAllowed(String requestUri) {
        if (publicRouteMatcher.isJwtProtected(requestUri)) {
            return true;
        }
        return !publicRouteMatcher.isApiKeyProtected(requestUri) && !publicRouteMatcher.hasJwtRoutes();
    }

    private boolean isInternalPath(String requestUri) {
        if (requestUri == null) {
            return false;
        }
        return requestUri.equals("/internal")
                || requestUri.startsWith("/internal/")
                || requestUri.contains("/internal/");
    }

    private void reject(HttpServletResponse response, HttpStatus status, String errorCode, String message)
            throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        objectMapper.writeValue(response.getWriter(), Map.of("errorCode", errorCode, "errorDescription", message));
    }
}

























