import { prisma } from "@/lib/prisma";
import { sendMail } from "@/lib/mailer";
import { buildCookie, verifyCredentials } from "@/lib/auth";
import {
  createChallengeToken, createLoginCode, hashChallengeToken, hashLoginCode,
  LOGIN_CODE_TTL_MS, LOGIN_MAX_CHALLENGES_PER_WINDOW, LOGIN_RATE_WINDOW_MS,
  LOGIN_RESEND_COOLDOWN_MS, maskEmail,
} from "@/lib/login-challenge";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";

  if (!email || email.length > 254 || !password) {
    return Response.json({ error: "Ingresá un email y una contraseña válidos." }, { status: 400, headers: { "Set-Cookie": buildCookie("", 0) } });
  }

  const usuario = await verifyCredentials(email, password);
  if (!usuario) {
    return Response.json({ error: "Email o contraseña incorrectos." }, { status: 401, headers: { "Set-Cookie": buildCookie("", 0) } });
  }

  const ahora = new Date();
  const desde = new Date(ahora.getTime() - LOGIN_RATE_WINDOW_MS);
  const conservarDesde = new Date(ahora.getTime() - 24 * 60 * 60 * 1000);
  await prisma.$executeRaw`DELETE FROM "desafios_login" WHERE "expiraEn" < ${conservarDesde}`;
  const conteo = await prisma.$queryRaw<{ cantidad: bigint }[]>`
    SELECT COUNT(*) AS cantidad FROM "desafios_login"
    WHERE "usuarioId" = ${Number(usuario.id)} AND "creadoEn" >= ${desde}
  `;
  if (Number(conteo[0]?.cantidad ?? 0) >= LOGIN_MAX_CHALLENGES_PER_WINDOW) {
    return Response.json(
      { error: "Se realizaron demasiadas solicitudes. Esperá unos minutos antes de intentar nuevamente." },
      { status: 429, headers: { "Set-Cookie": buildCookie("", 0) } },
    );
  }

  const challengeToken = createChallengeToken();
  const codigo = createLoginCode();
  const expiracion = new Date(ahora.getTime() + LOGIN_CODE_TTL_MS);
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      UPDATE "desafios_login" SET "usadoEn" = ${ahora}
      WHERE "usuarioId" = ${Number(usuario.id)} AND "usadoEn" IS NULL
    `;
    await tx.$executeRaw`
      INSERT INTO "desafios_login"
        ("usuarioId", "tokenHash", "codigoHash", "expiraEn", "proximoReenvioEn")
      VALUES
        (${Number(usuario.id)}, ${hashChallengeToken(challengeToken)}, ${hashLoginCode(challengeToken, codigo)},
         ${expiracion}, ${new Date(ahora.getTime() + LOGIN_RESEND_COOLDOWN_MS)})
    `;
  });

  try {
    const enviado = await sendMail({
      to: usuario.email,
      subject: "Tu código para ingresar a Floraly",
      text: `Hola ${usuario.name},\n\nTu código de seguridad para iniciar sesión en Floraly es: ${codigo}\n\nVence en 5 minutos. Si no intentaste ingresar, podés ignorar este correo.\n\nEquipo Floraly.`,
      html: `<p>Hola ${usuario.name},</p><p>Tu código de seguridad para iniciar sesión en Floraly es:</p><p style="font-size:30px;font-weight:700;letter-spacing:8px">${codigo}</p><p>Vence en 5 minutos. Si no intentaste ingresar, podés ignorar este correo.</p><p>Equipo Floraly.</p>`,
    });
    if (!enviado && process.env.NODE_ENV === "production") throw new Error("El proveedor de correo no confirmó el envío.");
  } catch (error) {
    await prisma.$executeRaw`DELETE FROM "desafios_login" WHERE "tokenHash" = ${hashChallengeToken(challengeToken)}`.catch(() => undefined);
    console.error("No se pudo enviar el código de inicio de sesión:", error);
    return Response.json({ error: "No pudimos enviar el código de verificación. Intentá nuevamente más tarde." }, { status: 503, headers: { "Set-Cookie": buildCookie("", 0) } });
  }

  return Response.json(
    { requiresTwoFactor: true, challengeToken, maskedEmail: maskEmail(usuario.email), expiresIn: LOGIN_CODE_TTL_MS / 1000, resendAvailableIn: LOGIN_RESEND_COOLDOWN_MS / 1000 },
    { headers: { "Set-Cookie": buildCookie("", 0) } },
  );
}
