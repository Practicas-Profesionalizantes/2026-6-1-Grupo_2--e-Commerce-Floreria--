import { EstadoCompra, TipoMovimiento } from "@/generated/prisma/enums";
import { verificarAdmin } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";

type Contexto = { params: Promise<{ id: string }> };

// Cambia el estado de un pedido de compra:
//  - RECIBIDO: suma las cantidades al stock (una ENTRADA por insumo) y deja el pedido cerrado.
//  - CANCELADO: anula el pedido sin tocar el stock.
// Solo un pedido en estado PEDIDO puede cambiar; repetir el mismo cambio es inofensivo.
export async function PATCH(request: Request, { params }: Contexto): Promise<Response> {
  try {
    const admin = await verificarAdmin();
    if (!admin.autorizado) return admin.respuesta;

    const { id: idCrudo } = await params;
    if (!/^[1-9]\d*$/.test(idCrudo) || Number(idCrudo) > 2_147_483_647) {
      return Response.json({ error: "El identificador de la compra no es válido." }, { status: 400 });
    }
    const id = Number(idCrudo);

    const body = await request.json().catch(() => null);
    const nuevoEstado = body?.estado;
    if (nuevoEstado !== EstadoCompra.RECIBIDO && nuevoEstado !== EstadoCompra.CANCELADO) {
      return Response.json({ error: "El estado debe ser RECIBIDO o CANCELADO." }, { status: 400 });
    }

    const usuarioId = Number(admin.usuario.id);
    const resultado = await prisma.$transaction(async (tx) => {
      const compra = await tx.compraProveedor.findUnique({
        where: { id },
        select: { estado: true, proveedorId: true, detalles: { select: { productoId: true, cantidad: true } } },
      });
      if (!compra) return { error: "La compra no existe.", status: 404 as const };
      if (compra.estado === nuevoEstado) return { ok: true as const };
      if (compra.estado !== EstadoCompra.PEDIDO) {
        return { error: "Solo se puede modificar un pedido que todavía está pendiente.", status: 409 as const };
      }

      // Cambio condicionado al estado actual: evita procesar dos veces el mismo pedido
      const { count } = await tx.compraProveedor.updateMany({
        where: { id, estado: EstadoCompra.PEDIDO },
        data: { estado: nuevoEstado, ...(nuevoEstado === EstadoCompra.RECIBIDO ? { recibidoEn: new Date() } : {}) },
      });
      if (count !== 1) return { error: "El pedido ya fue modificado.", status: 409 as const };

      if (nuevoEstado === EstadoCompra.RECIBIDO) {
        for (const d of compra.detalles) {
          const stock = await tx.stock.upsert({
            where: { productoId: d.productoId },
            create: { productoId: d.productoId, proveedorId: compra.proveedorId, stockActual: d.cantidad },
            update: { stockActual: { increment: d.cantidad } },
            select: { id: true },
          });
          await tx.movimientoStock.create({
            data: {
              stockId: stock.id,
              tipo: TipoMovimiento.ENTRADA,
              cantidad: d.cantidad,
              motivo: `Compra a proveedor #${id}`,
              usuarioId,
            },
          });
        }
      }
      return { ok: true as const };
    }, { isolationLevel: "Serializable" });

    if ("error" in resultado) return Response.json({ error: resultado.error }, { status: resultado.status });
    return Response.json({ ok: true, estado: nuevoEstado });
  } catch {
    return Response.json({ error: "No se pudo actualizar la compra." }, { status: 500 });
  }
}
