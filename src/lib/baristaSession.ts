import crypto from "crypto";
import { cookies } from "next/headers";

export const BARISTA_COOKIE = "like_barista_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 90; // 90 days

function getSecret(): string {
  return (
    process.env.BARISTA_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "dev-fallback-secret-change-in-production"
  );
}

export function validatePinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export function hashPin(pin: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(`pin:v1:${pin}`)
    .digest("hex");
}

export function signBaristaSession(baristaId: string): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE;
  const payload = `${baristaId}.${exp}`;
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(`sess:v1:${payload}`)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyBaristaSession(token: string | undefined): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [baristaId, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!baristaId || !Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  const expected = crypto
    .createHmac("sha256", getSecret())
    .update(`sess:v1:${baristaId}.${expStr}`)
    .digest("base64url");

  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }

  return baristaId;
}

export async function getSessionBaristaId(): Promise<string | null> {
  const store = await cookies();
  const token = store.get(BARISTA_COOKIE)?.value;
  return verifyBaristaSession(token);
}

export function buildSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE,
  };
}

// Lightweight per-IP rate limiter for PIN attempts
const attempts = new Map<string, { count: number; resetAt: number }>();

export function checkPinRateLimit(ip: string): {
  allowed: boolean;
  retryAfterSec?: number;
} {
  const now = Date.now();
  const rec = attempts.get(ip);
  if (!rec || rec.resetAt <= now) {
    return { allowed: true };
  }
  if (rec.count >= 6) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((rec.resetAt - now) / 1000),
    };
  }
  return { allowed: true };
}

export function recordFailedPin(ip: string): void {
  const now = Date.now();
  const rec = attempts.get(ip);
  if (!rec || rec.resetAt <= now) {
    attempts.set(ip, { count: 1, resetAt: now + 60_000 });
  } else {
    rec.count += 1;
  }
}

export function clearFailedPin(ip: string): void {
  attempts.delete(ip);
}
