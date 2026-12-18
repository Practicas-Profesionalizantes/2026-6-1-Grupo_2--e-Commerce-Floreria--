import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";

import { api } from "@/api/client";

export type AuthUser = { id: string; name: string; email: string; role: string };

// Respuesta del primer paso del login (credenciales correctas, falta el código).
export type LoginChallenge = {
  challengeToken: string;
  maskedEmail: string;
  expiresIn: number; // segundos hasta que vence el código
  resendAvailableIn: number; // segundos hasta poder reenviar
};

type ResendResult = { expiresIn: number; resendAvailableIn: number };

type AuthState = {
  user: AuthUser | null;
  loading: boolean;
  /** Paso 1: valida email y contraseña y envía el código por correo. */
  login: (email: string, password: string) => Promise<LoginChallenge>;
  /** Paso 2: valida el código y abre la sesión. */
  verifyCode: (challengeToken: string, code: string) => Promise<AuthUser>;
  resendCode: (challengeToken: string) => Promise<ResendResult>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<{ user: AuthUser }>("/auth/me")
      .then((r) => setUser(r.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const r = await api<LoginChallenge & { requiresTwoFactor?: boolean }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    if (!r.requiresTwoFactor || !r.challengeToken) {
      throw new Error("No se pudo iniciar la verificación en dos pasos.");
    }
    return r;
  }, []);

  const verifyCode = useCallback(async (challengeToken: string, code: string) => {
    const r = await api<{ user: AuthUser }>("/auth/login/verificar", {
      method: "POST",
      body: JSON.stringify({ challengeToken, code }),
    });
    setUser(r.user);
    return r.user;
  }, []);

  const resendCode = useCallback(async (challengeToken: string) => {
    return api<ResendResult>("/auth/login/reenviar", {
      method: "POST",
      body: JSON.stringify({ challengeToken }),
    });
  }, []);

  const logout = useCallback(async () => {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, verifyCode, resendCode, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
