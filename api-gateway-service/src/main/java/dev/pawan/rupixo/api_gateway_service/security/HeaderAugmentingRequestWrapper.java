package dev.pawan.rupixo.api_gateway_service.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;

import java.util.Collections;
import java.util.Enumeration;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;

/**
 * Wraps incoming requests to strip client-supplied internal identity headers
 * and inject verified identity headers produced by {@link GatewayAuthFilter}.
 */
public class HeaderAugmentingRequestWrapper extends HttpServletRequestWrapper {

    public static final Set<String> PROTECTED_IDENTITY_HEADERS = createProtectedHeaders();

    private final Map<String, String> extraHeaders = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);

    public HeaderAugmentingRequestWrapper(HttpServletRequest request) {
        super(request);
    }

    private static Set<String> createProtectedHeaders() {
        Set<String> headers = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        headers.addAll(List.of("X-Merchant-Id", "X-Key-Id", "X-User-Role", "X-Environment"));
        return Collections.unmodifiableSet(headers);
    }

    public void putHeader(String name, String value) {
        if (name != null && value != null) {
            extraHeaders.put(name, value);
        }
    }

    @Override
    public String getHeader(String name) {
        if (name == null) {
            return null;
        }
        String extra = extraHeaders.get(name);
        if (extra != null) {
            return extra;
        }
        if (PROTECTED_IDENTITY_HEADERS.contains(name)) {
            return null;
        }
        return super.getHeader(name);
    }

    @Override
    public Enumeration<String> getHeaders(String name) {
        if (name == null) {
            return Collections.emptyEnumeration();
        }
        String extra = extraHeaders.get(name);
        if (extra != null) {
            return Collections.enumeration(List.of(extra));
        }
        if (PROTECTED_IDENTITY_HEADERS.contains(name)) {
            return Collections.emptyEnumeration();
        }
        return super.getHeaders(name);
    }

    @Override
    public Enumeration<String> getHeaderNames() {
        Set<String> names = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        names.addAll(extraHeaders.keySet());
        Enumeration<String> parentNames = super.getHeaderNames();
        if (parentNames != null) {
            while (parentNames.hasMoreElements()) {
                String name = parentNames.nextElement();
                if (!PROTECTED_IDENTITY_HEADERS.contains(name)) {
                    names.add(name);
                }
            }
        }
        return Collections.enumeration(names);
    }
}
