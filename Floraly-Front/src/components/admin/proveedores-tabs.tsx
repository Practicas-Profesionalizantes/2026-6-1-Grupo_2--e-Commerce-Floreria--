import { NavLink } from "react-router-dom";

const pestanas = [
  { label: "Proveedores", to: "/admin/proveedores", end: true },
  { label: "Compras", to: "/admin/proveedores/compras" },
];

export default function ProveedoresTabs() {
  return (
    <nav aria-label="Proveedores" className="mt-5 flex gap-2">
      {pestanas.map((p) => (
        <NavLink
          key={p.to}
          to={p.to}
          end={p.end}
          className={({ isActive }) =>
            `rounded-full px-4 py-2 text-sm transition ${isActive ? "bg-bark font-semibold text-white" : "border border-sand bg-white hover:bg-cream"}`
          }
        >
          {p.label}
        </NavLink>
      ))}
    </nav>
  );
}
