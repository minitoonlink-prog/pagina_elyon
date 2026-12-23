import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { prepararRecompra, type LineaAnterior, type PlanRecompra } from "../lib/recompra";
import { formatCantidadPedido, formatCOP } from "../lib/format";
import { useCartStore } from "../store/cartStore";
import { useAuthStore } from "../store/authStore";
import type { Producto } from "../types";

export function Recompra({ pedidoId, userId }: { pedidoId: string; userId: string }) {
  const [plan, setPlan] = useState<PlanRecompra | null>(null);
  const [cargando, setCargando] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const navigate = useNavigate();

  useEffect(() => () => controller.current?.abort(), [pedidoId, userId]);

  async function consultar(confirmar: boolean) {
    if (controller.current || useAuthStore.getState().userId !== userId) return;
    const abort = new AbortController();
    controller.current = abort;
    setCargando(true);
    setMensaje(null);
    try {
      const { data: detalles, error: errorDetalle } = await supabase
        .from("detalle_pedido")
        .select("id_producto, nombre_producto, cantidad")
        .eq("id_pedido", pedidoId)
        .abortSignal(abort.signal);
      if (errorDetalle || !detalles) throw new Error("Detalles");
      const ids = [...new Set(detalles.map(x => x.id_producto).filter((id): id is string => typeof id === "string"))];
      const productos: Producto[] = [];
      if (ids.length) {
        const { data, error } = await supabase.from("productos").select("*").in("id", ids).eq("activo", true).abortSignal(abort.signal);
        if (error || !data) throw new Error("Catálogo");
        productos.push(...data as Producto[]);
      }
      const { data: perfil, error: errorPerfil } = await supabase.from("perfiles")
        .select("id, tipo_cliente, activo").eq("id", userId).abortSignal(abort.signal).single();
      const sesion = useAuthStore.getState();
      if (abort.signal.aborted || sesion.userId !== userId) return;
      if (errorPerfil || !perfil || perfil.id !== userId || !perfil.activo ||
          (perfil.tipo_cliente !== "minorista" && perfil.tipo_cliente !== "mayorista")) {
        setMensaje("No pudimos validar tu perfil. Actualiza la página e inténtalo de nuevo.");
        return;
      }
      const nuevo = prepararRecompra(detalles as LineaAnterior[], productos, useCartStore.getState().items, perfil.tipo_cliente);
      if (confirmar && plan && JSON.stringify(nuevo) === JSON.stringify(plan) && nuevo.lineas.length) {
        // This only updates the existing client-side cart; never creates an order or reserves stock.
        useCartStore.setState({ items: nuevo.items });
        navigate("/carrito");
        return;
      }
      setPlan(nuevo);
      if (confirmar) setMensaje("Cambió el carrito o la disponibilidad. Revisa de nuevo antes de agregar.");
    } catch {
      if (!abort.signal.aborted) setMensaje("No pudimos consultar las cantidades y precios actuales. Inténtalo de nuevo.");
    } finally {
      if (controller.current === abort) {
        controller.current = null;
        if (!abort.signal.aborted) setCargando(false);
      }
    }
  }

  return (
    <div className="mt-4 min-w-0 border-t border-gray-100 pt-3">
      {!plan ? (
        <button type="button" onClick={() => void consultar(false)} disabled={cargando}
          className="min-h-11 w-full rounded-lg border border-[#d7c8bc] bg-white px-3 py-2 text-sm font-semibold text-vino disabled:opacity-60 sm:w-auto">
          {cargando ? "Consultando…" : "Repetir pedido"}
        </button>
      ) : (
        <section aria-label="Revisión de recompra" className="min-w-0 rounded-xl bg-[#f8f5ee] p-3 text-sm">
          <h3 className="font-semibold text-vino">Revisa antes de agregar</h3>
          <p className="mt-1 text-gray-600">Usamos los precios y las unidades de venta actuales; confirma que los gramos o unidades sean los que necesitas. Puedes ajustar las cantidades en el carrito; aún no se enviará ningún pedido.</p>
          {!!plan.lineas.length && <ul className="mt-3 divide-y divide-[#e2d9ca]">
            {plan.lineas.map(({ item, agregada, anterior }) => <li key={item.producto.id} className="min-w-0 py-2">
              <p className="break-words font-semibold">{item.producto.nombre}</p>
              <p className="text-gray-700">Agregar {formatCantidadPedido(agregada, item.producto.tipo_venta)} · {formatCOP(item.precioUnitarioAplicado)} / {item.producto.tipo_venta === "PESO" ? "kg" : "unidad"}</p>
              {anterior > 0 ? <p className="text-gray-600">Ya en carrito: {formatCantidadPedido(anterior, item.producto.tipo_venta)}. Total con precio actualizado: {formatCantidadPedido(item.cantidad, item.producto.tipo_venta)} · {formatCOP(item.subtotal)}</p>
                : <p className="font-semibold text-vino">{formatCOP(item.subtotal)}</p>}
            </li>)}
          </ul>}
          {!plan.lineas.length && <p className="mt-3 font-medium">No hay productos que podamos agregar de este pedido.</p>}
          {!!plan.omitidas.length && <div className="mt-3 rounded-lg bg-amber-50 p-3 text-amber-900">
            <p className="font-semibold">No se agregarán:</p>
            <ul className="mt-1 list-disc space-y-1 pl-4">{plan.omitidas.map((x, i) => <li className="break-words" key={i}><strong>{x.nombre}:</strong> {x.motivo}</li>)}</ul>
          </div>}
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            {!!plan.lineas.length && <button type="button" disabled={cargando} onClick={() => void consultar(true)}
              className="min-h-11 rounded-lg bg-vino px-3 py-2 font-semibold text-white disabled:opacity-60">{cargando ? "Verificando…" : "Agregar al carrito y revisar"}</button>}
            <button type="button" disabled={cargando} onClick={() => { setPlan(null); setMensaje(null); }}
              className="min-h-11 rounded-lg border border-[#d7c8bc] bg-white px-3 py-2 font-semibold text-vino disabled:opacity-60">Cerrar revisión</button>
          </div>
        </section>
      )}
      {mensaje && <p role="status" className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">{mensaje}</p>}
    </div>
  );
}
