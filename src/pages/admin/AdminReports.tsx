import { useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { Input } from "../../components/ui/Input";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { formatCOP } from "../../lib/format";
import type { Pedido } from "../../types";

export default function AdminReports() {
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [buscando, setBuscando] = useState(false);

  async function buscar() {
    setBuscando(true);
    let query = supabase.from("pedidos").select("*").neq("estado", "cancelado");
    if (desde) query = query.gte("fecha", desde);
    if (hasta) query = query.lte("fecha", `${hasta}T23:59:59`);
    const { data } = await query;
    setPedidos((data as Pedido[]) ?? []);
    setBuscando(false);
  }

  const totalVentas = pedidos.reduce((acc, p) => acc + Number(p.total), 0);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold text-vino">Reporte de ventas</h1>
      <div className="flex flex-wrap gap-3 items-end">
        <div>
          <label className="text-sm block mb-1">Desde</label>
          <Input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </div>
        <div>
          <label className="text-sm block mb-1">Hasta</label>
          <Input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </div>
        <Button onClick={buscar} disabled={buscando}>
          {buscando ? "Buscando..." : "Generar reporte"}
        </Button>
      </div>

      {pedidos.length > 0 && (
        <Card className="p-4">
          <p className="text-sm text-gray-500">
            {pedidos.length} pedidos (no cancelados) en el rango seleccionado
          </p>
          <p className="text-2xl font-bold text-vino">{formatCOP(totalVentas)}</p>
        </Card>
      )}
    </div>
  );
}
