import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";

const LINKS = [
  { to: "/admin", label: "Dashboard" },
  { to: "/admin/productos", label: "Productos" },
  { to: "/admin/pedidos", label: "Pedidos" },
  { to: "/admin/clientes", label: "Clientes" },
  { to: "/admin/reportes", label: "Reportes" },
  { to: "/admin/configuracion", label: "Configuración" },
];

export default function AdminLayout() {
  const { perfil, cargando } = useAuthStore();
  const location = useLocation();

  if (cargando) return <p className="text-gray-500">Cargando...</p>;
  if (!perfil || perfil.rol !== "admin") {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="grid md:grid-cols-[200px_1fr] gap-6">
      <nav className="flex md:flex-col gap-1 overflow-x-auto">
        {LINKS.map((link) => (
          <Link
            key={link.to}
            to={link.to}
            className={`px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap ${
              location.pathname === link.to
                ? "bg-vino text-white"
                : "text-gray-700 hover:bg-gray-100"
            }`}
          >
            {link.label}
          </Link>
        ))}
      </nav>
      <div>
        <Outlet />
      </div>
    </div>
  );
}
