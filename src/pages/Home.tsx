import { useEffect, useState } from "react";
import { ArrowRight, BadgeCheck, Search, Truck, Utensils } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { ProductCard } from "../components/ProductCard";
import { Input } from "../components/ui/Input";
import { useAuthStore } from "../store/authStore";
import type { Producto } from "../types";

export default function Home() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [cargando, setCargando] = useState(true);
  const tipoCliente = useAuthStore((s) => s.perfil?.tipo_cliente ?? "minorista");

  useEffect(() => {
    async function cargar() {
      setCargando(true);
      const { data, error } = await supabase
        .from("productos")
        .select("*")
        .eq("activo", true)
        .order("nombre");
      if (error) console.error(error);
      setProductos((data as Producto[]) ?? []);
      setCargando(false);
    }
    cargar();
  }, []);

  const filtrados = productos.filter((p) =>
    p.nombre.toLowerCase().includes(busqueda.toLowerCase())
  );

  return (
    <div className="flex flex-col gap-12 sm:gap-16">
      <section className="relative isolate min-h-[430px] sm:min-h-[490px] overflow-hidden rounded-[28px] bg-[#30231f] shadow-[0_22px_55px_rgba(47,35,29,0.16)]">
        <img
          src="https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?auto=format&fit=crop&w=1800&q=85"
          alt="Selección de carnes y productos frescos"
          className="absolute inset-0 -z-20 h-full w-full object-cover object-center"
          loading="eager"
          decoding="async"
          fetchPriority="high"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#211a17]/95 via-[#2c211c]/75 to-[#2c211c]/10" />
        <div className="flex min-h-[430px] sm:min-h-[490px] max-w-7xl items-center px-7 py-12 sm:px-14 lg:px-16">
          <div className="max-w-xl text-white">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.19em] text-[#f0d7ae] backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-[#d2ac70]" /> Sabor que reúne
            </span>
            <h1 className="font-editorial mt-6 text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl lg:text-[70px]">
              Lo mejor de la mesa, <span className="text-[#e6c894]">todos los días.</span>
            </h1>
            <p className="mt-5 max-w-md text-sm leading-7 text-white/80 sm:text-base">
              Embutidos selectos, quesos y pollo fresco elegidos con cuidado para compartir en familia.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a href="#productos" className="inline-flex items-center gap-3 rounded-full bg-[#e6c894] px-6 py-3.5 text-sm font-bold text-[#3d3026] hover:bg-[#f0d9b2] transition-colors">
                Explorar productos <ArrowRight size={17} />
              </a>
              <Link to="/contacto" className="rounded-full border border-white/35 px-6 py-3.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors">
                Visítanos
              </Link>
            </div>
            <div className="mt-10 flex items-center gap-3 text-xs text-white/70">
              <span className="flex -space-x-2">
                <span className="h-7 w-7 rounded-full border-2 border-[#43362f] bg-[#d6b985]" />
                <span className="h-7 w-7 rounded-full border-2 border-[#43362f] bg-[#8d9a77]" />
                <span className="h-7 w-7 rounded-full border-2 border-[#43362f] bg-[#b77d6e]" />
              </span>
              <span>Calidad local, atención cercana</span>
            </div>
          </div>
        </div>
        <div className="absolute bottom-7 right-7 hidden lg:block rounded-2xl border border-white/20 bg-[#fbfaf6]/90 px-5 py-4 shadow-xl backdrop-blur-md">
          <p className="font-editorial text-xl font-bold text-vino">Frescura que se nota</p>
          <p className="mt-1 text-xs text-[#686458]">En cada corte y cada detalle</p>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-4 rounded-2xl border border-[#e9e4d8] bg-[#fffefa] px-5 py-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#edf0e7] text-oliva"><BadgeCheck size={21} /></span>
          <div><p className="text-sm font-bold text-[#39352e]">Selección de calidad</p><p className="mt-0.5 text-xs text-[#817d70]">Productos escogidos para ti</p></div>
        </div>
        <div className="flex items-center gap-4 rounded-2xl border border-[#e9e4d8] bg-[#fffefa] px-5 py-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f3ece0] text-dorado-dark"><Truck size={21} /></span>
          <div><p className="text-sm font-bold text-[#39352e]">Al mayor y al detal</p><p className="mt-0.5 text-xs text-[#817d70]">Opciones para cada ocasión</p></div>
        </div>
        <div className="flex items-center gap-4 rounded-2xl border border-[#e9e4d8] bg-[#fffefa] px-5 py-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f3e9e8] text-vino"><Utensils size={21} /></span>
          <div><p className="text-sm font-bold text-[#39352e]">Sabor para compartir</p><p className="mt-0.5 text-xs text-[#817d70]">De nuestra casa a tu mesa</p></div>
        </div>
      </section>

      <section>
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-oliva">Compra por categoría</p>
            <h2 className="font-editorial mt-1 text-3xl font-semibold text-[#39352e] sm:text-4xl">Encuentra tus favoritos</h2>
          </div>
          <Link to="/contacto" className="hidden sm:inline-flex items-center gap-1 text-sm font-semibold text-vino hover:text-vino-dark">¿Una recomendación? <ArrowRight size={15} /></Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { name: "Charcutería", detail: "Clásicos para cada tabla", slug: "charcuteria", image: "https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?auto=format&fit=crop&w=800&q=80" },
            { name: "Pollo fresco", detail: "Frescura para tus recetas", slug: "pollo", image: "https://images.unsplash.com/photo-1604503468506-a8da13d82791?auto=format&fit=crop&w=800&q=80" },
            { name: "Quesos", detail: "Texturas y sabores especiales", slug: "quesos", image: "https://images.unsplash.com/photo-1452195100486-9cc805987862?auto=format&fit=crop&w=800&q=80" },
          ].map((categoria) => (
            <Link key={categoria.slug} to={`/categoria/${categoria.slug}`} className="group relative isolate h-44 overflow-hidden rounded-2xl bg-[#49362d]">
              <img src={categoria.image} alt="" loading="lazy" decoding="async" className="absolute inset-0 -z-20 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
              <span className="absolute inset-0 -z-10 bg-gradient-to-t from-[#211a17]/90 via-[#211a17]/25 to-transparent" />
              <span className="absolute inset-x-5 bottom-4 flex items-end justify-between text-white">
                <span><span className="block font-editorial text-2xl font-semibold">{categoria.name}</span><span className="mt-1 block text-xs text-white/75">{categoria.detail}</span></span>
                <span className="mb-1 flex h-9 w-9 items-center justify-center rounded-full border border-white/50 transition-colors group-hover:bg-white group-hover:text-vino"><ArrowRight size={16} /></span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section id="productos" className="scroll-mt-32">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-oliva">Nuestra selección</p>
            <h2 className="font-editorial mt-1 text-3xl font-semibold text-[#39352e] sm:text-4xl">Del mostrador a tu mesa</h2>
            <p className="mt-2 text-sm text-[#817d70]">Una selección de nuestros productos frescos y favoritos.</p>
          </div>
          <label className="relative block w-full sm:max-w-xs">
            <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#817d70]" />
            <Input
              placeholder="Buscar productos..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="rounded-full border-[#e3ddcf] bg-[#fffefa] py-3 pl-11 text-sm placeholder:text-[#a39d8e] focus:border-oliva focus:ring-oliva"
            />
          </label>
        </div>

      {cargando ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-2xl bg-[#eee9dc]" />)}
        </div>
      ) : filtrados.length === 0 ? (
        <p className="rounded-2xl border border-[#e9e4d8] bg-[#fffefa] px-6 py-12 text-center text-sm text-[#817d70]">No se encontraron productos. Prueba con otra búsqueda.</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {filtrados.map((p) => (
            <ProductCard key={p.id} producto={p} tipoCliente={tipoCliente} />
          ))}
        </div>
      )}
      </section>
    </div>
  );
}
