import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { api } from "@/api/client";
import { PasswordInput } from "@/components/auth/password-input";
import { getSafeCallbackUrl } from "@/lib/safe-callback-url";

const fieldClassName =
  "mt-1.5 min-h-11 w-full rounded-xl border border-sand px-3.5 text-sm outline-none focus:border-gold focus:ring-2 focus:ring-gold/20";

export default function RegistroPage() {
  const [searchParams] = useSearchParams();
  const callbackUrl = getSafeCallbackUrl(searchParams.get("callbackUrl") ?? undefined);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const loginHref =
    callbackUrl === "/" ? "/login" : `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const nombre = String(form.get("nombre") ?? "").trim();
    const apellido = String(form.get("apellido") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const confirmPassword = String(form.get("confirmPassword") ?? "");

    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setLoading(true);
    try {
      await api("/auth/registro", {
        method: "POST",
        body: JSON.stringify({ nombre, apellido, email, password }),
      });
      formElement.reset();
      setSuccess("Cuenta creada correctamente.");
    } catch (e) {
      setError(
        e instanceof TypeError
          ? "No se pudo conectar con el servidor."
          : e instanceof Error
            ? e.message
            : "No se pudo completar el registro.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="tienda-ref min-h-screen bg-cream px-4 py-10 text-bark sm:px-8 sm:py-14">
      <div className="mx-auto max-w-md rounded-3xl border border-sand bg-[#FFF8F2] p-6 shadow-[0_4px_24px_rgba(44,24,16,0.08)] sm:p-8">
        <Link to="/" className="text-xs font-semibold uppercase tracking-widest text-gold-dark transition hover:text-gold">
          ← Volver a Floraly
        </Link>
        <h1 className="mt-5 text-3xl font-bold italic tracking-tight">Crear cuenta</h1>
        <p className="mt-2 text-sm text-cocoa">Registrate para guardar tus datos de compra.</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {error ? (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </p>
          ) : null}
          {success ? (
            <p role="status" className="rounded-xl border border-sand bg-petal px-4 py-3 text-sm text-bark">
              {success}{" "}
              <Link to={loginHref} className="font-semibold underline underline-offset-4">Iniciar sesión</Link>
            </p>
          ) : null}

          <div>
            <label htmlFor="nombre" className="text-sm font-semibold text-bark">Nombre</label>
            <input id="nombre" name="nombre" type="text" autoComplete="given-name" required maxLength={100} className={fieldClassName} />
          </div>
          <div>
            <label htmlFor="apellido" className="text-sm font-semibold text-bark">Apellido</label>
            <input id="apellido" name="apellido" type="text" autoComplete="family-name" required maxLength={100} className={fieldClassName} />
          </div>
          <div>
            <label htmlFor="email" className="text-sm font-semibold text-bark">Email</label>
            <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} className={fieldClassName} />
          </div>
          <div>
            <label htmlFor="password" className="text-sm font-semibold text-bark">Contraseña</label>
            <PasswordInput id="password" name="password" autoComplete="new-password" required minLength={12} maxLength={72} />
            <p className="mt-1.5 text-xs text-cocoa">Usá al menos 12 caracteres.</p>
          </div>
          <div>
            <label htmlFor="confirmPassword" className="text-sm font-semibold text-bark">Confirmar contraseña</label>
            <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" required minLength={12} maxLength={72} />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="min-h-11 w-full rounded-full gold-btn-ref px-4 text-xs uppercase tracking-widest font-semibold text-white disabled:opacity-60"
          >
            {loading ? "Creando cuenta…" : "Crear cuenta"}
          </button>
          <p className="text-center text-sm text-cocoa">
            ¿Ya tenés cuenta?{" "}
            <Link to={loginHref} className="font-semibold text-gold-dark underline underline-offset-4">
              Iniciar sesión
            </Link>
          </p>
        </form>
      </div>
    </main>
  );
}