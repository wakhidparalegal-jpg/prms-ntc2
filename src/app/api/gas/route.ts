import { NextResponse } from "next/server";
import { callGas } from "@/lib/gas-client";
import { clearSessionCookie, getServerSession } from "@/lib/session";

const BLOCKED_PROXY_ACTIONS = new Set(["login"]);

export async function POST(req: Request) {
  try {
    const user = getServerSession();
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Sesi berakhir. Silakan login kembali.", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    const body = (await req.json()) as {
      action?: string;
      payload?: Record<string, unknown>;
    };

    const action = (body.action || "").trim();
    if (!action || BLOCKED_PROXY_ACTIONS.has(action)) {
      return NextResponse.json(
        { ok: false, error: "Action tidak valid." },
        { status: 400 }
      );
    }

    const result = await callGas(action, body.payload || {}, user.userId);
    if (result.code === "UNAUTHORIZED") {
      clearSessionCookie();
      return NextResponse.json(result, { status: 401 });
    }

    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal terhubung ke backend." },
      { status: 500 }
    );
  }
}
