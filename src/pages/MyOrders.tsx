import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "../lib/supabaseClient";
import { useAuthStore } from "../store/authStore";
import { Card } from "../components/ui/Card";
import { formatCOP } from "../lib/format";
import type { DetallePedido, Pedido } from "../types";

const COLOR_ESTADO: Record<string, string> = {
  pendiente: "bg-yellow-100 text-yellow-800",
  confirmado: "bg-blue-100 text-blue-800",
  enviado: "bg-purple-100 text-purple-800",
  entregado: "bg-green-100 text-green-800",
  cancelado: "bg-red-100 text-red-800",
};

export default function MyOrders() {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [detallesPorPedido, setDetallesPorPedido] = useState<
    Record<string, Pick<DetallePedido, "id_pedido" | "nombre_producto">[]>
  >({});
  const userId = useAuthStore((s) => s.userId);

  useEffect(() => {
    let cancelado = false;

    async function cargar() {
      if (!userId) {
        setPedidos([]);
        setDetallesPorPedido({});
        return;
      }

      const { data, error } = await supabase
        .from("pedidos")
        .select("*")
        .eq("id_cliente", userId)
        .order("fecha", { ascending: false });
      if (error) {
        console.error(error);
        toast.error("No se pudieron cargar tus pedidos.");
        return;
      }

      const pedidosCargados = (data as Pedido[]) ?? [];
      if (cancelado) return;
      setPedidos(pedidosCargados);

      if (pedidosCargados.length === 0) {
        setDetallesPorPedido({});
        return;
      }

      const { data: detalles, error: errorDetalles } = await supabase
        .from("detalle_pedido")
        .select("id_pedido, nombre_producto")
        .in(
          "id_pedido",
          pedidosCargados.map((pedido) => pedido.id)
        );
      if (errorDetalles) {
        console.error(errorDetalles);
        toast.error("No se pudieron cargar los productos de tus pedidos.");
        return;
      }

      if (cancelado) return;
      const agrupados: Record<
        string,
        Pick<DetallePedido, "id_pedido" | "nombre_producto">[]
      > = {};
      for (const detalle of
        (detalles as Pick<DetallePedido, "id_pedido" | "nombre_producto">[]) ?? []) {
        (agrupados[detalle.id_pedido] ??= []).push(detalle);
      }
      setDetallesPorPedido(agrupados);
    }

    void cargar();
    return () => {
      cancelado = true;
    };
  }, [userId]);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold text-vino">Mis pedidos</h1>
      {pedidos.length === 0 ? (
        <p className="text-gray-500">Todavía no has hecho ningún pedido.</p>
      ) : (
        pedidos.map((p) => (
          <Card key={p.id} className="p-4 flex justify-between items-center">
            <div>
              <p className="font-medium">Pedido</p>
              {detallesPorPedido[p.id]?.length > 0 && (
                <p className="mt-1 text-sm text-gray-600">
                  Compraste:{" "}
                  {detallesPorPedido[p.id]
                    .map((detalle) => detalle.nombre_producto)
                    .join(", ")}
                </p>
              )}
              <p className="text-sm text-gray-500">
                {new Date(p.fecha).toLocaleDateString("es-CO")}
              </p>
            </div>
            <div className="text-right">
              <p className="font-bold text-vino">{formatCOP(p.total)}</p>
              <span
                className={`text-xs font-medium px-2 py-0.5 rounded-full capitalize ${COLOR_ESTADO[p.estado]}`}
              >
                {p.estado}
              </span>
            </div>
          </Card>
        ))
      )}
    </div>
  );
}
