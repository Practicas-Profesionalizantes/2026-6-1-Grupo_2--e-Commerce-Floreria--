import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "@/api/client";

// Forma de los datos que devuelve GET /admin/pedidos/:id
type Pago = {
  id: number;
  estado: string;
  monto: string;
  fechaPago: string | null;
  comprobanteUrl: string | null;
  metodoPago: { nombre: string };
};

type Detalle = {
  id: number;
  producto: { nombre: string; sku: string | null };
  cantidad: number;
  precioUnitario: string;
};

type Pedido = {
  id: number;
  fechaPedido: string;
  fechaEntregaProgramada: string | null;
  tipoEntrega: string;
  estado: string;
  observaciones: string | null;
  telefonoContacto: string | null;
  dedicatoria: string | null;
  subtotal: string;
  costoEnvio: string;
  total: string;
  zonaEnvioNombre: string | null;
  usuario: { nombre: string; apellido: string | null; email: string; telefono: string | null };
  direccion: { calle: string; numero: string; piso: string | null; depto: string | null; localidad: string; referencia: string | null } | null;
  detalles: Detalle[];
  pagos: Pago[];
  historial: { estado: string; fechaCambio: string }[];
};

// Mismas transiciones que valida el servidor (admin-pedidos-id.ts)
const TRANSICIONES: Record<string, string[]> = {
  PENDIENTE: ["EN_PREPARACION", "CANCELADO"],
  EN_PREPARACION: ["LISTO_PARA_ENTREGA", "CANCELADO"],
  LISTO_PARA_ENTREGA: ["EN_CAMINO", "ENTREGADO"],
  EN_CAMINO: ["ENTREGADO"],
  ENTREGADO: [],
  CANCELADO: [],
};

const etiqueta = (valor: string) => valor.replaceAll("_", " ").toLowerCase();
const fecha = (valor: string | null) => (valor ? new Date(valor).toLocaleString("es-AR") : "A coordinar");

