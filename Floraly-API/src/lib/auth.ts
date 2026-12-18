import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import { prisma } from "@/lib/prisma";
import { getCurrentRequest } from "@/lib/request-context";

export const COOKIE_NAME = "floraly_token";
const CLIENT_SESSION_SECONDS = 60 * 60 * 24 * 7;
const ADMIN_SESSION_SECONDS = 60 * 60 * 8;

export function getSessionDurationSeconds(user: Pick<SessionUser, "role">): number {
  return user.role === "Administrador" ? ADMIN_SESSION_SECONDS : CLIENT_SESSION_SECONDS;
}

export type SessionUser = { id: string; name: string; email: string; role: string };

function getSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("Falta JWT_SECRET en el .env");
  return secret;
}

export function signToken(user: SessionUser): string {
  return jwt.sign({ name: user.name, email: user.email, role: user.role }, getSecret(), {
    subject: user.id,
    expiresIn: getSessionDurationSeconds(user),
  });
}

export function buildCookie(token: string, maxAge = CLIENT_SESSION_SECONDS): string {
  const partes = [`${COOKIE_NAME}=${token}`, "Path=/", "HttpOnly", `Max-Age=${maxAge}`, "SameSite=Lax"];
  if (process.env.NODE_ENV === "production") partes.push("Secure");
  return partes.join("; ");
}

function readToken(request: Request): string | null {
  const cookies = request.headers.get("cookie") ?? "";
  for (const par of cookies.split(";")) {
    const i = par.indexOf("=");
    if (i !== -1 && par.slice(0, i).trim() === COOKIE_NAME) {
      return par.slice(i + 1).trim() || null;
    }
  }
  return null;
}

// Devuelve { user: { id, name, email, role } } o null, igual que antes.
export async function auth() {
  const request = getCurrentRequest();
  const token = request ? readToken(request) : null;
  if (!token) return null;

  try {
    const p = jwt.verify(token, getSecret());
    if (typeof p === "string" || !p.sub) return null;
    return {
      user: {
        id: String(p.sub),
        name: String(p.name ?? ""),
        email: String(p.email ?? ""),
        role: String(p.role ?? ""),
      },
    };
  } catch {
    return null;
  }
}

export async function verifyCredentials(email: string, password: string): Promise<SessionUser | null> {
  const u = await prisma.usuario.findUnique({
    where: { email },
    select: { id: true, nombre: true, email: true, contrasenaHash: true, activo: true, rol: { select: { nombre: true } } },
  });
  if (!u || !u.activo) return null;
  if (!(await bcrypt.compare(password, u.contrasenaHash))) return null;
  return { id: String(u.id), name: u.nombre, email: u.email, role: u.rol.nombre };
}