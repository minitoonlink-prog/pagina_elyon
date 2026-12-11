import { Link } from "react-router-dom";
import { Trash2 } from "lucide-react";
import { useCartStore } from "../store/cartStore";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { formatCOP } from "../lib/format";

export default function Cart() {
  const { items, actualizarCantidad, eliminarItem, total } = useCartStore();

  if (items.length === 0) {
    return (
      <div className="text-center py-16">
        <p className="text-gray-500 mb-4">Tu carrito está vacío.</p>
        <Link to="/" className="text-vino font-medium underline">
          Ir al catálogo
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-vino">Carrito de compras</h1>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b">
              <th className="py-2">Producto</th>
              <th className="py-2">Cantidad</th>
              <th className="py-2">Precio unit.</th>
              <th className="py-2">Subtotal</th>
              <th className="py-2"></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const esPeso = item.producto.tipo_venta === "PESO";
              return (
                <tr key={item.producto.id} className="border-b">
                  <td className="py-3 font-medium">{item.producto.nombre}</td>
                  <td className="py-3">
                    <div className="flex items-center gap-1">
                      <Input
                        type="number"
                        min={esPeso ? "0.01" : "1"}
                        step={esPeso ? "0.01" : "1"}
                        value={
                          esPeso
                            ? Number((item.cantidad * 1000).toFixed(2))
                            : item.cantidad
                        }
                        onChange={(e) => {
                          const cantidad = parseFloat(e.target.value) || 0;
                          actualizarCantidad(
                            item.producto.id,
                            esPeso ? cantidad / 1000 : cantidad
                          );
                        }}
                        className="w-24"
                      />
                      <span className="text-gray-500">{esPeso ? "g" : "u."}</span>
                    </div>
                  </td>
                  <td className="py-3">
                    {formatCOP(item.precioUnitarioAplicado)}
                    {esPeso && <span className="text-xs text-gray-500">/kg</span>}
                  </td>
                  <td className="py-3 font-semibold">{formatCOP(item.subtotal)}</td>
                  <td className="py-3">
                    <button onClick={() => eliminarItem(item.producto.id)}>
                      <Trash2 size={18} className="text-red-500" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end">
        <div className="w-full max-w-sm flex flex-col gap-2">
          <div className="flex justify-between text-lg font-bold">
            <span>Total</span>
            <span className="text-vino">{formatCOP(total())}</span>
          </div>
          <Link to="/checkout">
            <Button className="w-full" size="lg">Continuar al pago</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
