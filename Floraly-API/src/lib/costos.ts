import type { Prisma } from "@/generated/prisma/client";

type Cliente = Pick<Prisma.TransactionClient, "producto">;

// Costo unitario "efectivo" de cada producto, como texto con 2 decimales (o null si se desconoce):
// 1) el costo cargado en el producto; 2) si no tiene, la suma del costo de los insumos de su receta.
export async function costosEfectivos(db: Cliente, ids: number[]): Promise<Map<number, string | null>> {
  const productos = await db.producto.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      costo: true,
      receta: { select: { cantidad: true, insumo: { select: { costo: true } } } },
    },
  });

  const resultado = new Map<number, string | null>();
  for (const p of productos) {
    if (p.costo !== null) {
      resultado.set(p.id, p.costo.toFixed(2));
    } else if (p.receta.length > 0 && p.receta.every((r) => r.insumo.costo !== null)) {
      // Se suma en centavos para evitar errores de redondeo
      const centavos = p.receta.reduce((s, r) => s + Math.round(Number(r.insumo.costo) * 100) * r.cantidad, 0);
      resultado.set(p.id, (centavos / 100).toFixed(2));
    } else {
      resultado.set(p.id, null);
    }
  }
  return resultado;
}
