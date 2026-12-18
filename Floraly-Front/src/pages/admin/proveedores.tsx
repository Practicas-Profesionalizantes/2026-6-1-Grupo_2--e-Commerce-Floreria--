import { useEffect, useState } from "react";
import { api } from "@/api/client";
import ProveedoresTabs from "@/components/admin/proveedores-tabs";

type Rubro = "FLORES" | "FOLLAJE" | "BOLSAS" | "PACKAGING" | "OTROS";
const RUBROS: { valor: Rubro; etiqueta: string }[] = [
  { valor: "FLORES", etiqueta: "Flores" },
  { valor: "FOLLAJE", etiqueta: "Follaje" },
  { valor: "BOLSAS", etiqueta: "Bolsas" },
  { valor: "PACKAGING", etiqueta: "Packaging" },
  { valor: "OTROS", etiqueta: "Otros" },
];

type InsumoProveedor = { productoId: number; nombre: string; costoReferencia: string | null };
type Proveedor = {
  id: number;
  nombreEmpresa: string;
  contacto: string | null;
  telefono: string | null;
  email: string | null;
  cuit: string | null;
  direccion: string | null;
  notas: string | null;
  activo: boolean;
  rubros: Rubro[];
  insumos: InsumoProveedor[];
};
type InsumoDisponible = { id: number; nombre: string; unidad: string };

type Formulario = {
  id: number | null;
  nombreEmpresa: string;
  contacto: string;
  telefono: string;
  email: string;
  cuit: string;
  direccion: string;
  notas: string;
  rubros: Rubro[];
  insumos: Record<number, string>; // productoId -> costo de referencia (texto)
};

const vacio: Formulario = {
  id: null, nombreEmpresa: "", contacto: "", telefono: "", email: "", cuit: "", direccion: "", notas: "", rubros: [], insumos: {},
};

const etiquetaRubro = (r: Rubro) => RUBROS.find((x) => x.valor === r)?.etiqueta ?? r;

