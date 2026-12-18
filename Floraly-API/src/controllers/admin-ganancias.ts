import { EstadoPago, EstadoPedido, TipoMovimiento } from "@/generated/prisma/enums";
import { verificarAdmin } from "@/lib/auth-utils";
import { clasificarProducto } from "@/lib/merma";
import { prisma } from "@/lib/prisma";

// ---------------------------------------------------------------------
// CÁLCULO DE GANANCIAS (se calcula al consultar, no se guarda)
//
//   Ventas netas   = precio × cantidad − descuento (solo pedidos ENTREGADOS y cobrados)
//   Ganancia bruta = ventas netas − costo de los productos vendidos
//   Ganancia neta  = ganancia bruta − mermas del período (valorizadas a costo)
//
// - El costo de cada producto se congela al comprar (pedido_detalles.costoUnitario),
//   así cambiar el costo de un producto no altera las ganancias ya registradas.
// - El envío cobrado NO suma a la ganancia: se informa aparte, porque hoy no se
//   registra cuánto cuesta realmente hacer el envío.
// - Un pedido cuenta en el período en que pasó a ENTREGADO y tiene un pago APROBADO.
// - Todo se maneja en centavos para evitar errores de redondeo.
// ---------------------------------------------------------------------

const ZONA_ARG = "-03:00";
const centavos = (valor: { toString(): string } | null | undefined) => Math.round(Number(valor ?? 0) * 100);
const pesos = (c: number) => (c / 100).toFixed(2);

function parsearFecha(valor: string | null): Date | null {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  const fecha = new Date(`${valor}T00:00:00${ZONA_ARG}`);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

export async function GET(request: Request): Promise<Response> {
  try {
    const autorizacion = await verificarAdmin();
    if (!autorizacion.autorizado) return autorizacion.respuesta;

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

    const [pedidos, mermas] = await Promise.all([
      prisma.pedido.findMany({
        where: {
          estado: EstadoPedido.ENTREGADO,
          pagos: { some: { estado: EstadoPago.APROBADO } },
          historial: { some: { estado: EstadoPedido.ENTREGADO, fechaCambio: { gte: desde, lt: hasta } } },
        },
        select: {
          costoEnvio: true,
          detalles: { select: { cantidad: true, precioUnitario: true, descuentoPorcentaje: true, costoUnitario: true } },
        },
      }),
      prisma.movimientoStock.findMany({
        where: { tipo: TipoMovimiento.MERMA, fecha: { gte: desde, lt: hasta } },
        select: {
          cantidad: true,
          costoUnitario: true,
          stock: { select: { producto: { select: { esPerecedero: true, tipo: true, costo: true } } } },
        },
      }),
    ]);

    let ventasBrutas = 0, descuentos = 0, costoProductos = 0, enviosCobrados = 0, lineasSinCosto = 0;
    for (const pedido of pedidos) {
      enviosCobrados += centavos(pedido.costoEnvio);
      for (const d of pedido.detalles) {
        const bruto = centavos(d.precioUnitario) * d.cantidad;
        ventasBrutas += bruto;
        descuentos += Math.round((bruto * Number(d.descuentoPorcentaje)) / 100);
        if (d.costoUnitario === null) lineasSinCosto += 1;
        else costoProductos += centavos(d.costoUnitario) * d.cantidad;
      }
    }

    // Mermas valorizadas a costo; si no se congeló el costo, se usa el actual del producto
    let mermaPerecederos = 0, mermaInsumos = 0, mermasSinCosto = 0;
    for (const m of mermas) {
      const costo = m.costoUnitario ?? m.stock.producto.costo;
      if (costo === null) mermasSinCosto += 1;
      const valor = centavos(costo) * m.cantidad;
      if (clasificarProducto(m.stock.producto) === "PERECEDERO") mermaPerecederos += valor;
      else mermaInsumos += valor;
    }

    const ventasNetas = ventasBrutas - descuentos;
    const gananciaBruta = ventasNetas - costoProductos;
    const totalMermas = mermaPerecederos + mermaInsumos;

    return Response.json({
      periodo: { desde: desdeTexto, hasta: hastaTexto },
      pedidos: pedidos.length,
      ventasBrutas: pesos(ventasBrutas),
      descuentos: pesos(descuentos),
      ventasNetas: pesos(ventasNetas),
      costoProductos: pesos(costoProductos),
      gananciaBruta: pesos(gananciaBruta),
      mermas: { perecederos: pesos(mermaPerecederos), insumos: pesos(mermaInsumos), total: pesos(totalMermas) },
      gananciaNeta: pesos(gananciaBruta - totalMermas),
      enviosCobrados: pesos(enviosCobrados),
      // Datos incompletos: conviene cargar el costo de esos productos
      avisos: { lineasSinCosto, mermasSinCosto },
    });
  } catch {
    return Response.json({ error: "No se pudieron calcular las ganancias." }, { status: 500 });
  }
}
