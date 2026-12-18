const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const respuesta = await fetch(`${API_URL}${ruta}`, {
    ...opciones,
    credentials: "include",
    headers: { ...(opciones.body instanceof FormData ? {} : { "Content-Type": "application/json" }), ...opciones.headers },
  });

  const datos = await respuesta.json().catch(() => null);

  if (!respuesta.ok) {
    throw new ApiError(datos?.error ?? "No se pudo completar la solicitud.", respuesta.status);
  }

  return datos as T;
}
