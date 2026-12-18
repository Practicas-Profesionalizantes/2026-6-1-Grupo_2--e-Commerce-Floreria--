import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/api/client";
import GananciasPanel from "@/components/admin/ganancias-panel";

type Pedido = {
  id: number;
  fechaPedido: string;
  total: string | number;
  tipoEntrega: string;
  estado: string;
  cliente?: { nombre?: string; apellido?: string; email?: string } | null;
  metodosPago?: string[];
};

const dinero = (valor: number) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(valor);
const fecha = (valor: string) =>
  new Intl.DateTimeFormat("es-AR", { dateStyle: "short" }).format(new Date(valor));

export default function AdminReportesPage() {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  async function cargar() {
    setCargando(true);
    setError("");
    try {
      const resultado = await api<Pedido[]>("/admin/pedidos");
      setPedidos(Array.isArray(resultado) ? resultado : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar los reportes.");
    } finally {
      setCargando(false);
    }
  }
  useEffect(() => { void cargar(); }, []);

  const resumen = useMemo(() => {
    const entregados = pedidos.filter((p) => p.estado.toUpperCase() === "ENTREGADO");
    const cancelados = pedidos.filter((p) => p.estado.toUpperCase() === "CANCELADO");
    const pendientes = pedidos.filter((p) => !["ENTREGADO", "CANCELADO"].includes(p.estado.toUpperCase()));
    const totalEntregado = entregados.reduce((suma, p) => suma + Number(p.total || 0), 0);
    return { entregados, cancelados, pendientes, totalEntregado };
  }, [pedidos]);

  const porEstado = useMemo(() => {
    const conteo = new Map<string, number>();
    pedidos.forEach((p) => conteo.set(p.estado, (conteo.get(p.estado) ?? 0) + 1));
    return [...conteo.entries()].sort((a, b) => b[1] - a[1]);
  }, [pedidos]);

  return (
    <main className="min-h-screen bg-cream px-6 py-10 text-bark">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="mt-5 text-4xl">Reportes</h1>
            <p className="mt-2 text-cocoa">Resumen de pedidos registrados y entregados.</p>
          </div>
          <button type="button" onClick={() => void cargar()} disabled={cargando} className="rounded-full border border-sand bg-white px-5 py-2 text-sm hover:bg-cream disabled:opacity-50">
            {cargando ? "Actualizando..." : "Actualizar"}
          </button>
        </div>

        <GananciasPanel />

        {error && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-white p-4 text-red-700">{error}</p>}
        {cargando ? <p className="mt-8 text-cocoa">Cargando reportes...</p> : !error && (
          <>
            <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <article className="rounded-2xl border border-sand bg-white p-5"><p className="text-sm text-cocoa">Pedidos registrados</p><p className="mt-2 text-3xl font-semibold">{pedidos.length}</p></article>
              <article className="rounded-2xl border border-sand bg-white p-5"><p className="text-sm text-cocoa">Pedidos entregados</p><p className="mt-2 text-3xl font-semibold">{resumen.entregados.length}</p></article>
              <article className="rounded-2xl border border-sand bg-white p-5"><p className="text-sm text-cocoa">Pendientes</p><p className="mt-2 text-3xl font-semibold">{resumen.pendientes.length}</p></article>
              <article className="rounded-2xl border border-sand bg-white p-5"><p className="text-sm text-cocoa">Monto de pedidos entregados</p><p className="mt-2 text-2xl font-semibold">{dinero(resumen.totalEntregado)}</p></article>
            </section>

            <section className="mt-6 grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-sand bg-white p-6">
                <h2 className="text-xl font-semibold">Pedidos por estado</h2>
                {porEstado.length === 0 ? <p className="mt-5 text-sm text-cocoa">Todavía no hay pedidos registrados.</p> : <ul className="mt-4 divide-y divide-sand">
                  {porEstado.map(([estado, cantidad]) => <li key={estado} className="flex justify-between gap-4 py-3"><span>{estado.replaceAll("_", " ")}</span><strong>{cantidad}</strong></li>)}
                </ul>}
                <p className="mt-4 text-xs text-cocoa">Cancelados: {resumen.cancelados.length}</p>
              </div>
              <div className="rounded-2xl border border-sand bg-white p-6">
                <h2 className="text-xl font-semibold">Últimos pedidos</h2>
                {pedidos.length === 0 ? <p className="mt-5 text-sm text-cocoa">No hay información para mostrar.</p> : <ul className="mt-4 divide-y divide-sand">
                  {pedidos.slice(0, 8).map((pedido) => <li key={pedido.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div><p className="font-medium">Pedido #{pedido.id}</p><p className="text-sm text-cocoa">{fecha(pedido.fechaPedido)} · {pedido.estado.replaceAll("_", " ")}</p></div>
                    <strong>{dinero(Number(pedido.total || 0))}</strong>
                  </li>)}
                </ul>}
                <Link to="/admin/pedidos" className="mt-4 inline-block text-sm text-gold hover:underline">Ver todos los pedidos →</Link>
              </div>
            </section>
            <p className="mt-5 text-xs text-cocoa">El monto mostrado suma los pedidos con estado ENTREGADO. Los datos provienen del listado administrativo de pedidos.</p>
          </>
        )}
      </div>
    </main>
  );
}
