package dev.pawan.rupixo.api_gateway_service.security;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.util.AntPathMatcher;

import java.util.List;

@Component
@RequiredArgsConstructor
public class RoutesMatcher {

    private static final List<String> BUILTIN_PUBLIC_ROUTES = List.of(
            "/v1/checkout/**",
            "/v1/auth/signup",
            "/v1/auth/login"
    );

    private final SecurityRouteProperties securityRouteProperties;
    private final AntPathMatcher antPathMatcher = new AntPathMatcher();

    public boolean isPublic(String path) {
        if (BUILTIN_PUBLIC_ROUTES.stream().anyMatch(pattern -> antPathMatcher.match(pattern, path))) {
            return true;
        }
        return securityRouteProperties.getPublicRoutes().stream()
                .anyMatch(pattern -> antPathMatcher.match(pattern, path));
    }

    public boolean isJwtProtected(String path) {
        return securityRouteProperties.getJwtRoutes().stream()
                .anyMatch(pattern -> antPathMatcher.match(pattern, path));
    }

    public boolean isApiKeyProtected(String path) {
        return securityRouteProperties.getApiKeyRoutes().stream()
                .anyMatch(pattern -> antPathMatcher.match(pattern, path));
    }

    public boolean hasJwtRoutes() {
        return !securityRouteProperties.getJwtRoutes().isEmpty();
    }

    public boolean hasApiKeyRoutes() {
        return !securityRouteProperties.getApiKeyRoutes().isEmpty();
    }
}
