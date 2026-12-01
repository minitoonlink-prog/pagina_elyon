import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "../../lib/supabaseClient";
import { Input } from "../../components/ui/Input";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";

export default function AdminSettings() {
  const [valores, setValores] = useState<Record<string, string>>({
    tasa_cambio_ves: "",
    iva: "",
    costo_envio: "",
  });
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    async function cargar() {
      const { data } = await supabase.from("configuracion").select("clave, valor");
      if (data) {
        const map: Record<string, string> = {};
        data.forEach((row) => (map[row.clave] = row.valor));
        setValores((prev) => ({ ...prev, ...map }));
      }
    }
    cargar();
  }, []);

  async function guardar() {
    setGuardando(true);
    const updates = Object.entries(valores).map(([clave, valor]) =>
      supabase.from("configuracion").update({ valor }).eq("clave", clave)
    );
    const resultados = await Promise.all(updates);
    const error = resultados.find((r) => r.error);
    if (error?.error) toast.error(error.error.message);
    else toast.success("Configuración guardada");
    setGuardando(false);
  }

  return (
    <div className="max-w-md flex flex-col gap-4">
      <h1 className="text-2xl font-bold text-vino">Configuración</h1>
      <Card className="p-4 flex flex-col gap-3">
        <div>
          <label className="text-sm block mb-1">Tasa de cambio (1 COP = X VES)</label>
          <Input
            type="number"
            value={valores.tasa_cambio_ves}
            onChange={(e) => setValores({ ...valores, tasa_cambio_ves: e.target.value })}
          />
        </div>
        <div>
          <label className="text-sm block mb-1">IVA (%)</label>
          <Input
            type="number"
            value={valores.iva}
            onChange={(e) => setValores({ ...valores, iva: e.target.value })}
          />
        </div>
        <div>
          <label className="text-sm block mb-1">Costo de envío (COP)</label>
          <Input
            type="number"
            value={valores.costo_envio}
            onChange={(e) => setValores({ ...valores, costo_envio: e.target.value })}
          />
        </div>
        <Button onClick={guardar} disabled={guardando}>
          {guardando ? "Guardando..." : "Guardar cambios"}
        </Button>
      </Card>
    </div>
  );
}
