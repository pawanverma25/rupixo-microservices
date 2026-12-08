export type ObservabilityServiceId = "grafana" | "prometheus" | "zipkin" | "eureka";

export type ObservabilityLinks = Record<ObservabilityServiceId, string>;

export interface ObservabilityServiceMeta {
  id: ObservabilityServiceId;
  name: string;
  shortLabel: string;
  description: string;
  defaultUrl: string;
  envVar: string;
  port: number;
}

export const OBSERVABILITY_STORAGE_KEY = "rupixo_observability_urls_v1";
export const OBSERVABILITY_UPDATED_EVENT = "rupixo:observability-updated";

export const OBSERVABILITY_SERVICES: readonly ObservabilityServiceMeta[] = [
  {
    id: "grafana",
    name: "Grafana",
    shortLabel: "Grafana",
    description: "JVM, HTTP gateway, Kafka, and PostgreSQL dashboards.",
    defaultUrl: "http://localhost:3000",
    envVar: "NEXT_PUBLIC_GRAFANA_URL",
    port: 3000,
  },
  {
    id: "prometheus",
    name: "Prometheus",
    shortLabel: "Prom",
    description: "Scrape targets, alert rules, and PromQL metrics explorer.",
    defaultUrl: "http://localhost:9090",
    envVar: "NEXT_PUBLIC_PROMETHEUS_URL",
    port: 9090,
  },
  {
    id: "zipkin",
    name: "Zipkin",
    shortLabel: "Zipkin",
    description: "Distributed request traces across Gateway and microservices.",
    defaultUrl: "http://localhost:9411",
    envVar: "NEXT_PUBLIC_ZIPKIN_URL",
    port: 9411,
  },
  {
    id: "eureka",
    name: "Eureka",
    shortLabel: "Eureka",
    description: "Service discovery registry and live instance health.",
    defaultUrl: "http://localhost:8761",
    envVar: "NEXT_PUBLIC_EUREKA_URL",
    port: 8761,
  },
] as const;

export function sanitizeObservabilityUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

export function getDefaultObservabilityLinks(): ObservabilityLinks {
  return {
    grafana:
      sanitizeObservabilityUrl(process.env.NEXT_PUBLIC_GRAFANA_URL) ??
      "http://localhost:3000",
    prometheus:
      sanitizeObservabilityUrl(process.env.NEXT_PUBLIC_PROMETHEUS_URL) ??
      "http://localhost:9090",
    zipkin:
      sanitizeObservabilityUrl(process.env.NEXT_PUBLIC_ZIPKIN_URL) ??
      "http://localhost:9411",
    eureka:
      sanitizeObservabilityUrl(process.env.NEXT_PUBLIC_EUREKA_URL) ??
      "http://localhost:8761",
  };
}

export function resolveObservabilityLinks(
  overrides?: Partial<Record<ObservabilityServiceId, string | null | undefined>> | null,
  defaults: ObservabilityLinks = getDefaultObservabilityLinks()
): ObservabilityLinks {
  return {
    grafana: sanitizeObservabilityUrl(overrides?.grafana) ?? defaults.grafana,
    prometheus: sanitizeObservabilityUrl(overrides?.prometheus) ?? defaults.prometheus,
    zipkin: sanitizeObservabilityUrl(overrides?.zipkin) ?? defaults.zipkin,
    eureka: sanitizeObservabilityUrl(overrides?.eureka) ?? defaults.eureka,
  };
}

export function loadObservabilityOverrides(): Partial<ObservabilityLinks> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(OBSERVABILITY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};

    const overrides: Partial<ObservabilityLinks> = {};
    for (const service of OBSERVABILITY_SERVICES) {
      const val = parsed[service.id];
      const sanitized = typeof val === "string" ? sanitizeObservabilityUrl(val) : null;
      if (sanitized) {
        overrides[service.id] = sanitized;
      }
    }
    return overrides;
  } catch {
    return {};
  }
}

export function loadObservabilityLinks(): ObservabilityLinks {
  return resolveObservabilityLinks(loadObservabilityOverrides());
}

export function saveObservabilityOverrides(
  input: Partial<Record<ObservabilityServiceId, string | null | undefined>>
): ObservabilityLinks {
  const sanitized: Partial<ObservabilityLinks> = {};
  for (const service of OBSERVABILITY_SERVICES) {
    const valid = sanitizeObservabilityUrl(input[service.id]);
    if (valid) {
      sanitized[service.id] = valid;
    }
  }
  if (typeof window !== "undefined") {
    try {
      if (Object.keys(sanitized).length === 0) {
        window.localStorage.removeItem(OBSERVABILITY_STORAGE_KEY);
      } else {
        window.localStorage.setItem(OBSERVABILITY_STORAGE_KEY, JSON.stringify(sanitized));
      }
      window.dispatchEvent(new Event(OBSERVABILITY_UPDATED_EVENT));
    } catch {
      // Ignore storage quota / privacy mode failures
    }
  }
  return resolveObservabilityLinks(sanitized);
}

export function resetObservabilityOverrides(): ObservabilityLinks {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(OBSERVABILITY_STORAGE_KEY);
      window.dispatchEvent(new Event(OBSERVABILITY_UPDATED_EVENT));
    } catch {
      // Ignore
    }
  }
  return getDefaultObservabilityLinks();
}
