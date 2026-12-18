import { useEffect, useMemo, useState } from "react";
import { api } from "@/api/client";
import ProveedoresTabs from "@/components/admin/proveedores-tabs";

type Estado = "PEDIDO" | "RECIBIDO" | "CANCELADO";
type InsumoProveedor = { productoId: number; nombre: string; costoReferencia: string | null };
type Proveedor = { id: number; nombreEmpresa: string; activo: boolean; insumos: InsumoProveedor[] };
type ItemCompra = { productoId: number; producto: string; cantidad: number; costoUnitario: string; subtotal: string };
type Compra = {
  id: number;
  fecha: string;
  estado: Estado;
  total: string;
  observaciones: string | null;
  recibidoEn: string | null;
  proveedor: { id: number; nombreEmpresa: string };
  items: ItemCompra[];
};
type RespuestaCompras = { periodo: { desde: string; hasta: string }; resumen: { cantidad: number; total: string }; compras: Compra[] };

const etiquetasEstado: Record<Estado, string> = { PEDIDO: "Pedido", RECIBIDO: "Recibido", CANCELADO: "Cancelado" };
const dinero = (v: string | number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(v));
const hoyArgentina = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
const fechaCorta = (texto: string) => new Date(`${texto}T12:00:00-03:00`).toLocaleDateString("es-AR");
const centavosDe = (texto: string) => Math.round(Number(texto.trim().replace(",", ".")) * 100);
const montoValido = (texto: string) => /^\d+([.,]\d{1,2})?$/.test(texto.trim()) && Number(texto.replace(",", ".")) > 0;

