export type PedidoBreve = { id: string; fecha: string };
type Marca = { fecha: number; ids: ReadonlySet<string> };

export function contarPedidosNuevos(
  anterior: Marca | null,
  pedidos: readonly PedidoBreve[],
): { marca: Marca; nuevos: number } {
  let mayor = anterior?.fecha ?? -Infinity;
  let ids = new Set(anterior?.ids);
  const nuevos = new Set<string>();
  for (const { id, fecha } of pedidos) {
    const instante = Date.parse(fecha);
    if (!Number.isFinite(instante)) continue;
    if (anterior && (instante > anterior.fecha || (instante === anterior.fecha && !anterior.ids.has(id)))) {
      nuevos.add(id);
    }
    if (instante > mayor) {
      mayor = instante;
      ids = new Set();
    }
    if (instante === mayor) ids.add(id);
  }
  return { marca: { fecha: mayor, ids }, nuevos: nuevos.size };
}
