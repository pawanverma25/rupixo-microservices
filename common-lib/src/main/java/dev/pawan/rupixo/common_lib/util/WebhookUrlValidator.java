package dev.pawan.rupixo.common_lib.util;

import dev.pawan.rupixo.common_lib.exception.BusinessRuleViolationException;

import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.UnknownHostException;
import java.util.Locale;

/**
 * Validates outbound webhook target URLs against SSRF vectors (cloud metadata,
 * loopback, link-local, and RFC-1918/unique-local private network ranges).
 */
public class WebhookUrlValidator {

    private final boolean requireHttps;
    private final boolean allowPrivateTargets;
    private final DnsResolver dnsResolver;

    @FunctionalInterface
    interface DnsResolver {
        InetAddress[] resolveAll(String host) throws UnknownHostException;
    }

    public WebhookUrlValidator(boolean requireHttps, boolean allowPrivateTargets) {
        this(requireHttps, allowPrivateTargets, InetAddress::getAllByName);
    }

    WebhookUrlValidator(boolean requireHttps, boolean allowPrivateTargets, DnsResolver dnsResolver) {
        this.requireHttps = requireHttps;
        this.allowPrivateTargets = allowPrivateTargets;
        this.dnsResolver = dnsResolver;
    }

    public void validate(String rawUrl) {
        if (rawUrl == null || rawUrl.isBlank()) {
            throw new BusinessRuleViolationException("INVALID_WEBHOOK_URL", "Webhook URL must not be blank");
        }

        URI uri;
        try {
            uri = new URI(rawUrl.trim());
        } catch (URISyntaxException e) {
            throw new BusinessRuleViolationException("INVALID_WEBHOOK_URL", "Malformed webhook URL");
        }

        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (requireHttps) {
            if (!"https".equals(scheme)) {
                throw new BusinessRuleViolationException("INVALID_WEBHOOK_URL", "Webhook URL must use HTTPS");
            }
        } else if (!"https".equals(scheme) && !"http".equals(scheme)) {
            throw new BusinessRuleViolationException("INVALID_WEBHOOK_URL", "Webhook URL must use HTTP or HTTPS");
        }

        if (uri.getUserInfo() != null) {
            throw new BusinessRuleViolationException("INVALID_WEBHOOK_URL", "Webhook URL must not contain credentials");
        }

        String host = uri.getHost();
        if (host == null || host.isBlank()) {
            throw new BusinessRuleViolationException("INVALID_WEBHOOK_URL", "Webhook URL must specify a valid host");
        }

        if (allowPrivateTargets) {
            return;
        }

        String normalizedHost = host.toLowerCase(Locale.ROOT);
        if ("localhost".equals(normalizedHost) || normalizedHost.endsWith(".localhost")
                || normalizedHost.endsWith(".local") || normalizedHost.endsWith(".internal")) {
            throw new BusinessRuleViolationException("INVALID_WEBHOOK_URL", "Private or internal webhook host is not allowed");
        }

        InetAddress[] addresses;
        try {
            addresses = dnsResolver.resolveAll(host);
        } catch (UnknownHostException e) {
            throw new BusinessRuleViolationException("INVALID_WEBHOOK_URL", "Unable to resolve webhook host: " + host);
        }

        if (addresses == null || addresses.length == 0) {
            throw new BusinessRuleViolationException("INVALID_WEBHOOK_URL", "Unable to resolve webhook host: " + host);
        }

        for (InetAddress address : addresses) {
            if (isBlockedAddress(address)) {
                throw new BusinessRuleViolationException(
                        "INVALID_WEBHOOK_URL",
                        "Webhook target resolves to a disallowed internal or reserved network address"
                );
            }
        }
    }

    static boolean isBlockedAddress(InetAddress address) {
        if (address.isAnyLocalAddress()
                || address.isLoopbackAddress()
                || address.isLinkLocalAddress()
                || address.isSiteLocalAddress()
                || address.isMulticastAddress()) {
            return true;
        }

        byte[] raw = address.getAddress();
        if (raw.length == 4) {
            int first = raw[0] & 0xFF;
            int second = raw[1] & 0xFF;
            // 0.0.0.0/8 ("this" network)
            if (first == 0) {
                return true;
            }
            // 100.64.0.0/10 (Carrier-Grade NAT / shared address space)
            if (first == 100 && second >= 64 && second <= 127) {
                return true;
            }
            // 169.254.0.0/16 (Link-local / cloud metadata)
            if (first == 169 && second == 254) {
                return true;
            }
        }

        if (address instanceof Inet6Address && raw.length == 16) {
            int first = raw[0] & 0xFF;
            // fc00::/7 Unique Local IPv6 Unicast
            if ((first & 0xFE) == 0xFC) {
                return true;
            }
        }

        return false;
    }
}
