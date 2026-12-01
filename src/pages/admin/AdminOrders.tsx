import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "../../lib/supabaseClient";
import { Card } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { formatCOP } from "../../lib/format";
import type { DetallePedido, EstadoPedido, Pedido } from "../../types";

const ESTADOS: EstadoPedido[] = ["pendiente", "confirmado", "enviado", "entregado", "cancelado"];

export default function AdminOrders() {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [filtro, setFiltro] = useState<EstadoPedido | "todos">("todos");
  const [detalleAbierto, setDetalleAbierto] = useState<string | null>(null);
  const [detalles, setDetalles] = useState<DetallePedido[]>([]);

  async function cargar() {
    let query = supabase.from("pedidos").select("*").order("fecha", { ascending: false });
    if (filtro !== "todos") query = query.eq("estado", filtro);
    const { data } = await query;
    setPedidos((data as Pedido[]) ?? []);
  }

  useEffect(() => {
    cargar();
  }, [filtro]);

  async function verDetalle(id: string) {
    if (detalleAbierto === id) {
      setDetalleAbierto(null);
      return;
    }
    const { data } = await supabase.from("detalle_pedido").select("*").eq("id_pedido", id);
    setDetalles((data as DetallePedido[]) ?? []);
    setDetalleAbierto(id);
  }

  async function cambiarEstado(id: string, nuevoEstado: EstadoPedido) {
    const { error } = await supabase.from("pedidos").update({ estado: nuevoEstado }).eq("id", id);
    if (error) {
      toast.error(`No se pudo cambiar el estado: ${error.message}`);
      return;
    }
    toast.success(`Pedido actualizado a "${nuevoEstado}"`);
    cargar();
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold text-vino">Pedidos</h1>

      <div className="flex gap-2 overflow-x-auto">
        {(["todos", ...ESTADOS] as const).map((e) => (
          <button
            key={e}
            onClick={() => setFiltro(e)}
            className={`text-sm px-3 py-1.5 rounded-full border whitespace-nowrap capitalize ${
              filtro === e ? "bg-vino text-white border-vino" : "border-gray-300"
            }`}
          >
            {e}
          </button>
        ))}
      </div>

      {pedidos.map((p) => (
        <Card key={p.id} className="p-4">
          <div className="flex justify-between items-center flex-wrap gap-2">
            <div>
              <p className="font-medium">Pedido #{p.id.slice(0, 8)} — {formatCOP(p.total)}</p>
              <p className="text-xs text-gray-500">
                {new Date(p.fecha).toLocaleString("es-CO")} · {p.metodo_pago}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={p.estado}
                onChange={(e) => cambiarEstado(p.id, e.target.value as EstadoPedido)}
                className="text-sm border border-gray-300 rounded-lg px-2 py-1 capitalize"
              >
                {ESTADOS.map((e) => (
                  <option key={e} value={e}>{e}</option>
                ))}
              </select>
              <Button size="sm" variant="outline" onClick={() => verDetalle(p.id)}>
                {detalleAbierto === p.id ? "Ocultar" : "Ver detalle"}
              </Button>
            </div>
          </div>

          {detalleAbierto === p.id && (
            <div className="mt-3 border-t pt-3 text-sm flex flex-col gap-1">
              <p className="text-gray-500">Dirección: {p.direccion_entrega}</p>
              {p.observaciones && <p className="text-gray-500">Obs: {p.observaciones}</p>}
              {detalles.map((d) => (
                <div key={d.id} className="flex justify-between">
                  <span>{d.nombre_producto} × {d.cantidad}</span>
                  <span>{formatCOP(d.subtotal)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
