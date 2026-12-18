import { verificarAdmin } from "@/lib/auth-utils";
import { calcularDia, centavos, diaDate, fechaValida, hoyArgentina, pesos, type IngresoPorMedio } from "@/lib/caja";
import { prisma } from "@/lib/prisma";

// Resumen de caja de un día (?fecha=YYYY-MM-DD, por defecto hoy).
// Si el día ya está cerrado devuelve la foto guardada; si no, lo calcula en vivo.
export async function GET(request: Request): Promise<Response> {
  try {
    const admin = await verificarAdmin();
    if (!admin.autorizado) return admin.respuesta;

    const fecha = new URL(request.url).searchParams.get("fecha") ?? hoyArgentina();
    if (!fechaValida(fecha)) {
      return Response.json({ error: "La fecha no es válida." }, { status: 400 });
    }

    const cierre = await prisma.cierreCaja.findUnique({
      where: { fecha: diaDate(fecha) },
      include: {
        cerradoPor: { select: { nombre: true, apellido: true } },
        gastos: { orderBy: { id: "asc" }, select: { id: true, concepto: true, monto: true } },
      },
    });

    if (cierre) {
      return Response.json({
        fecha,
        cerrado: true,
        cerradoEn: cierre.cerradoEn.toISOString(),
        cerradoPor: `${cierre.cerradoPor.nombre} ${cierre.cerradoPor.apellido}`.trim(),
        cantidadVentas: cierre.cantidadVentas,
        ingresosPorMedio: cierre.ingresosPorMedio as IngresoPorMedio[],
        totalIngresos: pesos(centavos(cierre.totalIngresos)),
        gastos: cierre.gastos.map((g) => ({ id: g.id, concepto: g.concepto, monto: pesos(centavos(g.monto)) })),
        totalEgresos: pesos(centavos(cierre.totalEgresos)),
        balance: pesos(centavos(cierre.balance)),
      });
    }

    const dia = await calcularDia(prisma, fecha);
    return Response.json({
      fecha,
      cerrado: false,
      cerradoEn: null,
      cerradoPor: null,
      cantidadVentas: dia.cantidadVentas,
      ingresosPorMedio: dia.ingresosPorMedio,
      totalIngresos: pesos(dia.totalIngresos),
      gastos: dia.gastos,
      totalEgresos: pesos(dia.totalEgresos),
      balance: pesos(dia.balance),
    });
  } catch {
    return Response.json({ error: "No se pudo obtener la caja." }, { status: 500 });
  }
}
