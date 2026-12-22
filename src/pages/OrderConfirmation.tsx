import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, MessageCircle } from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import { useAuthStore } from "../store/authStore";
import { formatCOP } from "../lib/format";
import { ORDER_WHATSAPP_PHONE } from "../lib/contact";
import { ESTADO_PEDIDO, rutaSeguimiento } from "../lib/orderTracking";
import type { Pedido } from "../types";

type Resumen = Pick<Pedido, "id" | "total" | "estado">;
type Resultado = { id: string; userId: string; pedido: Resumen | null; error: boolean };

export default function OrderConfirmation() {
  const { id } = useParams<{ id: string }>();
  const userId = useAuthStore((s) => s.userId);
  const iniciando = useAuthStore((s) => s.cargando);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  useEffect(() => {
    if (!id || !userId) return;
    const controller = new AbortController();
    async function cargar(pedidoId: string, clienteId: string) {
      try {
        const { data, error } = await supabase
          .from("pedidos")
          .select("id, total, estado")
          .eq("id", pedidoId)
          .eq("id_cliente", clienteId)
          .abortSignal(controller.signal)
          .maybeSingle();
        if (!controller.signal.aborted) {
          setResultado({ id: pedidoId, userId: clienteId, pedido: error ? null : data as Resumen | null, error: Boolean(error) });
        }
      } catch {
        if (!controller.signal.aborted) setResultado({ id: pedidoId, userId: clienteId, pedido: null, error: true });
      }
    }
    void cargar(id, userId);
    return () => controller.abort();
  }, [id, userId]);

  const vigente = resultado?.id === id && resultado?.userId === userId ? resultado : null;
  if (iniciando || (id && userId && !vigente)) {
    return <p aria-live="polite" className="py-10 text-center text-gray-600">Cargando pedido…</p>;
  }
  const pedido = vigente?.pedido;
  if (!pedido) {
    return (
      <div className="mx-auto max-w-md py-10 text-center">
        <h1 className="text-2xl font-bold text-vino">Consulta de pedido</h1>
        <p className="mt-3 text-gray-600">{!userId
          ? "Inicia sesión para consultar tus pedidos."
          : vigente?.error ? "No pudimos cargar el pedido." : "No encontramos ese pedido en tu cuenta."}</p>
        <Link className="mt-4 inline-block font-semibold text-vino underline" to={userId ? "/mis-pedidos" : "/login"}>
          {userId ? "Ir a Mis pedidos" : "Iniciar sesión"}
        </Link>
      </div>
    );
  }

  const mensaje = `Hola, necesito ayuda con mi pedido #${pedido.id.slice(0, 8).toUpperCase()} de Charcutería ELIÓN.`;
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-8 text-center sm:py-10">
      <CheckCircle2 size={56} className="text-green-600" aria-hidden="true" />
      <h1 className="text-2xl font-bold text-vino">¡Pedido recibido!</h1>
      <p className="text-gray-700">
        Tu pedido ya está registrado en la tienda. Puedes consultar el avance aquí, sin enviar ningún mensaje.
      </p>
      <div className="w-full rounded-xl border bg-white p-4 text-sm leading-6 text-gray-700">
        <p>Pedido <span className="font-mono font-semibold">#{pedido.id.slice(0, 8).toUpperCase()}</span></p>
        <p>Estado: <span className="font-semibold">{ESTADO_PEDIDO[pedido.estado]?.titulo ?? "En revisión"}</span></p>
        <p>Total: <span className="font-semibold text-vino">{formatCOP(pedido.total)}</span></p>
      </div>
      <Link to={rutaSeguimiento(pedido.id)} className="w-full rounded-xl bg-vino px-5 py-3 text-center font-semibold text-white hover:brightness-110">
        Seguir mi pedido
      </Link>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm">
        <Link className="py-2 font-medium text-vino underline" to="/">Seguir comprando</Link>
        <a href={`https://wa.me/${ORDER_WHATSAPP_PHONE}?text=${encodeURIComponent(mensaje)}`}
           target="_blank" rel="noopener noreferrer"
           className="inline-flex items-center gap-1.5 py-2 font-medium text-gray-700 underline">
          <MessageCircle size={16} aria-hidden="true" /> Ayuda por WhatsApp
        </a>
      </div>
    </div>
  );
}
