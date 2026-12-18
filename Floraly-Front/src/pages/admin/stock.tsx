import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/api/client";
import { useAuth } from "@/auth/auth-context";

type ProductoStock = {
  id: number;
  nombre: string;
  sku: string | null;
  activo: boolean;
  tipo: string;
  esPerecedero: boolean;
  stock: { id: number; stockActual: number; stockMinimo: number; unidadMedida: string } | null;
};
type Movimiento = {
  id: number;
  tipo: "ENTRADA" | "SALIDA" | "MERMA" | "AJUSTE";
  cantidad: number;
  motivo: string;
  fecha: string;
  pedidoId: number | null;
  responsable: string;
};
const TIPOS = [
  { value: "ENTRADA", label: "Entrada" },
  { value: "SALIDA", label: "Salida" },
  { value: "MERMA", label: "Merma" },
] as const;
// Motivos de merma según el tipo de producto (deben coincidir con src/lib/merma.ts del API):
// los perecederos (flores, ramos) se marchitan o dañan; los insumos y materiales se rompen o extravían.
const MOTIVOS_PERECEDERO = [
  { value: "MARCHITA", label: "Marchita" },
  { value: "DANADA", label: "Dañada" },
  { value: "SOBRANTE", label: "Sobrante sin vender" },
  { value: "OTRO", label: "Otro motivo" },
];
const MOTIVOS_MATERIAL = [
  { value: "ROTA", label: "Rota" },
  { value: "DEFECTUOSA", label: "Defectuosa" },
  { value: "EXTRAVIADA", label: "Extraviada o faltante" },
  { value: "OTRO", label: "Otro motivo" },
];
function motivosPara(p: ProductoStock | null) { return p?.esPerecedero ? MOTIVOS_PERECEDERO : MOTIVOS_MATERIAL; }
function hoyISO() { return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
function esAdministrador(role?: string) { return ["admin", "administrador"].includes((role ?? "").toLowerCase()); }
function fechaLegible(value: string) { return new Date(value).toLocaleString("es-AR"); }

export default function AdminStockPage() {
  const historialRef = useRef<HTMLElement | null>(null);
  const { user, loading } = useAuth();
  const [productos, setProductos] = useState<ProductoStock[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [soloBajo, setSoloBajo] = useState(false);
  const [seleccionado, setSeleccionado] = useState<ProductoStock | null>(null);
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [tipo, setTipo] = useState<(typeof TIPOS)[number]["value"]>("ENTRADA");
  const [cantidad, setCantidad] = useState("1");
  const [motivo, setMotivo] = useState("");
  const [motivoMerma, setMotivoMerma] = useState("");
  const [fechaMerma, setFechaMerma] = useState(hoyISO());
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    if (seleccionado && !cargandoHistorial) {
      historialRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [seleccionado, cargandoHistorial]);

  async function cargarStock() {
    const respuesta = await api<{ productos: ProductoStock[] }>("/admin/stock");
    setProductos(Array.isArray(respuesta.productos) ? respuesta.productos : []);
  }
  useEffect(() => {
    if (!user || !esAdministrador(user.role)) return;
    let activo = true;
    api<{ productos: ProductoStock[] }>("/admin/stock")
      .then((r) => { if (activo) setProductos(Array.isArray(r.productos) ? r.productos : []); })
      .catch((e: unknown) => { if (activo) setError(e instanceof Error ? e.message : "No se pudo cargar el stock."); })
      .finally(() => { if (activo) setCargando(false); });
    return () => { activo = false; };
  }, [user]);

  async function abrirMovimientos(producto: ProductoStock) {
    setSeleccionado(producto); setMensaje(""); setError(""); setMovimientos([]); setCargandoHistorial(true);
    try {
      if (!producto.stock) throw new Error("Este producto todavía no tiene un registro de stock.");
      const r = await api<{ movimientos: Movimiento[] }>(`/admin/stock/${producto.stock.id}/movimientos`);
      setMovimientos(Array.isArray(r.movimientos) ? r.movimientos : []);
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo cargar el historial."); }
    finally { setCargandoHistorial(false); }
  }
  async function registrarMovimiento(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!seleccionado?.stock) return;
    const numero = Number(cantidad);
    if (!Number.isSafeInteger(numero) || numero <= 0) { setError("Ingresá una cantidad entera mayor que cero."); return; }
    const esMerma = tipo === "MERMA";
    if (esMerma && !motivoMerma) { setError("Elegí el motivo de la merma."); return; }
    if ((!esMerma || motivoMerma === "OTRO") && !motivo.trim()) { setError("Describí el motivo."); return; }
    setGuardando(true); setError(""); setMensaje("");
    try {
      // En las mermas se envía además el motivo elegido y la fecha en que se perdió
      const cuerpo = esMerma
        ? { tipo, cantidad: numero, motivo: motivo.trim(), motivoMerma, fecha: fechaMerma === hoyISO() ? undefined : `${fechaMerma}T12:00:00` }
        : { tipo, cantidad: numero, motivo: motivo.trim() };
      await api(`/admin/stock/${seleccionado.stock.id}/movimientos`, {
        method: "POST", body: JSON.stringify(cuerpo),
      });
      setMensaje("Movimiento registrado correctamente."); setCantidad("1"); setMotivo(""); setMotivoMerma(""); setFechaMerma(hoyISO());
      await Promise.all([cargarStock(), abrirMovimientos(seleccionado)]);
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo registrar el movimiento."); }
    finally { setGuardando(false); }
  }

  const filtrados = useMemo(() => productos.filter((p) => {
    const coincide = `${p.nombre} ${p.sku ?? ""}`.toLowerCase().includes(busqueda.toLowerCase());
    return coincide && (!soloBajo || (p.stock?.stockActual ?? 0) <= (p.stock?.stockMinimo ?? 0));
  }), [productos, busqueda, soloBajo]);
  const bajoStock = productos.filter((p) => (p.stock?.stockActual ?? 0) <= (p.stock?.stockMinimo ?? 0)).length;
  if (loading || (cargando && user)) return <main className="min-h-screen bg-cream p-8 text-bark">Cargando stock...</main>;
  if (!user || !esAdministrador(user.role)) return <main className="min-h-screen bg-cream p-8 text-bark"><h1 className="text-3xl">Acceso denegado</h1><Link className="mt-4 inline-block text-gold" to="/">Volver a la tienda</Link></main>;

  return <main className="min-h-screen bg-cream px-5 py-9 text-bark sm:px-8"><div className="mx-auto max-w-7xl">
    <div className="mt-5 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs uppercase tracking-widest text-gold">Floraly · Administración</p><h1 className="mt-2 text-4xl">Control de stock</h1><p className="mt-2 text-cocoa">Consultá existencias y registrá entradas, salidas y mermas.</p></div><Link to="/admin/productos" className="rounded-full border border-sand bg-white px-4 py-2 text-sm">Ver productos</Link></div>
    <div className="mt-8 grid gap-4 sm:grid-cols-2"><section className="rounded-2xl border border-sand bg-white p-5"><p className="text-sm text-cocoa">Productos registrados</p><p className="mt-2 text-3xl font-semibold">{productos.length}</p></section><section className="rounded-2xl border border-amber-200 bg-white p-5"><p className="text-sm text-cocoa">En nivel mínimo o por debajo</p><p className="mt-2 text-3xl font-semibold">{bajoStock}</p></section></div>
    <section className="mt-7 rounded-2xl border border-sand bg-white p-5"><div className="flex flex-wrap items-center gap-3"><input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por nombre o SKU..." className="min-w-0 flex-1 rounded-xl border border-sand px-4 py-3 outline-none focus:border-gold"/><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={soloBajo} onChange={(e) => setSoloBajo(e.target.checked)}/> Mostrar solo stock bajo</label></div>
      {error && !seleccionado && <p className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b border-sand text-cocoa"><th className="px-3 py-3">Producto</th><th className="px-3 py-3">SKU</th><th className="px-3 py-3">Stock actual</th><th className="px-3 py-3">Stock mínimo</th><th className="px-3 py-3">Estado</th><th className="px-3 py-3">Acción</th></tr></thead><tbody>{filtrados.map((p) => { const actual=p.stock?.stockActual??0; const minimo=p.stock?.stockMinimo??0; const bajo=actual<=minimo; return <tr key={p.id} className="border-b border-sand/70 last:border-0"><td className="px-3 py-4 font-medium">{p.nombre}</td><td className="px-3 py-4">{p.sku||"—"}</td><td className="px-3 py-4">{actual} {p.stock?.unidadMedida??"unidades"}</td><td className="px-3 py-4">{minimo}</td><td className="px-3 py-4"><span className={`rounded-full px-3 py-1 text-xs ${bajo?"bg-amber-100 text-amber-800":"bg-green-100 text-green-800"}`}>{bajo?"Reponer":"Disponible"}</span></td><td className="px-3 py-4"><button type="button" disabled={!p.stock} onClick={() => void abrirMovimientos(p)} className="rounded-full bg-bark px-4 py-2 text-xs text-white disabled:opacity-40">Movimientos</button></td></tr>; })}</tbody></table>{filtrados.length===0&&<p className="py-8 text-center text-cocoa">No hay productos para mostrar.</p>}</div>
    </section>
    {seleccionado && <section ref={historialRef} className="mt-7 scroll-mt-24 rounded-2xl border border-sand bg-white p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs uppercase tracking-widest text-gold">Historial de inventario</p><h2 className="mt-1 text-2xl">{seleccionado.nombre}</h2><p className="text-sm text-cocoa">Stock actual: {seleccionado.stock?.stockActual ?? "—"} {seleccionado.stock?.unidadMedida ?? ""}</p></div><button type="button" onClick={() => setSeleccionado(null)} className="rounded-full border border-sand px-4 py-2 text-sm">Cerrar</button></div>
      {error&&<p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}{mensaje&&<p className="mt-4 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800">{mensaje}</p>}
      <form onSubmit={registrarMovimiento} className="mt-5 grid gap-3 rounded-xl bg-cream p-4 sm:grid-cols-4"><label className="text-sm">Tipo<select value={tipo} onChange={(e)=>{setTipo(e.target.value as typeof tipo);setMotivoMerma("");}} className="mt-1 w-full rounded-lg border border-sand bg-white p-3">{TIPOS.map((t)=><option key={t.value} value={t.value}>{t.label}</option>)}</select></label><label className="text-sm">Cantidad<input type="number" min="1" step="1" value={cantidad} onChange={(e)=>setCantidad(e.target.value)} className="mt-1 w-full rounded-lg border border-sand bg-white p-3"/></label>{tipo==="MERMA"&&<><label className="text-sm sm:col-span-2">Motivo de la merma<select value={motivoMerma} onChange={(e)=>setMotivoMerma(e.target.value)} className="mt-1 w-full rounded-lg border border-sand bg-white p-3"><option value="">Elegí un motivo...</option>{motivosPara(seleccionado).map((m)=><option key={m.value} value={m.value}>{m.label}</option>)}</select><span className="mt-1 block text-xs text-cocoa">{seleccionado.esPerecedero?"Producto perecedero (flor o ramo).":"Insumo o material."}</span></label><label className="text-sm">Fecha de la pérdida<input type="date" max={hoyISO()} value={fechaMerma} onChange={(e)=>setFechaMerma(e.target.value||hoyISO())} className="mt-1 w-full rounded-lg border border-sand bg-white p-3"/></label></>}<label className={`text-sm ${tipo==="MERMA"?"sm:col-span-4":"sm:col-span-2"}`}>{tipo==="MERMA"?"Detalle (opcional)":"Motivo"}<input maxLength={500} value={motivo} onChange={(e)=>setMotivo(e.target.value)} placeholder={tipo==="MERMA"?"Ej. se rompió el jarrón en el traslado":"Ej. Compra a proveedor, entrega especial..."} className="mt-1 w-full rounded-lg border border-sand bg-white p-3"/></label><div className="sm:col-span-4"><button disabled={guardando||!seleccionado.stock} className="rounded-full bg-bark px-5 py-3 text-sm text-white disabled:opacity-50">{guardando?"Registrando...":"Registrar movimiento"}</button></div></form>
      <h3 className="mt-6 text-lg font-semibold">Movimientos anteriores</h3>{cargandoHistorial?<p className="py-5 text-sm text-cocoa">Cargando historial...</p>:movimientos.length===0?<p className="py-5 text-sm text-cocoa">Todavía no hay movimientos registrados.</p>:<div className="mt-3 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead><tr className="border-b border-sand text-cocoa"><th className="px-3 py-3">Fecha</th><th className="px-3 py-3">Tipo</th><th className="px-3 py-3">Cantidad</th><th className="px-3 py-3">Motivo</th><th className="px-3 py-3">Responsable</th></tr></thead><tbody>{movimientos.map((m)=><tr key={m.id} className="border-b border-sand/70"><td className="px-3 py-3">{fechaLegible(m.fecha)}</td><td className="px-3 py-3">{m.tipo}</td><td className="px-3 py-3">{m.cantidad}</td><td className="px-3 py-3">{m.motivo}</td><td className="px-3 py-3">{m.responsable}</td></tr>)}</tbody></table></div>}</section>}
  </div></main>;
}
