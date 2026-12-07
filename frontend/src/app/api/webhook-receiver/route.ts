import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { ReceivedWebhookEvent } from "@/lib/types";

const MAX_EVENTS = 50;

const globalStore = globalThis as unknown as {
  __rupixoWebhookEvents?: ReceivedWebhookEvent[];
};

function getEventStore(): ReceivedWebhookEvent[] {
  if (!globalStore.__rupixoWebhookEvents) {
    globalStore.__rupixoWebhookEvents = [];
  }
  return globalStore.__rupixoWebhookEvents;
}

function hmacHex(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload, "utf8").digest("hex");
}

function safeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function sortObjectKeys(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(sortObjectKeys);
  if (val && typeof val === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(val as Record<string, unknown>).sort()) {
      out[key] = sortObjectKeys((val as Record<string, unknown>)[key]);
    }
    return out;
  }
  return val;
}

function verifySignature(event: ReceivedWebhookEvent, secret: string): boolean {
  if (!event.signature || !secret) return false;
  const sig = event.signature.toLowerCase();

  // Check raw body directly first
  if (safeHexEqual(hmacHex(event.rawBody, secret), sig)) return true;

  // Check operations-service WebhookKafkaConsumer signing structure:
  // Map.of("event", eventType, "payload", data) (Java Map.of / jsonb key order may vary)
  const eventType = event.body?.eventType;
  const data = event.body?.data;
  if (eventType && data) {
    const sortedData = sortObjectKeys(data);
    const candidates = [
      JSON.stringify({ event: eventType, payload: data }),
      JSON.stringify({ payload: data, event: eventType }),
      JSON.stringify({ event: eventType, payload: sortedData }),
      JSON.stringify({ payload: sortedData, event: eventType }),
    ];
    for (const candidate of candidates) {
      if (safeHexEqual(hmacHex(candidate, secret), sig)) {
        return true;
      }
    }
  }

  return false;
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  let parsedBody: ReceivedWebhookEvent["body"] = {};
  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    parsedBody = { raw: rawBody };
  }

  const headersObj: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headersObj[key] = value;
  });

  const entry: ReceivedWebhookEvent = {
    id: randomUUID(),
    receivedAt: new Date().toISOString(),
    signature: request.headers.get("x-rupixo-signature"),
    headers: headersObj,
    body: parsedBody,
    rawBody,
  };

  const store = getEventStore();
  store.unshift(entry);
  if (store.length > MAX_EVENTS) {
    store.length = MAX_EVENTS;
  }

  return NextResponse.json({ received: true, id: entry.id }, { status: 200 });
}

export async function GET(request: NextRequest) {
  const secret = request.nextUrl.searchParams.get("secret") || "";
  const store = getEventStore();

  const events = store.map((ev) => ({
    ...ev,
    signatureValid: secret ? verifySignature(ev, secret) : null,
  }));

  return NextResponse.json({ events });
}

export async function DELETE() {
  const store = getEventStore();
  store.length = 0;
  return NextResponse.json({ cleared: true });
}
