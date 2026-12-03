import { NextResponse } from "next/server";
import { callGas } from "@/lib/gas-client";
import { clearSessionCookie, getServerSession } from "@/lib/session";

const BLOCKED_PROXY_ACTIONS = new Set(["login"]);
const PUBLIC_GL_ACTIONS = new Set([
  "getMasterData",
  "getWarmupBundle",
  "getDashboardData",
  "checkExistingReport",
  "createOrAppendReport",
  "uploadReportImage",
  "getMonitoringData",
  "getReportDetail",
  "getReportHistory",
  "getComplianceAnalytics",
  "getNotifications",
  "getDriveImage",
]);

function isPublicGlAllowed(action: string, payload: Record<string, unknown>): boolean {
  if (PUBLIC_GL_ACTIONS.has(action)) return true;
  if (action === "crudSchedule" && payload?.op === "list") return true;
  return false;
}

export async function POST(req: Request) {
  try {
    const user = getServerSession();
    const body = (await req.json()) as {
      action?: string;
      payload?: Record<string, unknown>;
    };

    const action = (body.action || "").trim();
    const payload = body.payload || {};
    if (!action || BLOCKED_PROXY_ACTIONS.has(action)) {
      return NextResponse.json(
        { ok: false, error: "Action tidak valid." },
        { status: 400 }
      );
    }

    if (!user && !isPublicGlAllowed(action, payload)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Fitur ini hanya tersedia untuk Admin. Silakan Login Admin.",
          code: "UNAUTHORIZED",
        },
        { status: 401 }
      );
    }

    const actorUserId = user ? user.userId : "PUBLIC-GL";
    const result = await callGas(action, payload, actorUserId);
    if (result.code === "UNAUTHORIZED") {
      if (user) clearSessionCookie();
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
