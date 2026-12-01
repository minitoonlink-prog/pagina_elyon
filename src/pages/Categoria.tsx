import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { ProductCard } from "../components/ProductCard";
import { useAuthStore } from "../store/authStore";
import type { Producto } from "../types";

const NOMBRES: Record<string, string> = {
  charcuteria: "Charcutería",
  pollo: "Pollo",
  quesos: "Quesos",
};

export default function Categoria() {
  const { slug } = useParams<{ slug: string }>();
  const [productos, setProductos] = useState<Producto[]>([]);
  const [cargando, setCargando] = useState(true);
  const tipoCliente = useAuthStore((s) => s.perfil?.tipo_cliente ?? "minorista");
  const nombreCategoria = NOMBRES[slug ?? ""] ?? slug;

  useEffect(() => {
    async function cargar() {
      setCargando(true);
      const { data: categoria } = await supabase
        .from("categorias")
        .select("id")
        .eq("nombre", nombreCategoria)
        .single();

      if (!categoria) {
        setProductos([]);
        setCargando(false);
        return;
      }

      const { data, error } = await supabase
        .from("productos")
        .select("*")
        .eq("id_categoria", categoria.id)
        .eq("activo", true)
        .order("nombre");
      if (error) console.error(error);
      setProductos((data as Producto[]) ?? []);
      setCargando(false);
    }
    cargar();
  }, [slug, nombreCategoria]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-vino">{nombreCategoria}</h1>
      {cargando ? (
        <p className="text-gray-500">Cargando...</p>
      ) : productos.length === 0 ? (
        <p className="text-gray-500">No hay productos en esta categoría todavía.</p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {productos.map((p) => (
            <ProductCard key={p.id} producto={p} tipoCliente={tipoCliente} />
          ))}
        </div>
      )}
    </div>
  );
}
