import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

const SESSION_COOKIE = "xmas_session";
const MEMBER_COOKIE = "xmas_member_id";
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 90; // 90 days

function getSecretKey(): Uint8Array {
  const raw =
    process.env.AUTH_SECRET ||
    process.env.HOUSEHOLD_PIN ||
    "local-dev-xmas-present-tracker-secret-key";
  return new TextEncoder().encode(raw);
}

export function getConfiguredPin(): string {
  return (process.env.HOUSEHOLD_PIN || "1225").trim();
}

export function getSecurityWarnings(): string[] {
  const warnings: string[] = [];
  if (process.env.NODE_ENV === "production") {
    if (!process.env.HOUSEHOLD_PIN) {
      warnings.push("HOUSEHOLD_PIN is not set in Vercel env vars (currently using default 1225).");
    }
    if (!process.env.AUTH_SECRET) {
      warnings.push("AUTH_SECRET is not set in Vercel env vars.");
    }
  }
  return warnings;
}

export function verifyPinMatch(candidate: string): boolean {
  const expected = Buffer.from(getConfiguredPin(), "utf8");
  const actual = Buffer.from(candidate.trim(), "utf8");
  if (expected.length !== actual.length || expected.length === 0) {
    return false;
  }
  return timingSafeEqual(expected, actual);
}

export async function createSessionCookie(): Promise<void> {
  const token = await new SignJWT({ unlocked: true })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("90d")
    .sign(getSecretKey());

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function isSessionUnlocked(): Promise<boolean> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    return payload.unlocked === true;
  } catch {
    return false;
  }
}

export async function getActiveMemberIdCookie(): Promise<string | null> {
  const store = await cookies();
  return store.get(MEMBER_COOKIE)?.value || null;
}

export async function setActiveMemberIdCookie(memberId: string): Promise<void> {
  const store = await cookies();
  store.set(MEMBER_COOKIE, memberId, {
    httpOnly: false,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  });
}
