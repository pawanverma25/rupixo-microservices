package dev.pawan.rupixo.api_gateway_service.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.function.RouterFunction;
import org.springframework.web.servlet.function.ServerResponse;

import static org.springframework.cloud.gateway.server.mvc.filter.LoadBalancerFilterFunctions.lb;
import static org.springframework.cloud.gateway.server.mvc.handler.GatewayRouterFunctions.route;
import static org.springframework.cloud.gateway.server.mvc.handler.HandlerFunctions.http;
import static org.springframework.cloud.gateway.server.mvc.predicate.GatewayRequestPredicates.path;

@Configuration
public class GatewayRoutesConfig {

    @Bean
    public RouterFunction<ServerResponse> merchantServiceRoutes() {
        return route("merchant-service-v1")
                .route(path("/v1/auth/**", "/v1/merchants/**"), http())
                .filter(lb("merchant-service"))
                .build();
    }

    @Bean
    public RouterFunction<ServerResponse> vaultServiceRoutes() {
        return route("vault-service-v1")
                .route(path("/v1/vault/**"), http())
                .filter(lb("vault-service"))
                .build();
    }

    @Bean
    public RouterFunction<ServerResponse> operationsServiceRoute() {
        return route("operations-service-v1")
                .route(path("/v1/operations/**"), http())
                .filter(lb("operations-service"))
                .build();
    }

    @Bean
    public RouterFunction<ServerResponse> paymentServiceRoutes() {
        return route("payment-service-v1")
                .route(path("/v1/orders/**", "/v1/payment/**", "/v1/payments/**"), http())
                .filter(lb("payment-service"))
                .build();
    }

    @Bean
    public RouterFunction<ServerResponse> checkoutPublicRoute() {
        return route("payment-service-checkout-v1")
                .route(path("/v1/checkout/**"), http())
                .filter(lb("payment-service"))
                .build();
    }
}
