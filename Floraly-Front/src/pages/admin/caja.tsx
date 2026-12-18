import { useEffect, useState } from "react";
import { api } from "@/api/client";

type IngresoPorMedio = { metodo: string; monto: string; pagos: number };
type Gasto = { id: number; concepto: string; monto: string };
type ResumenCaja = {
  fecha: string;
  cerrado: boolean;
  cerradoEn: string | null;
  cerradoPor: string | null;
  cantidadVentas: number;
  ingresosPorMedio: IngresoPorMedio[];
  totalIngresos: string;
  gastos: Gasto[];
  totalEgresos: string;
  balance: string;
};
type CierreResumen = {
  fecha: string;
  cerradoEn: string;
  cantidadVentas: number;
  totalIngresos: string;
  totalEgresos: string;
  balance: string;
};

const dinero = (v: string | number) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(v));
const fechaLarga = (texto: string) =>
  new Date(`${texto}T12:00:00-03:00`).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const hoyArgentina = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

export default function AdminCajaPage() {
  const [fecha, setFecha] = useState(hoyArgentina());
  const [resumen, setResumen] = useState<ResumenCaja | null>(null);
  const [cierres, setCierres] = useState<CierreResumen[]>([]);
  const [concepto, setConcepto] = useState("");
  const [monto, setMonto] = useState("");
  const [cargando, setCargando] = useState(true);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  async function cargar(dia = fecha) {
    setCargando(true);
    setError("");
    try {
      const [r, c] = await Promise.all([
        api<ResumenCaja>(`/admin/caja?fecha=${dia}`),
        api<{ cierres: CierreResumen[] }>("/admin/caja/cierres"),
      ]);
      setResumen(r);
      setCierres(c.cierres);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar la caja.");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => { void cargar(fecha); }, [fecha]); // eslint-disable-line react-hooks/exhaustive-deps

  async function accion(tarea: () => Promise<void>, textoOk: string) {
    setTrabajando(true);
    setError("");
    setMensaje("");
    try {
      await tarea();
      setMensaje(textoOk);
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la acción.");
    } finally {
      setTrabajando(false);
    }
  }

  function agregarGasto() {
    if (!concepto.trim()) { setError("Ingresá el concepto del gasto."); return; }
    if (!/^\d+([.,]\d{1,2})?$/.test(monto.trim()) || Number(monto.replace(",", ".")) <= 0) {
      setError("Ingresá un monto mayor a cero (hasta 2 decimales).");
      return;
    }
    void accion(async () => {
      await api("/admin/caja/gastos", {
        method: "POST",
        body: JSON.stringify({ fecha, concepto: concepto.trim(), monto: monto.trim().replace(",", ".") }),
      });
      setConcepto("");
      setMonto("");
    }, "Gasto registrado.");
  }

  function eliminarGasto(id: number) {
    void accion(async () => { await api(`/admin/caja/gastos/${id}`, { method: "DELETE" }); }, "Gasto eliminado.");
  }

  function cerrarCaja() {
    if (!window.confirm(`¿Cerrar la caja del ${fecha}? Después no se podrán cargar ni borrar gastos de ese día.`)) return;
    void accion(async () => {
      await api("/admin/caja/cierre", { method: "POST", body: JSON.stringify({ fecha }) });
    }, "Caja cerrada correctamente.");
  }

  const abierto = resumen !== null && !resumen.cerrado;
  const balanceNegativo = resumen !== null && Number(resumen.balance) < 0;

  return (
    <main className="min-h-screen bg-cream px-6 py-10 text-bark">
      <div className="mx-auto max-w-5xl">
        <h1 className="mt-5 text-4xl">Cierre de caja</h1>
        <p className="mt-2 text-cocoa">Resumen de ventas e ingresos por medio de pago, gastos y balance de cada jornada.</p>

        <section className="mt-8 flex flex-wrap items-end gap-4 rounded-2xl border border-sand bg-white p-5">
          <label className="text-sm font-medium">Día
            <input type="date" value={fecha} max={hoyArgentina()} onChange={(e) => e.target.value && setFecha(e.target.value)} className="mt-1 block rounded-lg border border-sand px-3 py-2" />
          </label>
          {resumen && (
            <p className="pb-2 text-sm capitalize text-cocoa">
              {fechaLarga(resumen.fecha)} · {resumen.cerrado ? `Cerrada por ${resumen.cerradoPor}` : "Caja abierta"}
            </p>
          )}
        </section>

        {error && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-white p-4 text-red-700">{error}</p>}
        {mensaje && <p role="status" className="mt-6 rounded-xl border border-green-200 bg-white p-4 text-green-800">{mensaje}</p>}
        {cargando && !resumen && <p className="mt-6 text-cocoa">Cargando caja...</p>}

        {resumen && (
          <>
            <section className="mt-6 grid gap-4 sm:grid-cols-4">
              {([
                ["Ventas", String(resumen.cantidadVentas), ""],
                ["Ingresos", dinero(resumen.totalIngresos), ""],
                ["Egresos", dinero(resumen.totalEgresos), ""],
                ["Balance", dinero(resumen.balance), balanceNegativo ? "text-red-700" : "text-green-800"],
              ] as const).map(([titulo, valor, color]) => (
                <div key={titulo} className="rounded-2xl border border-sand bg-white p-5">
                  <p className="text-sm text-cocoa">{titulo}</p>
                  <p className={`mt-1 text-2xl font-semibold ${color}`}>{valor}</p>
                </div>
              ))}
            </section>

            <section className="mt-6 rounded-2xl border border-sand bg-white p-5 sm:p-7">
              <h2 className="text-xl font-semibold">Ingresos por medio de pago</h2>
              {resumen.ingresosPorMedio.length === 0 ? (
                <p className="py-4 text-cocoa">No hay pagos confirmados en este día.</p>
              ) : (
                <div className="mt-3 divide-y divide-sand">
                  {resumen.ingresosPorMedio.map((m) => (
                    <div key={m.metodo} className="flex justify-between py-2">
                      <span>{m.metodo} <span className="text-sm text-cocoa">({m.pagos} {m.pagos === 1 ? "pago" : "pagos"})</span></span>
                      <strong>{dinero(m.monto)}</strong>
                    </div>
                  ))}
                  <div className="flex justify-between py-2 font-semibold"><span>Total ingresos</span><span>{dinero(resumen.totalIngresos)}</span></div>
                </div>
              )}
            </section>

            <section className="mt-6 rounded-2xl border border-sand bg-white p-5 sm:p-7">
              <h2 className="text-xl font-semibold">Gastos y egresos</h2>
              {resumen.gastos.length === 0 ? (
                <p className="py-4 text-cocoa">No se registraron gastos en este día.</p>
              ) : (
                <div className="mt-3 divide-y divide-sand">
                  {resumen.gastos.map((g) => (
                    <div key={g.id} className="flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0 flex-1">{g.concepto}</span>
                      <strong>{dinero(g.monto)}</strong>
                      {abierto && (
                        <button type="button" onClick={() => eliminarGasto(g.id)} disabled={trabajando} className="rounded-full border border-sand px-3 py-1 text-xs hover:bg-cream disabled:opacity-50">Quitar</button>
                      )}
                    </div>
                  ))}
                  <div className="flex justify-between py-2 font-semibold"><span>Total egresos</span><span>{dinero(resumen.totalEgresos)}</span></div>
                </div>
              )}

              {abierto && (
                <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-sand pt-4">
                  <label className="min-w-48 flex-1 text-sm font-medium">Concepto
                    <input value={concepto} maxLength={120} onChange={(e) => setConcepto(e.target.value)} placeholder="Ej.: Flete, bolsas, limpieza" className="mt-1 block w-full rounded-lg border border-sand px-3 py-2" />
                  </label>
                  <label className="w-36 text-sm font-medium">Monto
                    <input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0,00" className="mt-1 block w-full rounded-lg border border-sand px-3 py-2" />
                  </label>
                  <button type="button" onClick={agregarGasto} disabled={trabajando} className="rounded-full bg-bark px-5 py-2.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50">Agregar gasto</button>
                </div>
              )}
            </section>

            {abierto && (
              <button type="button" onClick={cerrarCaja} disabled={trabajando} className="mt-6 w-full rounded-full bg-bark px-6 py-3 font-medium text-white hover:opacity-90 disabled:opacity-50">
                {trabajando ? "Procesando..." : "Cerrar caja del día"}
              </button>
            )}
          </>
        )}

        <section className="mt-10 rounded-2xl border border-sand bg-white p-5 sm:p-7">
          <h2 className="text-xl font-semibold">Cierres anteriores</h2>
          <p className="mt-1 text-sm text-cocoa">Últimos 30 días. Tocá un día para ver su detalle.</p>
          {cierres.length === 0 ? (
            <p className="py-4 text-cocoa">Todavía no hay cierres en este período.</p>
          ) : (
            <div className="mt-3 divide-y divide-sand">
              {cierres.map((c) => (
                <button key={c.fecha} type="button" onClick={() => { setFecha(c.fecha); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left hover:bg-cream">
                  <span className="capitalize">{fechaLarga(c.fecha)} <span className="text-sm normal-case text-cocoa">· {c.cantidadVentas} {c.cantidadVentas === 1 ? "venta" : "ventas"}</span></span>
                  <span className="text-sm">Ingresos {dinero(c.totalIngresos)} · Egresos {dinero(c.totalEgresos)} · <strong className={Number(c.balance) < 0 ? "text-red-700" : ""}>Balance {dinero(c.balance)}</strong></span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
