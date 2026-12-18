import { EstadoCompra, TipoProducto } from "@/generated/prisma/enums";
import { verificarAdmin } from "@/lib/auth-utils";
import { centavos, diaDate, diaTexto, fechaValida, hoyArgentina, parsearMonto, pesos } from "@/lib/caja";
import { prisma } from "@/lib/prisma";

const esEntero = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;
const ESTADOS = Object.values(EstadoCompra) as string[];

// Historial de compras a proveedores.
// Filtros: ?proveedorId=&estado=&desde=&hasta= (por defecto, los últimos 90 días).
export async function GET(request: Request): Promise<Response> {
  try {
    const admin = await verificarAdmin();
    if (!admin.autorizado) return admin.respuesta;

    const url = new URL(request.url);
    const hoy = hoyArgentina();
    const desde = url.searchParams.get("desde") ?? new Date(diaDate(hoy).getTime() - 90 * 86_400_000).toISOString().slice(0, 10);
    const hasta = url.searchParams.get("hasta") ?? hoy;
    const proveedorTexto = url.searchParams.get("proveedorId");
    const estado = url.searchParams.get("estado");

    if (!fechaValida(desde) || !fechaValida(hasta) || hasta < desde) {
      return Response.json({ error: "El rango de fechas no es válido." }, { status: 400 });
    }
    if (proveedorTexto !== null && !/^[1-9]\d{0,9}$/.test(proveedorTexto)) {
      return Response.json({ error: "El proveedor no es válido." }, { status: 400 });
    }
    if (estado !== null && !ESTADOS.includes(estado)) {
      return Response.json({ error: "El estado no es válido." }, { status: 400 });
    }

    const compras = await prisma.compraProveedor.findMany({
      where: {
        fecha: { gte: diaDate(desde), lte: diaDate(hasta) },
        ...(proveedorTexto ? { proveedorId: Number(proveedorTexto) } : {}),
        ...(estado ? { estado: estado as EstadoCompra } : {}),
      },
      orderBy: [{ fecha: "desc" }, { id: "desc" }],
      select: {
        id: true,
        fecha: true,
        estado: true,
        total: true,
        observaciones: true,
        recibidoEn: true,
        proveedor: { select: { id: true, nombreEmpresa: true } },
        detalles: {
          orderBy: { id: "asc" },
          select: { productoId: true, cantidad: true, costoUnitario: true, producto: { select: { nombre: true } } },
        },
      },
    });

    // El total gastado no incluye pedidos cancelados
    const totalGastado = compras
      .filter((c) => c.estado !== EstadoCompra.CANCELADO)
      .reduce((suma, c) => suma + centavos(c.total), 0);

    return Response.json({
      periodo: { desde, hasta },
      resumen: { cantidad: compras.length, total: pesos(totalGastado) },
      compras: compras.map((c) => ({
        id: c.id,
        fecha: diaTexto(c.fecha),
        estado: c.estado,
        total: pesos(centavos(c.total)),
        observaciones: c.observaciones,
        recibidoEn: c.recibidoEn?.toISOString() ?? null,
        proveedor: c.proveedor,
        items: c.detalles.map((d) => ({
          productoId: d.productoId,
          producto: d.producto.nombre,
          cantidad: d.cantidad,
          costoUnitario: pesos(centavos(d.costoUnitario)),
          subtotal: pesos(centavos(d.costoUnitario) * d.cantidad),
        })),
      })),
    });
  } catch {
    return Response.json({ error: "No se pudieron obtener las compras." }, { status: 500 });
  }
}

// Registra un pedido de compra a un proveedor. Solo se pueden pedir insumos que ese proveedor entrega.
export async function POST(request: Request): Promise<Response> {
  try {
    const admin = await verificarAdmin();
    if (!admin.autorizado) return admin.respuesta;

    const body = await request.json().catch(() => null);
    const fecha = body?.fecha ?? hoyArgentina();
    const observaciones = typeof body?.observaciones === "string" ? body.observaciones.trim() : "";
    const items: { productoId: unknown; cantidad: unknown; costoUnitario: unknown }[] = Array.isArray(body?.items) ? body.items : [];

    if (!esEntero(body?.proveedorId) || !fechaValida(fecha) || fecha > hoyArgentina() || observaciones.length > 500) {
      return Response.json({ error: "Los datos de la compra no son válidos." }, { status: 400 });
    }
    if (items.length === 0 || items.length > 50) {
      return Response.json({ error: "Agregá entre 1 y 50 insumos al pedido." }, { status: 400 });
    }

    const lineas: { productoId: number; cantidad: number; costoCentavos: number }[] = [];
    for (const item of items) {
      const costo = parsearMonto(item?.costoUnitario);
      if (!item || !esEntero(item.productoId) || !esEntero(item.cantidad) || item.cantidad > 100_000 || costo === null) {
        return Response.json({ error: "Revisá las cantidades y los costos del pedido." }, { status: 400 });
      }
      lineas.push({ productoId: item.productoId, cantidad: item.cantidad, costoCentavos: costo });
    }
    if (new Set(lineas.map((l) => l.productoId)).size !== lineas.length) {
      return Response.json({ error: "Hay insumos repetidos en el pedido." }, { status: 400 });
    }

    const proveedorId: number = body.proveedorId;
    const resultado = await prisma.$transaction(async (tx) => {
      const proveedor = await tx.proveedor.findUnique({
        where: { id: proveedorId },
        select: { activo: true, insumos: { select: { productoId: true } } },
      });
      if (!proveedor) return { error: "El proveedor no existe.", status: 404 as const };
      if (!proveedor.activo) return { error: "El proveedor está dado de baja.", status: 409 as const };

      const entregados = new Set(proveedor.insumos.map((i) => i.productoId));
      if (lineas.some((l) => !entregados.has(l.productoId))) {
        return { error: "Alguno de los insumos no está asociado a este proveedor.", status: 400 as const };
      }
      const activos = await tx.producto.count({
        where: { id: { in: lineas.map((l) => l.productoId) }, tipo: TipoProducto.INSUMO, activo: true },
      });
      if (activos !== lineas.length) return { error: "Alguno de los insumos no está disponible.", status: 400 as const };

      const total = lineas.reduce((suma, l) => suma + l.costoCentavos * l.cantidad, 0);
      const compra = await tx.compraProveedor.create({
        data: {
          proveedorId,
          fecha: diaDate(fecha),
          total: pesos(total),
          observaciones: observaciones || null,
          creadoPorId: Number(admin.usuario.id),
          detalles: {
            create: lineas.map((l) => ({ productoId: l.productoId, cantidad: l.cantidad, costoUnitario: pesos(l.costoCentavos) })),
          },
        },
        select: { id: true },
      });
      return { id: compra.id };
    });

    if ("error" in resultado) return Response.json({ error: resultado.error }, { status: resultado.status });
    return Response.json({ id: resultado.id }, { status: 201 });
  } catch {
    return Response.json({ error: "No se pudo registrar la compra." }, { status: 500 });
  }
}
