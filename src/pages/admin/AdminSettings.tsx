import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "../../lib/supabaseClient";
import { Input } from "../../components/ui/Input";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { formatVES, validarTasaCOPPorVES } from "../../lib/format";

const CLAVES = ["tasa_cambio_ves", "iva", "costo_envio"] as const;
type Claves = typeof CLAVES[number];
const INICIAL: Record<Claves, string> = {
  tasa_cambio_ves: "",
  iva: "",
  costo_envio: "",
};

export default function AdminSettings() {
  const [valores, setValores] = useState(INICIAL);
  const [guardados, setGuardados] = useState(INICIAL);
  const [guardando, setGuardando] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const tasa = validarTasaCOPPorVES(valores.tasa_cambio_ves);

  async function cargar() {
    setCargando(true);
    setErrorCarga(false);
    try {
      const { data, error } = await supabase.from("configuracion").select("clave, valor");
      if (error || !data) throw new Error("No se pudo cargar la configuración");
      const map = { ...INICIAL };
      for (const fila of data) {
        if (CLAVES.includes(fila.clave as Claves)) {
          map[fila.clave as Claves] = String(fila.valor ?? "");
        }
      }
      setValores(map);
      setGuardados(map);
    } catch {
      setErrorCarga(true);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => { void cargar(); }, []);

  async function guardar() {
    if (cargando || errorCarga || guardando) return;
    if (tasa === null) {
      toast.error("Ingresa una tasa válida: COP por 1 bolívar, mayor que cero.");
      return;
    }
    setGuardando(true);
    try {
      const cambios = CLAVES.filter((clave) => valores[clave] !== guardados[clave]);
      const resultados = await Promise.all(cambios.map((clave) =>
        supabase.from("configuracion").update({ valor: valores[clave].trim() }).eq("clave", clave)
      ));
      const error = resultados.find((r) => r.error);
      if (error?.error) toast.error(error.error.message);
      else {
        setGuardados({ ...valores });
        toast.success("Configuración guardada");
      }
    } catch {
      toast.error("No se pudo guardar la configuración. Inténtalo de nuevo.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="max-w-md flex flex-col gap-4">
      <h1 className="text-2xl font-bold text-vino">Configuración</h1>
      {errorCarga ? (
        <div className="flex flex-col gap-2">
          <p role="alert" className="text-red-600">No se pudo cargar la configuración.</p>
          <Button onClick={() => void cargar()}>Reintentar</Button>
        </div>
      ) : cargando ? <p role="status" className="text-gray-500">Cargando configuración...</p> : (
        <Card className="p-4 flex flex-col gap-3">
          <label>
            <span className="text-sm block mb-1">Tasa de cambio (1 VES = X COP)</span>
            <Input
              type="number"
              step="any"
              min="0"
              value={valores.tasa_cambio_ves}
              aria-invalid={tasa === null}
              onChange={(e) => setValores({ ...valores, tasa_cambio_ves: e.target.value })}
              disabled={guardando}
            />
            <span className="text-xs text-gray-600 block mt-1">
              COP por 1 bolívar. Para convertir a VES, se dividen los pesos por esta tasa.
              {tasa !== null ? " Ejemplo: 1.000 COP = " + formatVES(1000, tasa) + "." : ""}
            </span>
            {tasa === null && <span className="block text-xs text-red-600">Ingresa un número mayor que cero.</span>}
          </label>
          <label>
            <span className="text-sm block mb-1">IVA (%)</span>
            <Input type="number" value={valores.iva} disabled={guardando} onChange={(e) => setValores({ ...valores, iva: e.target.value })} />
          </label>
          <label>
            <span className="text-sm block mb-1">Costo de envío (COP)</span>
            <Input type="number" value={valores.costo_envio} disabled={guardando} onChange={(e) => setValores({ ...valores, costo_envio: e.target.value })} />
          </label>
          <Button onClick={() => void guardar()} disabled={guardando || tasa === null}>
            {guardando ? "Guardando..." : "Guardar cambios"}
          </Button>
        </Card>
      )}
    </div>
  );
}
