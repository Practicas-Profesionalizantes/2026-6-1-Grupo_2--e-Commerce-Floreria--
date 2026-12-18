import { Link } from "react-router-dom";

const secciones = [
  {
    nombre: "Productos",
    descripcion: "Crear, editar y administrar productos.",
    ruta: "/admin/productos",
  },
  {
    nombre: "Categorías",
    descripcion: "Administrar las categorías de la tienda.",
    ruta: "/admin/categorias",
  },
  {
    nombre: "Pedidos",
    descripcion: "Consultar y gestionar los pedidos.",
    ruta: "/admin/pedidos",
  },
  {
    nombre: "Ventas",
    descripcion: "Consultar las ventas, que se registran solas al confirmar el pago.",
    ruta: "/admin/ventas",
  },
  {
    nombre: "Caja",
    descripcion: "Cerrar la caja del día y consultar cierres anteriores.",
    ruta: "/admin/caja",
  },
  {
    nombre: "Reportes",
    descripcion: "Consultar los resultados de la tienda.",
    ruta: "/admin/reportes",
  },
  {
    nombre: "Proveedores",
    descripcion: "Gestionar proveedores, insumos y compras.",
    ruta: "/admin/proveedores",
  },
  {
    nombre: "Stock",
    descripcion: "Controlar existencias y movimientos.",
    ruta: "/admin/stock",
  },
];

export default function AdminPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-semibold">
          Panel de administración
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          Bienvenido a la administración de Floraly.
          Seleccioná una sección para comenzar.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {secciones.map((seccion) => (
          <Link
            key={seccion.ruta}
            to={seccion.ruta}
            className="rounded-xl border bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
          >
            <h2 className="text-xl font-semibold">
              {seccion.nombre}
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              {seccion.descripcion}
            </p>
            <span className="mt-5 inline-block text-sm font-medium text-green-700">
              Administrar →
            </span>
          </Link>
        ))}
      </div>
    </main>
  );
}
