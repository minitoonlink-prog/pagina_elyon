import type { DetallePedido, ItemCarrito, Producto, TipoCliente } from "../types";

export type LineaAnterior = Pick<DetallePedido, "id_producto" | "nombre_producto" | "cantidad">;
export type LineaRecompra = {
  item: ItemCarrito;
  agregada: number;
  anterior: number;
};
export type PlanRecompra = {
  lineas: LineaRecompra[];
  omitidas: { nombre: string; motivo: string }[];
  items: ItemCarrito[];
};

function escala(producto: Producto) {
  return producto.tipo_venta === "PESO" ? 1000 : 1;
}

function cantidadExacta(cantidad: number, factor: number): number | null {
  const escalada = cantidad * factor;
  const redondeada = Math.round(escalada);
  if (!Number.isSafeInteger(redondeada) || redondeada <= 0 || Math.abs(escalada - redondeada) > 1e-7) return null;
  return redondeada;
}

function precio(producto: Producto, tipo: TipoCliente) {
  if (producto.tipo_venta === "PESO") {
    return tipo === "mayorista" ? producto.precio_por_kilo_mayorista : producto.precio_por_kilo_minorista;
  }
  return tipo === "mayorista" ? producto.precio_mayorista : producto.precio_minorista;
}

// Never derive a product identity or a selling price from historical text.
export function prepararRecompra(detalles: readonly LineaAnterior[], catalogo: readonly Producto[],
  carrito: readonly ItemCarrito[], tipo: TipoCliente): PlanRecompra {
  const porProducto = new Map(catalogo.map(p => [p.id, p]));
  const grupos = new Map<string, LineaAnterior[]>();
  const lineas: LineaRecompra[] = [];
  const omitidas: PlanRecompra["omitidas"] = [];
  for (const detalle of detalles) {
    if (!detalle.id_producto) {
      omitidas.push({ nombre: detalle.nombre_producto, motivo: "No encontramos este producto en el catálogo actual." });
      continue;
    }
    const grupo = grupos.get(detalle.id_producto) ?? [];
    grupo.push(detalle);
    grupos.set(detalle.id_producto, grupo);
  }
  const items = [...carrito];
  for (const [id, grupo] of grupos) {
    const actual = porProducto.get(id);
    const omitir = (motivo: string) => omitidas.push({ nombre: actual?.nombre ?? grupo[0].nombre_producto, motivo });
    if (!actual || !actual.activo || !Number.isFinite(actual.stock) || actual.stock <= 0) {
      omitir("Agotado o ya no disponible.");
      continue;
    }
    if (actual.tipo_venta !== "PESO" && actual.tipo_venta !== "UNIDAD") {
      omitir("No conocemos su unidad de venta actual.");
      continue;
    }
    const precioActual = precio(actual, tipo);
    if (precioActual === null || !Number.isFinite(precioActual) || precioActual <= 0) {
      omitir("Sin precio disponible para tu tipo de cliente.");
      continue;
    }
    const factor = escala(actual);
    const solicitadas = grupo.map(x => cantidadExacta(x.cantidad, factor));
    if (solicitadas.some(x => x === null)) {
      omitir("La cantidad anterior no es válida en su unidad de venta actual.");
      continue;
    }
    const agregada = solicitadas.reduce<number>((total, x) => total + (x ?? 0), 0);
    const existentes = carrito.filter(x => x.producto.id === id);
    const existente = existentes[0];
    if (existentes.length > 1 || (existente && existente.producto.tipo_venta !== actual.tipo_venta)) {
      omitir("Revisa primero este producto en tu carrito.");
      continue;
    }
    const anterior = existente ? cantidadExacta(existente.cantidad, factor) : 0;
    if (anterior === null) {
      omitir("La cantidad que ya está en tu carrito no es válida.");
      continue;
    }
    const nueva = anterior + agregada;
    if (!Number.isSafeInteger(nueva) || nueva > Math.round(actual.stock * factor)) {
      omitir("No hay suficiente stock para la cantidad solicitada, contando lo que ya está en tu carrito.");
      continue;
    }
    const cantidad = nueva / factor;
    const subtotal = cantidad * precioActual;
    if (!Number.isFinite(subtotal)) {
      omitir("No pudimos calcular el importe.");
      continue;
    }
    const item = { producto: actual, cantidad, precioUnitarioAplicado: precioActual, subtotal };
    const posicion = items.findIndex(x => x.producto.id === id);
    if (posicion >= 0) items[posicion] = item;
    else items.push(item);
    lineas.push({ item, agregada: agregada / factor, anterior: anterior / factor });
  }
  return { lineas, omitidas, items };
}
