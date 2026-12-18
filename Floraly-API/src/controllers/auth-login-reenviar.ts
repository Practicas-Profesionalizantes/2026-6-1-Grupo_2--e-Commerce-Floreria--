import { prisma } from "@/lib/prisma";
import { sendMail } from "@/lib/mailer";
import { createLoginCode, hashChallengeToken, hashLoginCode, LOGIN_CODE_TTL_MS, LOGIN_MAX_RESENDS, LOGIN_RESEND_COOLDOWN_MS } from "@/lib/login-challenge";

type ResendRow = { id: number; reenvios: number; intentos: number; expiraEn: Date; usadoEn: Date | null; proximoReenvioEn: Date; usuarioNombre: string; usuarioEmail: string; usuarioActivo: boolean };

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const challengeToken = typeof body?.challengeToken === "string" ? body.challengeToken : "";
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(challengeToken)) return Response.json({ error: "La solicitud no es válida." }, { status: 400 });

  const filas = await prisma.$queryRaw<ResendRow[]>`
    SELECT d."id", d."reenvios", d."intentos", d."expiraEn", d."usadoEn", d."proximoReenvioEn",
           u."nombre" AS "usuarioNombre", u."email" AS "usuarioEmail", u."activo" AS "usuarioActivo"
    FROM "desafios_login" d INNER JOIN "usuarios" u ON u."id" = d."usuarioId"
    WHERE d."tokenHash" = ${hashChallengeToken(challengeToken)} LIMIT 1
  `;
  const desafio = filas[0];
  const ahora = new Date();
  if (!desafio || desafio.usadoEn || desafio.expiraEn <= ahora || !desafio.usuarioActivo) return Response.json({ error: "La solicitud venció. Volvé a iniciar sesión." }, { status: 410 });
  if (desafio.reenvios >= LOGIN_MAX_RESENDS) return Response.json({ error: "Alcanzaste el máximo de reenvíos. Volvé a iniciar sesión más tarde." }, { status: 429 });
  if (desafio.proximoReenvioEn > ahora) {
    const retryAfter = Math.ceil((desafio.proximoReenvioEn.getTime() - ahora.getTime()) / 1000);
    return Response.json({ error: `Esperá ${retryAfter} segundos antes de solicitar otro código.`, retryAfter }, { status: 429 });
  }

  const codigo = createLoginCode();
  const expiracion = new Date(ahora.getTime() + LOGIN_CODE_TTL_MS);
  const actualizado = await prisma.$executeRaw`
    UPDATE "desafios_login"
    SET "codigoHash" = ${hashLoginCode(challengeToken, codigo)}, "intentos" = 0,
        "reenvios" = "reenvios" + 1, "expiraEn" = ${expiracion},
        "proximoReenvioEn" = ${new Date(ahora.getTime() + LOGIN_RESEND_COOLDOWN_MS)}
    WHERE "id" = ${desafio.id} AND "usadoEn" IS NULL AND "expiraEn" > ${ahora}
      AND "proximoReenvioEn" <= ${ahora} AND "reenvios" < ${LOGIN_MAX_RESENDS}
  `;
  if (!actualizado) return Response.json({ error: "No se pudo reenviar el código. Volvé a intentarlo." }, { status: 409 });

  try {
    const enviado = await sendMail({
      to: desafio.usuarioEmail, subject: "Tu nuevo código para ingresar a Floraly",
      text: `Hola ${desafio.usuarioNombre},\n\nTu nuevo código de seguridad para iniciar sesión en Floraly es: ${codigo}\n\nVence en 5 minutos. El código anterior dejó de ser válido.\n\nEquipo Floraly.`,
      html: `<p>Hola ${desafio.usuarioNombre},</p><p>Tu nuevo código de seguridad para iniciar sesión en Floraly es:</p><p style="font-size:30px;font-weight:700;letter-spacing:8px">${codigo}</p><p>Vence en 5 minutos. El código anterior dejó de ser válido.</p><p>Equipo Floraly.</p>`,
    });
    if (!enviado && process.env.NODE_ENV === "production") throw new Error("El proveedor de correo no confirmó el envío.");
  } catch (error) {
    await prisma.$executeRaw`UPDATE "desafios_login" SET "usadoEn" = ${new Date()} WHERE "id" = ${desafio.id} AND "usadoEn" IS NULL`.catch(() => undefined);
    console.error("No se pudo reenviar el código de inicio de sesión:", error);
    return Response.json({ error: "No pudimos enviar el código. Volvé a iniciar sesión más tarde." }, { status: 503 });
  }
  return Response.json({ ok: true, expiresIn: LOGIN_CODE_TTL_MS / 1000, resendAvailableIn: LOGIN_RESEND_COOLDOWN_MS / 1000 });
}
