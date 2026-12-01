import { NextResponse } from "next/server";
import { callGas } from "@/lib/gas-client";
import { setSessionCookie } from "@/lib/session";
import type { SessionUser } from "@/types/prms";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: string; password?: string };
    const email = (body.email || "").trim();
    const password = body.password || "";

    if (!email || !password) {
      return NextResponse.json(
        { ok: false, error: "Email dan password wajib diisi." },
        { status: 400 }
      );
    }

    const result = await callGas<{ user?: SessionUser }>("login", { email, password });
    if (!result.ok || !result.user) {
      return NextResponse.json(
        { ok: false, error: result.error || "Login gagal." },
        { status: 401 }
      );
    }

    setSessionCookie(result.user);
    return NextResponse.json({ ok: true, user: result.user });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Terjadi kesalahan server." },
      { status: 500 }
    );
  }
}
