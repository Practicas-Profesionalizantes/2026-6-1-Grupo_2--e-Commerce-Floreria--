import { TipoProducto } from "@/generated/prisma/enums";
import { verificarAdmin } from "@/lib/auth-utils";
import { centavos, pesos } from "@/lib/caja";
import { prisma } from "@/lib/prisma";
import { sonInsumosValidos, validarProveedor } from "@/lib/proveedores";

const seleccion = {
  id: true,
  nombreEmpresa: true,
  contacto: true,
  telefono: true,
  email: true,
  cuit: true,
  direccion: true,
  notas: true,
  activo: true,
  rubros: true,
  insumos: {
    orderBy: { producto: { nombre: "asc" as const } },
    select: { productoId: true, costoReferencia: true, producto: { select: { nombre: true } } },
  },
};

// Lista de proveedores (con sus insumos) y de insumos disponibles para asociar.
export async function GET(): Promise<Response> {
  try {
    const admin = await verificarAdmin();
    if (!admin.autorizado) return admin.respuesta;

    const [proveedores, insumosDisponibles] = await Promise.all([
      prisma.proveedor.findMany({ orderBy: [{ activo: "desc" }, { nombreEmpresa: "asc" }], select: seleccion }),
      prisma.producto.findMany({
        where: { tipo: TipoProducto.INSUMO, activo: true },
        orderBy: { nombre: "asc" },
        select: { id: true, nombre: true, stock: { select: { unidadMedida: true } } },
      }),
    ]);

    return Response.json({
      proveedores: proveedores.map((p) => ({
        ...p,
        insumos: p.insumos.map((i) => ({
          productoId: i.productoId,
          nombre: i.producto.nombre,
          costoReferencia: i.costoReferencia === null ? null : pesos(centavos(i.costoReferencia)),
        })),
      })),
      insumosDisponibles: insumosDisponibles.map((i) => ({
        id: i.id,
        nombre: i.nombre,
        unidad: i.stock?.unidadMedida ?? "unidades",
      })),
    });
  } catch {
    return Response.json({ error: "No se pudieron obtener los proveedores." }, { status: 500 });
  }
}

// Alta de proveedor: datos de contacto y empresa, rubros e insumos que entrega.
export async function POST(request: Request): Promise<Response> {
  try {
    const admin = await verificarAdmin();
    if (!admin.autorizado) return admin.respuesta;

    const body = await request.json().catch(() => null);
    const validado = validarProveedor(body, false);
    if (!validado.ok) return Response.json({ error: validado.error }, { status: 400 });
    const { insumos = [], nombreEmpresa, ...resto } = validado.datos;

    const id = await prisma.$transaction(async (tx) => {
      if (!(await sonInsumosValidos(tx, insumos.map((i) => i.productoId)))) return null;
      const proveedor = await tx.proveedor.create({
        data: {
          nombreEmpresa: nombreEmpresa!,
          ...resto,
          insumos: { create: insumos },
        },
        select: { id: true },
      });
      return proveedor.id;
    });

    if (id === null) return Response.json({ error: "Alguno de los insumos elegidos no está disponible." }, { status: 400 });
    return Response.json({ id }, { status: 201 });
  } catch {
    return Response.json({ error: "No se pudo registrar el proveedor." }, { status: 500 });
  }
}
