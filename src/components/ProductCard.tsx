import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Card } from "./ui/Card";
import { ProductImage } from "./ProductImage";
import { formatCOP } from "../lib/format";
import { tieneStock } from "../lib/stock";
import type { Producto, TipoCliente } from "../types";

export function ProductCard({
  producto,
  tipoCliente,
}: {
  producto: Producto;
  tipoCliente: TipoCliente;
}) {
  const esPeso = producto.tipo_venta === "PESO";
  const agotado = !tieneStock(producto);
  const precio = esPeso
    ? tipoCliente === "mayorista"
      ? producto.precio_por_kilo_mayorista
      : producto.precio_por_kilo_minorista
    : tipoCliente === "mayorista"
      ? producto.precio_mayorista
      : producto.precio_minorista;

  return (
    <Card className="group overflow-hidden flex flex-col rounded-2xl border-[#e9e4d8] bg-[#fffefa] shadow-[0_3px_14px_rgba(54,44,31,0.04)] hover:shadow-[0_12px_30px_rgba(54,44,31,0.1)] hover:-translate-y-1 transition-all duration-300">
      <Link to={`/producto/${producto.id}`} className="relative block aspect-[4/3] overflow-hidden bg-[#eee9dc]">
        <ProductImage
          src={producto.imagen_url}
          alt={producto.nombre}
          className="h-full w-full transition-transform duration-500 group-hover:scale-105"
        />
        {agotado && <span className="absolute right-3 top-3 rounded-full bg-white px-3 py-1 text-xs font-bold text-vino shadow-sm">Agotado</span>}
        {esPeso && <span className="absolute left-3 top-3 rounded-full bg-[#fbfaf6]/95 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-oliva-dark">Por kilo</span>}
      </Link>
      <div className="p-4 sm:p-5 flex flex-col gap-2 flex-1">
        <Link to={`/producto/${producto.id}`} className="font-editorial text-[17px] sm:text-lg font-semibold leading-snug text-[#39352e] hover:text-vino line-clamp-2">
          {producto.nombre}
        </Link>
        <p className="text-vino font-bold text-[17px]">
          {precio != null ? formatCOP(precio) : "Consultar"}
          {esPeso && <span className="ml-1 text-xs font-medium text-[#817d70]">/ kg</span>}
        </p>
        <Link
          to={`/producto/${producto.id}`}
          className="mt-2 flex items-center justify-between border-t border-[#eee9df] pt-3 text-xs font-bold uppercase tracking-[0.1em] text-oliva-dark hover:text-vino transition-colors"
        >
          Descubrir producto <ArrowUpRight size={16} />
        </Link>
      </div>
    </Card>
  );
}