export default function AdminComprasPage() {
  const hoy = hoyArgentina();
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [datos, setDatos] = useState<RespuestaCompras | null>(null);
  const [filtroProveedor, setFiltroProveedor] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("");
  const [desde, setDesde] = useState(new Date(Date.now() - 3 * 3_600_000 - 90 * 86_400_000).toISOString().slice(0, 10));
  const [hasta, setHasta] = useState(hoy);

  const [nuevo, setNuevo] = useState(false);
  const [proveedorId, setProveedorId] = useState("");
  const [fecha, setFecha] = useState(hoy);
  const [observaciones, setObservaciones] = useState("");
  const [lineas, setLineas] = useState<Record<number, { cantidad: string; costo: string }>>({});

  const [cargando, setCargando] = useState(true);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  async function cargarHistorial() {
    setCargando(true);
    try {
      const params = new URLSearchParams({ desde, hasta });
      if (filtroProveedor) params.set("proveedorId", filtroProveedor);
      if (filtroEstado) params.set("estado", filtroEstado);
      setDatos(await api<RespuestaCompras>(`/admin/compras?${params.toString()}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar las compras.");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    api<{ proveedores: Proveedor[] }>("/admin/proveedores")
      .then((r) => setProveedores(r.proveedores))
      .catch((e) => setError(e instanceof Error ? e.message : "No se pudieron cargar los proveedores."));
    void cargarHistorial();
  }, []); 

  const proveedorElegido = proveedores.find((p) => String(p.id) === proveedorId);

  function elegirProveedor(id: string) {
    setProveedorId(id);
    setLineas({});
  }

  function alternarLinea(i: InsumoProveedor) {
    setLineas((actual) => {
      const siguiente = { ...actual };
      if (i.productoId in siguiente) delete siguiente[i.productoId];
      else siguiente[i.productoId] = { cantidad: "1", costo: i.costoReferencia ?? "" };
      return siguiente;
    });
  }

  const total = useMemo(
    () => Object.values(lineas).reduce((suma, l) => (/^\d+$/.test(l.cantidad) && montoValido(l.costo) ? suma + Number(l.cantidad) * centavosDe(l.costo) : suma), 0) / 100,
    [lineas],
  );

  async function registrarPedido() {
    setError("");
    setMensaje("");
    if (!proveedorElegido) { setError("Elegí un proveedor."); return; }
    const entradas = Object.entries(lineas);
    if (entradas.length === 0) { setError("Elegí al menos un insumo."); return; }
    const items = [];
    for (const [id, l] of entradas) {
      if (!/^[1-9]\d*$/.test(l.cantidad) || !montoValido(l.costo)) {
        setError("Revisá las cantidades (enteros) y los costos (mayores a cero).");
        return;
      }
      items.push({ productoId: Number(id), cantidad: Number(l.cantidad), costoUnitario: l.costo.trim().replace(",", ".") });
    }
    setTrabajando(true);
    try {
      await api("/admin/compras", {
        method: "POST",
        body: JSON.stringify({ proveedorId: proveedorElegido.id, fecha, observaciones, items }),
      });
      setMensaje("Pedido registrado.");
      setNuevo(false);
      setProveedorId("");
      setLineas({});
      setObservaciones("");
      await cargarHistorial();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo registrar el pedido.");
    } finally {
      setTrabajando(false);
    }
  }

  async function cambiarEstado(compra: Compra, estado: "RECIBIDO" | "CANCELADO") {
    const texto = estado === "RECIBIDO"
      ? `¿Marcar el pedido #${compra.id} como recibido? Las cantidades se suman al stock.`
      : `¿Cancelar el pedido #${compra.id}?`;
    if (!window.confirm(texto)) return;
    setError("");
    setMensaje("");
    setTrabajando(true);
    try {
      await api(`/admin/compras/${compra.id}`, { method: "PATCH", body: JSON.stringify({ estado }) });
      setMensaje(estado === "RECIBIDO" ? "Pedido recibido: el stock fue actualizado." : "Pedido cancelado.");
      await cargarHistorial();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo actualizar el pedido.");
    } finally {
      setTrabajando(false);
    }
  }

  const entrada = "mt-1 block rounded-lg border border-sand px-3 py-2";
  const activos = proveedores.filter((p) => p.activo);

  return (
    <main className="min-h-screen bg-cream px-6 py-10 text-bark">
      <div className="mx-auto max-w-5xl">
        <h1 className="mt-5 text-4xl">Compras a proveedores</h1>
        <p className="mt-2 text-cocoa">Registrá pedidos con su costo. Al marcarlos como recibidos, el stock se actualiza solo.</p>
        <ProveedoresTabs />

        {error && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-white p-4 text-red-700">{error}</p>}
        {mensaje && <p role="status" className="mt-6 rounded-xl border border-green-200 bg-white p-4 text-green-800">{mensaje}</p>}

        {!nuevo ? (
          <button type="button" onClick={() => { setError(""); setMensaje(""); setNuevo(true); }} className="mt-6 rounded-full bg-bark px-5 py-2.5 text-sm font-medium text-white hover:opacity-90">Nuevo pedido</button>
        ) : (
          <section className="mt-6 rounded-2xl border border-sand bg-white p-5 sm:p-7">
            <h2 className="text-xl font-semibold">Nuevo pedido</h2>
            <div className="mt-4 flex flex-wrap gap-4">
              <label className="min-w-56 flex-1 text-sm font-medium">Proveedor
                <select value={proveedorId} onChange={(e) => elegirProveedor(e.target.value)} className={`${entrada} w-full bg-white`}>
                  <option value="">Seleccionar proveedor</option>
                  {activos.map((p) => <option key={p.id} value={p.id}>{p.nombreEmpresa}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium">Fecha
                <input type="date" value={fecha} max={hoy} onChange={(e) => e.target.value && setFecha(e.target.value)} className={entrada} />
              </label>
            </div>

            {proveedorElegido && (
              proveedorElegido.insumos.length === 0 ? (
                <p className="mt-4 text-sm text-cocoa">Este proveedor no tiene insumos asociados. Asocialos desde Proveedores → Editar.</p>
              ) : (
                <div className="mt-4 divide-y divide-sand rounded-xl border border-sand">
                  {proveedorElegido.insumos.map((i) => {
                    const linea = lineas[i.productoId];
                    return (
                      <div key={i.productoId} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" checked={Boolean(linea)} onChange={() => alternarLinea(i)} />
                          {i.nombre}
                        </label>
                        {linea && (
                          <div className="flex items-center gap-2 text-sm">
                            <input aria-label={`Cantidad de ${i.nombre}`} inputMode="numeric" value={linea.cantidad} onChange={(e) => setLineas((a) => ({ ...a, [i.productoId]: { ...linea, cantidad: e.target.value } }))} className="w-20 rounded-lg border border-sand px-3 py-1.5" />
                            <span>×</span>
                            <input aria-label={`Costo unitario de ${i.nombre}`} inputMode="decimal" placeholder="Costo $" value={linea.costo} onChange={(e) => setLineas((a) => ({ ...a, [i.productoId]: { ...linea, costo: e.target.value } }))} className="w-28 rounded-lg border border-sand px-3 py-1.5" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            )}

            <label className="mt-4 block text-sm font-medium">Observaciones
              <textarea value={observaciones} maxLength={500} rows={2} onChange={(e) => setObservaciones(e.target.value)} className={`${entrada} w-full`} />
            </label>
            <div className="mt-4 flex items-center justify-between text-lg"><span>Total del pedido</span><strong>{dinero(total)}</strong></div>
            <div className="mt-5 flex gap-3">
              <button type="button" onClick={() => void registrarPedido()} disabled={trabajando} className="rounded-full bg-bark px-6 py-2.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50">{trabajando ? "Guardando..." : "Registrar pedido"}</button>
              <button type="button" onClick={() => setNuevo(false)} disabled={trabajando} className="rounded-full border border-sand px-6 py-2.5 text-sm hover:bg-cream">Cancelar</button>
            </div>
          </section>
        )}

        <section className="mt-8 flex flex-wrap items-end gap-4 rounded-2xl border border-sand bg-white p-5">
          <label className="text-sm font-medium">Proveedor
            <select value={filtroProveedor} onChange={(e) => setFiltroProveedor(e.target.value)} className={`${entrada} bg-white`}>
              <option value="">Todos</option>
              {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombreEmpresa}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium">Estado
            <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)} className={`${entrada} bg-white`}>
              <option value="">Todos</option>
              {(Object.keys(etiquetasEstado) as Estado[]).map((e) => <option key={e} value={e}>{etiquetasEstado[e]}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium">Desde
            <input type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} className={entrada} />
          </label>
          <label className="text-sm font-medium">Hasta
            <input type="date" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} className={entrada} />
          </label>
          <button type="button" onClick={() => void cargarHistorial()} disabled={cargando || !desde || !hasta || desde > hasta} className="rounded-full bg-bark px-5 py-2.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50">{cargando ? "Cargando..." : "Consultar"}</button>
        </section>

        {datos && (
          <section className="mt-6 rounded-2xl border border-sand bg-white p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold">Historial de compras</h2>
              <p className="text-sm text-cocoa">{datos.resumen.cantidad} {datos.resumen.cantidad === 1 ? "pedido" : "pedidos"} · Total sin cancelados: <strong className="text-bark">{dinero(datos.resumen.total)}</strong></p>
            </div>
            {datos.compras.length === 0 ? (
              <p className="py-6 text-cocoa">No hay compras para estos filtros.</p>
            ) : (
              <div className="mt-3 divide-y divide-sand">
                {datos.compras.map((c) => (
                  <details key={c.id} className="py-3">
                    <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3">
                      <span className="min-w-0">
                        <span className="font-medium">#{c.id} · {c.proveedor.nombreEmpresa}</span>
                        <span className="block text-sm text-cocoa">{fechaCorta(c.fecha)} · {etiquetasEstado[c.estado]}</span>
                      </span>
                      <strong className={c.estado === "CANCELADO" ? "text-cocoa line-through" : ""}>{dinero(c.total)}</strong>
                    </summary>
                    <div className="mt-3 rounded-xl bg-cream p-4 text-sm">
                      {c.items.map((i) => (
                        <div key={i.productoId} className="flex justify-between gap-3 py-1">
                          <span>{i.cantidad} × {i.producto} <span className="text-cocoa">({dinero(i.costoUnitario)} c/u)</span></span>
                          <span>{dinero(i.subtotal)}</span>
                        </div>
                      ))}
                      {c.observaciones && <p className="mt-2 border-t border-sand pt-2 text-cocoa">{c.observaciones}</p>}
                      {c.estado === "PEDIDO" && (
                        <div className="mt-3 flex gap-2 border-t border-sand pt-3">
                          <button type="button" onClick={() => void cambiarEstado(c, "RECIBIDO")} disabled={trabajando} className="rounded-full bg-bark px-4 py-1.5 text-sm text-white hover:opacity-90 disabled:opacity-50">Marcar recibido</button>
                          <button type="button" onClick={() => void cambiarEstado(c, "CANCELADO")} disabled={trabajando} className="rounded-full border border-sand bg-white px-4 py-1.5 text-sm hover:bg-cream disabled:opacity-50">Cancelar pedido</button>
                        </div>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
