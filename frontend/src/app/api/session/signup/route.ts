import { NextResponse } from "next/server";
import { getGatewayBaseUrl, safeJsonParse } from "@/lib/server/gateway-config";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        errorCode: "MALFORMED_REQUEST_BODY",
        errorDescription: "Signup request body must be valid JSON.",
      },
      { status: 400 }
    );
  }

  try {
    const upstream = await fetch(`${getGatewayBaseUrl()}/v1/auth/signup`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    const text = await upstream.text();
    const parsed = safeJsonParse(text);

    return NextResponse.json(
      parsed ?? {
        errorCode: "SIGNUP_FAILED",
        errorDescription: "Unexpected empty response from gateway.",
      },
      { status: upstream.status }
    );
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
