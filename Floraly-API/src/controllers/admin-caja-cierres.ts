import { verificarAdmin } from "@/lib/auth-utils";
import { centavos, diaDate, diaTexto, fechaValida, hoyArgentina, pesos } from "@/lib/caja";
import { prisma } from "@/lib/prisma";

// Lista de cierres anteriores (?desde=&hasta=, por defecto los últimos 30 días).
export async function GET(request: Request): Promise<Response> {
  try {
    const admin = await verificarAdmin();
    if (!admin.autorizado) return admin.respuesta;

    const url = new URL(request.url);
    const hoy = hoyArgentina();
    const porDefecto = new Date(diaDate(hoy).getTime() - 30 * 86_400_000).toISOString().slice(0, 10);
    const desde = url.searchParams.get("desde") ?? porDefecto;
    const hasta = url.searchParams.get("hasta") ?? hoy;
    if (!fechaValida(desde) || !fechaValida(hasta) || hasta < desde) {
      return Response.json({ error: "El rango de fechas no es válido." }, { status: 400 });
    }

    const cierres = await prisma.cierreCaja.findMany({
      where: { fecha: { gte: diaDate(desde), lte: diaDate(hasta) } },
      orderBy: { fecha: "desc" },
      select: {
        fecha: true,
        cerradoEn: true,
        cantidadVentas: true,
        totalIngresos: true,
        totalEgresos: true,
        balance: true,
      },
    });

    return Response.json({
      periodo: { desde, hasta },
      cierres: cierres.map((c) => ({
        fecha: diaTexto(c.fecha),
        cerradoEn: c.cerradoEn.toISOString(),
        cantidadVentas: c.cantidadVentas,
        totalIngresos: pesos(centavos(c.totalIngresos)),
        totalEgresos: pesos(centavos(c.totalEgresos)),
        balance: pesos(centavos(c.balance)),
      })),
    });
  } catch {
    return Response.json({ error: "No se pudieron obtener los cierres." }, { status: 500 });
  }
}
