import { useCallback, useEffect, useState } from "react";
import { api } from "@/api/client";

// Respuesta de GET /admin/ganancias (todos los importes llegan como texto con 2 decimales)
type Ganancias = {
  periodo: { desde: string; hasta: string };
  pedidos: number;
  ventasBrutas: string;
  descuentos: string;
  ventasNetas: string;
  costoProductos: string;
  gananciaBruta: string;
  mermas: { perecederos: string; insumos: string; total: string };
  gananciaNeta: string;
  enviosCobrados: string;
  avisos: { lineasSinCosto: number; mermasSinCosto: number };
};

const dinero = (v: string) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(v));
const hoy = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export default function GananciasPanel() {
  const [desde, setDesde] = useState(`${hoy().slice(0, 8)}01`); // primer día del mes
  const [hasta, setHasta] = useState(hoy());
  const [datos, setDatos] = useState<Ganancias | null>(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      setDatos(await api<Ganancias>(`/admin/ganancias?desde=${desde}&hasta=${hasta}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron calcular las ganancias.");
    } finally {
      setCargando(false);
    }
  }, [desde, hasta]);

  useEffect(() => { void cargar(); }, [cargar]);

  // Filas del resumen: las que restan se muestran con signo menos
  const filas: [string, string, boolean?][] = datos ? [
    ["Ventas (precio de lista)", datos.ventasBrutas],
    ["Descuentos", `-${datos.descuentos}`],
    ["Ventas netas", datos.ventasNetas, true],
    ["Costo de los productos vendidos", `-${datos.costoProductos}`],
    ["Ganancia bruta", datos.gananciaBruta, true],
    ["Mermas de flores y ramos", `-${datos.mermas.perecederos}`],
    ["Mermas de insumos y materiales", `-${datos.mermas.insumos}`],
    ["Ganancia neta", datos.gananciaNeta, true],
  ] : [];

  return (
    <section className="mt-8 rounded-2xl border border-sand bg-white p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">Ganancias</h2>
          <p className="mt-1 text-sm text-cocoa">Pedidos entregados y cobrados en el período, menos costos y mermas.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label>Desde<input type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} className="mt-1 block rounded-lg border border-sand p-2" /></label>
          <label>Hasta<input type="date" value={hasta} min={desde} max={hoy()} onChange={(e) => setHasta(e.target.value)} className="mt-1 block rounded-lg border border-sand p-2" /></label>
        </div>
      </div>

      {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
      {cargando && !datos && <p className="mt-4 text-sm text-cocoa">Calculando...</p>}

      {datos && (
        <>
          <dl className="mt-5 divide-y divide-sand">
            {filas.map(([nombre, valor, destacada]) => (
              <div key={nombre} className={`flex justify-between gap-4 py-2 ${destacada ? "font-semibold" : "text-sm"}`}>
                <dt>{nombre}</dt>
                <dd>{valor.startsWith("-") ? `-${dinero(valor.slice(1))}` : dinero(valor)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-xs text-cocoa">
            {datos.pedidos} pedido(s) en el período. Envíos cobrados: {dinero(datos.enviosCobrados)} (no se cuentan como ganancia).
          </p>
          {(datos.avisos.lineasSinCosto > 0 || datos.avisos.mermasSinCosto > 0) && (
            <p className="mt-3 rounded-xl bg-cream p-3 text-sm text-amber-800">
              Hay {datos.avisos.lineasSinCosto} producto(s) vendidos y {datos.avisos.mermasSinCosto} merma(s) sin costo cargado, así que la ganancia puede estar sobreestimada. Cargá el costo desde Productos → Editar.
            </p>
          )}
        </>
      )}
    </section>
  );
}
