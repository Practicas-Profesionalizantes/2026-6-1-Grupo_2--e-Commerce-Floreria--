import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/api/client";

// Un pedido tal como lo devuelve GET /admin/entregas
type Entrega = {
  id: number;
  fechaEntrega: string | null;
  estado: string;
  tipoEntrega: string;
  total: string;
  dedicatoria: string | null;
  zona: string | null;
  cliente: string;
  direccion: string | null;
  productos: number;
};

const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// Colores por estado del pedido
const COLOR_ESTADO: Record<string, string> = {
  PENDIENTE: "bg-amber-100 text-amber-800",
  EN_PREPARACION: "bg-blue-100 text-blue-800",
  LISTO_PARA_ENTREGA: "bg-purple-100 text-purple-800",
  EN_CAMINO: "bg-indigo-100 text-indigo-800",
  ENTREGADO: "bg-green-100 text-green-800",
};

const dos = (n: number) => String(n).padStart(2, "0");
const claveDia = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
const etiqueta = (v: string) => v.replaceAll("_", " ").toLowerCase();
const dinero = (v: string) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(v));

// Rango [primer día del mes, primer día del mes siguiente) en formato YYYY-MM-DD
function rangoMes(año: number, mes: number) {
  const siguiente = new Date(año, mes + 1, 1);
  return { desde: `${año}-${dos(mes + 1)}-01`, hasta: claveDia(siguiente) };
}

// Tarjeta de un pedido (se usa en "Hoy", en el día elegido y en "sin fecha")
function TarjetaEntrega({ e }: { e: Entrega }) {
  return (
    <Link to={`/admin/pedidos/${e.id}`} className="block rounded-xl border border-sand bg-white p-4 hover:border-gold">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">
          {e.fechaEntrega ? `${hora(e.fechaEntrega)} · ` : ""}Pedido #{e.id} · {e.cliente}
        </p>
        <span className={`rounded-full px-3 py-1 text-xs capitalize ${COLOR_ESTADO[e.estado] ?? "bg-cream"}`}>{etiqueta(e.estado)}</span>
      </div>
      <p className="mt-1 text-sm text-cocoa">
        {e.tipoEntrega === "ENVIO" ? `Envío a ${e.direccion ?? "domicilio"}${e.zona ? ` (${e.zona})` : ""}` : "Retira en el local"}
      </p>
      <p className="mt-1 text-sm text-cocoa">{e.productos} producto(s) · {dinero(e.total)}</p>
      {e.dedicatoria && <p className="mt-1 text-sm">Dedicatoria: “{e.dedicatoria}”</p>}
    </Link>
  );
}

