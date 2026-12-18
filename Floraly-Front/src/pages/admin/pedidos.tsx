import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/api/client";

type Estado = "PENDIENTE" | "EN_PREPARACION" | "LISTO_PARA_ENTREGA" | "EN_CAMINO" | "ENTREGADO" | "CANCELADO";
type Pedido = {
  id: number;
  fechaPedido: string;
  fechaEntregaProgramada: string | null;
  total: string;
  tipoEntrega: string;
  estado: Estado;
  cliente: { nombre: string; apellido: string | null; email: string };
  metodosPago: string[];
};
const transiciones: Record<Estado, Estado[]> = {
  PENDIENTE: ["EN_PREPARACION", "CANCELADO"],
  EN_PREPARACION: ["LISTO_PARA_ENTREGA", "CANCELADO"],
  LISTO_PARA_ENTREGA: ["EN_CAMINO", "ENTREGADO"],
  EN_CAMINO: ["ENTREGADO"], ENTREGADO: [], CANCELADO: [],
};
const etiquetas: Record<Estado, string> = {
  PENDIENTE: "Pendiente", EN_PREPARACION: "En preparación", LISTO_PARA_ENTREGA: "Listo para entrega",
  EN_CAMINO: "En camino", ENTREGADO: "Entregado", CANCELADO: "Cancelado",
};
const fecha = (v: string | null) => v ? new Date(v).toLocaleString("es-AR") : "—";

export default function AdminPedidosPage() {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  async function cargar() {
    setCargando(true); setError("");
    try { setPedidos(await api<Pedido[]>("/admin/pedidos")); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudieron cargar los pedidos."); }
    finally { setCargando(false); }
  }
  useEffect(() => { void cargar(); }, []);

  async function cambiarEstado(pedido: Pedido, estado: Estado) {
    setActualizando(pedido.id); setError(""); setMensaje("");
    try {
      await api(`/admin/pedidos/${pedido.id}`, { method: "PATCH", body: JSON.stringify({ estado }) });
      setMensaje(`Pedido #${pedido.id}: ${etiquetas[estado].toLowerCase()}.`);
      await cargar();
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo actualizar el pedido."); }
    finally { setActualizando(null); }
  }

  return <main className="min-h-screen bg-cream px-6 py-10 text-bark"><div className="mx-auto max-w-7xl">
    <div className="mt-5 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs uppercase tracking-widest text-gold">Floraly · Administración</p><h1 className="mt-2 text-4xl">Gestión de pedidos</h1><p className="mt-2 text-cocoa">Consultá los pedidos y actualizá su estado.</p></div>
    <button onClick={() => void cargar()} disabled={cargando} className="rounded-full border border-sand bg-white px-4 py-2 text-sm disabled:opacity-50">Actualizar</button></div>
    {error && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-white p-4 text-red-700">{error}</p>}
    {mensaje && <p role="status" className="mt-6 rounded-xl border border-green-200 bg-white p-4 text-green-800">{mensaje}</p>}
    <section className="mt-8 overflow-x-auto rounded-2xl border border-sand bg-white p-5"><div className="mb-4 flex justify-between gap-3"><h2 className="text-xl font-semibold">Pedidos registrados</h2><span className="text-sm text-cocoa">{pedidos.length} pedidos</span></div>
    {cargando ? <p className="py-8">Cargando pedidos...</p> : pedidos.length === 0 ? <p className="py-8 text-center text-cocoa">No hay pedidos registrados.</p> : <table className="w-full min-w-[850px] text-left text-sm"><thead><tr className="border-b border-sand">{["Pedido","Cliente","Fecha","Entrega","Total","Estado","Acciones"].map(x => <th key={x} className="px-3 py-3">{x}</th>)}</tr></thead><tbody>
    {pedidos.map(p => <tr key={p.id} className="border-b border-sand/70 last:border-0"><td className="px-3 py-4 font-semibold">#{p.id}</td><td className="px-3 py-4">{[p.cliente?.nombre,p.cliente?.apellido].filter(Boolean).join(" ")}<p className="text-xs text-cocoa">{p.cliente?.email}</p></td><td className="px-3 py-4">{fecha(p.fechaPedido)}</td><td className="px-3 py-4">{p.tipoEntrega}<p className="text-xs text-cocoa">{fecha(p.fechaEntregaProgramada)}</p></td><td className="px-3 py-4">${Number(p.total).toFixed(2)}</td><td className="px-3 py-4">{etiquetas[p.estado] ?? p.estado}</td><td className="px-3 py-4"><div className="flex flex-col items-start gap-2"><Link to={`/admin/pedidos/${p.id}`} className="text-gold hover:underline">Ver detalle</Link>{transiciones[p.estado]?.length > 0 && <select aria-label={`Cambiar estado del pedido ${p.id}`} value="" disabled={actualizando === p.id} onChange={e => { const v=e.target.value as Estado; if (transiciones[p.estado].includes(v)) void cambiarEstado(p,v); }} className="max-w-48 rounded-lg border border-sand bg-white px-2 py-2 text-xs"><option value="">Cambiar estado...</option>{transiciones[p.estado].map(v => <option key={v} value={v}>{etiquetas[v]}</option>)}</select>}{actualizando === p.id && <span className="text-xs">Actualizando...</span>}</div></td></tr>)}
    </tbody></table>}</section><p className="mt-4 text-xs text-cocoa">La API valida cada cambio de estado y administra los movimientos de stock correspondientes.</p>
  </div></main>;
}
