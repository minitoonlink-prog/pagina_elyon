import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import { useAvisosPedidos } from "./useAvisosPedidos";

const LINKS = [
  { to: "/admin", label: "Dashboard" },
  { to: "/admin/productos", label: "Productos" },
  { to: "/admin/pedidos", label: "Pedidos" },
  { to: "/admin/clientes", label: "Clientes" },
  { to: "/admin/reportes", label: "Reportes" },
  { to: "/admin/configuracion", label: "Configuración" },
];

export default function AdminLayout() {
  const { userId, perfil, cargando } = useAuthStore();

  if (cargando || (userId && perfil && perfil.id !== userId)) return <p className="text-gray-500">Cargando...</p>;
  if (!userId || !perfil || perfil.rol !== "admin") {
    return <Navigate to="/" replace />;
  }

  return <PanelAdmin key={userId} />;
}

function PanelAdmin() {
  const location = useLocation();
  const { pendientes, revisionPedidos } = useAvisosPedidos();

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-[200px_minmax(0,1fr)] md:gap-6">
      <nav aria-label="Administración" className="grid grid-cols-3 gap-1 rounded-xl bg-white p-1 shadow-sm md:flex md:flex-col md:bg-transparent md:p-0 md:shadow-none">
        {LINKS.map((link) => (
          <Link
            key={link.to}
            to={link.to}
            aria-current={location.pathname === link.to ? "page" : undefined}
            className={`flex min-h-11 items-center justify-center rounded-lg px-1 py-2 text-center text-xs font-semibold [overflow-wrap:anywhere] md:min-h-0 md:justify-start md:px-3 md:text-sm md:font-medium ${
              location.pathname === link.to
                ? "bg-vino text-white"
                : "text-gray-700 hover:bg-gray-100"
            }`}
          >
            <span className="md:hidden">{link.to === "/admin" ? "Resumen" : link.to === "/admin/configuracion" ? "Ajustes" : link.label}</span>
            <span className="hidden md:inline">{link.label}</span>
            {link.to === "/admin/pedidos" && pendientes !== null && (
              <span
                aria-label={pendientes === 1 ? "1 pedido pendiente" : pendientes + " pedidos pendientes"}
                className={`ml-1 shrink-0 rounded-full px-1.5 py-0.5 text-[10px] leading-none tabular-nums ${
                  location.pathname === link.to ? "bg-white text-vino" : "bg-[#f7e4c8] text-vino"
                }`}
              >
                {pendientes > 99 ? "99+" : pendientes}
              </span>
            )}
          </Link>
        ))}
      </nav>
      <div className="min-w-0">
        <Outlet context={{ revisionPedidos }} />
      </div>
    </div>
  );
}
