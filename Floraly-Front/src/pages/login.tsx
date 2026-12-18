import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { ApiError } from "@/api/client";
import { useAuth } from "@/auth/auth-context";
import { PasswordInput } from "@/components/auth/password-input";
import { getSafeCallbackUrl } from "@/lib/safe-callback-url";

type Desafio = {
  token: string;
  maskedEmail: string;
  venceEn: number; // marca de tiempo (ms) en que vence el código
  reenvioEn: number; // marca de tiempo (ms) desde la que se puede reenviar
};

const fieldClass =
  "mt-1.5 min-h-11 w-full rounded-xl border border-sand px-3.5 text-sm outline-none focus:border-gold focus:ring-2 focus:ring-gold/20";
const primaryButton =
  "min-h-11 w-full rounded-full gold-btn-ref px-4 text-xs uppercase tracking-widest font-semibold text-white disabled:opacity-60";
const linkButton =
  "font-semibold text-gold-dark underline underline-offset-4 disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50";

function formatoTiempo(segundos: number) {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function mensajeDeError(e: unknown, porDefecto: string) {
  if (e instanceof TypeError) return "No se pudo conectar con el servidor. Revisá tu conexión e intentá nuevamente.";
  if (e instanceof Error && e.message) return e.message;
  return porDefecto;
}

export default function LoginPage() {
  const [searchParams] = useSearchParams();
  const callbackUrl = getSafeCallbackUrl(searchParams.get("callbackUrl") ?? undefined);
  const { login, verifyCode, resendCode } = useAuth();
  const navigate = useNavigate();

  const [desafio, setDesafio] = useState<Desafio | null>(null);
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [loading, setLoading] = useState(false);
  const [reenviando, setReenviando] = useState(false);
  const [ahora, setAhora] = useState(() => Date.now());

  // Reloj de 1 segundo para las cuentas regresivas (vencimiento y reenvío).
  useEffect(() => {
    if (!desafio) return;
    const id = window.setInterval(() => setAhora(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [desafio]);

  const segundosParaVencer = desafio ? Math.max(0, Math.ceil((desafio.venceEn - ahora) / 1000)) : 0;
  const segundosParaReenviar = desafio ? Math.max(0, Math.ceil((desafio.reenvioEn - ahora) / 1000)) : 0;
  const codigoVencido = Boolean(desafio) && segundosParaVencer === 0;

  function volverAlPrimerPaso(mensaje = "") {
    setDesafio(null);
    setCodigo("");
    setAviso("");
    setError(mensaje);
  }

  // Paso 1: email + contraseña
  async function enviarCredenciales(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setAviso("");

    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    setLoading(true);

    try {
      const r = await login(email, password);
      const t = Date.now();
      setAhora(t);
      setCodigo("");
      setDesafio({
        token: r.challengeToken,
        maskedEmail: r.maskedEmail,
        venceEn: t + r.expiresIn * 1000,
        reenvioEn: t + r.resendAvailableIn * 1000,
      });
    } catch (e) {
      setError(mensajeDeError(e, "No se pudo iniciar sesión."));
    } finally {
      setLoading(false);
    }
  }

  // Paso 2: código de 6 dígitos
  async function enviarCodigo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!desafio || codigoVencido) return;
    setError("");
    setAviso("");
    setLoading(true);

    try {
      await verifyCode(desafio.token, codigo);
      navigate(callbackUrl);
    } catch (e) {
      const mensaje = mensajeDeError(e, "No se pudo verificar el código.");
      const sinIntentos = e instanceof ApiError && (e.status === 410 || e.status === 429);
      if (sinIntentos || /máximo de intentos/i.test(mensaje)) {
        volverAlPrimerPaso(mensaje);
      } else {
        setCodigo("");
        setError(mensaje);
      }
    } finally {
      setLoading(false);
    }
  }

  async function reenviar() {
    if (!desafio || segundosParaReenviar > 0 || codigoVencido) return;
    setError("");
    setAviso("");
    setReenviando(true);

    try {
      const r = await resendCode(desafio.token);
      const t = Date.now();
      setAhora(t);
      setCodigo("");
      setDesafio({ ...desafio, venceEn: t + r.expiresIn * 1000, reenvioEn: t + r.resendAvailableIn * 1000 });
      setAviso("Te enviamos un código nuevo. El anterior dejó de ser válido.");
    } catch (e) {
      const mensaje = mensajeDeError(e, "No se pudo reenviar el código.");
      const terminal =
        e instanceof ApiError && (e.status === 410 || e.status === 503 || /máximo de reenv/i.test(mensaje));
      if (terminal) volverAlPrimerPaso(mensaje);
      else setError(mensaje);
    } finally {
      setReenviando(false);
    }
  }

  const registrationHref =
    callbackUrl === "/" ? "/registro" : `/registro?callbackUrl=${encodeURIComponent(callbackUrl)}`;

  return (
    <main className="tienda-ref min-h-screen bg-cream px-4 py-10 text-bark sm:px-8 sm:py-14">
      <div className="mx-auto max-w-md rounded-3xl border border-sand bg-[#FFF8F2] p-6 shadow-[0_4px_24px_rgba(44,24,16,0.08)] sm:p-8">
        <Link to="/" className="text-xs font-semibold uppercase tracking-widest text-gold-dark transition hover:text-gold">
          ← Volver a Floraly
        </Link>

        {!desafio ? (
          <>
            <h1 className="mt-5 text-3xl font-bold italic tracking-tight">Ingresar</h1>
            <p className="mt-2 text-sm text-cocoa">Iniciá sesión para continuar con tu cuenta.</p>

            <form onSubmit={enviarCredenciales} className="mt-6 space-y-4">
              {error ? (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  {error}
                </p>
              ) : null}
              <div>
                <label htmlFor="email" className="text-sm font-semibold text-bark">Email</label>
                <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} className={fieldClass} />
              </div>
              <div>
                <label htmlFor="password" className="text-sm font-semibold text-bark">Contraseña</label>
                <PasswordInput id="password" name="password" autoComplete="current-password" required />
                <p className="mt-2 text-right text-sm">
                  <Link to="/recuperar-contrasena" className="font-semibold text-gold-dark underline underline-offset-4">
                    ¿Olvidaste tu contraseña?
                  </Link>
                </p>
              </div>
              <button type="submit" disabled={loading} className={primaryButton}>
                {loading ? "Verificando…" : "Continuar"}
              </button>
              <p className="text-center text-sm text-cocoa">
                ¿No tenés cuenta?{" "}
                <Link to={registrationHref} className="font-semibold text-gold-dark underline underline-offset-4">
                  Registrate
                </Link>
              </p>
            </form>
          </>
        ) : (
          <>
            <h1 className="mt-5 text-3xl font-bold italic tracking-tight">Verificá tu identidad</h1>
            <p className="mt-2 text-sm text-cocoa">
              Te enviamos un código de 6 dígitos a <strong className="text-bark">{desafio.maskedEmail}</strong>.
            </p>

            <form onSubmit={enviarCodigo} className="mt-6 space-y-4">
              {error ? (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  {error}
                </p>
              ) : null}
              {aviso ? (
                <p role="status" className="rounded-xl border border-sand bg-petal px-4 py-3 text-sm text-bark">
                  {aviso}
                </p>
              ) : null}

              <div>
                <label htmlFor="codigo" className="text-sm font-semibold text-bark">Código de verificación</label>
                <input
                  id="codigo"
                  name="codigo"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  maxLength={6}
                  pattern="\d{6}"
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  disabled={codigoVencido}
                  placeholder="000000"
                  className={`${fieldClass} text-center text-xl tracking-[0.5em]`}
                />
                <p className="mt-2 text-xs text-cocoa">
                  {codigoVencido
                    ? "El código venció. Volvé a iniciar sesión para recibir uno nuevo."
                    : `El código vence en ${formatoTiempo(segundosParaVencer)}.`}
                </p>
              </div>

              <button type="submit" disabled={loading || codigo.length !== 6 || codigoVencido} className={primaryButton}>
                {loading ? "Verificando…" : "Verificar e ingresar"}
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <button
                  type="button"
                  onClick={reenviar}
                  disabled={segundosParaReenviar > 0 || reenviando || codigoVencido}
                  className={linkButton}
                >
                  {reenviando
                    ? "Reenviando…"
                    : segundosParaReenviar > 0
                      ? `Reenviar código (${segundosParaReenviar} s)`
                      : "Reenviar código"}
                </button>
                <button type="button" onClick={() => volverAlPrimerPaso()} className={linkButton}>
                  Usar otra cuenta
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
