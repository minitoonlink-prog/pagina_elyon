import type { Producto } from "../types";

type Existencia = Pick<Producto, "id" | "stock" | "activo" | "tipo_venta">;
type Linea = { producto: Pick<Producto, "id" | "nombre" | "tipo_venta">; cantidad: number };

export function tieneStock(producto: Pick<Existencia, "stock" | "activo">): boolean {
  return producto.activo && Number.isFinite(producto.stock) && producto.stock > 0;
}

export function validarStockCarrito(lineas: readonly Linea[], existencias: readonly Existencia[]): string | null {
  const porProducto = new Map(existencias.map((p) => [p.id, p]));
  const cantidades = new Map<string, number>();
  for (const { producto, cantidad } of lineas) {
    const actual = porProducto.get(producto.id);
    if (!actual || !tieneStock(actual)) return producto.nombre + ": agotado o ya no disponible.";
    if (actual.tipo_venta !== producto.tipo_venta) return producto.nombre + ": cambió la unidad de venta.";
    if (!Number.isFinite(cantidad) || cantidad <= 0 ||
        (actual.tipo_venta === "UNIDAD" && !Number.isInteger(cantidad)) ||
        (actual.tipo_venta === "PESO" && Math.round(cantidad * 1000) < 1)) {
      return producto.nombre + ": revisa la cantidad.";
    }
    // Match the database scale: each order line is stored in whole grams or units.
    const unidades = actual.tipo_venta === "PESO" ? Math.round(cantidad * 1000) : cantidad;
    const solicitado = (cantidades.get(producto.id) ?? 0) + unidades;
    const disponible = actual.tipo_venta === "PESO" ? Math.round(actual.stock * 1000) : actual.stock;
    if (solicitado > disponible) return producto.nombre + ": no hay suficiente stock para esa cantidad.";
    cantidades.set(producto.id, solicitado);
  }
  return null;
}
