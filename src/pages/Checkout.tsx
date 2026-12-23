import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "../lib/supabaseClient";
import { useCartStore } from "../store/cartStore";
import { useAuthStore } from "../store/authStore";
import { Input } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { convertirCOPaVES, formatCOP, formatVES, validarTasaCOPPorVES } from "../lib/format";
import { validarStockCarrito } from "../lib/stock";

const schema = z.object({
  direccion_entrega: z.string().min(5, "Ingresa una dirección válida"),
  metodo_pago: z.enum(["efectivo", "tarjeta", "transferencia"]),
  moneda_pago: z.enum(["COP", "VES"]),
  observaciones: z.string().optional(),
});
type FormData = z.infer<typeof schema>;

async function consultarTasa(): Promise<number> {
  const { data, error } = await supabase
    .from("configuracion")
    .select("valor")
    .eq("clave", "tasa_cambio_ves")
    .single();
  const tasa = validarTasaCOPPorVES(data?.valor);
  if (error || tasa === null) throw new Error("No hay una tasa de cambio válida.");
  return tasa;
}

export default function Checkout() {
  const { items, total, vaciarCarrito } = useCartStore();
  const { userId } = useAuthStore();
  const [tasaCambio, setTasaCambio] = useState<number | null>(null);
  const [cargandoTasa, setCargandoTasa] = useState(true);
  const [errorTasa, setErrorTasa] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [problemaStock, setProblemaStock] = useState<string | null>(null);
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { metodo_pago: "efectivo", moneda_pago: "COP" },
  });

  async function cargarTasa() {
    setCargandoTasa(true);
    setErrorTasa(null);
    try {
      setTasaCambio(await consultarTasa());
    } catch {
      setTasaCambio(null);
      setErrorTasa("No pudimos obtener una tasa válida. Reintenta antes de confirmar.");
    } finally {
      setCargandoTasa(false);
    }
  }

  useEffect(() => { void cargarTasa(); }, []);

  const monedaSeleccionada = watch("moneda_pago");
  const totalCOP = total();

  async function onSubmit(form: FormData) {
    if (enviando || cargandoTasa) return;
    if (tasaCambio === null) {
      setErrorTasa("No hay una tasa válida. Reintenta antes de confirmar.");
      return;
    }
    if (!Number.isFinite(totalCOP) || totalCOP <= 0 ||
        (form.moneda_pago === "VES" && convertirCOPaVES(totalCOP, tasaCambio) === null)) {
      toast.error("El importe del pedido no es válido. Revisa el carrito.");
      return;
    }
    if (!userId) {
      toast.error("Debes iniciar sesión");
      navigate("/login");
      return;
    }
    if (items.length === 0) {
      toast.error("El carrito está vacío");
      return;
    }
    if (items.some((item) => item.precioUnitarioAplicado <= 0)) {
      toast.error("Hay productos sin precio disponible en el carrito. Retíralos antes de continuar.");
      return;
    }

    setEnviando(true);
    setProblemaStock(null);
    setErrorTasa(null);
    try {
      const ids = [...new Set(items.map((item) => item.producto.id))];
      const { data: existencias, error: errorStock } = await supabase
        .from("productos")
        .select("id, stock, activo, tipo_venta")
        .in("id", ids);
      if (errorStock || !existencias) {
        setProblemaStock("No pudimos comprobar el stock. Intenta de nuevo antes de confirmar.");
        return;
      }
      const problema = validarStockCarrito(items, existencias);
      if (problema) {
        setProblemaStock(problema);
        return;
      }

      // La tasa enviada corresponde a la última consulta, no a un valor
      // predeterminado. Si cambió la cotización en VES, no registrar nada
      // hasta que la persona revise el importe y confirme de nuevo.
      let tasaVigente: number;
      try {
        tasaVigente = await consultarTasa();
      } catch {
        setTasaCambio(null);
        setErrorTasa("No pudimos verificar la tasa vigente. Reintenta antes de confirmar.");
        return;
      }
      setTasaCambio(tasaVigente);
      if (form.moneda_pago === "VES" && tasaVigente !== tasaCambio) {
        setErrorTasa("La tasa cambió. Revisa el nuevo total en bolívares y vuelve a confirmar.");
        return;
      }
      if (form.moneda_pago === "VES" && convertirCOPaVES(totalCOP, tasaVigente) === null) {
        setErrorTasa("La tasa vigente no permite calcular este importe.");
        return;
      }

      const { data: pedido, error: errorPedido } = await supabase
        .from("pedidos")
        .insert({
          id_cliente: userId,
          subtotal: totalCOP,
          impuestos: 0,
          costo_envio: 0,
          total: totalCOP,
          moneda_pago: form.moneda_pago,
          tasa_cambio: tasaVigente,
          direccion_entrega: form.direccion_entrega,
          observaciones: form.observaciones || null,
          metodo_pago: form.metodo_pago,
        })
        .select()
        .single();

      if (errorPedido) throw errorPedido;

      const detalles = items.map((item) => ({
        id_pedido: pedido.id,
        id_producto: item.producto.id,
        nombre_producto: item.producto.nombre,
        cantidad: item.cantidad,
        precio_unitario: item.precioUnitarioAplicado,
        subtotal: item.subtotal,
      }));

      const { error: errorDetalle } = await supabase
        .from("detalle_pedido")
        .insert(detalles);

      if (errorDetalle) throw errorDetalle;

      vaciarCarrito();
      toast.success("¡Pedido creado con éxito!");
      navigate(`/confirmacion/${pedido.id}`);
    } catch (err) {
      console.error(err);
      toast.error("Ocurrió un error al crear el pedido");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-vino">Checkout</h1>

      <Card className="p-4">
        <div className="flex justify-between text-sm mb-1">
          <span>Subtotal</span>
          <span>{formatCOP(totalCOP)}</span>
        </div>
        <div className="flex justify-between text-lg font-bold text-vino">
          <span>Total</span>
          <span>
            {monedaSeleccionada === "VES"
              ? (tasaCambio === null ? (cargandoTasa ? "Consultando tasa..." : "No disponible") : formatVES(totalCOP, tasaCambio))
              : formatCOP(totalCOP)}
          </span>
        </div>
        {monedaSeleccionada === "VES" && tasaCambio !== null && (
          <p className="text-sm text-gray-600 mt-2">
            1 VES = {tasaCambio.toLocaleString("es-CO", { maximumFractionDigits: 12 })} COP · Importe base: {formatCOP(totalCOP)}
          </p>
        )}
        {errorTasa && <p role="alert" className="mt-2 text-sm text-red-700">{errorTasa}</p>}
        {tasaCambio === null && (
          <Button type="button" variant="outline" size="sm" className="mt-2" disabled={cargandoTasa || enviando} onClick={() => void cargarTasa()}>
            {cargandoTasa ? "Consultando tasa..." : "Reintentar tasa"}
          </Button>
        )}
      </Card>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <div>
          <label className="text-sm font-medium mb-1 block">Dirección de entrega</label>
          <Input placeholder="Calle, número, referencia..." {...register("direccion_entrega")} />
          {errors.direccion_entrega && (
            <p className="text-red-600 text-xs mt-1">{errors.direccion_entrega.message}</p>
          )}
        </div>

        <div>
          <label className="text-sm font-medium mb-1 block">Método de pago</label>
          <select className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" {...register("metodo_pago")}>
            <option value="efectivo">Efectivo</option>
            <option value="tarjeta">Tarjeta</option>
            <option value="transferencia">Transferencia</option>
          </select>
        </div>

        <div>
          <label className="text-sm font-medium mb-1 block">Moneda de pago</label>
          <select className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" {...register("moneda_pago")}>
            <option value="COP">Pesos colombianos (COP)</option>
            <option value="VES">Bolívares (VES)</option>
          </select>
        </div>

        <div>
          <label className="text-sm font-medium mb-1 block">Observaciones (opcional)</label>
          <textarea
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            rows={3}
            {...register("observaciones")}
          />
        </div>

        <p className="text-xs text-gray-500">
          Después de enviar tu pedido, podrás consultar el estado en Mis pedidos.
        </p>
        {problemaStock && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {problemaStock} <Link to="/carrito" className="font-semibold underline">Volver al carrito</Link>
          </p>
        )}
        <Button type="submit" size="lg" disabled={enviando || cargandoTasa || tasaCambio === null || (monedaSeleccionada === "VES" && convertirCOPaVES(totalCOP, tasaCambio) === null)}>
          {enviando ? "Procesando..." : "Confirmar pedido"}
        </Button>
      </form>
    </div>
  );
}
