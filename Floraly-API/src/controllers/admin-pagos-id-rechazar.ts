import { EstadoPago } from "@/generated/prisma/enums";
import { verificarAdmin } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";

type Contexto = { params: Promise<{ id: string }> };

// Rechaza un pago pendiente (por ejemplo, un comprobante que no corresponde).
// Solo el administrador puede hacerlo y únicamente si el pago sigue PENDIENTE.
export async function POST(_request: Request, { params }: Contexto): Promise<Response> {
  try {
    const autorizacion = await verificarAdmin();
    if (!autorizacion.autorizado) return autorizacion.respuesta;

    // Validamos que el id sea un entero positivo
    const { id: idCrudo } = await params;
    if (!/^[1-9]\d*$/.test(idCrudo)) {
      return Response.json({ error: "El identificador del pago no es válido." }, { status: 400 });
    }
    const pagoId = Number(idCrudo);
    const adminId = Number(autorizacion.usuario.id);

    // updateMany con filtro de estado evita pisar un pago que otro admin ya resolvió
    const actualizado = await prisma.pago.updateMany({
      where: { id: pagoId, estado: EstadoPago.PENDIENTE },
      data: { estado: EstadoPago.RECHAZADO, fechaPago: null, confirmadoPorId: adminId },
    });

    if (actualizado.count !== 1) {
      const existe = await prisma.pago.findUnique({ where: { id: pagoId }, select: { id: true } });
      return Response.json(
        { error: existe ? "Solo se pueden rechazar pagos pendientes." : "El pago indicado no existe." },
        { status: existe ? 409 : 404 },
      );
    }

    return Response.json({ pago: { id: pagoId, estado: EstadoPago.RECHAZADO } });
  } catch {
    return Response.json({ error: "No se pudo rechazar el pago." }, { status: 500 });
  }
}
