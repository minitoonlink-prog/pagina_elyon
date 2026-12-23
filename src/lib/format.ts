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

// Convención compartida con el gestor: 1 VES = tasa COP.
export function validarTasaCOPPorVES(valor: unknown): number | null {
  if (typeof valor !== "number" && typeof valor !== "string") return null;
  if (typeof valor === "string" && !/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(valor.trim())) return null;
  const tasa = Number(valor);
  return Number.isFinite(tasa) && tasa > 0 ? tasa : null;
}

// Solo para la cotización vigente de una compra, no para recalcular historial.
export function convertirCOPaVES(valorCOP: number, tasaCOPPorVES: unknown): number | null {
  const tasa = validarTasaCOPPorVES(tasaCOPPorVES);
  if (tasa === null || !Number.isFinite(valorCOP) || valorCOP < 0) return null;
  const valorVES = valorCOP / tasa;
  return Number.isFinite(valorVES) ? valorVES : null;
}

export function formatVES(valorCOP: number, tasaCOPPorVES: unknown): string {
  const valorVES = convertirCOPaVES(valorCOP, tasaCOPPorVES);
  if (valorVES === null) return "No disponible";
  return new Intl.NumberFormat("es-VE", {
    style: "currency",
    currency: "VES",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(valorVES);
}
