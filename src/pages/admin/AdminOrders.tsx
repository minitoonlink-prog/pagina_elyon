import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import type { ContextoPedidosAdmin } from "./useAvisosPedidos";
import { toast } from "sonner";
import { supabase } from "../../lib/supabaseClient";
import { Card } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { formatCantidadPedido, formatCOP } from "../../lib/format";
import type { DetallePedido, EstadoPedido, Pedido, Perfil, TipoVenta } from "../../types";

const ESTADOS: EstadoPedido[] = ["pendiente", "confirmado", "enviado", "entregado", "cancelado"];

const ACCIONES: Partial<Record<EstadoPedido, string>> = {
  confirmado: "Confirmar pedido",
  enviado: "Marcar enviado",
  entregado: "Marcar entregado",
};

const SIGUIENTES_ESTADOS: Record<EstadoPedido, readonly EstadoPedido[]> = {
  pendiente: ["confirmado", "cancelado"],
  confirmado: ["enviado", "cancelado"],
  enviado: ["entregado", "cancelado"],
  entregado: [],
  cancelado: [],
};

export default function AdminOrders() {
  const revisionPedidos = useOutletContext<ContextoPedidosAdmin | null>()?.revisionPedidos ?? 0;
  const [busqueda, setBusqueda] = useState("");
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [filtro, setFiltro] = useState<EstadoPedido | "todos">("pendiente");
  const [nombresClientes, setNombresClientes] = useState<Record<string, string>>({});
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [actualizandoEstado, setActualizandoEstado] = useState(false);
  const [detalleAbierto, setDetalleAbierto] = useState<string | null>(null);
  const [detalles, setDetalles] = useState<DetallePedido[]>([]);
  const [tiposVenta, setTiposVenta] = useState<Record<string, TipoVenta>>({});

  useEffect(() => {
    let cancelado = false;

    async function cargar() {
      setCargando(true);
      setErrorCarga(null);
      let query = supabase.from("pedidos").select("*").order("fecha", { ascending: filtro === "pendiente" });
      if (filtro !== "todos") query = query.eq("estado", filtro);
      const { data, error } = await query;
      if (cancelado) return;
      if (error) {
        setErrorCarga(`No se pudieron cargar los pedidos: ${error.message}`);
        setCargando(false);
        return;
      }

      const pedidosCargados = (data as Pedido[]) ?? [];
      const idsClientes = [...new Set(pedidosCargados.map((pedido) => pedido.id_cliente))];
      const nombres: Record<string, string> = {};
      if (idsClientes.length > 0) {
        const { data: perfiles, error: errorPerfiles } = await supabase
          .from("perfiles")
          .select("id, nombre")
          .in("id", idsClientes);
        if (cancelado) return;
        if (errorPerfiles) {
          setErrorCarga(`No se pudieron cargar los nombres de los clientes: ${errorPerfiles.message}`);
          setCargando(false);
          return;
        }
        for (const perfil of (perfiles as Pick<Perfil, "id" | "nombre">[]) ?? []) {
          nombres[perfil.id] = perfil.nombre?.trim() || "cliente sin nombre";
        }
      }
      setNombresClientes(nombres);
      setPedidos(pedidosCargados);
      setCargando(false);
    }

    void cargar();
    return () => {
      cancelado = true;
    };
  }, [filtro, version, revisionPedidos]);

  async function verDetalle(id: string) {
    if (detalleAbierto === id) {
      setDetalleAbierto(null);
      return;
    }
    const { data, error } = await supabase.from("detalle_pedido").select("*").eq("id_pedido", id);
    if (error) {
      toast.error(`No se pudo cargar el detalle: ${error.message}`);
      return;
    }

    const detallesPedido = (data as DetallePedido[]) ?? [];
    const idsProductos = [...new Set(detallesPedido.map((d) => d.id_producto).filter((id): id is string => id !== null))];
    const tipos: Record<string, TipoVenta> = {};
    if (idsProductos.length > 0) {
      const { data: productos, error: errorProductos } = await supabase
        .from("productos")
        .select("id, tipo_venta")
        .in("id", idsProductos);
      if (errorProductos) {
        toast.error(`No se pudieron cargar las unidades de los productos: ${errorProductos.message}`);
        return;
      }
      for (const producto of productos ?? []) {
        if (producto.tipo_venta === "PESO" || producto.tipo_venta === "UNIDAD") {
          tipos[producto.id] = producto.tipo_venta;
        }
      }
    }
    setTiposVenta(tipos);
    setDetalles(detallesPedido);
    setDetalleAbierto(id);
  }

  async function cambiarEstado(id: string, estadoActual: EstadoPedido, nuevoEstado: EstadoPedido) {
    if (actualizandoEstado || !SIGUIENTES_ESTADOS[estadoActual].includes(nuevoEstado)) return;
    setActualizandoEstado(true);
    try {
      const { data, error } = await supabase
        .from("pedidos")
        .update({ estado: nuevoEstado })
        .eq("id", id)
        .eq("estado", estadoActual)
        .select("id")
        .maybeSingle();
      if (error) {
        toast.error(`No se pudo cambiar el estado: ${error.message}`);
        return;
      }
      if (!data) {
        toast.error("El pedido cambió o ya no está disponible. Revisa su estado actual.");
        setVersion((actual) => actual + 1);
        return;
      }
      toast.success(`Pedido actualizado a "${nuevoEstado}"`);
      setVersion((actual) => actual + 1);
    } catch {
      toast.error("No se pudo conectar para actualizar el pedido.");
    } finally {
      setActualizandoEstado(false);
    }
  }

  const normalizar = (valor: string) => valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const termino = normalizar(busqueda.replace(/^#/, ""));
  const visibles = pedidos.filter(p => !termino || normalizar(p.id).includes(termino) ||
    normalizar(nombresClientes[p.id_cliente] ?? "").includes(termino));
  const mostrarPedidos = filtro === "todos" ? [...visibles].sort((a, b) => {
    if (a.estado === "pendiente" && b.estado !== "pendiente") return -1;
    if (b.estado === "pendiente" && a.estado !== "pendiente") return 1;
    return a.estado === "pendiente" ? Date.parse(a.fecha) - Date.parse(b.fecha) : Date.parse(b.fecha) - Date.parse(a.fecha);
  }) : visibles;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-vino">Pedidos</h1>
        <Button size="sm" variant="outline" className="min-h-11" disabled={cargando} onClick={() => setVersion(v => v + 1)}>Actualizar</Button>
      </div>
      <label className="grid min-w-0 gap-1 text-sm">
        <span className="font-medium">Buscar por cliente o número de pedido</span>
        <input value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Ej. nombre o #7DA267FE" className="min-h-11 min-w-0 rounded-lg border border-gray-300 bg-white px-3 text-base" />
      </label>
      <p className="text-sm text-gray-600">Los pendientes más antiguos aparecen primero. La búsqueda se aplica al estado seleccionado. El método de pago no confirma el cobro.</p>

      <div role="group" aria-label="Filtrar por estado" className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap">
        {([...ESTADOS, "todos"] as const).map((e) => (
          <button
            key={e}
            aria-pressed={filtro === e}
            onClick={() => {
              if (e !== filtro) {
                setCargando(true);
                setDetalleAbierto(null);
                setFiltro(e);
              }
            }}
            className={`min-h-11 min-w-0 rounded-xl border px-1 py-1.5 text-xs font-medium capitalize [overflow-wrap:anywhere] sm:rounded-full sm:px-3 sm:text-sm md:min-h-0 ${
              filtro === e ? "bg-vino text-white border-vino" : "border-gray-300 bg-white"
            }`}
          >
            {e}
          </button>
        ))}
      </div>

      {cargando && <p className="text-gray-500">Cargando pedidos...</p>}
      {!cargando && errorCarga && <p role="alert" className="text-red-600">{errorCarga}</p>}
      {!cargando && !errorCarga && pedidos.length === 0 && (
        <p className="text-gray-500">
          {filtro === "todos" ? "No hay pedidos." : `No hay pedidos ${filtro}s.`}
        </p>
      )}
      {!cargando && !errorCarga && pedidos.length > 0 && mostrarPedidos.length === 0 && <p role="status">No hay coincidencias en el estado seleccionado.</p>}
      {!cargando && !errorCarga && mostrarPedidos.length > 0 && <p className="text-sm text-gray-600" role="status">{mostrarPedidos.length} pedidos en la vista</p>}
      {!cargando && !errorCarga && mostrarPedidos.map((p) => (
        <Card key={p.id} className="min-w-0 p-3 [overflow-wrap:anywhere] sm:p-4">
          <div className="flex justify-between items-center flex-wrap gap-2">
            <div>
              <p className="mb-1 text-sm font-semibold text-vino">#{p.id.slice(0, 8).toUpperCase()} · <span className="capitalize">{p.estado}</span></p>
              <p className="font-medium">
                Pedido de {nombresClientes[p.id_cliente] ?? "cliente no disponible"} — {formatCOP(p.total)}
              </p>
              <p className="text-xs text-gray-500">
                {new Date(p.fecha).toLocaleString("es-CO")} · {p.metodo_pago}
              </p>
            </div>
            <div className="grid w-full min-w-0 gap-2 sm:w-auto">
              <Button className="min-h-11" aria-expanded={detalleAbierto === p.id} size="sm" variant="outline" onClick={() => verDetalle(p.id)}>
                {detalleAbierto === p.id ? "Ocultar detalle" : "Ver detalle"}
              </Button>
              {SIGUIENTES_ESTADOS[p.estado].filter(e => e !== "cancelado").map(e => (
                <Button key={e} size="sm" className="min-h-11" disabled={actualizandoEstado} onClick={() => void cambiarEstado(p.id, p.estado, e)}>
                  {ACCIONES[e]}
                </Button>
              ))}
              {SIGUIENTES_ESTADOS[p.estado].includes("cancelado") && (
                <Button size="sm" variant="ghost" className="min-h-11 text-red-700" disabled={actualizandoEstado}
                  onClick={() => {
                    if (window.confirm("¿Cancelar el pedido #" + p.id.slice(0, 8).toUpperCase() + "? Esta acción no se puede revertir desde la bandeja.")) {
                      void cambiarEstado(p.id, p.estado, "cancelado");
                    }
                  }}>Cancelar pedido</Button>
              )}
            </div>

          </div>

          {detalleAbierto === p.id && (
            <div className="mt-3 border-t pt-3 text-sm flex flex-col gap-1">
              <p className="text-gray-500">Dirección: {p.direccion_entrega}</p>
              {p.observaciones && <p className="text-gray-500">Obs: {p.observaciones}</p>}
              {detalles.map((d) => (
                <div key={d.id} className="flex justify-between gap-2">
                  <span>{d.nombre_producto} × {formatCantidadPedido(d.cantidad, d.id_producto ? tiposVenta[d.id_producto] : undefined)}</span>
                  <span className="shrink-0">{formatCOP(d.subtotal)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
