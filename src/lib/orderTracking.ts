import type { EstadoPedido } from "../types";

export const ETAPAS = ["pendiente", "confirmado", "enviado", "entregado"] as const;

export const ESTADO_PEDIDO: Record<EstadoPedido, { titulo: string; mensaje: string; color: string }> = {
  pendiente: { titulo: "Pendiente", mensaje: "La tienda recibió tu pedido y lo está revisando. No tienes que enviarlo por WhatsApp.", color: "bg-amber-100 text-amber-900" },
  confirmado: { titulo: "Confirmado", mensaje: "La tienda confirmó tu pedido y está preparando los productos.", color: "bg-blue-100 text-blue-900" },
  enviado: { titulo: "Enviado", mensaje: "Tu pedido salió para la entrega.", color: "bg-purple-100 text-purple-900" },
  entregado: { titulo: "Entregado", mensaje: "La tienda marcó el pedido como entregado.", color: "bg-green-100 text-green-900" },
  cancelado: { titulo: "Cancelado", mensaje: "El pedido se canceló y no se enviará. Si tienes dudas, contacta a la tienda.", color: "bg-red-100 text-red-900" },
};

export function rutaSeguimiento(id: string) {
  return "/mis-pedidos?" + new URLSearchParams({ pedido: id }).toString();
}

export function destacarPedido<T extends { id: string }>(pedidos: readonly T[], id: string | null): T[] {
  const i = id ? pedidos.findIndex((p) => p.id === id) : -1;
  if (i < 1) return [...pedidos];
  return [pedidos[i], ...pedidos.slice(0, i), ...pedidos.slice(i + 1)];
}

export function progresoPedido(estado: EstadoPedido) {
  if (estado === "cancelado") return [];
  const actual = ETAPAS.indexOf(estado);
  return ETAPAS.map((etapa, i) => ({ etapa, actual: i === actual, completada: i < actual }));
}
