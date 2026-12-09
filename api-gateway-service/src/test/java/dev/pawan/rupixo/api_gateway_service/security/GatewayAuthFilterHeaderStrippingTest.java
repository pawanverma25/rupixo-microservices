package dev.pawan.rupixo.api_gateway_service.security;

import dev.pawan.rupixo.api_gateway_service.security.handler.ApiKeyAuthHandler;
import dev.pawan.rupixo.api_gateway_service.security.handler.JwtAuthHandler;
import jakarta.servlet.FilterChain;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import tools.jackson.databind.ObjectMapper;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class GatewayAuthFilterHeaderStrippingTest {

    private JwtAuthHandler jwtAuthHandler;
    private ApiKeyAuthHandler apiKeyAuthHandler;
    private GatewayAuthFilter filter;

    @BeforeEach
    void setUp() {
        jwtAuthHandler = mock(JwtAuthHandler.class);
        apiKeyAuthHandler = mock(ApiKeyAuthHandler.class);
        SecurityRouteProperties props = new SecurityRouteProperties();
        props.setPublicRoutes(List.of("/v1/auth/**", "/actuator/health"));
        RoutesMatcher matcher = new RoutesMatcher(props);
        filter = new GatewayAuthFilter(jwtAuthHandler, apiKeyAuthHandler, matcher, new ObjectMapper());
    }

    @Test
    void publicRouteStripsSpoofedIdentityHeadersCaseInsensitively() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/v1/auth/login");
        request.addHeader("x-merchant-id", "spoofed-merchant");
        request.addHeader("X-Key-Id", "spoofed-key");
        request.addHeader("X-User-Role", "ADMIN");
        request.addHeader("X-Environment", "LIVE");
        request.addHeader("X-Custom-Header", "allowed");

        AtomicReference<HttpServletRequest> forwarded = new AtomicReference<>();
        FilterChain chain = (req, res) -> forwarded.set((HttpServletRequest) req);

        filter.doFilter(request, new MockHttpServletResponse(), chain);

        HttpServletRequest wrapped = forwarded.get();
        assertNull(wrapped.getHeader("X-Merchant-Id"));
        assertNull(wrapped.getHeader("x-merchant-id"));
        assertNull(wrapped.getHeader("X-Key-Id"));
        assertNull(wrapped.getHeader("X-User-Role"));
        assertNull(wrapped.getHeader("X-Environment"));
        assertFalse(wrapped.getHeaders("X-Merchant-Id").hasMoreElements());
        assertEquals("allowed", wrapped.getHeader("X-Custom-Header"));

        List<String> headerNames = Collections.list(wrapped.getHeaderNames());
        assertFalse(headerNames.stream().anyMatch(h -> h.equalsIgnoreCase("X-Merchant-Id")));
        assertFalse(headerNames.stream().anyMatch(h -> h.equalsIgnoreCase("X-Key-Id")));
    }

    @Test
    void jwtRouteOverwritesVerifiedHeadersAndStripsUnsetIdentityHeaders() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/v1/merchants/webhooks");
        request.addHeader("Authorization", "Bearer valid-jwt");
        request.addHeader("x-merchant-id", "spoofed-merchant");
        request.addHeader("X-Key-Id", "spoofed-key");
        request.addHeader("X-Environment", "LIVE");

        when(jwtAuthHandler.authenticate("valid-jwt")).thenReturn(Map.of(
                "X-Merchant-Id", "verified-merchant-id",
                "X-User-Role", "MERCHANT_ADMIN"
        ));

        AtomicReference<HttpServletRequest> forwarded = new AtomicReference<>();
        FilterChain chain = (req, res) -> forwarded.set((HttpServletRequest) req);

        filter.doFilter(request, new MockHttpServletResponse(), chain);

        HttpServletRequest wrapped = forwarded.get();
        assertEquals("verified-merchant-id", wrapped.getHeader("X-Merchant-Id"));
        assertEquals("verified-merchant-id", wrapped.getHeader("x-merchant-id"));
        assertEquals("MERCHANT_ADMIN", wrapped.getHeader("X-User-Role"));
        assertNull(wrapped.getHeader("X-Key-Id"));
        assertNull(wrapped.getHeader("X-Environment"));
    }

    @Test
    void checkoutPublicRouteStripsSpoofedIdentityHeaders() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/v1/checkout/" + java.util.UUID.randomUUID());
        request.addHeader("X-Merchant-Id", "spoofed-merchant");
        request.addHeader("X-User-Role", "ADMIN");

        AtomicReference<HttpServletRequest> forwarded = new AtomicReference<>();
        FilterChain chain = (req, res) -> forwarded.set((HttpServletRequest) req);

        filter.doFilter(request, new MockHttpServletResponse(), chain);

        HttpServletRequest wrapped = forwarded.get();
        assertNull(wrapped.getHeader("X-Merchant-Id"));
        assertNull(wrapped.getHeader("X-User-Role"));
    }

    @Test
    void operationsRouteRequiresAuthAndRejectsUnauthenticated() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/v1/operations/settlements");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = (req, res) -> {
            throw new AssertionError("Should not reach downstream without auth");
        };

        filter.doFilter(request, response, chain);
        assertEquals(401, response.getStatus());
    }

    @Test
    void internalRouteIsBlockedWithForbidden() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/internal/api-keys/rzp_test_123");
        request.addHeader("Authorization", "Bearer valid-jwt");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = (req, res) -> {
            throw new AssertionError("Should not reach downstream for /internal/**");
        };

        filter.doFilter(request, response, chain);
        assertEquals(403, response.getStatus());
    }
}