export default function AdminPedidoDetallePage() {
  const { id } = useParams();
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);

  // Carga (o recarga) el pedido desde la API
  const cargar = useCallback(async () => {
    try {
      const r = await api<{ pedido: Pedido }>(`/admin/pedidos/${id}`);
      setPedido(r.pedido);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Ejecuta una acción administrativa (aprobar, rechazar, cambiar estado) y recarga
  async function ejecutar(ruta: string, opciones: RequestInit, mensaje: string) {
    setOcupado(true);
    setError("");
    setAviso("");
    try {
      await api(ruta, opciones);
      setAviso(mensaje);
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  if (!pedido) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-10 text-bark">
        <Link to="/admin/pedidos" className="text-sm text-gold">← Volver a pedidos</Link>
        {error ? <p role="alert" className="mt-6 text-red-700">{error}</p> : <p className="mt-6">Cargando pedido...</p>}
      </main>
    );
  }

  const siguientes = TRANSICIONES[pedido.estado] ?? [];
  const d = pedido.direccion;

  return (
    <main className="mx-auto max-w-5xl px-6 py-10 text-bark">
      <Link to="/admin/pedidos" className="text-sm text-gold">← Volver a pedidos</Link>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl">Pedido #{pedido.id}</h1>
        <span className="rounded-full bg-white px-4 py-2 text-sm capitalize">{etiqueta(pedido.estado)}</span>
      </div>

      {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-white p-3 text-red-700">{error}</p>}
      {aviso && <p className="mt-4 rounded-xl border border-green-200 bg-white p-3 text-green-700">{aviso}</p>}

      {/* Datos del cliente y de la entrega */}
      <section className="mt-6 grid gap-4 sm:grid-cols-2">
        <article className="rounded-2xl border border-sand bg-white p-5">
          <h2 className="text-lg font-semibold">Cliente</h2>
          <p className="mt-2">{pedido.usuario.nombre} {pedido.usuario.apellido ?? ""}</p>
          <p className="text-sm text-cocoa">{pedido.usuario.email}</p>
          <p className="text-sm text-cocoa">Tel.: {pedido.telefonoContacto ?? pedido.usuario.telefono ?? "—"}</p>
        </article>
        <article className="rounded-2xl border border-sand bg-white p-5">
          <h2 className="text-lg font-semibold">Entrega</h2>
          <p className="mt-2 capitalize">{etiqueta(pedido.tipoEntrega)} · {fecha(pedido.fechaEntregaProgramada)}</p>
          {d ? (
            <p className="text-sm text-cocoa">
              {d.calle} {d.numero}{d.piso ? `, piso ${d.piso}` : ""}{d.depto ? ` ${d.depto}` : ""}, {d.localidad}
              {d.referencia ? ` (${d.referencia})` : ""}
            </p>
          ) : (
            <p className="text-sm text-cocoa">Retira en el local</p>
          )}
          {pedido.dedicatoria && <p className="mt-2 text-sm">Dedicatoria: “{pedido.dedicatoria}”</p>}
          {pedido.observaciones && <p className="mt-1 text-sm">Observaciones: {pedido.observaciones}</p>}
        </article>
      </section>

      {/* Productos y totales */}
      <section className="mt-6 rounded-2xl border border-sand bg-white p-5">
        <h2 className="text-lg font-semibold">Productos</h2>
        <ul className="mt-3 divide-y divide-sand">
          {pedido.detalles.map((x) => (
            <li key={x.id} className="flex justify-between gap-4 py-2 text-sm">
              <span>{x.cantidad} × {x.producto.nombre}</span>
              <span>${x.precioUnitario}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-1 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>${pedido.subtotal}</dd></div>
          <div className="flex justify-between"><dt>Envío{pedido.zonaEnvioNombre ? ` (${pedido.zonaEnvioNombre})` : ""}</dt><dd>${pedido.costoEnvio}</dd></div>
          <div className="flex justify-between text-base font-semibold"><dt>Total</dt><dd>${pedido.total}</dd></div>
        </dl>
      </section>

      {/* Pagos con comprobante y decisión del administrador */}
      <section className="mt-6 rounded-2xl border border-sand bg-white p-5">
        <h2 className="text-lg font-semibold">Pagos</h2>
        {pedido.pagos.length === 0 && <p className="mt-2 text-sm text-cocoa">Todavía no hay pagos registrados.</p>}
        <div className="mt-3 space-y-4">
          {pedido.pagos.map((p) => (
            <article key={p.id} className="rounded-xl bg-cream p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{p.metodoPago.nombre} · ${p.monto}</p>
                <span className="rounded-full bg-white px-3 py-1 text-xs capitalize">{etiqueta(p.estado)}</span>
              </div>
              {p.comprobanteUrl ? (
                <a href={p.comprobanteUrl} target="_blank" rel="noreferrer" className="mt-3 block">
                  <img src={p.comprobanteUrl} alt={`Comprobante del pago ${p.id}`} className="max-h-80 rounded-lg border border-sand object-contain" />
                  <span className="mt-1 inline-block text-sm text-gold">Abrir comprobante en grande</span>
                </a>
              ) : (
                <p className="mt-3 text-sm text-cocoa">El cliente todavía no cargó el comprobante.</p>
              )}
              {p.estado === "PENDIENTE" && (
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    disabled={ocupado}
                    onClick={() => ejecutar(`/admin/pagos/${p.id}/confirmar`, { method: "POST" }, "Pago aprobado.")}
                    className="rounded-full bg-bark px-5 py-2 text-sm text-white disabled:opacity-50"
                  >
                    Aprobar pago
                  </button>
                  <button
                    disabled={ocupado}
                    onClick={() => {
                      if (window.confirm("¿Rechazar este pago?")) ejecutar(`/admin/pagos/${p.id}/rechazar`, { method: "POST" }, "Pago rechazado.");
                    }}
                    className="rounded-full border border-red-300 px-5 py-2 text-sm text-red-700 disabled:opacity-50"
                  >
                    Rechazar pago
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* Cambio de estado del pedido */}
      {siguientes.length > 0 && (
        <section className="mt-6 rounded-2xl border border-sand bg-white p-5">
          <h2 className="text-lg font-semibold">Cambiar estado</h2>
          <div className="mt-3 flex flex-wrap gap-3">
            {siguientes.map((estado) => (
              <button
                key={estado}
                disabled={ocupado}
                onClick={() => {
                  if (estado !== "CANCELADO" || window.confirm("¿Cancelar el pedido?")) {
                    ejecutar(`/admin/pedidos/${pedido.id}`, { method: "PATCH", body: JSON.stringify({ estado }) }, "Estado actualizado.");
                  }
                }}
                className="rounded-full border border-sand px-5 py-2 text-sm capitalize disabled:opacity-50"
              >
                Pasar a {etiqueta(estado)}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Historial de estados */}
      <section className="mt-6 rounded-2xl border border-sand bg-white p-5">
        <h2 className="text-lg font-semibold">Historial</h2>
        <ul className="mt-3 space-y-1 text-sm">
          {pedido.historial.map((h, i) => (
            <li key={i} className="capitalize">{etiqueta(h.estado)} — {new Date(h.fechaCambio).toLocaleString("es-AR")}</li>
          ))}
        </ul>
      </section>
    </main>
  );
}
