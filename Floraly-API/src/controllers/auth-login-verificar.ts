import { prisma } from "@/lib/prisma";
import { sendMail } from "@/lib/mailer";
import { buildCookie, getSessionDurationSeconds, signToken } from "@/lib/auth";
import { hashChallengeToken, LOGIN_MAX_ATTEMPTS, verifyLoginCode } from "@/lib/login-challenge";

type ChallengeRow = {
  id: number; codigoHash: string; intentos: number; expiraEn: Date; usadoEn: Date | null;
  usuarioId: number; usuarioNombre: string; usuarioEmail: string; usuarioActivo: boolean; rolNombre: string;
};

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const challengeToken = typeof body?.challengeToken === "string" ? body.challengeToken : "";
  const codigo = typeof body?.code === "string" ? body.code : "";
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(challengeToken) || !/^\d{6}$/.test(codigo)) {
    return Response.json({ error: "El código o la solicitud no son válidos." }, { status: 400 });
  }

  const filas = await prisma.$queryRaw<ChallengeRow[]>`
    SELECT d."id", d."codigoHash", d."intentos", d."expiraEn", d."usadoEn",
           u."id" AS "usuarioId", u."nombre" AS "usuarioNombre", u."email" AS "usuarioEmail",
           u."activo" AS "usuarioActivo", r."nombre" AS "rolNombre"
    FROM "desafios_login" d
    INNER JOIN "usuarios" u ON u."id" = d."usuarioId"
    INNER JOIN "roles" r ON r."id" = u."rolId"
    WHERE d."tokenHash" = ${hashChallengeToken(challengeToken)}
    LIMIT 1
  `;
  const desafio = filas[0];
  const ahora = new Date();
  if (!desafio || desafio.usadoEn || desafio.expiraEn <= ahora) {
    return Response.json({ error: "El código venció o ya fue utilizado. Volvé a iniciar sesión." }, { status: 410 });
  }
  if (desafio.intentos >= LOGIN_MAX_ATTEMPTS) {
    return Response.json({ error: "Superaste el máximo de intentos. Volvé a iniciar sesión." }, { status: 429 });
  }
  if (!desafio.usuarioActivo) {
    await prisma.$executeRaw`UPDATE "desafios_login" SET "usadoEn" = ${ahora} WHERE "id" = ${desafio.id} AND "usadoEn" IS NULL`;
    return Response.json({ error: "La cuenta no está disponible." }, { status: 403 });
  }

  if (!verifyLoginCode(challengeToken, codigo, desafio.codigoHash)) {
    const actualizados = await prisma.$executeRaw`
      UPDATE "desafios_login" SET "intentos" = "intentos" + 1
      WHERE "id" = ${desafio.id} AND "usadoEn" IS NULL
        AND "expiraEn" > ${ahora} AND "intentos" < ${LOGIN_MAX_ATTEMPTS}
    `;
    const restantes = Math.max(0, LOGIN_MAX_ATTEMPTS - desafio.intentos - 1);
    return Response.json(
      { error: restantes ? `El código ingresado es incorrecto. Te quedan ${restantes} intentos.` : "El código ingresado es incorrecto. Superaste el máximo de intentos." },
      { status: actualizados ? 400 : 410 },
    );
  }

  const consumido = await prisma.$executeRaw`
    UPDATE "desafios_login" SET "usadoEn" = ${ahora}
    WHERE "id" = ${desafio.id} AND "usadoEn" IS NULL
      AND "expiraEn" > ${ahora} AND "intentos" < ${LOGIN_MAX_ATTEMPTS}
  `;
  if (!consumido) return Response.json({ error: "El código venció o ya fue utilizado. Volvé a iniciar sesión." }, { status: 410 });

  const usuario = { id: String(desafio.usuarioId), name: desafio.usuarioNombre, email: desafio.usuarioEmail, role: desafio.rolNombre };
  try {
    const enviado = await sendMail({
      to: usuario.email,
      subject: "Nuevo inicio de sesión en tu cuenta Floraly",
      text: `Hola ${usuario.name},\n\nSe inició sesión correctamente en tu cuenta de Floraly después de completar la verificación de seguridad.\n\nSi reconocés esta actividad, no necesitás hacer nada. Si no fuiste vos, te recomendamos cambiar tu contraseña.\n\nEquipo Floraly.`,
      html: `<p>Hola ${usuario.name},</p><p>Se inició sesión correctamente en tu cuenta de Floraly después de completar la verificación de seguridad.</p><p>Si reconocés esta actividad, no necesitás hacer nada. Si no fuiste vos, te recomendamos cambiar tu contraseña.</p><p>Equipo Floraly.</p>`,
    });
    if (!enviado) console.warn("No se pudo enviar la notificación de inicio de sesión.");
  } catch (error) {
    console.error("No se pudo enviar la notificación de inicio de sesión:", error);
  }

  const duracion = getSessionDurationSeconds(usuario);
  return Response.json({ user: usuario }, { headers: { "Set-Cookie": buildCookie(signToken(usuario), duracion) } });
}
