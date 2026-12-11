import type { TipoVenta } from "../types";

export function formatCOP(valor: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(valor);
}

export function formatCantidadPedido(cantidad: number, tipoVenta: TipoVenta | undefined): string {
  if (tipoVenta === "PESO") {
    return `${Number((cantidad * 1000).toFixed(2)).toLocaleString("es-CO")} g`;
  }
  if (tipoVenta === "UNIDAD") return `${cantidad} u.`;
  return `${cantidad} (unidad no disponible)`;
}

export function formatVES(valorCOP: number, tasaCambio: number): string {
  const valorVES = valorCOP * tasaCambio;
  return new Intl.NumberFormat("es-VE", {
    style: "currency",
    currency: "VES",
    maximumFractionDigits: 2,
  }).format(valorVES);
}
