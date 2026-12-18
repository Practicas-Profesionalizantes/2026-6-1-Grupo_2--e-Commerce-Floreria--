import { EstadoPago, EstadoPedido, TipoProducto } from "@/generated/prisma/enums";
import { verificarAdmin } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { costosEfectivos } from "@/lib/costos";

// El POST (venta presencial) sigue disponible en la API pero ya no se usa desde el panel.
// Una venta presencial es un pedido retirado en el local, ya entregado y pagado.
// Se registra a nombre del administrador que la carga (no hace falta migrar la base).

class VentaError extends Error {}

const esEntero = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;
const disponible = { activo: true, tipo: TipoProducto.TERMINADO, categoria: { activa: true } };

// ---------------------------------------------------------------------
// LISTADO AUTOMÁTICO DE VENTAS (se calcula al consultar, no se carga a mano)
//
// Una venta es un pedido con al menos un pago APROBADO que no fue cancelado.
// Aparece sola cuando el administrador confirma el pago del pedido, y cuenta
// en el día en que se aprobó el pago. Los montos salen de lo congelado en el
// pedido (precio, descuento y envío al momento de comprar).
// Todo se maneja en centavos para evitar errores de redondeo.
// ---------------------------------------------------------------------

const ZONA_ARG = "-03:00";
const centavos = (valor: { toString(): string } | null | undefined) => Math.round(Number(valor ?? 0) * 100);
const pesos = (c: number) => (c / 100).toFixed(2);

