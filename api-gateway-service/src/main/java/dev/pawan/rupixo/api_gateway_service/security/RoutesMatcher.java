package dev.pawan.rupixo.api_gateway_service.security;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.util.AntPathMatcher;

@Component
@RequiredArgsConstructor
public class RoutesMatcher {

    private final SecurityRouteProperties securityRouteProperties;
    private final AntPathMatcher antPathMatcher = new AntPathMatcher();

    public boolean isPublic(String path) {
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
}
