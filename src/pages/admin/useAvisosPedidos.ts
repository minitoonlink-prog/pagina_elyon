import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { contarPedidosNuevos } from "../../lib/avisosPedidos";
import { supabase } from "../../lib/supabaseClient";

const INTERVALO_MS = 15_000;
const TOAST_ID = "pedidos-web-nuevos";

export type ContextoPedidosAdmin = { revisionPedidos: number };

export function useAvisosPedidos() {
  const navigate = useNavigate();
  const navegar = useRef(navigate);
  useEffect(() => { navegar.current = navigate; }, [navigate]);
  const [pendientes, setPendientes] = useState<number | null>(null);
  const [revisionPedidos, setRevisionPedidos] = useState(0);

  useEffect(() => {
    let vigente = true;
    let marca: ReturnType<typeof contarPedidosNuevos>["marca"] | null = null;
    let consulta: AbortController | null = null;

    async function revisar() {
      if (!vigente || document.hidden || consulta) return;
      const actual = new AbortController();
      consulta = actual;
      try {
        const [recientes, conteo] = await Promise.all([
          supabase.from("pedidos").select("id,fecha")
            .order("fecha", { ascending: false }).order("id", { ascending: false })
            .limit(30).abortSignal(actual.signal),
          supabase.from("pedidos").select("id", { count: "exact", head: true })
            .eq("estado", "pendiente").abortSignal(actual.signal),
        ]);
        if (!vigente) return;
        if (!conteo.error && conteo.count !== null) setPendientes(conteo.count);
        if (recientes.error || !recientes.data) return;

        const observacion = contarPedidosNuevos(marca, recientes.data);
        marca = observacion.marca;
        if (observacion.nuevos > 0) {
          setRevisionPedidos((n) => n + 1);
          toast.info(observacion.nuevos === 1 ? "Llegó un pedido nuevo" : "Llegaron pedidos nuevos", {
            id: TOAST_ID,
            action: { label: "Ver pedidos", onClick: () => navegar.current("/admin/pedidos") },
          });
        }
      } catch {
        // A transient connection failure must not reset the baseline or show a false zero.
      } finally {
        consulta = null;
      }
    }

    void revisar();
    const reloj = window.setInterval(() => void revisar(), INTERVALO_MS);
    const alVolver = () => void revisar();
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);
    return () => {
      vigente = false;
      consulta?.abort();
      window.clearInterval(reloj);
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("focus", alVolver);
      toast.dismiss(TOAST_ID);
    };
  }, []);

  return { pendientes, revisionPedidos };
}
