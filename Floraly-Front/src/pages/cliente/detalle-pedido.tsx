import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "@/api/client";
import { ALIAS_MERCADO_PAGO } from "@/lib/pago-info";

// Datos que devuelve GET /mis-pedidos/:id
type Pago = { id: number; metodo: string; estado: string; tieneComprobante: boolean };
type Pedido = {
  id: number;
  fechaPedido: string;
  fechaEntregaProgramada: string | null;
  estado: string;
  total: string;
  tipoEntrega: string;
  zonaEnvioNombre: string | null;
  direccion: { calle: string; numero: string; piso: string | null; depto: string | null; localidad: string } | null;
  pagos: Pago[];
  detalles: { id: number; producto: string; cantidad: number; precioUnitario: string; subtotal: string }[];
};

const etiqueta = (v: string) => v.replaceAll("_", " ").toLowerCase();

export default function DetallePedidoPage() {
  const { id } = useParams();
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [subiendo, setSubiendo] = useState(false);

  const cargar = useCallback(() => {
    api<{ pedido: Pedido }>(`/mis-pedidos/${id}`)
      .then((r) => setPedido(r.pedido))
      .catch((e) => setError(e.message));
  }, [id]);

  useEffect(() => { cargar(); }, [cargar]);

  // Sube el comprobante de la transferencia (también sirve para reemplazar uno rechazado)
  async function subir(e: FormEvent) {
    e.preventDefault();
    if (!archivo) return;
    setSubiendo(true);
    setError("");
    setAviso("");
    try {
      const datos = new FormData();
      datos.append("archivo", archivo);
      await api(`/mis-pedidos/${id}/comprobante`, { method: "POST", body: datos });
      setAviso("Recibimos tu comprobante. Lo vamos a revisar a la brevedad.");
      setArchivo(null);
      cargar();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubiendo(false);
    }
  }

  // Solo la transferencia usa comprobante
  const transferencia = pedido?.pagos.find((p) => p.metodo === "Transferencia bancaria");
  const puedeSubir = !!transferencia && ["PENDIENTE", "RECHAZADO"].includes(transferencia.estado) && pedido?.estado !== "CANCELADO";

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-6 py-12 text-bark">
      <Link to="/mis-pedidos" className="text-sm text-gold">← Mis pedidos</Link>
      <h1 className="mt-6 text-4xl">Detalle del pedido</h1>
      {error && <p className="mt-6 text-red-700">{error}</p>}
      {aviso && <p className="mt-6 text-green-700">{aviso}</p>}

      {pedido && (
        <>
          <section className="mt-8 rounded-2xl border border-sand bg-white p-6">
            <h2 className="text-2xl font-semibold">Pedido #{pedido.id}</h2>
            <dl className="mt-6 grid gap-4 sm:grid-cols-2">
              {[
                ["Estado", etiqueta(pedido.estado)],
                ["Total", `$${pedido.total}`],
                ["Fecha", new Date(pedido.fechaPedido).toLocaleString("es-AR")],
                ["Entrega", etiqueta(pedido.tipoEntrega)],
                ["Fecha programada", pedido.fechaEntregaProgramada ? new Date(pedido.fechaEntregaProgramada).toLocaleString("es-AR") : "A coordinar"],
                ["Pago", pedido.pagos.map((p) => `${p.metodo} (${etiqueta(p.estado)})`).join(", ") || "A confirmar"],
              ].map(([k, v]) => (
                <div key={k}><dt className="text-sm text-cocoa">{k}</dt><dd className="mt-1 font-medium capitalize">{v}</dd></div>
              ))}
            </dl>
            {pedido.direccion && (
              <p className="mt-4 text-sm text-cocoa">
                Dirección: {pedido.direccion.calle} {pedido.direccion.numero}
                {pedido.direccion.piso ? `, piso ${pedido.direccion.piso}` : ""}
                {pedido.direccion.depto ? ` ${pedido.direccion.depto}` : ""}, {pedido.direccion.localidad}
              </p>
            )}
            <ul className="mt-6 divide-y divide-sand text-sm">
              {pedido.detalles.map((d) => (
                <li key={d.id} className="flex justify-between py-2"><span>{d.cantidad} × {d.producto}</span><span>${d.subtotal}</span></li>
              ))}
            </ul>
          </section>

          {puedeSubir && transferencia && (
            <section className="mt-6 rounded-2xl border border-sand bg-white p-6">
              <h2 className="text-xl font-semibold">Comprobante de pago</h2>
              <p className="mt-2 text-sm text-cocoa">
                Transferí <strong>${pedido.total}</strong> al alias de Mercado Pago <strong className="text-bark">{ALIAS_MERCADO_PAGO}</strong> y subí la imagen del comprobante.
              </p>
              {transferencia.estado === "RECHAZADO" && (
                <p className="mt-3 rounded-xl bg-cream p-3 text-sm text-red-700">
                  No pudimos validar tu comprobante anterior. Subí uno nuevo, por favor.
                </p>
              )}
              {transferencia.estado === "PENDIENTE" && transferencia.tieneComprobante && (
                <p className="mt-3 text-sm text-green-700">Ya cargaste un comprobante; lo estamos revisando. Si te equivocaste, podés reemplazarlo.</p>
              )}
              <form onSubmit={subir} className="mt-4 flex flex-wrap items-center gap-3">
                <input type="file" accept="image/*" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} className="text-sm" />
                <button disabled={!archivo || subiendo} className="rounded-full bg-bark px-5 py-2 text-sm text-white disabled:opacity-50">
                  {subiendo ? "Subiendo..." : "Enviar comprobante"}
                </button>
              </form>
              <p className="mt-2 text-xs text-cocoa">Imagen de hasta 4 MB.</p>
            </section>
          )}
        </>
      )}
    </main>
  );
}
