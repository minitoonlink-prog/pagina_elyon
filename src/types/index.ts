export type TipoVenta = "UNIDAD" | "PESO";
export type Rol = "cliente" | "admin";
export type TipoCliente = "minorista" | "mayorista";
export type Moneda = "COP" | "VES";
export type EstadoPedido =
  | "pendiente"
  | "confirmado"
  | "enviado"
  | "entregado"
  | "cancelado";

export interface Categoria {
  id: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
}

export interface Producto {
  id: string;
  nombre: string;
  descripcion: string | null;
  precio_minorista: number | null;
  precio_mayorista: number | null;
  precio_por_kilo_minorista: number | null;
  precio_por_kilo_mayorista: number | null;
  tipo_venta: TipoVenta;
  stock: number;
  id_categoria: string | null;
  imagen_url: string | null;
  activo: boolean;
}

export interface Perfil {
  id: string;
  nombre: string | null;
  email: string | null;
  telefono: string | null;
  direccion: string | null;
  rol: Rol;
  tipo_cliente: TipoCliente;
  activo: boolean;
}

export interface Pedido {
  id: string;
  id_cliente: string;
  fecha: string;
  subtotal: number;
  impuestos: number;
  costo_envio: number;
  total: number;
  moneda_pago: Moneda;
  tasa_cambio: number;
  estado: EstadoPedido;
  direccion_entrega: string;
  observaciones: string | null;
  metodo_pago: string;
}

export interface DetallePedido {
  id: string;
  id_pedido: string;
  id_producto: string | null;
  nombre_producto: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
}

export interface ItemCarrito {
  producto: Producto;
  cantidad: number; // unidades, o kilogramos si es por peso
  precioUnitarioAplicado: number; // ya según tipo de cliente
  subtotal: number;
}
