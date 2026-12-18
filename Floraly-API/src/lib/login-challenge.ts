import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

export const LOGIN_CODE_TTL_MS = 5 * 60 * 1000;
export const LOGIN_RESEND_COOLDOWN_MS = 60 * 1000;
export const LOGIN_MAX_ATTEMPTS = 5;
export const LOGIN_MAX_RESENDS = 5;
export const LOGIN_MAX_CHALLENGES_PER_WINDOW = 5;
export const LOGIN_RATE_WINDOW_MS = 15 * 60 * 1000;

export function createLoginCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function createChallengeToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashChallengeToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function hashLoginCode(token: string, code: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("Falta JWT_SECRET para proteger los códigos de inicio de sesión.");
  return createHmac("sha256", secret).update(`floraly-login-code:${token}:${code}`).digest("hex");
}

export function verifyLoginCode(token: string, code: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashLoginCode(token, code), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  const visible = local.length <= 2 ? local[0] ?? "" : local.slice(0, 2);
  return `${visible}${"*".repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}
