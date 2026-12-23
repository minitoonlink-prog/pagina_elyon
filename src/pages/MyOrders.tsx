import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { useAuthStore } from "../store/authStore";
import { Card } from "../components/ui/Card";
import { Recompra } from "../components/Recompra";
import { formatCOP } from "../lib/format";
import { destacarPedido, ESTADO_PEDIDO, progresoPedido } from "../lib/orderTracking";
import type { DetallePedido, Pedido } from "../types";

type PedidoVisible = Pick<Pedido, "id" | "fecha" | "total" | "estado">;
type DetalleVisible = Pick<DetallePedido, "id_pedido" | "nombre_producto">;
type Datos = {
  userId: string;
  pedidos: PedidoVisible[];
  productos: Record<string, string[]>;
};

const refrescoMs = 30_000;

export default function MyOrders() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [estadoCarga, setEstadoCarga] = useState<{ userId: string; cargando: boolean; mensaje: string | null } | null>(null);
  const refrescar = useRef<() => void>(() => {});
  const userId = useAuthStore((s) => s.userId);
  const iniciando = useAuthStore((s) => s.cargando);
  const [params] = useSearchParams();
  const pedidoDestacado = params.get("pedido");

  useEffect(() => {
    if (!userId) {
      setDatos(null);
      setEstadoCarga(null);
      return;
    }
    const clienteId = userId;
    const controller = new AbortController();
    let ocupada = false;
    let detalleFirma: string | null = null;
    let nombres: Record<string, string[]> = {};
    async function cargar() {
      if (ocupada) return;
      ocupada = true;
      setEstadoCarga({ userId: clienteId, cargando: true, mensaje: null });
      try {
        const { data, error } = await supabase
          .from("pedidos")
          .select("id, fecha, total, estado")
          .eq("id_cliente", clienteId)
          .order("fecha", { ascending: false })
          .abortSignal(controller.signal);
        if (controller.signal.aborted) return;
        if (error || !data) throw error ?? new Error("Sin respuesta");

        const pedidos = data as PedidoVisible[];
        const firma = pedidos.map((p) => p.id).join(",");
        let mensaje: string | null = null;
        if (firma !== detalleFirma) {
          if (pedidos.length === 0) {
            nombres = {};
            detalleFirma = firma;
          } else {
            const { data: detalles, error: errorDetalles } = await supabase
              .from("detalle_pedido")
              .select("id_pedido, nombre_producto")
              .in("id_pedido", pedidos.map((p) => p.id))
              .abortSignal(controller.signal);
            if (controller.signal.aborted) return;
            if (errorDetalles || !detalles) {
              mensaje = "No pudimos cargar los productos de algunos pedidos.";
            } else {
              const agrupados: Record<string, string[]> = {};
              for (const linea of detalles as DetalleVisible[]) {
                (agrupados[linea.id_pedido] ??= []).push(linea.nombre_producto);
              }
              nombres = agrupados;
              detalleFirma = firma;
            }
          }
        }

        setDatos({ userId: clienteId, pedidos, productos: nombres });
        setEstadoCarga({ userId: clienteId, cargando: false, mensaje });
      } catch {
        if (!controller.signal.aborted) {
          setEstadoCarga({ userId: clienteId, cargando: false, mensaje: "No pudimos actualizar tus pedidos. Intenta de nuevo." });
        }
      } finally {
        ocupada = false;
      }
    }
    function cargarSiVisible() {
      if (document.visibilityState === "visible") void cargar();
    }

    refrescar.current = () => void cargar();
    void cargar();
    const timer = window.setInterval(cargarSiVisible, refrescoMs);
    document.addEventListener("visibilitychange", cargarSiVisible);
    window.addEventListener("focus", cargarSiVisible);
    return () => {
      controller.abort();
      refrescar.current = () => {};
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", cargarSiVisible);
      window.removeEventListener("focus", cargarSiVisible);
    };
  }, [userId]);

  const datosVigentes = datos?.userId === userId ? datos : null;
  const carga = estadoCarga?.userId === userId ? estadoCarga : null;
  const pedidos = destacarPedido(datosVigentes?.pedidos ?? [], pedidoDestacado);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-vino">Mis pedidos</h1>
          <p className="mt-1 text-sm text-gray-600">
            Consulta el avance de tus pedidos. La página se actualiza mientras está abierta.
          </p>
        </div>
        {userId && (
          <button type="button" onClick={() => refrescar.current()} disabled={carga?.cargando}
            className="rounded-lg border border-[#d7c8bc] bg-white px-4 py-2 text-sm font-semibold text-vino disabled:opacity-60">
            {carga?.cargando ? "Actualizando…" : "Actualizar"}
          </button>
        )}
      </header>
      {iniciando || (userId && !datosVigentes && (!carga || carga.cargando)) ? (
        <p className="text-gray-600" aria-live="polite">Cargando tus pedidos…</p>
      ) : !userId ? (
        <p className="text-gray-600"><Link to="/login" className="font-semibold text-vino underline">Inicia sesión</Link> para ver tus pedidos.</p>
      ) : null}
      {carga?.mensaje && <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">{carga.mensaje}</p>}
      {datosVigentes && pedidoDestacado && !pedidos.some((p) => p.id === pedidoDestacado) && (
        <p className="text-sm text-gray-600" role="status">No encontramos ese pedido en tu cuenta.</p>
      )}
      {datosVigentes && pedidos.length === 0 && (
        <p className="text-gray-600">Todavía no has hecho ningún pedido.</p>
      )}
      {pedidos.map((p) => {
        const productos = datosVigentes?.productos[p.id];
        const estado = ESTADO_PEDIDO[p.estado];
        const progreso = estado ? progresoPedido(p.estado) : [];
        const destacado = pedidoDestacado === p.id;
        const folio = p.id.slice(0, 8).toUpperCase();
        return (
          <Card key={p.id} className={`p-4 sm:p-5 ${destacado ? "ring-2 ring-vino" : ""}`}>
            <article aria-label={`Pedido #${folio}`}>
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                <div>
                  <h2 className="font-semibold">Pedido <span className="font-mono text-vino">#{folio}</span></h2>
                  <time className="text-sm text-gray-600" dateTime={p.fecha}>{new Date(p.fecha).toLocaleDateString("es-CO")}</time>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-vino">{formatCOP(p.total)}</span>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${estado?.color ?? "bg-gray-100 text-gray-800"}`}>
                    {estado?.titulo ?? "En revisión"}
                  </span>
                </div>
              </div>
              {!!productos?.length && <p className="mt-3 text-sm text-gray-700">Productos: {productos.join(", ")}</p>}
              <p className="mt-3 text-sm text-gray-700">{estado?.mensaje ?? "Consulta nuevamente más tarde."}</p>
              {!!progreso.length && (
                <ol aria-label="Avance del pedido" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {progreso.map(({ etapa, actual, completada }, i) => (
                    <li key={etapa} aria-current={actual ? "step" : undefined}
                        className={`flex min-w-0 items-center gap-2 rounded-lg px-2 py-2 text-sm ${actual
                          ? "bg-[#f4e6da] font-semibold text-vino"
                          : completada ? "bg-green-50 text-green-800" : "bg-gray-100 text-gray-700"}`}>
                      <span aria-hidden="true" className="shrink-0">{completada ? "✓" : i + 1}</span>
                      <span>{ESTADO_PEDIDO[etapa].titulo}{completada && <span className="sr-only">, completado</span>}</span>
                    </li>
                  ))}
                </ol>
              )}
              {userId && <Recompra key={userId + p.id} pedidoId={p.id} userId={userId} />}
            </article>
          </Card>
        );
      })}
    </div>
  );
}
