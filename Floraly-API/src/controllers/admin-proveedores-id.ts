import { verificarAdmin } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { sonInsumosValidos, validarProveedor } from "@/lib/proveedores";

type Contexto = { params: Promise<{ id: string }> };

// Edita un proveedor. Acepta cambios parciales; si llega "insumos" reemplaza la lista completa.
// No se borra: se da de baja con { activo: false } para conservar su historial de compras.
export async function PATCH(request: Request, { params }: Contexto): Promise<Response> {
  try {
    const admin = await verificarAdmin();
    if (!admin.autorizado) return admin.respuesta;

    const { id: idCrudo } = await params;
    if (!/^[1-9]\d*$/.test(idCrudo) || Number(idCrudo) > 2_147_483_647) {
      return Response.json({ error: "El identificador del proveedor no es válido." }, { status: 400 });
    }
    const id = Number(idCrudo);

    const body = await request.json().catch(() => null);
    const validado = validarProveedor(body, true);
    if (!validado.ok) return Response.json({ error: validado.error }, { status: 400 });
    const { insumos, ...resto } = validado.datos;

    const resultado = await prisma.$transaction(async (tx) => {
      const existe = await tx.proveedor.findUnique({ where: { id }, select: { id: true } });
      if (!existe) return "NO_EXISTE" as const;

      if (insumos) {
        if (!(await sonInsumosValidos(tx, insumos.map((i) => i.productoId)))) return "INSUMOS" as const;
        await tx.proveedorInsumo.deleteMany({ where: { proveedorId: id } });
        await tx.proveedorInsumo.createMany({ data: insumos.map((i) => ({ ...i, proveedorId: id })) });
      }
      if (Object.keys(resto).length > 0) await tx.proveedor.update({ where: { id }, data: resto });
      return "OK" as const;
    });

    if (resultado === "NO_EXISTE") return Response.json({ error: "El proveedor no existe." }, { status: 404 });
    if (resultado === "INSUMOS") {
      return Response.json({ error: "Alguno de los insumos elegidos no está disponible." }, { status: 400 });
    }
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "No se pudo actualizar el proveedor." }, { status: 500 });
  }
}
