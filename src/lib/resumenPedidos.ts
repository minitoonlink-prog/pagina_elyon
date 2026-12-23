import type { EstadoPedido } from "../types";

export type PedidoParaResumen = { estado: EstadoPedido; total: number | string };
export type ResumenPedidos = {
  totalPedidos: number;
  pendientes: number;
  entregados: number;
  cancelados: number;
  noCancelados: number;
  importeNoCancelados: number;
  // El esquema web registra método y moneda, no un cobro verificado.
  // Ni siquiera un pedido entregado demuestra que el dinero se recibió.
  cobrosVerificados: null;
};

export function resumirPedidos(pedidos: readonly PedidoParaResumen[]): ResumenPedidos {
  const resumen: ResumenPedidos = {
    totalPedidos: pedidos.length, pendientes: 0, entregados: 0,
    cancelados: 0, noCancelados: 0, importeNoCancelados: 0,
    cobrosVerificados: null,
  };
  for (const pedido of pedidos) {
    switch (pedido.estado) {
      case "cancelado": resumen.cancelados++; continue;
      case "pendiente": resumen.pendientes++; break;
      case "entregado": resumen.entregados++; break;
      case "confirmado": case "enviado": break;
      default: throw new Error("Estado de pedido no válido");
    }
    resumen.noCancelados++;
    const valor = pedido.total;
    const total = Number(valor);
    if ((typeof valor !== "number" && (typeof valor !== "string" || !valor.trim())) ||
        !Number.isFinite(total) || total < 0) throw new Error("Importe de pedido no válido");
    resumen.importeNoCancelados += total;
  }
  return resumen;
}

type FilaPedido = PedidoParaResumen & { id: string };
type Pagina = { data: FilaPedido[] | null; error: unknown; count: number | null };

// No mostrar importes incompletos cuando la API limita la cantidad de filas.
export async function consultarResumenPedidos(
  consultar: (desde: number, hasta: number) => PromiseLike<Pagina>,
  tamanoPagina = 500,
): Promise<ResumenPedidos> {
  const pedidos: PedidoParaResumen[] = [];
  const ids = new Set<string>();
  let totalEsperado: number | null = null;
  while (true) {
    const pagina = await consultar(pedidos.length, pedidos.length + tamanoPagina - 1);
    if (pagina.error || !pagina.data || pagina.count === null) throw new Error("No se pudieron cargar los pedidos");
    totalEsperado ??= pagina.count;
    if (pagina.count !== totalEsperado) throw new Error("El número de pedidos cambió durante la consulta. Vuelve a intentar.");
    for (const pedido of pagina.data) {
      if (!pedido.id || ids.has(pedido.id)) throw new Error("Los pedidos cambiaron durante la consulta. Vuelve a intentar.");
      ids.add(pedido.id);
      pedidos.push(pedido);
    }
    if (pedidos.length === totalEsperado) return resumirPedidos(pedidos);
    if (pedidos.length > totalEsperado || pagina.data.length === 0) throw new Error("No se pudo obtener el resumen completo");
  }
}
