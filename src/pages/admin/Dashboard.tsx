import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import type { ContextoPedidosAdmin } from "./useAvisosPedidos";
import { supabase } from "../../lib/supabaseClient";
import { cargarResumenPedidos } from "../../lib/cargarResumenPedidos";
import type { ResumenPedidos } from "../../lib/resumenPedidos";
import ResumenPedidosCards from "./ResumenPedidosCards";
import { Button } from "../../components/ui/Button";

export default function Dashboard() {
  const revision = useOutletContext<ContextoPedidosAdmin | null>()?.revisionPedidos ?? 0;
  const [metricas, setMetricas] = useState<{ resumen: ResumenPedidos; productosActivos: number } | null>(null);
  const [error, setError] = useState(false);
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    let vigente = true;
    setError(false);
    setMetricas(null);
    async function cargar() {
      try {
        const [resumen, productos] = await Promise.all([
          cargarResumenPedidos(),
          supabase.from("productos").select("id", { count: "exact", head: true }).eq("activo", true),
        ]);
        if (productos.error || productos.count === null) throw new Error("No se pudieron contar los productos");
        if (vigente) setMetricas({ resumen, productosActivos: productos.count });
      } catch {
        if (vigente) setError(true);
      }
    }
    void cargar();
    return () => { vigente = false; };
  }, [revision, intento]);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-vino">Dashboard</h1>
        <Button size="sm" variant="outline" onClick={() => setIntento((n) => n + 1)}>Actualizar</Button>
      </div>
      {error ? <p role="alert" className="text-red-600">No se pudieron cargar las cifras. Pulsa Actualizar para reintentar.</p> :
        metricas ? <ResumenPedidosCards {...metricas} /> : <p role="status" className="text-gray-500">Cargando resumen...</p>}
    </div>
  );
}
