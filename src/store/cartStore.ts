import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ItemCarrito, Producto, TipoCliente } from "../types";

interface CartState {
  items: ItemCarrito[];
  agregarPorUnidad: (
    producto: Producto,
    cantidadUnidades: number,
    tipoCliente: TipoCliente
  ) => boolean;
  agregarPorPeso: (
    producto: Producto,
    kilogramos: number,
    tipoCliente: TipoCliente
  ) => boolean;
  actualizarCantidad: (productoId: string, nuevaCantidad: number) => void;
  eliminarItem: (productoId: string) => void;
  vaciarCarrito: () => void;
  total: () => number;
  cantidadTotalItems: () => number;
}

function precioUnitarioSegunTipo(
  producto: Producto,
  tipoCliente: TipoCliente
): number | null {
  if (producto.tipo_venta === "UNIDAD") {
    return tipoCliente === "mayorista"
      ? producto.precio_mayorista
      : producto.precio_minorista;
  }
  return tipoCliente === "mayorista"
    ? producto.precio_por_kilo_mayorista
    : producto.precio_por_kilo_minorista;
}

export const useCartStore = create<CartState>()(persist((set, get) => ({
  items: [],

  agregarPorUnidad: (producto, cantidadUnidades, tipoCliente) => {
    const precioUnitario = precioUnitarioSegunTipo(producto, tipoCliente);
    if (precioUnitario === null) return false;

    set((state) => {
      const existente = state.items.find((i) => i.producto.id === producto.id);
      if (existente) {
        const nuevaCantidad = existente.cantidad + cantidadUnidades;
        return {
          items: state.items.map((i) =>
            i.producto.id === producto.id
              ? {
                  ...i,
                  cantidad: nuevaCantidad,
                  subtotal: nuevaCantidad * precioUnitario,
                }
              : i
          ),
        };
      }
      return {
        items: [
          ...state.items,
          {
            producto,
            cantidad: cantidadUnidades,
            precioUnitarioAplicado: precioUnitario,
            subtotal: cantidadUnidades * precioUnitario,
          },
        ],
      };
    });
    return true;
  },

  agregarPorPeso: (producto, kilogramos, tipoCliente) => {
    const precioPorKilo = precioUnitarioSegunTipo(producto, tipoCliente);
    if (precioPorKilo === null) return false;

    set((state) => {
      const existente = state.items.find((i) => i.producto.id === producto.id);
      if (existente) {
        const nuevaCantidad = existente.cantidad + kilogramos;
        return {
          items: state.items.map((i) =>
            i.producto.id === producto.id
              ? {
                  ...i,
                  cantidad: nuevaCantidad,
                  subtotal: nuevaCantidad * precioPorKilo,
                }
              : i
          ),
        };
      }
      return {
        items: [
          ...state.items,
          {
            producto,
            cantidad: kilogramos,
            precioUnitarioAplicado: precioPorKilo,
            subtotal: kilogramos * precioPorKilo,
          },
        ],
      };
    });
    return true;
  },

  actualizarCantidad: (productoId, nuevaCantidad) => {
    set((state) => ({
      items: state.items.map((i) =>
        i.producto.id === productoId
          ? {
              ...i,
              cantidad: nuevaCantidad,
              subtotal: nuevaCantidad * i.precioUnitarioAplicado,
            }
          : i
      ),
    }));
  },

  eliminarItem: (productoId) => {
    set((state) => ({
      items: state.items.filter((i) => i.producto.id !== productoId),
    }));
  },

  vaciarCarrito: () => set({ items: [] }),

  total: () => get().items.reduce((acc, i) => acc + i.subtotal, 0),

  cantidadTotalItems: () => get().items.length,
}), { name: "elion-cart" }));
