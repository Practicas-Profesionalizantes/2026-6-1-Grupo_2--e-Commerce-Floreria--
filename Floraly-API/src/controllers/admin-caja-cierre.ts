import { verificarAdmin } from "@/lib/auth-utils";
import { calcularDia, diaDate, fechaValida, hoyArgentina, pesos } from "@/lib/caja";
import { prisma } from "@/lib/prisma";

// Cierra la caja de un día: guarda la foto de ventas, ingresos por medio de pago,
// egresos y balance, y deja los gastos del día asociados al cierre.
export async function POST(request: Request): Promise<Response> {
  try {
    const admin = await verificarAdmin();
    if (!admin.autorizado) return admin.respuesta;

    const body = await request.json().catch(() => null);
    const fecha = body?.fecha ?? hoyArgentina();
    if (!fechaValida(fecha) || fecha > hoyArgentina()) {
      return Response.json({ error: "La fecha no es válida." }, { status: 400 });
    }

    try {
      const id = await prisma.$transaction(async (tx) => {
        const dia = await calcularDia(tx, fecha);
        const cierre = await tx.cierreCaja.create({
          data: {
            fecha: diaDate(fecha),
            cerradoPorId: Number(admin.usuario.id),
            cantidadVentas: dia.cantidadVentas,
            totalIngresos: pesos(dia.totalIngresos),
            totalEgresos: pesos(dia.totalEgresos),
            balance: pesos(dia.balance),
            ingresosPorMedio: dia.ingresosPorMedio,
          },
          select: { id: true },
        });
        await tx.gastoCaja.updateMany({
          where: { id: { in: dia.gastos.map((g) => g.id) } },
          data: { cierreId: cierre.id },
        });
        return cierre.id;
      });
      return Response.json({ id }, { status: 201 });
    } catch (error) {
      // Clave única de fecha: el día ya fue cerrado
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
        return Response.json({ error: "La caja de ese día ya está cerrada." }, { status: 409 });
      }
      throw error;
    }
  } catch {
    return Response.json({ error: "No se pudo cerrar la caja." }, { status: 500 });
  }
}
