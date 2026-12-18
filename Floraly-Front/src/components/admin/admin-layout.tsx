import { Link, NavLink, Navigate, Outlet } from "react-router-dom";
import { useAuth } from "@/auth/auth-context";

const navigation = [
  { label: "Inicio", to: "/admin", end: true },
  { label: "Productos", to: "/admin/productos" },
  { label: "Categorías", to: "/admin/categorias" },
  { label: "Pedidos", to: "/admin/pedidos" },
  { label: "Calendario", to: "/admin/calendario" },
  { label: "Ventas", to: "/admin/ventas" },
  { label: "Reportes", to: "/admin/reportes" },
  { label: "Caja", to: "/admin/caja" },
  { label: "Stock", to: "/admin/stock" },
  { label: "Proveedores", to: "/admin/proveedores" },
];

export default function AdminLayout() {
  const { user, loading, logout } = useAuth();

  async function cerrarSesion() {
    await logout();
  }

  if (loading) {
    return (
      <main className="grid min-h-screen place-items-center bg-cream text-bark">
        Cargando administración...
      </main>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  if (!["admin", "administrador"].includes(user.role.toLowerCase())) {
    return <Navigate to="/acceso-denegado" replace />;
  }

  return (
    <div className="min-h-screen bg-cream text-bark">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-bark text-white shadow-md">
        <div className="mx-auto flex max-w-[1600px] items-center gap-6 px-4 py-3 sm:px-6">
          <Link to="/admin" className="shrink-0 text-xl font-semibold tracking-wide">
            Floraly <span className="text-gold-light">· Administración</span>
          </Link>

          <div className="flex items-center w-full">
            <div className="flex items-center gap-4">
              {/* Enlaces del panel */}
              <nav aria-label="Navegación administrativa" className="flex items-center gap-1">
                {navigation.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `shrink-0 rounded-lg px-3 py-2 text-sm transition ${
                        isActive
                          ? "bg-white/15 font-semibold text-white"
                          : "text-white/75 hover:bg-white/10 hover:text-white"
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </nav>
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-2">
              <Link
                to="/"
                className="shrink-0 rounded-lg bg-white/10 px-3 py-2 text-sm font-medium text-white transition hover:bg-white/20"
              >
                Ver tienda
              </Link>
              <button
                type="button"
                onClick={() => void cerrarSesion()}
                className="shrink-0 rounded-lg border border-white/25 px-3 py-2 text-sm text-white transition hover:bg-white/10"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="min-w-0">
        <Outlet />
      </main>
    </div>
  );
}