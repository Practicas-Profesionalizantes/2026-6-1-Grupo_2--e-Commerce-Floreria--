const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api";

export function apiFetch(ruta: string, opciones: RequestInit = {}): Promise<Response> {
  return fetch(`${API_URL}${ruta}`, { ...opciones, credentials: "include" });
}