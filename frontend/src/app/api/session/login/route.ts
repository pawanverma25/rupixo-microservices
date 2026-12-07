import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  decodeJwtPayload,
  getGatewayBaseUrl,
  JWT_COOKIE_NAME,
  safeJsonParse,
  shouldUseSecureCookie,
} from "@/lib/server/gateway-config";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        errorCode: "MALFORMED_REQUEST_BODY",
        errorDescription: "Login request body must be valid JSON.",
      },
      { status: 400 }
    );
  }

  try {
    const upstream = await fetch(`${getGatewayBaseUrl()}/v1/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    const text = await upstream.text();
    const parsed = safeJsonParse(text) as
      | { accessToken?: string; refreshToken?: string | null; errorCode?: string; errorDescription?: string }
      | null;

    if (!upstream.ok || !parsed?.accessToken) {
      return NextResponse.json(
        parsed ?? {
          errorCode: "LOGIN_FAILED",
          errorDescription: "Authentication failed at API gateway.",
        },
        { status: upstream.status || 401 }
      );
    }

    const user = decodeJwtPayload(parsed.accessToken);
    if (!user) {
      return NextResponse.json(
        {
          errorCode: "INVALID_JWT",
          errorDescription: "Gateway returned an invalid or expired access token.",
        },
        { status: 502 }
      );
    }

    const maxAge =
      user.exp && user.exp * 1000 > Date.now()
        ? Math.max(60, Math.floor((user.exp * 1000 - Date.now()) / 1000))
        : 60 * 60 * 24;

    const cookieStore = await cookies();
    cookieStore.set(JWT_COOKIE_NAME, parsed.accessToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureCookie(request),
      path: "/",
      maxAge,
    });

    return NextResponse.json({ user });
  } catch (error) {
    return NextResponse.json(
      {
        errorCode: "GATEWAY_UNREACHABLE",
        errorDescription:
          error instanceof Error
            ? `Cannot reach Rupixo API Gateway (${getGatewayBaseUrl()}): ${error.message}`
            : "Cannot reach Rupixo API Gateway.",
      },
      { status: 502 }
    );
  }
}
