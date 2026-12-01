import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "../../lib/supabaseClient";
import { Card } from "../../components/ui/Card";
import type { Perfil, TipoCliente } from "../../types";

export default function AdminClients() {
  const [perfiles, setPerfiles] = useState<Perfil[]>([]);

  async function cargar() {
    const { data } = await supabase.from("perfiles").select("*").order("nombre");
    setPerfiles((data as Perfil[]) ?? []);
  }

  useEffect(() => {
    cargar();
  }, []);

  async function cambiarTipoCliente(id: string, tipo: TipoCliente) {
    const { error } = await supabase.from("perfiles").update({ tipo_cliente: tipo }).eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Tipo de cliente actualizado");
    cargar();
  }

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold text-vino">Clientes</h1>
      {perfiles.map((p) => (
        <Card key={p.id} className="p-3 flex items-center justify-between flex-wrap gap-2">
          <div>
            <p className="font-medium">{p.nombre || "(sin nombre)"}</p>
            <p className="text-xs text-gray-500">{p.email} · rol: {p.rol}</p>
          </div>
          {p.rol !== "admin" && (
            <select
              value={p.tipo_cliente}
              onChange={(e) => cambiarTipoCliente(p.id, e.target.value as TipoCliente)}
              className="text-sm border border-gray-300 rounded-lg px-2 py-1"
            >
              <option value="minorista">Minorista</option>
              <option value="mayorista">Mayorista</option>
            </select>
          )}
        </Card>
      ))}
    </div>
  );
}
