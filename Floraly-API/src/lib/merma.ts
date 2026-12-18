import { MotivoMerma } from "@/generated/prisma/enums";

// La merma no se trata igual para todos los productos:
// - PERECEDERO: flores, ramos y todo lo que se marchita (esPerecedero = true)
// - INSUMO: bolsas de regalo, papel, cintas y otros materiales (tipo INSUMO, no perecedero)
// - GENERAL: cualquier otro producto no perecedero (macetas, accesorios, etc.)
export type ClaseMerma = "PERECEDERO" | "INSUMO" | "GENERAL";

export function clasificarProducto(p: { esPerecedero: boolean; tipo: string }): ClaseMerma {
  if (p.esPerecedero) return "PERECEDERO";
  return p.tipo === "INSUMO" ? "INSUMO" : "GENERAL";
}

// Motivos permitidos según la clase de producto
export const MOTIVOS_POR_CLASE: Record<ClaseMerma, MotivoMerma[]> = {
  PERECEDERO: ["MARCHITA", "DANADA", "SOBRANTE", "OTRO"],
  INSUMO: ["ROTA", "DEFECTUOSA", "EXTRAVIADA", "OTRO"],
  GENERAL: ["ROTA", "DEFECTUOSA", "EXTRAVIADA", "OTRO"],
};

export const ETIQUETA_MOTIVO: Record<MotivoMerma, string> = {
  MARCHITA: "Marchita",
  DANADA: "Dañada",
  SOBRANTE: "Sobrante sin vender",
  ROTA: "Rota",
  DEFECTUOSA: "Defectuosa",
  EXTRAVIADA: "Extraviada o faltante",
  OTRO: "Otro motivo",
};

type Resultado = { ok: true; motivoMerma: MotivoMerma; motivo: string } | { ok: false; error: string };

// Valida el motivo de la merma y arma el texto que se guarda en el historial
export function validarMerma(clase: ClaseMerma, motivoMerma: unknown, nota: string): Resultado {
  const permitidos = MOTIVOS_POR_CLASE[clase];
  if (typeof motivoMerma !== "string" || !permitidos.includes(motivoMerma as MotivoMerma)) {
    return { ok: false, error: "Elegí un motivo de merma válido para este tipo de producto." };
  }
  if (motivoMerma === "OTRO" && !nota) {
    return { ok: false, error: "Describí el motivo de la merma." };
  }
  const etiqueta = ETIQUETA_MOTIVO[motivoMerma as MotivoMerma];
  return { ok: true, motivoMerma: motivoMerma as MotivoMerma, motivo: nota ? `${etiqueta}: ${nota}` : etiqueta };
}
