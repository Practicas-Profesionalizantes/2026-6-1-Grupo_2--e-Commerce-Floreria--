import { verificarAdmin } from "@/lib/auth-utils";
import { diaDate, fechaValida, hoyArgentina, parsearMonto, pesos } from "@/lib/caja";
import { prisma } from "@/lib/prisma";

// Registra un gasto o egreso de caja. Solo se puede cargar mientras el día no esté cerrado.
export async function POST(request: Request): Promise<Response> {
  try {
    const admin = await verificarAdmin();
    if (!admin.autorizado) return admin.respuesta;

    const body = await request.json().catch(() => null);
    const fecha = body?.fecha ?? hoyArgentina();
    const concepto = typeof body?.concepto === "string" ? body.concepto.trim() : "";
    const monto = parsearMonto(body?.monto);

    if (!fechaValida(fecha) || fecha > hoyArgentina()) {
      return Response.json({ error: "La fecha no es válida." }, { status: 400 });
    }
    if (concepto.length === 0 || concepto.length > 120) {
      return Response.json({ error: "Ingresá un concepto de hasta 120 caracteres." }, { status: 400 });
    }
    if (monto === null) {
      return Response.json({ error: "Ingresá un monto mayor a cero, con hasta 2 decimales." }, { status: 400 });
    }

    const gasto = await prisma.$transaction(async (tx) => {
      const cerrado = await tx.cierreCaja.findUnique({ where: { fecha: diaDate(fecha) }, select: { id: true } });
      if (cerrado) return null;
      return tx.gastoCaja.create({
        data: {
          fecha: diaDate(fecha),
          concepto,
          monto: pesos(monto),
          registradoPorId: Number(admin.usuario.id),
        },
        select: { id: true },
      });
    });

    if (!gasto) {
      return Response.json({ error: "La caja de ese día ya está cerrada." }, { status: 409 });
    }
    return Response.json({ id: gasto.id }, { status: 201 });
  } catch {
    return Response.json({ error: "No se pudo registrar el gasto." }, { status: 500 });
  }
}
