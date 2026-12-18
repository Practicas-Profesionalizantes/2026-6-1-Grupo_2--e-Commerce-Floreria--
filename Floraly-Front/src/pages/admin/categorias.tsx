import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/api/client";

type Categoria = {
  id: number;
  nombre: string;
  descripcion: string | null;
  activa: boolean;
  productos?: number;
};

export default function AdminCategoriasPage() {
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [nombreEdicion, setNombreEdicion] = useState("");
  const [accionId, setAccionId] = useState<number | null>(null);

  async function cargarCategorias() {
    setCargando(true);
    setError("");
    try {
      const resultado = await api<Categoria[]>("/admin/categorias");
      setCategorias(Array.isArray(resultado) ? resultado : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar las categorías.");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => { void cargarCategorias(); }, []);

  async function crearCategoria(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMensaje("");
    if (!nombre.trim()) {
      setError("El nombre de la categoría es obligatorio.");
      return;
    }

    setGuardando(true);
    try {
      await api<Categoria>("/admin/categorias", {
        method: "POST",
        body: JSON.stringify({ nombre: nombre.trim(), descripcion: descripcion.trim() || null }),
      });
      setNombre("");
      setDescripcion("");
      setMensaje("Categoría creada correctamente.");
      await cargarCategorias();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo crear la categoría.");
    } finally {
      setGuardando(false);
    }
  }

  async function actualizarCategoria(categoria: Categoria) {
    setError(""); setMensaje(""); setAccionId(categoria.id);
    try {
      await api<Categoria>(`/admin/categorias/${categoria.id}`, {
        method: "PATCH", body: JSON.stringify({ nombre: nombreEdicion.trim() }),
      });
      setEditandoId(null); setNombreEdicion(""); setMensaje("Categoría actualizada correctamente.");
      await cargarCategorias();
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo actualizar la categoría."); }
    finally { setAccionId(null); }
  }

  async function cambiarEstado(categoria: Categoria) {
    setError(""); setMensaje(""); setAccionId(categoria.id);
    try {
      await api<Categoria>(`/admin/categorias/${categoria.id}`, {
        method: "PATCH", body: JSON.stringify({ activa: !categoria.activa }),
      });
      setMensaje(`Categoría ${categoria.activa ? "desactivada" : "activada"} correctamente.`);
      await cargarCategorias();
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo cambiar el estado."); }
    finally { setAccionId(null); }
  }

  async function eliminarCategoria(categoria: Categoria) {
    if (!window.confirm(`¿Eliminar la categoría "${categoria.nombre}"? Si tiene productos asociados, la API impedirá eliminarla.`)) return;
    setError(""); setMensaje(""); setAccionId(categoria.id);
    try {
      await api<{ ok: boolean }>(`/admin/categorias/${categoria.id}`, { method: "DELETE" });
      setMensaje("Categoría eliminada correctamente."); await cargarCategorias();
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo eliminar la categoría."); }
    finally { setAccionId(null); }
  }

  return (
    <main className="min-h-screen bg-cream px-6 py-10 text-bark">
      <div className="mx-auto max-w-5xl">
        <h1 className="mt-5 text-4xl">Gestión de categorías</h1>
        <p className="mt-2 text-cocoa">Creá categorías y consultá las que ya están registradas.</p>

        {error && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-white p-4 text-red-700">{error}</p>}
        {mensaje && <p role="status" className="mt-6 rounded-xl border border-green-200 bg-white p-4 text-green-800">{mensaje}</p>}

        <form onSubmit={crearCategoria} className="mt-8 rounded-2xl border border-sand bg-white p-5 sm:p-7">
          <h2 className="text-xl font-semibold">Nueva categoría</h2>
          <label className="mt-5 block text-sm font-medium">Nombre
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} required className="mt-2 block w-full rounded-xl border border-sand px-4 py-3" placeholder="Ej.: Ramos florales" />
          </label>
          <label className="mt-4 block text-sm font-medium">Descripción (opcional)
            <textarea value={descripcion} onChange={(e) => setDescripcion(e.target.value)} rows={3} maxLength={500} className="mt-2 block w-full rounded-xl border border-sand px-4 py-3" placeholder="Descripción breve de la categoría" />
          </label>
          <button type="submit" disabled={guardando} className="mt-5 rounded-full bg-bark px-6 py-3 font-medium text-white hover:opacity-90 disabled:opacity-50">{guardando ? "Guardando..." : "Crear categoría"}</button>
        </form>

        <section className="mt-7 rounded-2xl border border-sand bg-white p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">Categorías registradas</h2>
            <button type="button" onClick={() => void cargarCategorias()} disabled={cargando} className="rounded-full border border-sand px-4 py-2 text-sm hover:bg-cream disabled:opacity-50">Actualizar</button>
          </div>
          {cargando ? <p className="py-8 text-cocoa">Cargando categorías...</p> : categorias.length === 0 ? <p className="py-8 text-cocoa">Todavía no hay categorías registradas.</p> : (
            <div className="mt-5 divide-y divide-sand">
              {categorias.map((categoria) => (
                <article key={categoria.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                  <div className="min-w-0 flex-1">
                    {editandoId === categoria.id ? (
                      <div className="flex flex-wrap gap-2">
                        <input value={nombreEdicion} onChange={(e) => setNombreEdicion(e.target.value)} maxLength={80} className="min-w-0 flex-1 rounded-lg border border-sand px-3 py-2" aria-label="Nombre de categoría" />
                        <button type="button" disabled={accionId === categoria.id || !nombreEdicion.trim()} onClick={() => void actualizarCategoria(categoria)} className="rounded-lg bg-bark px-3 py-2 text-sm text-white disabled:opacity-50">Guardar</button>
                        <button type="button" onClick={() => { setEditandoId(null); setNombreEdicion(""); }} className="rounded-lg border border-sand px-3 py-2 text-sm">Cancelar</button>
                      </div>
                    ) : <h3 className="font-semibold">{categoria.nombre}</h3>}
                    {categoria.descripcion && <p className="mt-1 text-sm text-cocoa">{categoria.descripcion}</p>}
                    <p className="mt-2 text-xs text-cocoa">{categoria.productos ?? 0} productos · {categoria.activa ? "Activa" : "Inactiva"}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-3 py-1 text-xs ${categoria.activa ? "bg-green-50 text-green-800" : "bg-sand text-cocoa"}`}>{categoria.activa ? "Activa" : "Inactiva"}</span>
                    <button type="button" disabled={accionId === categoria.id} onClick={() => { setEditandoId(categoria.id); setNombreEdicion(categoria.nombre); }} className="rounded-lg border border-sand px-3 py-2 text-xs disabled:opacity-50">Editar</button>
                    <button type="button" disabled={accionId === categoria.id} onClick={() => void cambiarEstado(categoria)} className="rounded-lg border border-sand px-3 py-2 text-xs disabled:opacity-50">{categoria.activa ? "Desactivar" : "Activar"}</button>
                    <button type="button" disabled={accionId === categoria.id} onClick={() => void eliminarCategoria(categoria)} className="rounded-lg border border-red-200 px-3 py-2 text-xs text-red-700 disabled:opacity-50">Eliminar</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