export default function AdminProveedoresPage() {
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [disponibles, setDisponibles] = useState<InsumoDisponible[]>([]);
  const [form, setForm] = useState<Formulario | null>(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  async function cargar() {
    setCargando(true);
    try {
      const r = await api<{ proveedores: Proveedor[]; insumosDisponibles: InsumoDisponible[] }>("/admin/proveedores");
      setProveedores(r.proveedores);
      setDisponibles(r.insumosDisponibles);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar los proveedores.");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => { void cargar(); }, []);

  function editar(p: Proveedor) {
    setError("");
    setMensaje("");
    setForm({
      id: p.id,
      nombreEmpresa: p.nombreEmpresa,
      contacto: p.contacto ?? "",
      telefono: p.telefono ?? "",
      email: p.email ?? "",
      cuit: p.cuit ?? "",
      direccion: p.direccion ?? "",
      notas: p.notas ?? "",
      rubros: p.rubros,
      insumos: Object.fromEntries(p.insumos.map((i) => [i.productoId, i.costoReferencia ?? ""])),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function campo<K extends keyof Formulario>(k: K, v: Formulario[K]) {
    setForm((f) => (f ? { ...f, [k]: v } : f));
  }

  function alternarRubro(r: Rubro) {
    setForm((f) => f && ({ ...f, rubros: f.rubros.includes(r) ? f.rubros.filter((x) => x !== r) : [...f.rubros, r] }));
  }

  function alternarInsumo(id: number) {
    setForm((f) => {
      if (!f) return f;
      const siguiente = { ...f.insumos };
      if (id in siguiente) delete siguiente[id];
      else siguiente[id] = "";
      return { ...f, insumos: siguiente };
    });
  }

  async function guardar() {
    if (!form) return;
    setError("");
    setMensaje("");
    if (!form.nombreEmpresa.trim()) { setError("Ingresá el nombre de la empresa."); return; }
    const insumos: { productoId: number; costoReferencia: string | null }[] = [];
    for (const [id, costo] of Object.entries(form.insumos)) {
      const limpio = costo.trim().replace(",", ".");
      if (limpio && (!/^\d+(\.\d{1,2})?$/.test(limpio) || Number(limpio) <= 0)) {
        setError("Revisá los costos de referencia: deben ser mayores a cero, con hasta 2 decimales.");
        return;
      }
      insumos.push({ productoId: Number(id), costoReferencia: limpio || null });
    }
    const datos = {
      nombreEmpresa: form.nombreEmpresa, contacto: form.contacto, telefono: form.telefono, email: form.email,
      cuit: form.cuit, direccion: form.direccion, notas: form.notas, rubros: form.rubros, insumos,
    };
    setGuardando(true);
    try {
      if (form.id === null) await api("/admin/proveedores", { method: "POST", body: JSON.stringify(datos) });
      else await api(`/admin/proveedores/${form.id}`, { method: "PATCH", body: JSON.stringify(datos) });
      setMensaje(form.id === null ? "Proveedor registrado." : "Proveedor actualizado.");
      setForm(null);
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar el proveedor.");
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarActivo(p: Proveedor) {
    setError("");
    setMensaje("");
    try {
      await api(`/admin/proveedores/${p.id}`, { method: "PATCH", body: JSON.stringify({ activo: !p.activo }) });
      setMensaje(p.activo ? "Proveedor dado de baja." : "Proveedor reactivado.");
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cambiar el estado.");
    }
  }

  const entrada = "mt-1 block w-full rounded-lg border border-sand px-3 py-2";

  return (
    <main className="min-h-screen bg-cream px-6 py-10 text-bark">
      <div className="mx-auto max-w-5xl">
        <h1 className="mt-5 text-4xl">Proveedores</h1>
        <p className="mt-2 text-cocoa">Datos de contacto, rubros e insumos que entrega cada proveedor.</p>
        <ProveedoresTabs />

        {error && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-white p-4 text-red-700">{error}</p>}
        {mensaje && <p role="status" className="mt-6 rounded-xl border border-green-200 bg-white p-4 text-green-800">{mensaje}</p>}

        {form === null ? (
          <button type="button" onClick={() => { setError(""); setMensaje(""); setForm(vacio); }} className="mt-6 rounded-full bg-bark px-5 py-2.5 text-sm font-medium text-white hover:opacity-90">Nuevo proveedor</button>
        ) : (
          <section className="mt-6 rounded-2xl border border-sand bg-white p-5 sm:p-7">
            <h2 className="text-xl font-semibold">{form.id === null ? "Nuevo proveedor" : "Editar proveedor"}</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium sm:col-span-2">Empresa *
                <input value={form.nombreEmpresa} maxLength={120} onChange={(e) => campo("nombreEmpresa", e.target.value)} className={entrada} />
              </label>
              <label className="text-sm font-medium">Persona de contacto
                <input value={form.contacto} maxLength={120} onChange={(e) => campo("contacto", e.target.value)} className={entrada} />
              </label>
              <label className="text-sm font-medium">Teléfono
                <input value={form.telefono} maxLength={40} onChange={(e) => campo("telefono", e.target.value)} className={entrada} />
              </label>
              <label className="text-sm font-medium">Email
                <input type="email" value={form.email} maxLength={120} onChange={(e) => campo("email", e.target.value)} className={entrada} />
              </label>
              <label className="text-sm font-medium">CUIT
                <input value={form.cuit} maxLength={20} onChange={(e) => campo("cuit", e.target.value)} className={entrada} />
              </label>
              <label className="text-sm font-medium sm:col-span-2">Dirección
                <input value={form.direccion} maxLength={200} onChange={(e) => campo("direccion", e.target.value)} className={entrada} />
              </label>
              <label className="text-sm font-medium sm:col-span-2">Notas
                <textarea value={form.notas} maxLength={500} rows={2} onChange={(e) => campo("notas", e.target.value)} className={entrada} />
              </label>
            </div>

            <fieldset className="mt-5">
              <legend className="text-sm font-medium">Rubros</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {RUBROS.map((r) => (
                  <label key={r.valor} className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm ${form.rubros.includes(r.valor) ? "border-bark bg-bark text-white" : "border-sand"}`}>
                    <input type="checkbox" className="sr-only" checked={form.rubros.includes(r.valor)} onChange={() => alternarRubro(r.valor)} />
                    {r.etiqueta}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="mt-5">
              <legend className="text-sm font-medium">Insumos que entrega (con costo de referencia opcional)</legend>
              {disponibles.length === 0 ? (
                <p className="mt-2 text-sm text-cocoa">No hay insumos cargados. Creá productos de tipo insumo desde Productos.</p>
              ) : (
                <div className="mt-2 max-h-72 divide-y divide-sand overflow-y-auto rounded-xl border border-sand">
                  {disponibles.map((i) => {
                    const elegido = i.id in form.insumos;
                    return (
                      <div key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" checked={elegido} onChange={() => alternarInsumo(i.id)} />
                          {i.nombre} <span className="text-cocoa">({i.unidad})</span>
                        </label>
                        {elegido && (
                          <input aria-label={`Costo de referencia de ${i.nombre}`} inputMode="decimal" placeholder="Costo $" value={form.insumos[i.id]} onChange={(e) => setForm((f) => f && ({ ...f, insumos: { ...f.insumos, [i.id]: e.target.value } }))} className="w-28 rounded-lg border border-sand px-3 py-1.5 text-sm" />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </fieldset>

            <div className="mt-6 flex gap-3">
              <button type="button" onClick={() => void guardar()} disabled={guardando} className="rounded-full bg-bark px-6 py-2.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50">{guardando ? "Guardando..." : "Guardar"}</button>
              <button type="button" onClick={() => setForm(null)} disabled={guardando} className="rounded-full border border-sand px-6 py-2.5 text-sm hover:bg-cream">Cancelar</button>
            </div>
          </section>
        )}

        <section className="mt-6 space-y-4">
          {cargando && <p className="text-cocoa">Cargando proveedores...</p>}
          {!cargando && proveedores.length === 0 && <p className="rounded-2xl border border-sand bg-white p-6 text-cocoa">Todavía no hay proveedores registrados.</p>}
          {proveedores.map((p) => (
            <article key={p.id} className={`rounded-2xl border border-sand bg-white p-5 ${p.activo ? "" : "opacity-60"}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-lg font-semibold">{p.nombreEmpresa}{!p.activo && <span className="ml-2 text-sm font-normal text-cocoa">(de baja)</span>}</h3>
                  <p className="mt-1 text-sm text-cocoa">
                    {[p.contacto, p.telefono, p.email].filter(Boolean).join(" · ") || "Sin datos de contacto"}
                  </p>
                  {(p.cuit || p.direccion) && <p className="text-sm text-cocoa">{[p.cuit && `CUIT ${p.cuit}`, p.direccion].filter(Boolean).join(" · ")}</p>}
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => editar(p)} className="rounded-full border border-sand px-4 py-1.5 text-sm hover:bg-cream">Editar</button>
                  <button type="button" onClick={() => void cambiarActivo(p)} className="rounded-full border border-sand px-4 py-1.5 text-sm hover:bg-cream">{p.activo ? "Dar de baja" : "Reactivar"}</button>
                </div>
              </div>
              {p.rubros.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">{p.rubros.map((r) => <span key={r} className="rounded-full bg-petal px-3 py-1 text-xs">{etiquetaRubro(r)}</span>)}</div>
              )}
              <p className="mt-3 text-sm">
                <span className="font-medium">Insumos:</span>{" "}
                {p.insumos.length === 0 ? <span className="text-cocoa">ninguno asociado</span> : p.insumos.map((i) => i.costoReferencia ? `${i.nombre} ($${i.costoReferencia})` : i.nombre).join(", ")}
              </p>
              {p.notas && <p className="mt-2 text-sm text-cocoa">{p.notas}</p>}
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
