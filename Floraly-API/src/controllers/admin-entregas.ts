import { EstadoPedido } from "@/generated/prisma/enums";
import { verificarAdmin } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";

// Calendario de entregas: pedidos con fecha de entrega programada dentro de un rango.
// GET /admin/entregas?desde=YYYY-MM-DD&hasta=YYYY-MM-DD   (hasta no se incluye; máximo 62 días)
// También devuelve los pedidos activos que todavía no tienen fecha ("sinFecha").

const ZONA_ARG = "-03:00";
const MAX_DIAS = 62;

function parsearFecha(valor: string | null): Date | null {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  const fecha = new Date(`${valor}T00:00:00${ZONA_ARG}`);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

// Datos que necesita cada tarjeta del calendario
const seleccion = {
  id: true,
  fechaEntregaProgramada: true,
  estado: true,
  tipoEntrega: true,
  total: true,
  dedicatoria: true,
  zonaEnvioNombre: true,
  usuario: { select: { nombre: true, apellido: true } },
  direccion: { select: { calle: true, numero: true, localidad: true } },
  _count: { select: { detalles: true } },
} as const;

export async function GET(request: Request): Promise<Response> {
  try {
    const autorizacion = await verificarAdmin();
    if (!autorizacion.autorizado) return autorizacion.respuesta;

    const url = new URL(request.url);
    const desde = parsearFecha(url.searchParams.get("desde"));
    const hasta = parsearFecha(url.searchParams.get("hasta"));
    if (!desde || !hasta || hasta <= desde || hasta.getTime() - desde.getTime() > MAX_DIAS * 86_400_000) {
      return Response.json({ error: "El rango de fechas no es válido." }, { status: 400 });
    }

    const [pedidos, sinFecha] = await Promise.all([
      prisma.pedido.findMany({
        where: {
          estado: { not: EstadoPedido.CANCELADO },
          fechaEntregaProgramada: { gte: desde, lt: hasta },
        },
        orderBy: [{ fechaEntregaProgramada: "asc" }, { id: "asc" }],
        select: seleccion,
      }),
      prisma.pedido.findMany({
        where: {
          estado: { notIn: [EstadoPedido.CANCELADO, EstadoPedido.ENTREGADO] },
          fechaEntregaProgramada: null,
        },
        orderBy: { id: "asc" },
        take: 50,
        select: seleccion,
      }),
    ]);

    const formatear = (p: (typeof pedidos)[number]) => ({
      id: p.id,
      fechaEntrega: p.fechaEntregaProgramada?.toISOString() ?? null,
      estado: p.estado,
      tipoEntrega: p.tipoEntrega,
      total: p.total.toFixed(2),
      dedicatoria: p.dedicatoria,
      zona: p.zonaEnvioNombre,
      cliente: `${p.usuario.nombre} ${p.usuario.apellido ?? ""}`.trim(),
      direccion: p.direccion ? `${p.direccion.calle} ${p.direccion.numero}, ${p.direccion.localidad}` : null,
      productos: p._count.detalles,
    });

    return Response.json({ pedidos: pedidos.map(formatear), sinFecha: sinFecha.map(formatear) });
  } catch {
    return Response.json({ error: "No se pudo consultar el calendario de entregas." }, { status: 500 });
  }
}
