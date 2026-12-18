import { TipoMovimiento } from "@/generated/prisma/client";
import { verificarAdmin } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { clasificarProducto, validarMerma } from "@/lib/merma";
import { costosEfectivos } from "@/lib/costos";

type Contexto = { params: Promise<{ id?: string }> };

function idValido(value: string | undefined): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export async function GET(_request: Request, context: Contexto): Promise<Response> {
  try {
    const autorizacion = await verificarAdmin();
    if (!autorizacion.autorizado) return autorizacion.respuesta;

    const stockId = idValido((await context.params).id);
    if (!stockId) return Response.json({ error: "El identificador de stock no es válido." }, { status: 400 });

    const stock = await prisma.stock.findUnique({
      where: { id: stockId },
      select: { id: true, producto: { select: { nombre: true } } },
    });
    if (!stock) return Response.json({ error: "No se encontró el registro de stock." }, { status: 404 });

    const movimientos = await prisma.movimientoStock.findMany({
      where: { stockId },
      orderBy: [{ fecha: "desc" }, { id: "desc" }],
      select: {
        id: true, tipo: true, cantidad: true, motivo: true, motivoMerma: true, costoUnitario: true, fecha: true, pedidoId: true,
        usuario: { select: { nombre: true, apellido: true } },
      },
    });

    return Response.json({
      movimientos: movimientos.map((movimiento) => ({
        id: movimiento.id,
        tipo: movimiento.tipo,
        cantidad: movimiento.cantidad,
        motivo: movimiento.motivo ?? "",
        motivoMerma: movimiento.motivoMerma,
        costoUnitario: movimiento.costoUnitario?.toFixed(2) ?? null,
        fecha: movimiento.fecha.toISOString(),
        pedidoId: movimiento.pedidoId,
        responsable: movimiento.usuario
          ? [movimiento.usuario.nombre, movimiento.usuario.apellido].filter(Boolean).join(" ")
          : "Sistema",
      })),
    });
  } catch {
    return Response.json({ error: "No se pudo consultar el historial de movimientos." }, { status: 500 });
  }
}

export async function POST(request: Request, context: Contexto): Promise<Response> {
  try {
    const autorizacion = await verificarAdmin();
    if (!autorizacion.autorizado) return autorizacion.respuesta;

    const stockId = idValido((await context.params).id);
    if (!stockId) return Response.json({ error: "El identificador de stock no es válido." }, { status: 400 });

    let body: unknown;
    try { body = await request.json(); }
    catch { return Response.json({ error: "El cuerpo debe ser JSON válido." }, { status: 400 }); }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return Response.json({ error: "Los datos del movimiento no son válidos." }, { status: 400 });
    }

    const data = body as Record<string, unknown>;
    if (Object.keys(data).some((key) => !["tipo", "cantidad", "motivo", "motivoMerma", "fecha"].includes(key))) {
      return Response.json({ error: "La solicitud contiene campos no permitidos." }, { status: 400 });
    }

    const { tipo, cantidad } = data;
    const tiposPermitidos: string[] = [TipoMovimiento.ENTRADA, TipoMovimiento.SALIDA, TipoMovimiento.MERMA];
    if (typeof tipo !== "string" || !tiposPermitidos.includes(tipo)) {
      return Response.json({ error: "El tipo de movimiento no es válido." }, { status: 400 });
    }
    if (typeof cantidad !== "number" || !Number.isSafeInteger(cantidad) || cantidad <= 0) {
      return Response.json({ error: "La cantidad debe ser un entero mayor que cero." }, { status: 400 });
    }

    // El texto libre es la "nota": obligatoria en entradas y salidas, opcional en mermas
    if (data.motivo !== undefined && typeof data.motivo !== "string") {
      return Response.json({ error: "El motivo debe ser un texto." }, { status: 400 });
    }
    const nota = typeof data.motivo === "string" ? data.motivo.trim() : "";
    if (nota.length > 500) {
      return Response.json({ error: "El motivo no puede superar los 500 caracteres." }, { status: 400 });
    }
    const esMerma = tipo === TipoMovimiento.MERMA;
    if (!esMerma && !nota) {
      return Response.json({ error: "El motivo es obligatorio." }, { status: 400 });
    }
    if (!esMerma && (data.motivoMerma !== undefined || data.fecha !== undefined)) {
      return Response.json({ error: "El motivo y la fecha de pérdida son solo para mermas." }, { status: 400 });
    }

    // Fecha de la pérdida (opcional): no puede ser futura ni tener más de un año
    let fecha: Date | undefined;
    if (data.fecha !== undefined) {
      fecha = typeof data.fecha === "string" ? new Date(data.fecha) : new Date(NaN);
      const ahora = Date.now();
      if (Number.isNaN(fecha.getTime()) || fecha.getTime() > ahora + 5 * 60_000 || fecha.getTime() < ahora - 365 * 86_400_000) {
        return Response.json({ error: "La fecha de la merma no es válida." }, { status: 400 });
      }
    }

    const resultado = await prisma.$transaction(async (tx) => {
      const stock = await tx.stock.findUnique({
        where: { id: stockId },
        select: { id: true, stockActual: true, productoId: true, producto: { select: { esPerecedero: true, tipo: true } } },
      });
      if (!stock) return { error: "No se encontró el registro de stock.", status: 404 as const };

      // Las mermas se validan según el tipo de producto y congelan su costo para valorizarlas
      let motivo = nota;
      let motivoMerma: "MARCHITA" | "DANADA" | "SOBRANTE" | "ROTA" | "DEFECTUOSA" | "EXTRAVIADA" | "OTRO" | null = null;
      let costoUnitario: string | null = null;
      if (esMerma) {
        const validada = validarMerma(clasificarProducto(stock.producto), data.motivoMerma, nota);
        if (!validada.ok) return { error: validada.error, status: 400 as const };
        motivo = validada.motivo;
        motivoMerma = validada.motivoMerma;
        costoUnitario = (await costosEfectivos(tx, [stock.productoId])).get(stock.productoId) ?? null;
      }

      const resta = tipo === TipoMovimiento.SALIDA || tipo === TipoMovimiento.MERMA;
      const nuevoStock = stock.stockActual + (resta ? -cantidad : cantidad);
      if (nuevoStock < 0) return { error: "No hay stock suficiente para registrar esa salida.", status: 409 as const };

      await tx.movimientoStock.create({
        data: {
          stockId,
          tipo: tipo as TipoMovimiento,
          cantidad,
          motivo,
          motivoMerma,
          costoUnitario,
          ...(fecha ? { fecha } : {}),
          usuarioId: Number(autorizacion.usuario.id),
        },
      });
      const actualizado = await tx.stock.update({
        where: { id: stockId },
        data: { stockActual: nuevoStock },
        select: { id: true, stockActual: true },
      });
      return { stock: actualizado };
    }, { isolationLevel: "Serializable" });

    if ("error" in resultado) return Response.json({ error: resultado.error }, { status: resultado.status });
    return Response.json({ movimientoRegistrado: true, stock: resultado.stock }, { status: 201 });
  } catch {
    return Response.json({ error: "No se pudo registrar el movimiento de stock." }, { status: 500 });
  }
}
