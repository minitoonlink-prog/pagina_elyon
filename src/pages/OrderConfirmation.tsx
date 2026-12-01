import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import { Button } from "../components/ui/Button";
import { formatCOP } from "../lib/format";
import type { Pedido } from "../types";

export default function OrderConfirmation() {
  const { id } = useParams<{ id: string }>();
  const [pedido, setPedido] = useState<Pedido | null>(null);

  useEffect(() => {
    async function cargar() {
      const { data } = await supabase.from("pedidos").select("*").eq("id", id).single();
      setPedido(data as Pedido);
    }
    if (id) cargar();
  }, [id]);

  return (
    <div className="max-w-md mx-auto text-center flex flex-col items-center gap-4 py-10">
      <CheckCircle2 size={64} className="text-green-600" />
      <h1 className="text-2xl font-bold">¡Pedido confirmado!</h1>
      <p className="text-gray-600">
        Hemos recibido tu pedido y lo estamos revisando. Te notificaremos los cambios de estado.
      </p>
      {pedido && (
        <div className="text-sm text-gray-500 bg-white rounded-lg border p-4 w-full">
          <p>Número de pedido: <span className="font-mono">{pedido.id.slice(0, 8)}</span></p>
          <p>Total: <span className="font-semibold text-vino">{formatCOP(pedido.total)}</span></p>
          <p>Estado: <span className="capitalize">{pedido.estado}</span></p>
        </div>
      )}
      <div className="flex gap-3">
        <Link to="/mis-pedidos">
          <Button variant="outline">Ver mis pedidos</Button>
        </Link>
        <Link to="/">
          <Button>Seguir comprando</Button>
        </Link>
      </div>
    </div>
  );
}
