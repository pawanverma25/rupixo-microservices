import type { SessionUser } from "../types";

export const JWT_COOKIE_NAME = "rupixo_jwt";

export function getGatewayBaseUrl(): string {
  const raw = process.env.RUPIXO_GATEWAY_URL || "http://localhost:8080";
  return raw.replace(/\/+$/, "");
}

const ALLOWED_GATEWAY_PREFIXES = [
  "/v1/auth",
  "/v1/merchants",
  "/v1/orders",
  "/v1/payment",
  "/v1/payments",
  "/v1/vault",
  "/v1/operations",
  "/v1/checkout",
  "/webhook",
  "/actuator/health",
];

export function isAllowedGatewayPath(path: string): boolean {
  if (
    !path.startsWith("/") ||
    path.includes("..") ||
    path.includes("://") ||
    path.includes("//") ||
    path.includes("\\") ||
    path.includes("?") ||
    path.includes("#") ||
    path.includes(";") ||
    path.includes("%") ||
    /[\u0000-\u001f\u007f]/.test(path)
  ) {
    return false;
  }

  const segments = path.split("/").filter(Boolean);
  if (segments.includes("internal")) {
    return false;
  }

  return ALLOWED_GATEWAY_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`)
  );
}

export function shouldUseSecureCookie(request: Request): boolean {
  if (process.env.RUPIXO_COOKIE_SECURE === "true") return true;
  if (process.env.RUPIXO_COOKIE_SECURE === "false") return false;
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0].trim().toLowerCase() === "https";
  }
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function decodeJwtPayload(token: string): SessionUser | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const json = Buffer.from(padded, "base64").toString("utf8");
    const payload = JSON.parse(json) as {
      sub?: string;
      merchantId?: string;
      role?: string;
      exp?: number;
      iat?: number;
    };
    if (!payload.sub || !payload.merchantId) {
      return null;
    }
    if (payload.exp && payload.exp * 1000 < Date.now()) {
      return null;
    }
    return {
      email: payload.sub,
      merchantId: payload.merchantId,
      role: payload.role ?? "OWNER",
      exp: payload.exp,
      iat: payload.iat,
    };
  } catch {
    return null;
  }
}

export function safeJsonParse(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}