export default function AdminCalendarioPage() {
  const hoy = useMemo(() => new Date(), []);
  const [mostrado, setMostrado] = useState({ año: hoy.getFullYear(), mes: hoy.getMonth() });
  const [elegido, setElegido] = useState(claveDia(hoy));
  const [entregas, setEntregas] = useState<Entrega[]>([]);
  const [sinFecha, setSinFecha] = useState<Entrega[]>([]);
  const [deHoy, setDeHoy] = useState<Entrega[]>([]);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);

  // Entregas del mes que se está viendo
  const cargarMes = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      const { desde, hasta } = rangoMes(mostrado.año, mostrado.mes);
      const r = await api<{ pedidos: Entrega[]; sinFecha: Entrega[] }>(`/admin/entregas?desde=${desde}&hasta=${hasta}`);
      setEntregas(r.pedidos);
      setSinFecha(r.sinFecha);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar el calendario.");
    } finally {
      setCargando(false);
    }
  }, [mostrado]);

  // Entregas de hoy: se piden aparte para que se vean aunque se navegue a otro mes
  useEffect(() => {
    const manana = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1);
    api<{ pedidos: Entrega[] }>(`/admin/entregas?desde=${claveDia(hoy)}&hasta=${claveDia(manana)}`)
      .then((r) => setDeHoy(r.pedidos))
      .catch(() => setDeHoy([]));
  }, [hoy]);

  useEffect(() => { void cargarMes(); }, [cargarMes]);

  // Agrupa las entregas por día
  const porDia = useMemo(() => {
    const mapa = new Map<string, Entrega[]>();
    for (const e of entregas) {
      if (!e.fechaEntrega) continue;
      const clave = claveDia(new Date(e.fechaEntrega));
      mapa.set(clave, [...(mapa.get(clave) ?? []), e]);
    }
    return mapa;
  }, [entregas]);

  // Celdas del mes (la semana empieza el lunes)
  const celdas = useMemo(() => {
    const primero = new Date(mostrado.año, mostrado.mes, 1);
    const vacios = (primero.getDay() + 6) % 7;
    const diasDelMes = new Date(mostrado.año, mostrado.mes + 1, 0).getDate();
    return [...Array<null>(vacios).fill(null), ...Array.from({ length: diasDelMes }, (_, i) => i + 1)];
  }, [mostrado]);

  function moverMes(delta: number) {
    const d = new Date(mostrado.año, mostrado.mes + delta, 1);
    setMostrado({ año: d.getFullYear(), mes: d.getMonth() });
  }

  const claveHoy = claveDia(hoy);
  const delElegido = porDia.get(elegido) ?? [];

  return (
    <main className="mx-auto max-w-6xl px-6 py-10 text-bark">
      <h1 className="text-4xl">Calendario de entregas</h1>
      <p className="mt-2 text-cocoa">Organizá los encargos según su fecha de entrega.</p>

      {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-white p-3 text-red-700">{error}</p>}

      {/* Entregas de hoy, destacadas */}
      <section className="mt-6 rounded-2xl border-2 border-gold bg-white p-5">
        <h2 className="text-xl font-semibold">Hoy · {hoy.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })}</h2>
        {deHoy.length === 0 ? (
          <p className="mt-2 text-sm text-cocoa">No hay entregas programadas para hoy.</p>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-2">{deHoy.map((e) => <TarjetaEntrega key={e.id} e={e} />)}</div>
        )}
      </section>

      {/* Calendario del mes */}
      <section className="mt-6 rounded-2xl border border-sand bg-white p-5">
        <div className="flex items-center justify-between">
          <button onClick={() => moverMes(-1)} className="rounded-full border border-sand px-4 py-2 text-sm" aria-label="Mes anterior">←</button>
          <h2 className="text-xl font-semibold capitalize">{MESES[mostrado.mes]} {mostrado.año}</h2>
          <button onClick={() => moverMes(1)} className="rounded-full border border-sand px-4 py-2 text-sm" aria-label="Mes siguiente">→</button>
        </div>

        <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs text-cocoa">
          {DIAS.map((d) => <div key={d}>{d}</div>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {celdas.map((dia, i) => {
            if (dia === null) return <div key={`v${i}`} />;
            const clave = `${mostrado.año}-${dos(mostrado.mes + 1)}-${dos(dia)}`;
            const cantidad = porDia.get(clave)?.length ?? 0;
            const esHoy = clave === claveHoy;
            const seleccionado = clave === elegido;
            return (
              <button
                key={clave}
                onClick={() => setElegido(clave)}
                className={`min-h-16 rounded-lg border p-1 text-left text-sm ${seleccionado ? "border-bark bg-cream" : "border-sand"} ${esHoy ? "ring-2 ring-gold" : ""}`}
              >
                <span className={esHoy ? "font-bold text-gold" : ""}>{dia}</span>
                {cantidad > 0 && (
                  <span className="mt-1 block rounded-full bg-bark px-2 py-0.5 text-center text-xs text-white">
                    {cantidad} {cantidad === 1 ? "entrega" : "entregas"}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {cargando && <p className="mt-3 text-sm text-cocoa">Actualizando...</p>}
      </section>

      {/* Detalle del día elegido */}
      <section className="mt-6">
        <h2 className="text-xl font-semibold">
          {new Date(`${elegido}T12:00:00`).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })}
        </h2>
        {delElegido.length === 0 ? (
          <p className="mt-2 text-sm text-cocoa">No hay entregas este día.</p>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-2">{delElegido.map((e) => <TarjetaEntrega key={e.id} e={e} />)}</div>
        )}
      </section>

      {/* Pedidos activos que todavía no tienen fecha */}
      {sinFecha.length > 0 && (
        <section className="mt-8">
          <h2 className="text-xl font-semibold">Sin fecha de entrega</h2>
          <p className="text-sm text-cocoa">Pedidos activos a coordinar.</p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">{sinFecha.map((e) => <TarjetaEntrega key={e.id} e={e} />)}</div>
        </section>
      )}
    </main>
  );
}
