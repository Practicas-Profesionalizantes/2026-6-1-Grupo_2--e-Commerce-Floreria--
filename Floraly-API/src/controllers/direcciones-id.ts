import { verificarCliente } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { validateDireccionBody } from "@/lib/direccion-validation";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function parseDireccionId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) {
    return null;
  }

  const id = Number(value);
  return Number.isSafeInteger(id) && id <= 2_147_483_647 ? id : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  const autorizacion = await verificarCliente();
  if (!autorizacion.autorizado) {
    return autorizacion.respuesta;
  }

  const { id: rawId } = await context.params;
  const id = parseDireccionId(rawId);
  if (id === null) {
    return Response.json(
      { error: "El identificador de la dirección no es válido." },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "El cuerpo de la solicitud no es un JSON válido." },
      { status: 400 },
    );
  }

  // Si el cuerpo trae datos de una dirección (y no solo "activa"), se trata como edición
  if (typeof body === "object" && body !== null && !Array.isArray(body) && !("activa" in body)) {
    return editarDireccion(id, Number(autorizacion.usuario.id), body);
  }

  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    Object.keys(body).length !== 1 ||
    !("activa" in body) ||
    body.activa !== false
  ) {
    return Response.json(
      { error: "La operación solo permite desactivar la dirección." },
      { status: 400 },
    );
  }

  try {
    const usuarioId = Number(autorizacion.usuario.id);
    const direccionActual = await prisma.direccion.findFirst({
      where: { id, usuarioId },
      select: { activa: true },
    });

    if (!direccionActual) {
      return Response.json(
        { error: "La dirección no existe." },
        { status: 404 },
      );
    }

    if (!direccionActual.activa) {
      return Response.json({ direccion: { id, activa: false } });
    }

    const resultado = await prisma.direccion.updateMany({
      where: { id, usuarioId, activa: true },
      data: { activa: false },
    });

    if (resultado.count === 1) {
      return Response.json({ direccion: { id, activa: false } });
    }

    const direccion = await prisma.direccion.findFirst({
      where: { id, usuarioId },
      select: { activa: true },
    });

    if (!direccion) {
      return Response.json(
        { error: "La dirección no existe." },
        { status: 404 },
      );
    }

    if (!direccion.activa) {
      return Response.json({ direccion: { id, activa: false } });
    }

    return Response.json(
      { error: "No se pudo desactivar la dirección." },
      { status: 409 },
    );
  } catch {
    return Response.json(
      { error: "No se pudo desactivar la dirección." },
      { status: 500 },
    );
  }
}

// Edita una dirección del cliente.
// Si ya se usó en algún pedido, se conserva tal cual (para no alterar el historial):
// se desactiva y se crea una nueva con los datos corregidos.
async function editarDireccion(id: number, usuarioId: number, body: unknown) {
  const validacion = validateDireccionBody(body);
  if (!validacion.success) {
    return Response.json({ error: validacion.error }, { status: 400 });
  }

  const seleccion = {
    id: true, calle: true, numero: true, piso: true, depto: true,
    localidad: true, referencia: true, observaciones: true, tipo: true,
  } as const;

  try {
    const actual = await prisma.direccion.findFirst({
      where: { id, usuarioId, activa: true },
      select: { _count: { select: { pedidos: true } } },
    });
    if (!actual) {
      return Response.json({ error: "La dirección no existe." }, { status: 404 });
    }

    if (actual._count.pedidos === 0) {
      const direccion = await prisma.direccion.update({ where: { id }, data: validacion.data, select: seleccion });
      return Response.json({ direccion });
    }

    const direccion = await prisma.$transaction(async (tx) => {
      await tx.direccion.update({ where: { id }, data: { activa: false } });
      return tx.direccion.create({ data: { ...validacion.data, usuarioId, activa: true }, select: seleccion });
    });
    return Response.json({ direccion });
  } catch {
    return Response.json({ error: "No se pudo actualizar la dirección." }, { status: 500 });
  }
}
