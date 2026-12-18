import { verificarAdmin } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";

type Contexto = { params: Promise<{ id: string }> };

// Elimina un gasto cargado por error. No se puede si su día ya fue cerrado.
export async function DELETE(_request: Request, { params }: Contexto): Promise<Response> {
  try {
    const admin = await verificarAdmin();
    if (!admin.autorizado) return admin.respuesta;

    const { id: idCrudo } = await params;
    // /^[1-9]\d*$/ hace que solo sean digitos y que no empiese en 0
    // 2_147_483_647 es el numero mas grande que la base de datos puede guardar como Identificador
    if (!/^[1-9]\d*$/.test(idCrudo) || Number(idCrudo) > 2_147_483_647) {
      return Response.json({ error: "El identificador del gasto no es válido." }, { status: 400 });
    }

    // deleteMany con filtro evita borrar un gasto que se cerró justo antes
    const { count } = await prisma.gastoCaja.deleteMany({ where: { id: Number(idCrudo), cierreId: null } });
    if (count === 1) return Response.json({ ok: true });

    const existe = await prisma.gastoCaja.findUnique({ where: { id: Number(idCrudo) }, select: { id: true } });
    return Response.json(
      { error: existe ? "El gasto pertenece a una caja cerrada." : "El gasto no existe." },
      { status: existe ? 409 : 404 },
    );
  } catch {
    return Response.json({ error: "No se pudo eliminar el gasto." }, { status: 500 });
  }
}
