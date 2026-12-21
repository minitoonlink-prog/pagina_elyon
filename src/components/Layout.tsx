import { Link, Outlet, useMatch, useNavigate } from "react-router-dom";
import { ShoppingCart, User, LogOut, MapPin, ArrowUpRight, MessageCircle, Clock3 } from "lucide-react";
import { useCartStore } from "../store/cartStore";
import { useAuthStore } from "../store/authStore";
import { CONTACT_PHONE, CONTACT_WHATSAPP } from "../lib/contact";

export function Layout() {
  const cantidadItems = useCartStore((s) => s.cantidadTotalItems());
  const { userId, perfil, cerrarSesion } = useAuthStore();
  const admin = useMatch("/admin/*");
  const navigate = useNavigate();

  async function handleCerrarSesion() {
    await cerrarSesion();
    navigate("/");
  }

  return (
    <div className="min-h-screen flex flex-col bg-crema">
      <div className="bg-vino-dark text-white/85">
        <div className="max-w-7xl mx-auto px-5 py-2 flex items-center justify-between text-[11px] sm:text-xs tracking-wide">
          <span className="flex items-center gap-2"><MapPin size={13} /> San Antonio del Táchira</span>
          <a href={CONTACT_WHATSAPP} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-[#e6c894] transition-colors">
            <MessageCircle size={13} /> WhatsApp: {CONTACT_PHONE}
          </a>
        </div>
      </div>
      <header className="bg-[#fbfaf6]/95 backdrop-blur-md border-b border-[#e9e4d8] sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-5 py-4 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 shrink-0 group">
            <img
              src={`${import.meta.env.BASE_URL}logo-elion.png`}
              alt="Charcutería ELIÓN — Embutidos"
              width="72"
              height="66"
              className="h-[54px] w-[62px] object-contain transition-transform duration-200 group-hover:scale-[1.03] sm:h-[66px] sm:w-[72px]"
            />
          </Link>

          <nav className="hidden lg:flex items-center gap-7 text-[13px] font-semibold text-[#55554b]">
            <Link to="/" className="hover:text-vino transition-colors">Inicio</Link>
            <Link to="/categoria/charcuteria" className="hover:text-vino transition-colors">Charcutería</Link>
            <Link to="/categoria/pollo" className="hover:text-vino transition-colors">Pollo fresco</Link>
            <Link to="/categoria/quesos" className="hover:text-vino transition-colors">Quesos</Link>
            {perfil?.rol === "admin" && (
              <Link to="/admin" className="hover:text-vino transition-colors">Admin</Link>
            )}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            {admin && perfil?.rol === "admin" && (
              <Link to="/admin/pedidos" onClick={() => window.scrollTo(0, 0)}
                className="inline-flex min-h-11 items-center text-sm font-semibold text-vino lg:hidden">
                Pedidos
              </Link>
            )}
            {userId ? (
              <>
                <Link to="/mis-pedidos" className="hidden sm:flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-[#55554b] hover:bg-[#f1eee5] transition-colors" title="Mis pedidos">
                  <User size={18} className="text-vino" /><span>Mi cuenta</span>
                </Link>
                <button onClick={handleCerrarSesion} className="p-2.5 text-[#777363] hover:bg-[#f1eee5] rounded-full transition-colors" title="Cerrar sesión">
                  <LogOut size={18} />
                </button>
              </>
            ) : (
              <Link to="/login" className="hidden sm:inline-flex items-center gap-1 rounded-full border border-[#d8d0c0] px-4 py-2 text-sm font-semibold text-vino hover:border-vino transition-colors">
                Ingresar <ArrowUpRight size={15} />
              </Link>
            )}
            <Link to="/carrito" className="relative flex items-center gap-2 rounded-full bg-vino px-3.5 py-2.5 text-white hover:bg-vino-dark transition-colors">
              <ShoppingCart size={18} />
              <span className="hidden sm:inline text-sm font-semibold">Carrito</span>
              {cantidadItems > 0 && (
                <span className="absolute -top-1.5 -right-1.5 bg-[#d2ac70] text-vino-dark text-[10px] font-bold rounded-full min-w-5 h-5 px-1 flex items-center justify-center ring-2 ring-[#fbfaf6]">
                  {cantidadItems}
                </span>
              )}
            </Link>
          </div>
        </div>
        {!admin && (
          <nav className="lg:hidden flex items-center gap-6 overflow-x-auto border-t border-[#eee9df] px-5 py-3 text-xs font-semibold text-[#55554b] whitespace-nowrap">
            <Link to="/" className="hover:text-vino">Inicio</Link>
            <Link to="/categoria/charcuteria" className="hover:text-vino">Charcutería</Link>
            <Link to="/categoria/pollo" className="hover:text-vino">Pollo fresco</Link>
            <Link to="/categoria/quesos" className="hover:text-vino">Quesos</Link>
            {perfil?.rol === "admin" && <Link to="/admin" className="hover:text-vino">Admin</Link>}
            {!userId && <Link to="/login" className="hover:text-vino">Ingresar</Link>}
            {userId && <Link to="/mis-pedidos" className="hover:text-vino">Mi cuenta</Link>}
          </nav>
        )}
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-5 py-7 sm:py-10">
        <Outlet />
        {admin && perfil?.rol === "admin" && (
          <nav aria-label="Enlaces de la tienda" className="mt-6 grid grid-cols-2 gap-2 border-t pt-3 text-sm text-vino lg:hidden [&_a]:flex [&_a]:min-h-11 [&_a]:items-center">
            <Link to="/">Inicio</Link>
            <Link to="/mis-pedidos">Mi cuenta</Link>
            <Link to="/categoria/charcuteria">Charcutería</Link>
            <Link to="/categoria/pollo">Pollo fresco</Link>
            <Link to="/categoria/quesos">Quesos</Link>
          </nav>
        )}
      </main>

      <footer className="bg-[#342a26] text-white/75 text-sm mt-12">
        <div className="max-w-7xl mx-auto px-5 pt-9 pb-6">
          <section aria-labelledby="footer-contact-title" className="rounded-2xl border border-[#b8a88d] bg-[#e8dfce] p-5 text-[#39352e] shadow-[0_12px_35px_rgba(0,0,0,0.12)] sm:p-7">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-oliva">Estamos para atenderte</p>
                <h2 id="footer-contact-title" className="font-editorial mt-1 text-2xl font-semibold sm:text-3xl">¿Hablamos?</h2>
              </div>
              <div className="grid gap-3 sm:grid-cols-3 lg:flex-1 lg:px-8">
                <div className="flex items-start gap-3 rounded-xl border border-[#d1c5ae] bg-[#ddd3c1] p-3">
                  <MapPin size={17} className="mt-0.5 shrink-0 text-vino" />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-[#777363]">Dirección</p>
                    <p className="mt-1 text-xs font-medium leading-relaxed">San Antonio del Táchira, Venezuela</p>
                  </div>
                </div>
                <a href={CONTACT_WHATSAPP} target="_blank" rel="noreferrer" className="flex items-start gap-3 rounded-xl border border-[#d1c5ae] bg-[#ddd3c1] p-3 transition-colors hover:bg-[#d3c7b1]">
                  <MessageCircle size={17} className="mt-0.5 shrink-0 text-oliva" />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-[#777363]">Teléfono / WhatsApp</p>
                    <p className="mt-1 text-xs font-semibold">{CONTACT_PHONE}</p>
                  </div>
                </a>
                <div className="flex items-start gap-3 rounded-xl border border-[#d1c5ae] bg-[#ddd3c1] p-3">
                  <Clock3 size={17} className="mt-0.5 shrink-0 text-dorado-dark" />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-[#777363]">Horario</p>
                    <p className="mt-1 text-xs font-medium leading-relaxed">Consulta nuestro horario por WhatsApp</p>
                  </div>
                </div>
              </div>
              <a href={CONTACT_WHATSAPP} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#18a957] px-5 py-3 text-xs font-bold text-white transition-colors hover:bg-[#138b47] focus:outline-none focus:ring-2 focus:ring-[#18a957] focus:ring-offset-2">
                <MessageCircle size={16} /> Escribir por WhatsApp
              </a>
            </div>
          </section>
        </div>
        <div className="max-w-7xl mx-auto px-5 py-6 flex flex-col md:flex-row justify-between gap-4 border-t border-white/10">
          <div className="flex items-center gap-4">
            <span className="flex h-[68px] w-[74px] items-center justify-center rounded-xl bg-[#e8dfce]">
              <img src={`${import.meta.env.BASE_URL}logo-elion.png`} alt="Charcutería ELIÓN" width="62" height="57" className="h-[57px] w-[62px] object-contain" />
            </span>
            <span className="text-xs">© {new Date().getFullYear()} Charcutería ELIÓN · San Antonio del Táchira</span>
          </div>
          <div className="flex flex-col gap-2 self-end text-xs md:items-end">
            <span>Embutidos · Pollo · Quesos — al mayor y al detal</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
