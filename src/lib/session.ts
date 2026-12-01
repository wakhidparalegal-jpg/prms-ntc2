import crypto from "crypto";
import { cookies } from "next/headers";
import type { SessionUser } from "@/types/prms";

const COOKIE_NAME = "prms_session";
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

interface SessionPayload {
  user: SessionUser;
  exp: number;
}

function getSecret(): string {
  const secret = process.env.SESSION_SECRET || process.env.GAS_API_SECRET || "prms-dev-fallback-secret-change-in-prod";
  return secret;
}

function signPayload(encoded: string): string {
  return crypto.createHmac("sha256", getSecret()).update(encoded).digest("base64url");
}

export function createSessionToken(user: SessionUser): string {
  const payload: SessionPayload = {
    user,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(encoded);
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, sig] = parts;
  const expectedSig = signPayload(encoded);

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.exp || parsed.exp < Date.now() || !parsed.user?.userId) {
      return null;
    }
    return parsed.user;
  } catch {
    return null;
  }
}

export function getServerSession(): SessionUser | null {
  const cookieStore = cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function setSessionCookie(user: SessionUser): void {
  const token = createSessionToken(user);
  cookies().set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  });
}

export function clearSessionCookie(): void {
  cookies().set(COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
