import { EstadoPedido, EstadoPago } from "@/generated/prisma/client";
import { verificarAdmin } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";

type Contexto = { params: Promise<{ id?: string }> };

const transiciones: Record<EstadoPedido, EstadoPedido[]> = {
  PENDIENTE: ["EN_PREPARACION", "CANCELADO"],
  EN_PREPARACION: ["LISTO_PARA_ENTREGA", "CANCELADO"],
  LISTO_PARA_ENTREGA: ["EN_CAMINO", "ENTREGADO"],
  EN_CAMINO: ["ENTREGADO"],
  ENTREGADO: [],
  CANCELADO: [],
};

function idValido(value: string | undefined): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export async function GET(_request: Request, context: Contexto) {
  try {
    const autorizacion = await verificarAdmin();
    if (!autorizacion.autorizado) return autorizacion.respuesta;

    const id = idValido((await context.params).id);
    if (!id) return Response.json({ error: "El identificador del pedido no es válido." }, { status: 400 });

    const pedido = await prisma.pedido.findUnique({
      where: { id },
      select: {
        id: true,
        fechaPedido: true,
        fechaEntregaProgramada: true,
        tipoEntrega: true,
        estado: true,
        observaciones: true,
        telefonoContacto: true,
        dedicatoria: true,
        subtotal: true,
        costoEnvio: true,
        total: true,
        zonaEnvioNombre: true,
        usuario: { select: { nombre: true, apellido: true, email: true, telefono: true } },
        direccion: { select: { calle: true, numero: true, piso: true, depto: true, localidad: true, referencia: true } },
        detalles: {
          select: {
            id: true, cantidad: true, precioUnitario: true,
            promocionNombre: true, descuentoPorcentaje: true,
            producto: { select: { id: true, nombre: true, sku: true } },
            personalizacion: { select: { mensajeTarjeta: true, preferenciaColor: true, preferenciaFlores: true, detalle: true } },
          },
        },
        pagos: {
          orderBy: [{ fechaPago: "desc" }, { id: "desc" }],
          select: {
            id: true, estado: true, monto: true, fechaPago: true, comprobanteUrl: true,
            metodoPago: { select: { nombre: true } },
          },
        },
        historial: {
          orderBy: [{ fechaCambio: "asc" }, { id: "asc" }],
          select: { estado: true, fechaCambio: true },
        },
      },
    });

    if (!pedido) return Response.json({ error: "No se encontró el pedido." }, { status: 404 });

    return Response.json({
      pedido: {
        ...pedido,
        fechaPedido: pedido.fechaPedido.toISOString(),
        fechaEntregaProgramada: pedido.fechaEntregaProgramada?.toISOString() ?? null,
        subtotal: pedido.subtotal.toFixed(2),
        costoEnvio: pedido.costoEnvio.toFixed(2),
        total: pedido.total.toFixed(2),
        detalles: pedido.detalles.map((detalle) => ({
          ...detalle,
          precioUnitario: detalle.precioUnitario.toFixed(2),
          descuentoPorcentaje: detalle.descuentoPorcentaje.toFixed(2),
        })),
        pagos: pedido.pagos.map((pago) => ({
          ...pago,
          monto: pago.monto.toFixed(2),
          fechaPago: pago.fechaPago?.toISOString() ?? null,
        })),
        historial: pedido.historial.map((item) => ({
          ...item,
          fechaCambio: item.fechaCambio.toISOString(),
        })),
      },
    });
  } catch {
    return Response.json({ error: "No se pudo obtener el detalle del pedido." }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: Contexto) {
  try {
    const autorizacion = await verificarAdmin();
    if (!autorizacion.autorizado) return autorizacion.respuesta;

    const id = idValido((await context.params).id);
    if (!id) return Response.json({ error: "El identificador del pedido no es válido." }, { status: 400 });

    let body: unknown;
    try { body = await request.json(); }
    catch { return Response.json({ error: "El cuerpo debe ser JSON válido." }, { status: 400 }); }

    if (!body || typeof body !== "object" || Array.isArray(body) ||
        Object.keys(body).length !== 1 || !("estado" in body) ||
        typeof (body as { estado: unknown }).estado !== "string") {
      return Response.json({ error: "Indicá únicamente el nuevo estado del pedido." }, { status: 400 });
    }

    const nuevoEstado = (body as { estado: string }).estado as EstadoPedido;
    if (!Object.values(EstadoPedido).includes(nuevoEstado)) {
      return Response.json({ error: "El estado indicado no es válido." }, { status: 400 });
    }

    const resultado = await prisma.$transaction(async (tx) => {
      const pedido = await tx.pedido.findUnique({
        where: { id },
        select: {
          id: true, estado: true,
          pagos: { select: { estado: true, metodoPago: { select: { nombre: true } } } },
        },
      });
      if (!pedido) return { error: "No se encontró el pedido.", status: 404 as const };
      if (!transiciones[pedido.estado].includes(nuevoEstado)) {
        return { error: `No se permite pasar de ${pedido.estado} a ${nuevoEstado}.`, status: 409 as const };
      }

      const requiereConfirmacion = pedido.pagos.some((pago) =>
        pago.metodoPago.nombre.toLowerCase().includes("transfer") &&
        pago.estado !== EstadoPago.APROBADO
      );
      if (nuevoEstado === "ENTREGADO" && requiereConfirmacion) {
        return { error: "No se puede entregar: la transferencia todavía no está confirmada.", status: 409 as const };
      }

      const actualizado = await tx.pedido.update({
        where: { id },
        data: {
          estado: nuevoEstado,
          historial: { create: { estado: nuevoEstado, responsableId: Number(autorizacion.usuario.id) } },
        },
        select: { id: true, estado: true },
      });
      return { pedido: actualizado };
    }, { isolationLevel: "Serializable" });

    if ("error" in resultado) return Response.json({ error: resultado.error }, { status: resultado.status });
    return Response.json({ pedido: resultado.pedido });
  } catch {
    return Response.json({ error: "No se pudo actualizar el pedido." }, { status: 500 });
  }
}
