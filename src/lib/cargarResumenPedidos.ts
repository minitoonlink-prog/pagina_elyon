import { supabase } from "./supabaseClient";
import { consultarResumenPedidos } from "./resumenPedidos";

export function cargarResumenPedidos(desde = "", hasta = "") {
  // Conserva la interpretación de las fechas de la consulta anterior, pero incluye
  // todo el último día usando un límite superior exclusivo.
  const finExclusivo = hasta ? new Date(Date.parse(hasta + "T00:00:00Z") + 86400000).toISOString().slice(0, 10) : "";
  return consultarResumenPedidos((inicio, fin) => {
    let query = supabase.from("pedidos").select("id,estado,total", { count: "exact" }).order("id");
    if (desde) query = query.gte("fecha", desde);
    if (finExclusivo) query = query.lt("fecha", finExclusivo);
    return query.range(inicio, fin);
  });
}
