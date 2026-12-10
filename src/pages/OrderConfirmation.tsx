import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../lib/supabaseClient";
import { Button } from "../components/ui/Button";
import { formatCOP, formatVES } from "../lib/format";
import { ORDER_WHATSAPP_PHONE } from "../lib/contact";
import type { DetallePedido, Pedido } from "../types";

export default function OrderConfirmation() {
  const { id } = useParams<{ id: string }>();
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [detalles, setDetalles] = useState<DetallePedido[]>([]);

  useEffect(() => {
    let cancelado = false;

    async function cargar() {
      const { data: pedidoData, error: errorPedido } = await supabase
        .from("pedidos")
        .select("*")
        .eq("id", id)
        .single();
      if (errorPedido) {
        console.error(errorPedido);
        toast.error("No se pudo cargar el pedido.");
        return;
      }
      if (cancelado) return;
      setPedido(pedidoData as Pedido);

      const { data: detallesData, error: errorDetalles } = await supabase
        .from("detalle_pedido")
        .select("*")
        .eq("id_pedido", id);
      if (errorDetalles) {
        console.error(errorDetalles);
        toast.error("No se pudieron cargar los detalles del pedido.");
        return;
      }

      if (cancelado) return;
      setDetalles((detallesData as DetallePedido[]) ?? []);
    }
    if (id) void cargar();

    return () => {
      cancelado = true;
    };
  }, [id]);

  const mensajeWhatsApp =
    pedido && detalles.length > 0
      ? [
          `Hola, acabo de realizar un pedido en Charcutería ELIÓN.`,
          `Pedido: #${pedido.id.slice(0, 8)}`,
          "",
          "Productos:",
          ...detalles.map(
            (detalle) =>
              `- ${detalle.nombre_producto}: ${detalle.cantidad} x ${formatCOP(detalle.precio_unitario)} = ${formatCOP(detalle.subtotal)}`
          ),
          "",
          `Total del pedido: ${formatCOP(pedido.total)}`,
          `Total a pagar: ${pedido.moneda_pago === "VES" ? formatVES(pedido.total, pedido.tasa_cambio) : formatCOP(pedido.total)}`,
          `Moneda de pago: ${pedido.moneda_pago}`,
          `Dirección de entrega: ${pedido.direccion_entrega}`,
          pedido.observaciones ? `Observaciones: ${pedido.observaciones}` : "",
        ]
          .filter(Boolean)
          .join("\n")
      : null;
  const whatsappUrl = mensajeWhatsApp
    ? `https://wa.me/${ORDER_WHATSAPP_PHONE}?text=${encodeURIComponent(mensajeWhatsApp)}`
    : null;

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
      {whatsappUrl && (
        <div className="w-full">
          <p className="mb-3 text-sm text-gray-600">
            Se abrirá WhatsApp con el resumen del pedido. Pulsa enviar para notificar a la tienda.
          </p>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#18a957] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#138b47]"
          >
            <MessageCircle size={18} />
            Enviar pedido por WhatsApp
          </a>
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
