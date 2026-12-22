import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "../lib/supabaseClient";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Card } from "../components/ui/Card";
import { ProductImage } from "../components/ProductImage";
import { formatCOP } from "../lib/format";
import { tieneStock } from "../lib/stock";
import { useAuthStore } from "../store/authStore";
import { useCartStore } from "../store/cartStore";
import type { Producto } from "../types";

export default function ProductDetail() {
  const { id } = useParams<{ id: string }>();
  const [producto, setProducto] = useState<Producto | null>(null);
  const [cargando, setCargando] = useState(true);
  const [modoIngreso, setModoIngreso] = useState<"gramos" | "monto">("gramos");
  const [valorIngreso, setValorIngreso] = useState("");
  const [cantidadUnidades, setCantidadUnidades] = useState(1);

  const tipoCliente = useAuthStore((s) => s.perfil?.tipo_cliente ?? "minorista");
  const userId = useAuthStore((s) => s.userId);
  const enCarrito = useCartStore((s) => s.items.find((item) => item.producto.id === id)?.cantidad ?? 0);
  const agregarPorUnidad = useCartStore((s) => s.agregarPorUnidad);
  const agregarPorPeso = useCartStore((s) => s.agregarPorPeso);
  const navigate = useNavigate();

  useEffect(() => {
    async function cargar() {
      setCargando(true);
      const { data, error } = await supabase
        .from("productos")
        .select("*")
        .eq("id", id)
        .single();
      if (error) console.error(error);
      setProducto(data as Producto);
      setCargando(false);
    }
    if (id) cargar();
  }, [id]);

  if (cargando) return <p className="text-gray-500">Cargando...</p>;
  if (!producto) return <p className="text-gray-500">Producto no encontrado.</p>;

  const esPeso = producto.tipo_venta === "PESO";
  const agotado = !tieneStock(producto);
  const precioPorKilo =
    tipoCliente === "mayorista"
      ? producto.precio_por_kilo_mayorista
      : producto.precio_por_kilo_minorista;
  const precioUnidad =
    tipoCliente === "mayorista"
      ? producto.precio_mayorista
      : producto.precio_minorista;
  const precioActual = esPeso ? precioPorKilo : precioUnidad;

  function handleAgregar() {
    if (!producto || agotado) return;
    if (!userId) {
      toast.error("Debes iniciar sesión para agregar productos al carrito");
      navigate("/login");
      return;
    }
    if (precioActual === null || precioActual <= 0) {
      toast.error("El precio mayorista de este producto todavía no está registrado.");
      return;
    }

    if (esPeso) {
      const numero = parseFloat(valorIngreso);
      if (!numero || numero <= 0) {
        toast.error("Ingresa una cantidad válida");
        return;
      }
      const gramos = Math.round(modoIngreso === "gramos" ? numero : numero / precioActual * 1000);
      if (!Number.isFinite(gramos) || gramos < 1) {
        toast.error("Ingresa al menos 1 gramo.");
        return;
      }
      const kilogramos = gramos / 1000;
      if (gramos + Math.round(enCarrito * 1000) > Math.round(producto.stock * 1000)) {
        toast.error(`Solo hay ${producto.stock} kg disponibles`);
        return;
      }
      if (!agregarPorPeso(producto, kilogramos, tipoCliente)) {
        toast.error("No se puede agregar este producto porque no tiene precio registrado.");
        return;
      }
      toast.success(`${producto.nombre} agregado al carrito`);
    } else {
      if (cantidadUnidades <= 0) {
        toast.error("Ingresa una cantidad válida");
        return;
      }
      if (cantidadUnidades + enCarrito > producto.stock) {
        toast.error(`Solo hay ${producto.stock} unidades disponibles`);
        return;
      }
      if (!agregarPorUnidad(producto, cantidadUnidades, tipoCliente)) {
        toast.error("No se puede agregar este producto porque no tiene precio registrado.");
        return;
      }
      toast.success(`${producto.nombre} agregado al carrito`);
    }
  }

  return (
    <div className="grid md:grid-cols-2 gap-8">
      <div className="aspect-square overflow-hidden rounded-xl bg-[#eee9dc]">
        <ProductImage
          src={producto.imagen_url}
          alt={producto.nombre}
          className="h-full w-full"
          loading="eager"
        />
      </div>

      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-bold">{producto.nombre}</h1>
        <p className="text-gray-600">{producto.descripcion}</p>
        <p className="text-3xl font-extrabold text-vino">
          {precioActual === null
            ? "Precio mayorista no disponible"
            : formatCOP(precioActual)}
          {esPeso && <span className="text-base font-normal text-gray-500"> / kg</span>}
        </p>
        {agotado ? (
          <p className="text-sm font-semibold text-vino">Agotado</p>
        ) : (
          <p className="text-sm text-gray-500">
            Stock disponible: {producto.stock} {esPeso ? "kg" : "unidades"}
          </p>
        )}

        <Card className="p-4 flex flex-col gap-3">
          {!agotado && (esPeso ? (
            <>
              <div className="flex gap-2">
                <button
                  onClick={() => setModoIngreso("gramos")}
                  className={`text-sm px-3 py-1.5 rounded-lg border ${modoIngreso === "gramos" ? "bg-vino text-white border-vino" : "border-gray-300"}`}
                >
                  Por gramos
                </button>
                <button
                  onClick={() => setModoIngreso("monto")}
                  className={`text-sm px-3 py-1.5 rounded-lg border ${modoIngreso === "monto" ? "bg-vino text-white border-vino" : "border-gray-300"}`}
                >
                  Por monto (COP)
                </button>
              </div>
              <Input
                type="number"
                placeholder={modoIngreso === "gramos" ? "Cantidad en gramos" : "Monto en COP"}
                value={valorIngreso}
                onChange={(e) => setValorIngreso(e.target.value)}
              />
              {valorIngreso && parseFloat(valorIngreso) > 0 && precioActual !== null && (
                <p className="text-sm text-gray-500">
                  {modoIngreso === "gramos"
                    ? `≈ ${formatCOP((parseFloat(valorIngreso) / 1000) * precioActual)}`
                    : `≈ ${(parseFloat(valorIngreso) / precioActual * 1000).toFixed(0)} g`}
                </p>
              )}
            </>
          ) : (
            <Input
              type="number"
              min={1}
              value={cantidadUnidades}
              onChange={(e) => setCantidadUnidades(parseInt(e.target.value) || 1)}
            />
          ))}
          <Button onClick={handleAgregar} disabled={agotado || precioActual === null || precioActual <= 0}>
            {agotado ? "No disponible" : "Agregar al carrito"}
          </Button>
        </Card>
      </div>
    </div>
  );
}
