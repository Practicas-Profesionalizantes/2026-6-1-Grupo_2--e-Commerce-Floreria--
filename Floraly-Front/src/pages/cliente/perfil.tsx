import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "@/api/client";
import { armarLocalidades } from "@/lib/localidades";

// Datos que devuelven GET /perfil, GET /direcciones y GET /mis-pedidos
type Perfil = { nombre: string; apellido: string; email: string; telefono: string; fechaRegistro: string };
type Direccion = {
  id: number; calle: string; numero: string; piso: string | null; depto: string | null;
  localidad: string; referencia: string | null; observaciones: string | null; tipo: "CASA" | "TRABAJO" | "OTRO";
};
type Pedido = { id: number; fechaPedido: string; estado: string; total: string };

const FORM_VACIO = { calle: "", numero: "", piso: "", depto: "", localidad: "", referencia: "", observaciones: "", tipo: "CASA" };
const TIPOS = { CASA: "Casa", TRABAJO: "Trabajo", OTRO: "Otro" } as const;
const etiqueta = (v: string) => v.replaceAll("_", " ").toLowerCase();
const campo = "mt-2 w-full rounded-xl border border-sand p-3";

export default function PerfilPage() {
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [direcciones, setDirecciones] = useState<Direccion[]>([]);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  // Formulario de datos personales
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [telefono, setTelefono] = useState("");

  // Formulario de domicilio: editandoId = null → ninguno abierto; 0 → nueva dirección
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [form, setForm] = useState(FORM_VACIO);

  const cargar = useCallback(async () => {
    try {
      const [p, d, o] = await Promise.all([
        api<Perfil>("/perfil"),
        api<{ direcciones: Direccion[] }>("/direcciones"),
        api<{ pedidos: Pedido[] }>("/mis-pedidos"),
      ]);
      setPerfil(p);
      setNombre(p.nombre);
      setApellido(p.apellido);
      setTelefono(p.telefono);
      setDirecciones(d.direcciones);
      setPedidos(o.pedidos);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => { void cargar(); }, [cargar]);

  function avisar(texto: string) { setError(""); setMensaje(texto); }
  function fallar(e: unknown) { setMensaje(""); setError((e as Error).message); }

  async function guardarDatos(e: FormEvent) {
    e.preventDefault();
    try {
      await api("/perfil", { method: "PATCH", body: JSON.stringify({ nombre, apellido, telefono }) });
      avisar("Tus datos se guardaron correctamente.");
      await cargar();
    } catch (err) { fallar(err); }
  }

  function abrirForm(d?: Direccion) {
    setMensaje(""); setError("");
    setEditandoId(d ? d.id : 0);
    setForm(d ? {
      calle: d.calle, numero: d.numero, piso: d.piso ?? "", depto: d.depto ?? "", localidad: d.localidad,
      referencia: d.referencia ?? "", observaciones: d.observaciones ?? "", tipo: d.tipo,
    } : FORM_VACIO);
  }

  async function guardarDireccion(e: FormEvent) {
    e.preventDefault();
    try {
      const cuerpo = JSON.stringify(form);
      if (editandoId) await api(`/direcciones/${editandoId}`, { method: "PATCH", body: cuerpo });
      else await api("/direcciones", { method: "POST", body: cuerpo });
      setEditandoId(null);
      avisar("Tu domicilio se guardó correctamente.");
      await cargar();
    } catch (err) { fallar(err); }
  }

  async function quitarDireccion(d: Direccion) {
    if (!window.confirm(`¿Eliminar el domicilio ${d.calle} ${d.numero}?`)) return;
    try {
      await api(`/direcciones/${d.id}`, { method: "PATCH", body: JSON.stringify({ activa: false }) });
      avisar("Domicilio eliminado.");
      await cargar();
    } catch (err) { fallar(err); }
  }

  const cambiar = (k: keyof typeof FORM_VACIO, v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-6 py-12 text-bark">
      <Link to="/" className="text-sm text-gold">← Volver a la tienda</Link>
      <h1 className="mt-6 text-4xl">Mi perfil</h1>
      <p className="mt-2 text-cocoa">Actualizá tus datos, tus domicilios de entrega y revisá tus pedidos.</p>

      {error && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-white p-3 text-sm text-red-700">{error}</p>}
      {mensaje && <p className="mt-6 rounded-xl border border-green-200 bg-white p-3 text-sm text-green-700">{mensaje}</p>}

      {/* Datos personales */}
      <form onSubmit={guardarDatos} className="mt-8 space-y-5 rounded-2xl border border-sand bg-white p-6">
        <h2 className="text-xl font-semibold">Datos personales</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">Nombre<input required maxLength={100} value={nombre} onChange={(e) => setNombre(e.target.value)} className={campo} /></label>
          <label className="block text-sm">Apellido<input required maxLength={100} value={apellido} onChange={(e) => setApellido(e.target.value)} className={campo} /></label>
        </div>
        <label className="block text-sm">Email<input disabled value={perfil?.email ?? ""} className={`${campo} bg-cream`} /></label>
        <label className="block text-sm">Teléfono<input value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="+54 9 11 1234 5678" className={campo} /></label>
        <button disabled={!perfil} className="rounded-full bg-bark px-6 py-3 text-white disabled:opacity-50">Guardar cambios</button>
      </form>

      {/* Domicilios de entrega */}
      <section className="mt-8 rounded-2xl border border-sand bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Mis domicilios</h2>
          {editandoId === null && <button onClick={() => abrirForm()} className="rounded-full border border-sand px-4 py-2 text-sm">Agregar domicilio</button>}
        </div>

        {direcciones.length === 0 && editandoId === null && <p className="mt-3 text-sm text-cocoa">Todavía no guardaste ningún domicilio.</p>}
        <ul className="mt-4 divide-y divide-sand">
          {direcciones.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">
                  {d.calle} {d.numero}{d.piso ? `, piso ${d.piso}` : ""}{d.depto ? ` ${d.depto}` : ""} · {d.localidad}
                </p>
                <p className="text-sm text-cocoa">{TIPOS[d.tipo]}{d.referencia ? ` · ${d.referencia}` : ""}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => abrirForm(d)} className="rounded-full border border-sand px-3 py-1 text-sm">Editar</button>
                <button onClick={() => quitarDireccion(d)} className="rounded-full border border-red-300 px-3 py-1 text-sm text-red-700">Eliminar</button>
              </div>
            </li>
          ))}
        </ul>

        {editandoId !== null && (
          <form onSubmit={guardarDireccion} className="mt-4 grid gap-4 rounded-xl bg-cream p-4 sm:grid-cols-2">
            <label className="block text-sm sm:col-span-2">Calle *<input required maxLength={120} value={form.calle} onChange={(e) => cambiar("calle", e.target.value)} className={campo} /></label>
            <label className="block text-sm">Número *<input required maxLength={20} value={form.numero} onChange={(e) => cambiar("numero", e.target.value)} className={campo} /></label>
            <label className="block text-sm">Localidad *
              <input required maxLength={100} list="localidades-perfil" autoComplete="off" value={form.localidad} onChange={(e) => cambiar("localidad", e.target.value)} className={campo} />
              <datalist id="localidades-perfil">{armarLocalidades([]).map((n) => <option key={n} value={n} />)}</datalist>
            </label>
            <label className="block text-sm">Piso<input maxLength={20} value={form.piso} onChange={(e) => cambiar("piso", e.target.value)} className={campo} /></label>
            <label className="block text-sm">Depto<input maxLength={20} value={form.depto} onChange={(e) => cambiar("depto", e.target.value)} className={campo} /></label>
            <label className="block text-sm">Tipo
              <select value={form.tipo} onChange={(e) => cambiar("tipo", e.target.value)} className={`${campo} bg-white`}>
                {Object.entries(TIPOS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label className="block text-sm">Referencia<input maxLength={250} value={form.referencia} onChange={(e) => cambiar("referencia", e.target.value)} placeholder="Ej. portón negro" className={campo} /></label>
            <label className="block text-sm sm:col-span-2">Indicaciones para la entrega<input maxLength={500} value={form.observaciones} onChange={(e) => cambiar("observaciones", e.target.value)} className={campo} /></label>
            <div className="flex gap-3 sm:col-span-2">
              <button className="rounded-full bg-bark px-5 py-2 text-sm text-white">Guardar domicilio</button>
              <button type="button" onClick={() => setEditandoId(null)} className="rounded-full border border-sand bg-white px-5 py-2 text-sm">Cancelar</button>
            </div>
          </form>
        )}
      </section>

      {/* Historial de pedidos (los más recientes) */}
      <section className="mt-8 rounded-2xl border border-sand bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Mis pedidos</h2>
          <Link to="/mis-pedidos" className="text-sm text-gold">Ver todos →</Link>
        </div>
        {pedidos.length === 0 ? (
          <p className="mt-3 text-sm text-cocoa">Todavía no hiciste ningún pedido.</p>
        ) : (
          <ul className="mt-3 divide-y divide-sand">
            {pedidos.slice(0, 5).map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <Link to={`/mis-pedidos/${p.id}`} className="font-medium text-gold">Pedido #{p.id}</Link>
                <span className="text-cocoa">{new Date(p.fechaPedido).toLocaleDateString("es-AR")} · <span className="capitalize">{etiqueta(p.estado)}</span></span>
                <strong>${p.total}</strong>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
