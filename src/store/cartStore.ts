import { create } from "zustand";
import type { ItemCarrito, Producto, TipoCliente } from "../types";

interface CartState {
  items: ItemCarrito[];
  agregarPorUnidad: (
    producto: Producto,
    cantidadUnidades: number,
    tipoCliente: TipoCliente
  ) => void;
  agregarPorPeso: (
    producto: Producto,
    kilogramos: number,
    tipoCliente: TipoCliente
  ) => void;
  actualizarCantidad: (productoId: string, nuevaCantidad: number) => void;
  eliminarItem: (productoId: string) => void;
  vaciarCarrito: () => void;
  total: () => number;
  cantidadTotalItems: () => number;
}

function precioUnitarioSegunTipo(producto: Producto, tipoCliente: TipoCliente): number {
  if (producto.tipo_venta === "UNIDAD") {
    return tipoCliente === "mayorista"
      ? producto.precio_mayorista ?? 0
      : producto.precio_minorista ?? 0;
  }
  // PESO: precio por kilogramo
  return tipoCliente === "mayorista"
    ? producto.precio_por_kilo_mayorista ?? 0
    : producto.precio_por_kilo_minorista ?? 0;
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],

  agregarPorUnidad: (producto, cantidadUnidades, tipoCliente) => {
    const precioUnitario = precioUnitarioSegunTipo(producto, tipoCliente);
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
  },

  // El cliente ingresa gramos; se convierte a kilogramos para el cálculo
  agregarPorPeso: (producto, kilogramos, tipoCliente) => {
    const precioPorKilo = precioUnitarioSegunTipo(producto, tipoCliente);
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
}));
