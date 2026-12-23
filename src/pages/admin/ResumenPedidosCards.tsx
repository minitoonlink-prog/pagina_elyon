import { Card } from "../../components/ui/Card";
import { formatCOP } from "../../lib/format";
import type { ResumenPedidos } from "../../lib/resumenPedidos";

export default function ResumenPedidosCards({ resumen, productosActivos }: { resumen: ResumenPedidos; productosActivos?: number }) {
  const cards: { label: string; valor: number | string; nota?: string }[] = [
    { label: "Pedidos totales", valor: resumen.totalPedidos },
    { label: "Pedidos pendientes", valor: resumen.pendientes },
    { label: "Pedidos entregados", valor: resumen.entregados },
    { label: "Pedidos cancelados", valor: resumen.cancelados },
    { label: "Importe de pedidos no cancelados", valor: formatCOP(resumen.importeNoCancelados), nota: resumen.noCancelados + " pedidos · no equivale a dinero cobrado" },
    { label: "Cobros verificados", valor: "No disponible", nota: "La web aún no registra la verificación del pago." },
    ...(productosActivos !== undefined ? [{ label: "Productos activos", valor: productosActivos }] : []),
  ];
  return (
    <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-3">
      {cards.map((c) => (
        <Card key={c.label} className="min-w-0 p-3 sm:p-4 [overflow-wrap:anywhere]">
          <p className="text-xs text-gray-600 sm:text-sm">{c.label}</p>
          <p className="text-lg font-bold text-vino sm:text-2xl">{c.valor}</p>
          {c.nota && <p className="text-xs text-gray-500 mt-1">{c.nota}</p>}
        </Card>
      ))}
    </div>
  );
}
