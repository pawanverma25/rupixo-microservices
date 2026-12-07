import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  getGatewayBaseUrl,
  isAllowedGatewayPath,
  JWT_COOKIE_NAME,
  safeJsonParse,
} from "@/lib/server/gateway-config";

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  if (
    !Array.isArray(path) ||
    path.length === 0 ||
    path.some(
      (seg) =>
        !seg ||
        seg === "." ||
        seg === ".." ||
        seg.includes("/") ||
        seg.includes("\\") ||
        seg.includes("%")
    )
  ) {
    return NextResponse.json(
      {
        errorCode: "FORBIDDEN_GATEWAY_PATH",
        errorDescription: "Malformed gateway path segment.",
      },
      { status: 403 }
    );
  }
  const targetPath = "/" + path.join("/");

  if (!isAllowedGatewayPath(targetPath)) {
    return NextResponse.json(
      {
        errorCode: "FORBIDDEN_GATEWAY_PATH",
        errorDescription: `Path '${targetPath}' is not allowed through the frontend gateway proxy.`,
      },
      { status: 403 }
    );
  }

  const search = request.nextUrl.search || "";
  const upstreamUrl = `${getGatewayBaseUrl()}${targetPath}${search}`;

  const authMode = request.headers.get("x-rupixo-auth-mode") ?? "jwt";
  const apiKeyId = request.headers.get("x-rupixo-api-key-id");
  const apiKeySecret = request.headers.get("x-rupixo-api-key-secret");

  const forwardHeaders = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) {
    forwardHeaders.set("Content-Type", contentType);
  }
  const accept = request.headers.get("accept");
  if (accept) {
    forwardHeaders.set("Accept", accept);
  }

  const idempotencyKey = request.headers.get("x-idempotency-key");
  if (idempotencyKey) {
    forwardHeaders.set("X-Idempotency-Key", idempotencyKey);
  }

  if (authMode === "apikey") {
    if (!apiKeyId || !apiKeySecret) {
      return NextResponse.json(
        {
          errorCode: "API_KEY_CREDENTIALS_MISSING",
          errorDescription:
            "API Key auth mode selected, but X-Rupixo-Api-Key-Id or X-Rupixo-Api-Key-Secret is missing.",
        },
        { status: 401 }
      );
    }
    const basic = Buffer.from(`${apiKeyId}:${apiKeySecret}`, "utf8").toString("base64");
    forwardHeaders.set("Authorization", `Basic ${basic}`);
  } else if (authMode === "jwt") {
    const cookieStore = await cookies();
    const jwt = cookieStore.get(JWT_COOKIE_NAME)?.value;
    if (!jwt) {
      return NextResponse.json(
        {
          errorCode: "NO_SESSION",
          errorDescription: "No active merchant session. Sign in or switch to API Key auth mode.",
        },
        { status: 401 }
      );
    }
    forwardHeaders.set("Authorization", `Bearer ${jwt}`);
  } else if (authMode !== "public") {
    return NextResponse.json(
      {
        errorCode: "INVALID_AUTH_MODE",
        errorDescription: `Unsupported X-Rupixo-Auth-Mode: ${authMode}`,
      },
      { status: 400 }
    );
  }

  const hasBody = !["GET", "HEAD"].includes(request.method.toUpperCase());
  const rawBody = hasBody ? await request.text() : undefined;

  try {
    const upstream = await fetch(upstreamUrl, {
      method: request.method,
      headers: forwardHeaders,
      body: rawBody && rawBody.length > 0 ? rawBody : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
    });

    const responseHeaders = new Headers();
    const forwardResponseHeaders = [
      "x-ratelimit-limit",
      "x-ratelimit-remaining",
      "x-ratelimit-reset",
      "retry-after",
      "x-retry-after",
      "content-type",
    ];
    for (const headerName of forwardResponseHeaders) {
      const value = upstream.headers.get(headerName);
      if (value) {
        responseHeaders.set(headerName, value);
      }
    }

    if (upstream.status === 204) {
      return new NextResponse(null, { status: 204, headers: responseHeaders });
    }

    const text = await upstream.text();
    const parsed = safeJsonParse(text);

    if (parsed === null) {
      return new NextResponse(null, { status: upstream.status, headers: responseHeaders });
    }

    return NextResponse.json(parsed, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (error) {
    return NextResponse.json(
      {
        errorCode: "GATEWAY_UNREACHABLE",
        errorDescription:
          error instanceof Error
            ? `Failed to reach Rupixo API Gateway (${getGatewayBaseUrl()}): ${error.message}`
            : "Failed to reach Rupixo API Gateway.",
      },
      { status: 502 }
    );
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyRequest(request, context);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyRequest(request, context);
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyRequest(request, context);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyRequest(request, context);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyRequest(request, context);
}
