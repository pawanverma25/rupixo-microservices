import { NextResponse } from "next/server";
import { getGatewayBaseUrl, safeJsonParse } from "@/lib/server/gateway-config";

export async function GET() {
  const gatewayUrl = getGatewayBaseUrl();
  const startedAt = Date.now();

  try {
    const response = await fetch(`${gatewayUrl}/actuator/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    const text = await response.text();
    return NextResponse.json({
      reachable: response.ok,
      statusCode: response.status,
      latencyMs: Date.now() - startedAt,
      gatewayUrl,
      details: safeJsonParse(text),
    });
  } catch (error) {
    return NextResponse.json({
      reachable: false,
      statusCode: 0,
      latencyMs: Date.now() - startedAt,
      gatewayUrl,
      error: error instanceof Error ? error.message : "Connection failed",
    });
  }
}
