import { useState } from "react";
import { Input } from "../../components/ui/Input";
import { Button } from "../../components/ui/Button";
import { cargarResumenPedidos } from "../../lib/cargarResumenPedidos";
import type { ResumenPedidos } from "../../lib/resumenPedidos";
import ResumenPedidosCards from "./ResumenPedidosCards";

export default function AdminReports() {
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [resultado, setResultado] = useState<{ resumen: ResumenPedidos; desde: string; hasta: string } | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState("");

  async function buscar() {
    setResultado(null);
    setError("");
    if (desde && hasta && desde > hasta) {
      setError("La fecha Desde no puede ser posterior a Hasta.");
      return;
    }
    setBuscando(true);
    try {
      const resumen = await cargarResumenPedidos(desde, hasta);
      setResultado({ resumen, desde, hasta });
    } catch {
      setError("No se pudo generar el reporte. Inténtalo de nuevo.");
    } finally {
      setBuscando(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h1 className="text-2xl font-bold text-vino">Reporte de pedidos y cobros</h1>
      <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-end">
        <label className="min-w-0 text-sm">
          <span className="block mb-1">Desde</span>
          <Input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} disabled={buscando} />
        </label>
        <label className="min-w-0 text-sm">
          <span className="block mb-1">Hasta</span>
          <Input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} disabled={buscando} />
        </label>
        <Button onClick={buscar} disabled={buscando}>
          {buscando ? "Buscando..." : "Generar reporte"}
        </Button>
      </div>
      {error && <p role="alert" className="text-red-600">{error}</p>}
      {resultado && (
        <>
          <p className="text-sm text-gray-600">{resultado.desde || "Desde el inicio"} · {resultado.hasta || "Sin fecha final"}</p>
          <ResumenPedidosCards resumen={resultado.resumen} />
        </>
      )}
    </div>
  );
}
