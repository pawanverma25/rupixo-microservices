import { isValidUuid } from "./format.ts";

export type ParsedCheckoutInput =
  | { ok: true; orderId: string; token: string; path: string }
  | { ok: false; error: string };

export function buildCheckoutPath(orderId: string, token: string): ParsedCheckoutInput {
  const cleanOrderId = orderId.trim();
  const cleanToken = token.trim();

  if (!cleanOrderId || !isValidUuid(cleanOrderId)) {
    return {
      ok: false,
      error: "Enter a valid Order UUID (e.g. 489f8a0f-36bd-40b9-9ebf-b09c6e19c248).",
    };
  }
  if (!cleanToken) {
    return {
      ok: false,
      error: "A signed checkout token is required to open checkout.",
    };
  }
  const path = `/checkout/${encodeURIComponent(cleanOrderId)}?token=${encodeURIComponent(cleanToken)}`;
  return { ok: true, orderId: cleanOrderId, token: cleanToken, path };
}

export function parseCheckoutLinkInput(rawInput: string): ParsedCheckoutInput {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: "Paste a checkout URL (e.g. /checkout/<orderId>?token=...).",
    };
  }

  let pathname = "";
  let searchParams: URLSearchParams;

  try {
    const parsed = trimmed.startsWith("/")
      ? new URL(trimmed, "https://checkout.local")
      : new URL(trimmed);
    pathname = parsed.pathname;
    searchParams = parsed.searchParams;
  } catch {
    return {
      ok: false,
      error: "Could not parse link. Paste a full checkout URL or use Order ID + Token below.",
    };
  }

  const segments = pathname.split("/").filter(Boolean);
  if (segments.length !== 2 || segments[0] !== "checkout") {
    return {
      ok: false,
      error: "Link must point to /checkout/<orderId>?token=...",
    };
  }

  const orderId = decodeURIComponent(segments[1]);
  const token = searchParams.get("token") ?? "";
  return buildCheckoutPath(orderId, token);
}
