import { TipoProducto } from "@/generated/prisma/enums";
import { parsearMonto, pesos } from "@/lib/caja";
import type { Cliente } from "@/lib/caja";

export const RUBROS = ["FLORES", "FOLLAJE", "BOLSAS", "PACKAGING", "OTROS"] as const;
export type Rubro = (typeof RUBROS)[number];

export type DatosProveedor = {
  nombreEmpresa?: string;
  contacto?: string | null;
  telefono?: string | null;
  email?: string | null;
  cuit?: string | null;
  direccion?: string | null;
  notas?: string | null;
  activo?: boolean;
  rubros?: Rubro[];
  insumos?: { productoId: number; costoReferencia: string | null }[];
};

type Resultado = { ok: true; datos: DatosProveedor } | { ok: false; error: string };

const TEXTOS_OPCIONALES = { contacto: 120, telefono: 40, email: 120, cuit: 20, direccion: 200, notas: 500 } as const;
const esEntero = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;

// Valida el cuerpo de alta (completo) o de edición (parcial: solo valida lo que llega).
export function validarProveedor(body: unknown, parcial: boolean): Resultado {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Los datos del proveedor no son válidos." };
  }
  const b = body as Record<string, unknown>;
  const permitidos = ["nombreEmpresa", ...Object.keys(TEXTOS_OPCIONALES), "activo", "rubros", "insumos"];
  if (Object.keys(b).some((k) => !permitidos.includes(k))) {
    return { ok: false, error: "La solicitud contiene campos no permitidos." };
  }

  const datos: DatosProveedor = {};

  if (!parcial || b.nombreEmpresa !== undefined) {
    const nombre = typeof b.nombreEmpresa === "string" ? b.nombreEmpresa.trim() : "";
    if (nombre.length === 0 || nombre.length > 120) {
      return { ok: false, error: "Ingresá el nombre de la empresa (hasta 120 caracteres)." };
    }
    datos.nombreEmpresa = nombre;
  }

  for (const [campo, max] of Object.entries(TEXTOS_OPCIONALES)) {
    const valor = b[campo];
    if (valor === undefined) continue;
    if (valor !== null && typeof valor !== "string") return { ok: false, error: `El campo ${campo} no es válido.` };
    const texto = (valor ?? "").trim();
    if (texto.length > max) return { ok: false, error: `El campo ${campo} no puede superar los ${max} caracteres.` };
    if (campo === "email" && texto && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto)) {
      return { ok: false, error: "El email no es válido." };
    }
    (datos as unknown as Record<string, string | null>)[campo] = texto || null;
  }

  if (b.activo !== undefined) {
    if (typeof b.activo !== "boolean") return { ok: false, error: "El estado del proveedor no es válido." };
    datos.activo = b.activo;
  }

  if (b.rubros !== undefined) {
    if (!Array.isArray(b.rubros) || !b.rubros.every((r) => RUBROS.includes(r as Rubro))) {
      return { ok: false, error: "Los rubros no son válidos." };
    }
    datos.rubros = [...new Set(b.rubros as Rubro[])];
  }

  if (b.insumos !== undefined) {
    if (!Array.isArray(b.insumos) || b.insumos.length > 200) return { ok: false, error: "Los insumos no son válidos." };
    const lista: { productoId: number; costoReferencia: string | null }[] = [];
    for (const item of b.insumos as Record<string, unknown>[]) {
      if (!item || !esEntero(item.productoId)) return { ok: false, error: "Los insumos no son válidos." };
      let costo: string | null = null;
      if (item.costoReferencia !== undefined && item.costoReferencia !== null && item.costoReferencia !== "") {
        const c = parsearMonto(item.costoReferencia);
        if (c === null) return { ok: false, error: "El costo de un insumo no es válido." };
        costo = pesos(c);
      }
      lista.push({ productoId: item.productoId, costoReferencia: costo });
    }
    if (new Set(lista.map((i) => i.productoId)).size !== lista.length) {
      return { ok: false, error: "Hay insumos repetidos." };
    }
    datos.insumos = lista;
  }

  return { ok: true, datos };
}

// Verifica que todos los ids sean insumos activos que existen.
export async function sonInsumosValidos(cliente: Cliente, ids: number[]): Promise<boolean> {
  if (ids.length === 0) return true;
  const cantidad = await cliente.producto.count({ where: { id: { in: ids }, tipo: TipoProducto.INSUMO, activo: true } });
  return cantidad === ids.length;
}
