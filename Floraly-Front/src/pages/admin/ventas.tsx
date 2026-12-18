import { useEffect, useState } from "react";
import { api } from "@/api/client";

type ItemVenta = {
  producto: string;
  cantidad: number;
  precioUnitario: string;
  descuentoPorcentaje: number;
  subtotal: string;
};

type Venta = {
  id: number;
  fecha: string;
  cliente: { nombre: string; apellido: string | null; email: string };
  tipoEntrega: "ENVIO" | "RETIRO_LOCAL";
  estado: string;
  metodosPago: string[];
  items: ItemVenta[];
  subtotal: string;
  costoEnvio: string;
  total: string;
};

type RespuestaVentas = {
  periodo: { desde: string; hasta: string };
  resumen: { cantidad: number; subtotal: string; envios: string; total: string };
  ventas: Venta[];
};

const etiquetasEstado: Record<string, string> = {
  PENDIENTE: "Pendiente",
  EN_PREPARACION: "En preparación",
  LISTO_PARA_ENTREGA: "Listo para entrega",
  EN_CAMINO: "En camino",
  ENTREGADO: "Entregado",
};

const dinero = (v: string | number) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(v));
const fechaHora = (v: string) => new Date(v).toLocaleString("es-AR");

function hoyArgentina() {
  return new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
}

export default function AdminVentasPage() {
  const hoy = hoyArgentina();
  const [desde, setDesde] = useState(`${hoy.slice(0, 8)}01`);
  const [hasta, setHasta] = useState(hoy);
  const [datos, setDatos] = useState<RespuestaVentas | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  async function cargar() {
    setCargando(true);
    setError("");
    try {
      const params = new URLSearchParams({ desde, hasta });
      setDatos(await api<RespuestaVentas>(`/admin/ventas?${params.toString()}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar las ventas.");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => { void cargar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const rangoValido = Boolean(desde) && Boolean(hasta) && desde <= hasta;

  return (
    <main className="min-h-screen bg-cream px-6 py-10 text-bark">
      <div className="mx-auto max-w-5xl">
        <h1 className="mt-5 text-4xl">Ventas</h1>
        <p className="mt-2 text-cocoa">
          Las ventas se registran solas: cada pedido aparece acá cuando se confirma su pago. No hace falta cargarlas a mano.
        </p>

        <section className="mt-8 flex flex-wrap items-end gap-4 rounded-2xl border border-sand bg-white p-5">
          <label className="text-sm font-medium">Desde
            <input type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} className="mt-1 block rounded-lg border border-sand px-3 py-2" />
          </label>
          <label className="text-sm font-medium">Hasta
            <input type="date" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} className="mt-1 block rounded-lg border border-sand px-3 py-2" />
          </label>
          <button type="button" onClick={() => void cargar()} disabled={cargando || !rangoValido} className="rounded-full bg-bark px-5 py-2.5 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
            {cargando ? "Cargando..." : "Consultar"}
          </button>
        </section>

        {error && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-white p-4 text-red-700">{error}</p>}

        {datos && (
          <>
            <section className="mt-6 grid gap-4 sm:grid-cols-4">
              {([
                ["Ventas", String(datos.resumen.cantidad)],
                ["Subtotal", dinero(datos.resumen.subtotal)],
                ["Envíos cobrados", dinero(datos.resumen.envios)],
                ["Total", dinero(datos.resumen.total)],
              ] as const).map(([titulo, valor]) => (
                <div key={titulo} className="rounded-2xl border border-sand bg-white p-5">
                  <p className="text-sm text-cocoa">{titulo}</p>
                  <p className="mt-1 text-2xl font-semibold">{valor}</p>
                </div>
              ))}
            </section>

            <section className="mt-6 rounded-2xl border border-sand bg-white p-5 sm:p-7">
              <h2 className="text-xl font-semibold">Ventas del período</h2>
              {datos.ventas.length === 0 ? (
                <p className="py-8 text-cocoa">No hay ventas confirmadas en estas fechas.</p>
              ) : (
                <div className="mt-4 divide-y divide-sand">
                  {datos.ventas.map((venta) => (
                    <details key={venta.id} className="group py-3">
                      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3">
                        <span className="min-w-0">
                          <span className="font-medium">Pedido #{venta.id}</span>
                          <span className="ml-2 text-sm text-cocoa">{fechaHora(venta.fecha)}</span>
                          <span className="block text-sm text-cocoa">
                            {venta.cliente.nombre} {venta.cliente.apellido ?? ""} · {venta.tipoEntrega === "ENVIO" ? "Envío" : "Retiro"} · {venta.metodosPago.join(", ") || "—"} · {etiquetasEstado[venta.estado] ?? venta.estado}
                          </span>
                        </span>
                        <strong>{dinero(venta.total)}</strong>
                      </summary>
                      <div className="mt-3 rounded-xl bg-cream p-4 text-sm">
                        {venta.items.map((item, i) => (
                          <div key={i} className="flex justify-between gap-3 py-1">
                            <span>
                              {item.cantidad} × {item.producto}
                              <span className="text-cocoa"> ({dinero(item.precioUnitario)} c/u{item.descuentoPorcentaje > 0 ? `, -${item.descuentoPorcentaje}%` : ""})</span>
                            </span>
                            <span>{dinero(item.subtotal)}</span>
                          </div>
                        ))}
                        <div className="mt-2 flex justify-between border-t border-sand pt-2 text-cocoa"><span>Subtotal</span><span>{dinero(venta.subtotal)}</span></div>
                        <div className="flex justify-between text-cocoa"><span>Envío</span><span>{dinero(venta.costoEnvio)}</span></div>
                        <div className="flex justify-between font-semibold"><span>Total</span><span>{dinero(venta.total)}</span></div>
                      </div>
                    </details>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
