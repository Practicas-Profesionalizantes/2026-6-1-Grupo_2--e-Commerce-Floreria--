import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "@/api/client";

type Categoria = { id: number; nombre: string; activa: boolean };
type Producto = {
  id: number;
  nombre: string;
  sku: string | null;
  precio: string;
  tipo: string;
  tamano: string | null;
  activo: boolean;
  categoria: { id: number; nombre: string };
  stock: { stockActual: number; unidadMedida: string } | null;
};

const initialForm = {
  nombre: "",
  sku: "",
  descripcion: "",
  precio: "",
  costo: "",
  categoriaId: "",
  tipo: "TERMINADO",
  tamano: "",
  esPerecedero: false,
  diasDuracionAprox: "",
  requierePreparacion: false,
  horasPreparacion: "",
  esPersonalizable: false,
  stockInicial: "0",
};

export default function AdminProductosPage() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [form, setForm] = useState(initialForm);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formularioAbierto, setFormularioAbierto] = useState(false);
  const [accionId, setAccionId] = useState<number | null>(null);
  const [imagen, setImagen] = useState<File | null>(null);
  const [imagenPreview, setImagenPreview] = useState<string | null>(null);
  const [imagenActual, setImagenActual] = useState<string | null>(null);

  async function cargar() {
    setCargando(true);
    setError("");
    try {
      const [listaProductos, listaCategorias] = await Promise.all([
        api<Producto[]>("/admin/productos"),
        api<Categoria[]>("/admin/categorias"),
      ]);
      setProductos(listaProductos);
      setCategorias(listaCategorias.filter((categoria) => categoria.activa));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar los productos.");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => { void cargar(); }, []);

  async function subirImagen(productId?: number): Promise<string | undefined> {
    if (!imagen) return undefined;
    const datos = new FormData();
    datos.append("file", imagen);
    if (productId) datos.append("productId", String(productId));
    const resultado = await api<{ publicId: string }>("/admin/productos/imagenes/subir", {
      method: "POST",
      body: datos,
    });
    return resultado.publicId;
  }

  function seleccionarImagen(file: File | null) {
    setImagen(file);
    setImagenPreview((actual) => {
      if (actual) URL.revokeObjectURL(actual);
      return file ? URL.createObjectURL(file) : null;
    });
  }

  function cambiar(campo: keyof typeof initialForm, valor: string | boolean) {
    setForm((actual) => ({ ...actual, [campo]: valor }));
  }

  async function crearProducto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMensaje("");
    if (!form.categoriaId) {
      setError("Seleccioná una categoría.");
      return;
    }
    const payload = {
      nombre: form.nombre,
      sku: form.sku || null,
      descripcion: form.descripcion || null,
      precio: form.precio,
      costo: form.costo.trim() || null, // costo por unidad (opcional)
      categoriaId: Number(form.categoriaId),
      tipo: form.tipo,
      tamano: form.tamano || null,
      esPerecedero: form.esPerecedero,
      diasDuracionAprox: form.esPerecedero ? Number(form.diasDuracionAprox) : null,
      requierePreparacion: form.requierePreparacion,
      horasPreparacion: form.requierePreparacion ? Number(form.horasPreparacion) : null,
      esPersonalizable: form.esPersonalizable,
      stockInicial: form.stockInicial === "" ? null : Number(form.stockInicial),
    };
    setGuardando(true);
    try {
      const imagenPublicId = await subirImagen();
      await api("/admin/productos", {
        method: "POST",
        body: JSON.stringify({ ...payload, ...(imagenPublicId ? { imagenPublicId } : {}) }),
      });
      seleccionarImagen(null);
      setImagenActual(null);
      setForm(initialForm);
      setFormularioAbierto(false);
      setMensaje("Producto creado correctamente.");
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo crear el producto.");
    } finally {
      setGuardando(false);
    }
  }

  async function editarProducto(id: number) {
    setError("");
    setMensaje("");
    setAccionId(id);
    try {
      const producto = await api<{
        nombre: string; sku: string | null; descripcion: string | null;
        precio: string; costo: string | null; categoriaId: number; tipo: string; tamano: string | null;
        esPerecedero: boolean; diasDuracionAprox: number | null;
        requierePreparacion: boolean; horasPreparacion: number | null;
        esPersonalizable: boolean; imagenPrincipal: string | null;
      }>(`/admin/productos/${id}`);
      setForm({
        nombre: producto.nombre,
        sku: producto.sku ?? "",
        descripcion: producto.descripcion ?? "",
        precio: producto.precio,
        costo: producto.costo ?? "",
        categoriaId: String(producto.categoriaId),
        tipo: producto.tipo,
        tamano: producto.tamano ?? "",
        esPerecedero: producto.esPerecedero,
        diasDuracionAprox: producto.diasDuracionAprox?.toString() ?? "",
        requierePreparacion: producto.requierePreparacion,
        horasPreparacion: producto.horasPreparacion?.toString() ?? "",
        esPersonalizable: producto.esPersonalizable,
        stockInicial: "0",
      });
      setImagenActual(producto.imagenPrincipal);
      seleccionarImagen(null);
      setEditingId(id);
      setFormularioAbierto(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar el producto.");
    } finally {
      setAccionId(null);
    }
  }

  async function guardarEdicion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editingId === null) return;
    setError("");
    setMensaje("");
    if (!form.categoriaId) {
      setError("Seleccioná una categoría.");
      return;
    }
    const payload = {
      nombre: form.nombre,
      sku: form.sku || null,
      descripcion: form.descripcion || null,
      precio: form.precio,
      costo: form.costo.trim() || null, // costo por unidad (opcional)
      categoriaId: Number(form.categoriaId),
      tipo: form.tipo,
      tamano: form.tamano || null,
      esPerecedero: form.esPerecedero,
      diasDuracionAprox: form.esPerecedero ? Number(form.diasDuracionAprox) : null,
      requierePreparacion: form.requierePreparacion,
      horasPreparacion: form.requierePreparacion ? Number(form.horasPreparacion) : null,
      esPersonalizable: form.esPersonalizable,
    };
    setGuardando(true);
    try {
      const imagenPublicId = await subirImagen(editingId);
      await api(`/admin/productos/${editingId}`, {
        method: "PATCH",
        body: JSON.stringify({ ...payload, ...(imagenPublicId ? { imagenPublicId } : {}) }),
      });
      seleccionarImagen(null);
      setImagenActual(null);
      setEditingId(null);
      setForm(initialForm);
      setFormularioAbierto(false);
      setMensaje("Producto actualizado correctamente.");
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo actualizar el producto.");
    } finally {
      setGuardando(false);
    }
  }

  async function eliminarProducto(producto: Producto) {
    if (!window.confirm(`¿Eliminar definitivamente "${producto.nombre}"? Si tiene historial o stock, la API impedirá eliminarlo.`)) return;
    setError("");
    setMensaje("");
    setAccionId(producto.id);
    try {
      await api(`/admin/productos/${producto.id}`, { method: "DELETE" });
      setMensaje("Producto eliminado correctamente.");
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo eliminar el producto.");
    } finally {
      setAccionId(null);
    }
  }

  async function cambiarEstado(producto: Producto) {
    setError("");
    setMensaje("");
    setAccionId(producto.id);
    try {
      await api(`/admin/productos/${producto.id}/estado`, {
        method: "PATCH",
        body: JSON.stringify({ activo: !producto.activo }),
      });
      setMensaje(producto.activo ? "Producto desactivado." : "Producto activado.");
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cambiar el estado.");
    } finally {
      setAccionId(null);
    }
  }

  function cancelarEdicion() {
    setEditingId(null);
    setFormularioAbierto(false);
    seleccionarImagen(null);
    setImagenActual(null);
    setForm(initialForm);
    setError("");
    setMensaje("");
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-gray-500"><Link to="/admin">Administración</Link> / Productos</p>
          <h1 className="mt-1 text-3xl font-semibold">Gestión de productos</h1>
          <p className="mt-1 text-sm text-gray-600">Consultá el catálogo y registrá nuevos productos.</p>
        </div>
      </div>

      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {mensaje && <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">{mensaje}</p>}

      {!formularioAbierto && editingId === null && (
        <button
          type="button"
          onClick={() => {
            setError("");
            setMensaje("");
            setFormularioAbierto(true);
          }}
          className="mb-6 rounded-lg bg-green-700 px-5 py-3 font-medium text-white hover:bg-green-800"
        >
          + Nuevo producto
        </button>
      )}

      {formularioAbierto && (
        <section className="mb-8 rounded-xl border bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-xl font-semibold">{editingId === null ? "Nuevo producto" : `Editar producto #${editingId}`}</h2>
          <form onSubmit={editingId === null ? crearProducto : guardarEdicion} className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-1 text-sm">Nombre *
              <input required maxLength={120} className="rounded-lg border p-2" value={form.nombre} onChange={(e) => cambiar("nombre", e.target.value)} />
            </label>
            <label className="grid gap-1 text-sm">SKU
              <input className="rounded-lg border p-2" value={form.sku} onChange={(e) => cambiar("sku", e.target.value)} />
            </label>
            <label className="grid gap-1 text-sm">Precio *
              <input required type="number" min="0" step="0.01" className="rounded-lg border p-2" value={form.precio} onChange={(e) => cambiar("precio", e.target.value)} />
            </label>
            <label className="grid gap-1 text-sm">Costo por unidad
              <input type="number" min="0" step="0.01" placeholder="Lo que te cuesta a vos" className="rounded-lg border p-2" value={form.costo} onChange={(e) => cambiar("costo", e.target.value)} />
              <span className="text-xs text-gray-500">Se usa para calcular las ganancias.</span>
            </label>
            <label className="grid gap-1 text-sm">Categoría *
              <select required className="rounded-lg border p-2" value={form.categoriaId} onChange={(e) => cambiar("categoriaId", e.target.value)}>
                <option value="">Seleccionar categoría</option>
                {categorias.map((categoria) => <option key={categoria.id} value={categoria.id}>{categoria.nombre}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">Tipo
              <select className="rounded-lg border p-2" value={form.tipo} onChange={(e) => cambiar("tipo", e.target.value)}>
                <option value="TERMINADO">Producto terminado</option><option value="INSUMO">Insumo</option><option value="COMBO">Combo</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm">Tamaño
              <select className="rounded-lg border p-2" value={form.tamano} onChange={(e) => cambiar("tamano", e.target.value)}>
                <option value="">No corresponde</option><option value="CHICO">Chico</option><option value="MEDIANO">Mediano</option><option value="GRANDE">Grande</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm md:col-span-2">Descripción
              <textarea rows={3} className="rounded-lg border p-2" value={form.descripcion} onChange={(e) => cambiar("descripcion", e.target.value)} />
            </label>
            <div className="grid gap-2 text-sm md:col-span-2">
              <label htmlFor="imagen-producto" className="font-medium">Fotografía del producto (JPG, PNG o WebP; máximo 5 MB)</label>
              <input id="imagen-producto" type="file" accept="image/jpeg,image/png,image/webp" className="rounded-lg border p-2" onChange={(e) => seleccionarImagen(e.target.files?.[0] ?? null)} />
              {(imagenPreview || imagenActual) && <img src={imagenPreview ?? imagenActual ?? ""} alt="Vista previa del producto" className="h-40 w-40 rounded-lg border object-cover" />}
              {imagen && <button type="button" onClick={() => seleccionarImagen(null)} className="w-fit rounded-lg border px-3 py-1">Quitar imagen seleccionada</button>}
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.esPerecedero} onChange={(e) => cambiar("esPerecedero", e.target.checked)} /> Es perecedero</label>
            {form.esPerecedero && <label className="grid gap-1 text-sm">Duración aproximada (días) *<input required type="number" min="1" className="rounded-lg border p-2" value={form.diasDuracionAprox} onChange={(e) => cambiar("diasDuracionAprox", e.target.value)} /></label>}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.requierePreparacion} onChange={(e) => cambiar("requierePreparacion", e.target.checked)} /> Requiere preparación</label>
            {form.requierePreparacion && <label className="grid gap-1 text-sm">Horas de preparación *<input required type="number" min="1" className="rounded-lg border p-2" value={form.horasPreparacion} onChange={(e) => cambiar("horasPreparacion", e.target.value)} /></label>}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.esPersonalizable} onChange={(e) => cambiar("esPersonalizable", e.target.checked)} /> Es personalizable</label>
            <label className="grid gap-1 text-sm">Stock inicial<input type="number" min="0" step="1" className="rounded-lg border p-2" value={form.stockInicial} onChange={(e) => cambiar("stockInicial", e.target.value)} /></label>
            <div className="md:col-span-2">
              <button disabled={guardando} className="rounded-lg bg-green-700 px-5 py-2.5 font-medium text-white disabled:opacity-60">{guardando ? "Guardando..." : editingId === null ? "Crear producto" : "Guardar cambios"}</button>
              <button
                type="button"
                onClick={cancelarEdicion}
                className="ml-2 rounded-lg border px-5 py-2.5"
              >
                Cancelar
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="rounded-xl border bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-xl font-semibold">Productos registrados</h2><button onClick={() => void cargar()} className="rounded-lg border px-3 py-2 text-sm">Actualizar</button></div>
        {cargando ? <p className="text-sm text-gray-600">Cargando productos...</p> : productos.length === 0 ? <p className="text-sm text-gray-600">Todavía no hay productos registrados.</p> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead><tr className="border-b text-gray-500"><th className="p-2">Producto</th><th className="p-2">Categoría</th><th className="p-2">Tipo</th><th className="p-2">Precio</th><th className="p-2">Stock</th><th className="p-2">Estado</th><th className="p-2">Acciones</th></tr></thead><tbody>
            {productos.map((producto) => <tr key={producto.id} className="border-b last:border-0"><td className="p-2"><span className="font-medium">{producto.nombre}</span><span className="block text-xs text-gray-500">{producto.sku || `ID ${producto.id}`}</span></td><td className="p-2">{producto.categoria.nombre}</td><td className="p-2">{producto.tipo}</td><td className="p-2">${Number(producto.precio).toLocaleString("es-AR")}</td><td className="p-2">{producto.stock?.stockActual ?? "—"} {producto.stock?.unidadMedida ?? ""}</td><td className="p-2">{producto.activo ? "Activo" : "Inactivo"}</td><td className="p-2"><div className="flex flex-wrap gap-2"><button disabled={accionId !== null || guardando} onClick={() => void editarProducto(producto.id)} className="rounded border px-2 py-1 text-xs disabled:opacity-50">{accionId === producto.id ? "Procesando..." : "Editar"}</button><button disabled={accionId !== null || guardando} onClick={() => void cambiarEstado(producto)} className="rounded border px-2 py-1 text-xs disabled:opacity-50">{producto.activo ? "Desactivar" : "Activar"}</button><button disabled={accionId !== null || guardando} onClick={() => void eliminarProducto(producto)} className="rounded border border-red-300 px-2 py-1 text-xs text-red-700 disabled:opacity-50">Eliminar</button></div></td></tr>)}
          </tbody></table></div>
        )}
      </section>
    </main>
  );
}

