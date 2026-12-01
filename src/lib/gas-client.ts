export interface GasResponse<T = Record<string, unknown>> {
  ok: boolean;
  error?: string;
  code?: string;
  [key: string]: unknown;
}

export async function callGas<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown> = {},
  actorUserId?: string
): Promise<GasResponse & T> {
  const gasUrl = process.env.GAS_WEBAPP_URL;
  const apiSecret = process.env.GAS_API_SECRET || "";

  if (!gasUrl || gasUrl.includes("YOUR_DEPLOYMENT_ID")) {
    return {
      ok: false,
      error:
        "GAS_WEBAPP_URL belum dikonfigurasi di environment variables (.env.local / Vercel). Silakan isi URL Web App Google Apps Script.",
    } as GasResponse & T;
  }

  const res = await fetch(gasUrl, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8",
    },
    body: JSON.stringify({
      action,
      apiSecret,
      actorUserId: actorUserId || "",
      payload,
    }),
    redirect: "follow",
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Koneksi ke Google Apps Script gagal (HTTP ${res.status}).`);
  }

  const text = await res.text();
  try {
    return JSON.parse(text) as GasResponse & T;
  } catch {
    throw new Error("Respons Google Apps Script bukan JSON valid. Pastikan Web App dideploy dengan akses 'Anyone'.");
  }
}