function parsearFecha(valor: string | null): Date | null {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  const fecha = new Date(`${valor}T00:00:00${ZONA_ARG}`);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

export async function GET(request: Request) {
  try {
    const admin = await verificarAdmin();
    if (!admin.autorizado) return admin.respuesta;

    const url = new URL(request.url);
    // Por defecto: desde el primer día del mes hasta hoy (hora de Argentina)
    const hoyArg = new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
    const desdeTexto = url.searchParams.get("desde") ?? `${hoyArg.slice(0, 8)}01`;
    const hastaTexto = url.searchParams.get("hasta") ?? hoyArg;
    const desde = parsearFecha(desdeTexto);
    const hastaInicio = parsearFecha(hastaTexto);
    if (!desde || !hastaInicio || hastaInicio < desde) {
      return Response.json({ error: "El rango de fechas no es válido." }, { status: 400 });
    }
    const hasta = new Date(hastaInicio.getTime() + 86_400_000); // incluye todo el día "hasta"

    const pedidos = await prisma.pedido.findMany({
      where: {
        estado: { not: EstadoPedido.CANCELADO },
        pagos: { some: { estado: EstadoPago.APROBADO, fechaPago: { gte: desde, lt: hasta } } },
      },
      select: {
        id: true,
        fechaPedido: true,
        tipoEntrega: true,
        estado: true,
        subtotal: true,
        costoEnvio: true,
        total: true,
        usuario: { select: { nombre: true, apellido: true, email: true } },
        detalles: {
          select: {
            cantidad: true,
            precioUnitario: true,
            descuentoPorcentaje: true,
            producto: { select: { nombre: true } },
          },
        },
        pagos: {
          where: { estado: EstadoPago.APROBADO },
          select: { fechaPago: true, metodoPago: { select: { nombre: true } } },
        },
      },
    });

    let subtotalTotal = 0, enviosTotal = 0, totalGeneral = 0;
    const ventas = pedidos
      .map((pedido) => {
        const fechas = pedido.pagos.map((p) => p.fechaPago?.getTime() ?? 0).filter((t) => t > 0);
        const fecha = fechas.length ? new Date(Math.min(...fechas)) : pedido.fechaPedido;
        subtotalTotal += centavos(pedido.subtotal);
        enviosTotal += centavos(pedido.costoEnvio);
        totalGeneral += centavos(pedido.total);
        return {
          id: pedido.id,
          fecha: fecha.toISOString(),
          cliente: pedido.usuario,
          tipoEntrega: pedido.tipoEntrega,
          estado: pedido.estado,
          metodosPago: [...new Set(pedido.pagos.map((p) => p.metodoPago.nombre))],
          items: pedido.detalles.map((d) => {
            const bruto = centavos(d.precioUnitario) * d.cantidad;
            const descuento = Math.round((bruto * Number(d.descuentoPorcentaje)) / 100);
            return {
              producto: d.producto.nombre,
              cantidad: d.cantidad,
              precioUnitario: pesos(centavos(d.precioUnitario)),
              descuentoPorcentaje: Number(d.descuentoPorcentaje),
              subtotal: pesos(bruto - descuento),
            };
          }),
          subtotal: pesos(centavos(pedido.subtotal)),
          costoEnvio: pesos(centavos(pedido.costoEnvio)),
          total: pesos(centavos(pedido.total)),
        };
      })
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);

    return Response.json({
      periodo: { desde: desdeTexto, hasta: hastaTexto },
      resumen: {
        cantidad: ventas.length,
        subtotal: pesos(subtotalTotal),
        envios: pesos(enviosTotal),
        total: pesos(totalGeneral),
      },
      ventas,
    });
  } catch {
    return Response.json({ error: "No se pudieron obtener las ventas." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const admin = await verificarAdmin();
  if (!admin.autorizado) return admin.respuesta;

  const body = await request.json().catch(() => null);
  const clave = request.headers.get("Idempotency-Key") ?? "";
  const items: { productoId: number; cantidad: number }[] = Array.isArray(body?.productos) ? body.productos : [];
  if (
    !/^[\w-]{16,128}$/.test(clave) ||
    !esEntero(body?.metodoPagoId) ||
    items.length === 0 || items.length > 50 ||
    !items.every((i) => esEntero(i?.productoId) && esEntero(i?.cantidad) && i.cantidad <= 1000) ||
    new Set(items.map((i) => i.productoId)).size !== items.length
  ) {
    return Response.json({ error: "Los datos de la venta no son válidos." }, { status: 400 });
  }

  const usuarioId = Number(admin.usuario.id);
  const buscarRepetida = () =>
    prisma.pedido.findUnique({
      where: { usuarioId_claveIdempotencia: { usuarioId, claveIdempotencia: clave } },
      select: { id: true },
    });

  try {
    const repetida = await buscarRepetida();
    if (repetida) return Response.json({ id: repetida.id });

    const id = await prisma.$transaction(async (tx) => {
      const metodo = await tx.metodoPago.findFirst({ where: { id: body.metodoPagoId, activo: true } });
      if (!metodo) throw new VentaError("El método de pago no está disponible.");

      const lineas: { productoId: number; cantidad: number; stockId: number; centavos: number }[] = [];
      for (const { productoId, cantidad } of items) {
        const producto = await tx.producto.findFirst({
          where: { id: productoId, ...disponible },
          select: { nombre: true, precio: true, stock: { select: { id: true } } },
        });
        if (!producto?.stock) throw new VentaError("Un producto no está disponible.");

        // Descuento condicional: evita vender más de lo que hay, incluso con ventas simultáneas.
        const { count } = await tx.stock.updateMany({
          where: { id: producto.stock.id, stockActual: { gte: cantidad } },
          data: { stockActual: { decrement: cantidad } },
        });
        if (count === 0) throw new VentaError(`No hay stock suficiente de ${producto.nombre}.`);

        lineas.push({ productoId, cantidad, stockId: producto.stock.id, centavos: Math.round(Number(producto.precio) * 100) });
      }

      // Costo congelado de cada producto vendido (para calcular ganancias)
      const costos = await costosEfectivos(tx, lineas.map((l) => l.productoId));

      const total = (lineas.reduce((s, l) => s + l.centavos * l.cantidad, 0) / 100).toFixed(2);
      const pedido = await tx.pedido.create({
        data: {
          usuarioId,
          tipoEntrega: "RETIRO_LOCAL",
          estado: EstadoPedido.ENTREGADO,
          observaciones: "Venta presencial",
          subtotal: total,
          total,
          claveIdempotencia: clave,
          detalles: {
            create: lineas.map((l) => ({
              productoId: l.productoId,
              cantidad: l.cantidad,
              precioUnitario: (l.centavos / 100).toFixed(2),
              costoUnitario: costos.get(l.productoId) ?? null,
            })),
          },
          pagos: {
            create: {
              metodoPagoId: metodo.id,
              estado: EstadoPago.APROBADO,
              monto: total,
              fechaPago: new Date(),
              confirmadoPorId: usuarioId,
            },
          },
          historial: { create: { estado: EstadoPedido.ENTREGADO, responsableId: usuarioId } },
          movimientosStock: {
            create: lineas.map((l) => ({
              stockId: l.stockId,
              tipo: "SALIDA" as const,
              cantidad: l.cantidad,
              motivo: "Venta presencial",
              usuarioId,
            })),
          },
        },
        select: { id: true },
      });
      return pedido.id;
    });

    return Response.json({ id }, { status: 201 });
  } catch (error) {
    if (error instanceof VentaError) return Response.json({ error: error.message }, { status: 409 });
    const repetida = await buscarRepetida().catch(() => null);
    if (repetida) return Response.json({ id: repetida.id });
    return Response.json({ error: "No se pudo registrar la venta." }, { status: 500 });
  }
}
