import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { Card } from "../../components/ui/Card";
import { formatCOP } from "../../lib/format";

export default function Dashboard() {
  const [metricas, setMetricas] = useState({
    totalPedidos: 0,
    pedidosPendientes: 0,
    ventasTotales: 0,
    productosActivos: 0,
  });

  useEffect(() => {
    async function cargar() {
      const { data: pedidos } = await supabase.from("pedidos").select("estado, total");
      const { count: productosActivos } = await supabase
        .from("productos")
        .select("*", { count: "exact", head: true })
        .eq("activo", true);

      const totalPedidos = pedidos?.length ?? 0;
      const pedidosPendientes = pedidos?.filter((p) => p.estado === "pendiente").length ?? 0;
      const ventasTotales =
        pedidos
          ?.filter((p) => p.estado !== "cancelado")
          .reduce((acc, p) => acc + Number(p.total), 0) ?? 0;

      setMetricas({
        totalPedidos,
        pedidosPendientes,
        ventasTotales,
        productosActivos: productosActivos ?? 0,
      });
    }
    cargar();
  }, []);

  const cards = [
    { label: "Pedidos totales", valor: metricas.totalPedidos },
    { label: "Pedidos pendientes", valor: metricas.pedidosPendientes },
    { label: "Ventas totales", valor: formatCOP(metricas.ventasTotales) },
    { label: "Productos activos", valor: metricas.productosActivos },
  ];

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold text-vino">Dashboard</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {cards.map((c) => (
          <Card key={c.label} className="p-4">
            <p className="text-sm text-gray-500">{c.label}</p>
            <p className="text-2xl font-bold text-vino">{c.valor}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
