import type { Prisma } from "@/generated/prisma/client";
import { EstadoPago, EstadoPedido } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

const ZONA_ARG = "-03:00";
const TZ_ARG = "America/Argentina/Buenos_Aires";

export type Cliente = typeof prisma | Prisma.TransactionClient;

function stringACentavos(texto: string): number {
  const limpio = texto.trim();
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(limpio);
  if (!match) return 0;

  const signo = match[1] === "-" ? -1 : 1;
  const entera = match[2];
  const frac = (match[3] ?? "").padEnd(3, "0");
  const base = Number(entera) * 100;
  const cent = Number(frac.slice(0, 2));
  const redondeo = frac[2] >= "5" ? 1 : 0;

  return signo * (base + cent + redondeo);
}

export const centavos = (valor: { toString(): string } | null | undefined): number =>
  valor ? stringACentavos(valor.toString()) : 0;

export const pesos = (c: number) => (c / 100).toFixed(2);

export function hoyArgentina(): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ_ARG,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const y = partes.find((p) => p.type === "year")?.value ?? "1970";
  const m = partes.find((p) => p.type === "month")?.value ?? "01";
  const d = partes.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function fechaValida(valor: unknown): valor is string {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

export const diaDate = (texto: string) => new Date(`${texto}T00:00:00.000Z`);
export const diaTexto = (fecha: Date) => fecha.toISOString().slice(0, 10);

export function parsearMonto(valor: unknown): number | null {
  const texto = String(valor ?? "").trim();
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(texto)) return null;
  const c = stringACentavos(texto);
  return c > 0 ? c : null;
}

export type IngresoPorMedio = { metodo: string; monto: string; pagos: number };

export async function calcularDia(cliente: Cliente, fecha: string) {
  const desde = new Date(`${fecha}T00:00:00${ZONA_ARG}`);
  const hasta = new Date(desde.getTime() + 86_400_000);

  const [pagos, gastos] = await Promise.all([
    cliente.pago.findMany({
      where: {
        estado: EstadoPago.APROBADO,
        fechaPago: { gte: desde, lt: hasta },
        pedido: { estado: { not: EstadoPedido.CANCELADO } },
      },
      select: {
        pedidoId: true,
        monto: true,
        metodoPago: { select: { nombre: true } },
      },
    }),
    cliente.gastoCaja.findMany({
      where: { fecha: diaDate(fecha) },
      orderBy: { id: "asc" },
      select: { id: true, concepto: true, monto: true },
    }),
  ]);

  const porMedio = new Map<string, { centavos: number; pagos: number }>();
  let totalIngresos = 0;
  for (const pago of pagos) {
    const c = centavos(pago.monto);
    totalIngresos += c;
    const actual = porMedio.get(pago.metodoPago.nombre) ?? {
      centavos: 0,
      pagos: 0,
    };
    porMedio.set(pago.metodoPago.nombre, {
      centavos: actual.centavos + c,
      pagos: actual.pagos + 1,
    });
  }

  const ingresosPorMedio: IngresoPorMedio[] = [...porMedio.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], "es"))
    .map(([metodo, v]) => ({
      metodo,
      monto: pesos(v.centavos),
      pagos: v.pagos,
    }));

  const totalEgresos = gastos.reduce((suma, g) => suma + centavos(g.monto), 0);

  return {
    cantidadVentas: new Set(pagos.map((p) => p.pedidoId)).size,
    ingresosPorMedio,
    totalIngresos,
    gastos: gastos.map((g) => ({
      id: g.id,
      concepto: g.concepto,
      monto: pesos(centavos(g.monto)),
    })),
    totalEgresos,
    balance: totalIngresos - totalEgresos,
  };
}