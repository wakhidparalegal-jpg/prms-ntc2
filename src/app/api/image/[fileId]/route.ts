import { NextResponse } from "next/server";
import { callGas } from "@/lib/gas-client";
import { getServerSession } from "@/lib/session";

export async function GET(
  req: Request,
  context: { params: { fileId: string } }
) {
  try {
    const user = getServerSession();
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const fileId = context.params.fileId;
    if (!fileId) {
      return NextResponse.json({ ok: false, error: "File ID required" }, { status: 400 });
    }

    const res = await callGas<{
      base64?: string;
      mimeType?: string;
      fileName?: string;
    }>("getDriveImage", { fileId }, user.userId);

    if (!res.ok || !res.base64) {
      return NextResponse.json(
        { ok: false, error: res.error || "Gambar tidak ditemukan." },
        { status: 404 }
      );
    }

    const url = new URL(req.url);
    const download = url.searchParams.get("download") === "1";
    const buffer = Buffer.from(res.base64, "base64");
    const safeName = (res.fileName || "image.jpg").replace(/[^a-zA-Z0-9._-]/g, "_");

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": res.mimeType || "image/jpeg",
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeName}"`,
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memuat gambar." },
      { status: 500 }
    );
  }
}
