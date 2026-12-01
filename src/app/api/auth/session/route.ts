import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/session";

export async function GET() {
  const user = getServerSession();
  if (!user) {
    return NextResponse.json({ ok: false, user: null }, { status: 401 });
  }
  return NextResponse.json({ ok: true, user });
}
