import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { decodeJwtPayload, JWT_COOKIE_NAME } from "@/lib/server/gateway-config";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(JWT_COOKIE_NAME)?.value;
  if (!token) {
    return NextResponse.json({ authenticated: false, user: null }, { status: 200 });
  }

  const user = decodeJwtPayload(token);
  if (!user) {
    cookieStore.delete(JWT_COOKIE_NAME);
    return NextResponse.json({ authenticated: false, user: null }, { status: 200 });
  }

  return NextResponse.json({ authenticated: true, user }, { status: 200 });
}
