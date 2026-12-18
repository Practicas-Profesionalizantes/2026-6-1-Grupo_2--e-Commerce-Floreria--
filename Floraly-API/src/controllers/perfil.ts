import { verificarCliente } from "@/lib/auth-utils";
import { normalizeTelefono } from "@/lib/contacto-validation";
import { prisma } from "@/lib/prisma";

// Perfil del cliente: datos personales (nombre, apellido, teléfono).
// El email no se puede cambiar desde acá porque es el dato con el que inicia sesión.

export async function GET() {
  const auth = await verificarCliente();
  if (!auth.autorizado) return auth.respuesta;
  const usuario = await prisma.usuario.findUnique({
    where: { id: Number(auth.usuario.id) },
    select: { nombre: true, apellido: true, email: true, telefono: true, fechaRegistro: true },
  });
  if (!usuario) return Response.json({ error: "No se encontró tu cuenta." }, { status: 404 });
  return Response.json({
    nombre: usuario.nombre,
    apellido: usuario.apellido,
    email: usuario.email,
    telefono: usuario.telefono ?? "",
    fechaRegistro: usuario.fechaRegistro.toISOString(),
  });
}

// Valida un nombre o apellido: texto no vacío de hasta 100 caracteres
function textoValido(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim();
  return limpio.length > 0 && limpio.length <= 100 ? limpio : null;
}

export async function PATCH(request: Request) {
  const auth = await verificarCliente();
  if (!auth.autorizado) return auth.respuesta;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ error: "Datos inválidos." }, { status: 400 });
  }
  if (Object.keys(body).some((k) => !["nombre", "apellido", "telefono"].includes(k)) || Object.keys(body).length === 0) {
    return Response.json({ error: "Datos inválidos." }, { status: 400 });
  }

  // Solo se actualizan los campos que llegaron
  const data: { nombre?: string; apellido?: string; telefono?: string | null } = {};

  if ("nombre" in body) {
    const nombre = textoValido(body.nombre);
    if (!nombre) return Response.json({ error: "Ingresá tu nombre." }, { status: 400 });
    data.nombre = nombre;
  }
  if ("apellido" in body) {
    const apellido = textoValido(body.apellido);
    if (!apellido) return Response.json({ error: "Ingresá tu apellido." }, { status: 400 });
    data.apellido = apellido;
  }
  if ("telefono" in body) {
    if (typeof body.telefono !== "string") return Response.json({ error: "Datos inválidos." }, { status: 400 });
    const telefono = body.telefono.trim() === "" ? null : normalizeTelefono(body.telefono);
    if (body.telefono.trim() !== "" && telefono === null) {
      return Response.json({ error: "Usá el formato +54 9 11 1234 5678." }, { status: 400 });
    }
    data.telefono = telefono;
  }

  await prisma.usuario.update({ where: { id: Number(auth.usuario.id) }, data });
  return Response.json({ ok: true });
}
