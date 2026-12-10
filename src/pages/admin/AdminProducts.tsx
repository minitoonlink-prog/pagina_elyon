import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "../../lib/supabaseClient";
import {
  getProductImageStoragePath,
  optimizeProductImage,
  PRODUCT_IMAGES_BUCKET,
} from "../../lib/productImages";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Card } from "../../components/ui/Card";
import { formatCOP } from "../../lib/format";
import type { Categoria, Producto, TipoVenta } from "../../types";

const VACIO = {
  id: "",
  nombre: "",
  descripcion: "",
  precio_minorista: "",
  precio_mayorista: "",
  precio_por_kilo_minorista: "",
  precio_por_kilo_mayorista: "",
  tipo_venta: "UNIDAD" as TipoVenta,
  stock: "",
  id_categoria: "",
  imagen_url: "",
};

export default function AdminProducts() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [form, setForm] = useState(VACIO);
  const [editando, setEditando] = useState(false);
  const [imagenError, setImagenError] = useState(false);
  const [imagenOriginal, setImagenOriginal] = useState<string | null>(null);
  const [archivoImagen, setArchivoImagen] = useState<File | null>(null);
  const [vistaPreviaArchivo, setVistaPreviaArchivo] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!archivoImagen) {
      setVistaPreviaArchivo(null);
      return;
    }

    const url = URL.createObjectURL(archivoImagen);
    setVistaPreviaArchivo(url);
    return () => URL.revokeObjectURL(url);
  }, [archivoImagen]);

  async function cargar() {
    const { data: p } = await supabase.from("productos").select("*").order("nombre");
    const { data: c } = await supabase.from("categorias").select("*").order("nombre");
    setProductos((p as Producto[]) ?? []);
    setCategorias((c as Categoria[]) ?? []);
  }

  useEffect(() => {
    cargar();
  }, []);

  function editar(p: Producto) {
    setImagenError(false);
    setImagenOriginal(p.imagen_url);
    setArchivoImagen(null);
    setForm({
      id: p.id,
      nombre: p.nombre,
      descripcion: p.descripcion ?? "",
      precio_minorista: p.precio_minorista?.toString() ?? "",
      precio_mayorista: p.precio_mayorista?.toString() ?? "",
      precio_por_kilo_minorista: p.precio_por_kilo_minorista?.toString() ?? "",
      precio_por_kilo_mayorista: p.precio_por_kilo_mayorista?.toString() ?? "",
      tipo_venta: p.tipo_venta,
      stock: p.stock.toString(),
      id_categoria: p.id_categoria ?? "",
      imagen_url: p.imagen_url ?? "",
    });
    setEditando(true);
  }

  function limpiar() {
    setForm(VACIO);
    setEditando(false);
    setImagenError(false);
    setImagenOriginal(null);
    setArchivoImagen(null);
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (guardando) return;
    if (archivoImagen && !form.id_categoria) {
      toast.error("Selecciona una categoría para clasificar el producto con su imagen.");
      return;
    }

    setGuardando(true);
    let nuevaRutaImagen: string | null = null;
    const imagenAnterior = editando ? imagenOriginal : null;

    try {
      let imagenUrl = form.imagen_url || null;
      if (archivoImagen) {
        const imagenOptimizada = await optimizeProductImage(archivoImagen);
        nuevaRutaImagen = `productos/${crypto.randomUUID()}.webp`;
        const { error: errorSubida } = await supabase.storage
          .from(PRODUCT_IMAGES_BUCKET)
          .upload(nuevaRutaImagen, imagenOptimizada, {
            cacheControl: "31536000",
            contentType: "image/webp",
            upsert: false,
          });

        if (errorSubida) {
          toast.error(`No se pudo subir la imagen: ${errorSubida.message}`);
          return;
        }
        imagenUrl = supabase.storage
          .from(PRODUCT_IMAGES_BUCKET)
          .getPublicUrl(nuevaRutaImagen).data.publicUrl;
      }

      const payload = {
        nombre: form.nombre,
        descripcion: form.descripcion || null,
        precio_minorista: form.precio_minorista ? Number(form.precio_minorista) : null,
        precio_mayorista: form.precio_mayorista ? Number(form.precio_mayorista) : null,
        precio_por_kilo_minorista: form.precio_por_kilo_minorista
          ? Number(form.precio_por_kilo_minorista)
          : null,
        precio_por_kilo_mayorista: form.precio_por_kilo_mayorista
          ? Number(form.precio_por_kilo_mayorista)
          : null,
        tipo_venta: form.tipo_venta,
        stock: Number(form.stock) || 0,
        id_categoria: form.id_categoria || null,
        imagen_url: imagenUrl,
      };

      const query = editando
        ? supabase.from("productos").update(payload).eq("id", form.id)
        : supabase.from("productos").insert(payload);

      const { error } = await query;
      if (error) {
        if (nuevaRutaImagen) {
          const { error: errorLimpieza } = await supabase.storage
            .from(PRODUCT_IMAGES_BUCKET)
            .remove([nuevaRutaImagen]);
          toast.error(
            errorLimpieza
              ? `${error.message}. No se pudo limpiar la imagen temporal: ${errorLimpieza.message}`
              : error.message
          );
        } else {
          toast.error(error.message);
        }
        return;
      }

      const rutaAnterior = getProductImageStoragePath(imagenAnterior);
      if (rutaAnterior && imagenUrl !== imagenAnterior) {
        const { error: errorLimpieza } = await supabase.storage
          .from(PRODUCT_IMAGES_BUCKET)
          .remove([rutaAnterior]);
        if (errorLimpieza) {
          toast.error(
            `Producto guardado, pero no se pudo limpiar la imagen anterior: ${errorLimpieza.message}`
          );
        } else {
          toast.success(editando ? "Producto actualizado" : "Producto creado");
        }
      } else {
        toast.success(editando ? "Producto actualizado" : "Producto creado");
      }

      limpiar();
      await cargar();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el producto.");
    } finally {
      setGuardando(false);
    }
  }

  async function toggleActivo(p: Producto) {
    const { error } = await supabase
      .from("productos")
      .update({ activo: !p.activo })
      .eq("id", p.id);
    if (error) toast.error(error.message);
    else cargar();
  }

  return (
    <div className="grid md:grid-cols-[1fr_320px] gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold text-vino">Productos</h1>
        {productos.map((p) => (
          <Card key={p.id} className="p-3 flex items-center justify-between gap-3">
            <div>
              <p className="font-medium">{p.nombre}</p>
              <p className="text-xs text-gray-500">
                {p.tipo_venta === "PESO"
                  ? `${formatCOP(p.precio_por_kilo_minorista ?? 0)}/kg`
                  : formatCOP(p.precio_minorista ?? 0)}
                {" · Stock: "}{p.stock}
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => editar(p)}>
                Editar
              </Button>
              <Button
                size="sm"
                variant={p.activo ? "danger" : "secondary"}
                onClick={() => toggleActivo(p)}
              >
                {p.activo ? "Desactivar" : "Activar"}
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <Card className="p-4 h-fit sticky top-20">
        <h2 className="font-bold mb-3">{editando ? "Editar producto" : "Nuevo producto"}</h2>
        <form onSubmit={guardar} className="flex flex-col gap-2">
          <Input
            placeholder="Nombre"
            value={form.nombre}
            onChange={(e) => setForm({ ...form, nombre: e.target.value })}
            required
          />
          <textarea
            placeholder="Descripción"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            value={form.descripcion}
            onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
          />
          <select
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            value={form.tipo_venta}
            onChange={(e) => setForm({ ...form, tipo_venta: e.target.value as TipoVenta })}
          >
            <option value="UNIDAD">Por unidad</option>
            <option value="PESO">Por peso (kg)</option>
          </select>

          {form.tipo_venta === "UNIDAD" ? (
            <>
              <Input
                placeholder="Precio minorista"
                type="number"
                value={form.precio_minorista}
                onChange={(e) => setForm({ ...form, precio_minorista: e.target.value })}
              />
              <Input
                placeholder="Precio mayorista"
                type="number"
                value={form.precio_mayorista}
                onChange={(e) => setForm({ ...form, precio_mayorista: e.target.value })}
              />
            </>
          ) : (
            <>
              <Input
                placeholder="Precio por kg (minorista)"
                type="number"
                value={form.precio_por_kilo_minorista}
                onChange={(e) => setForm({ ...form, precio_por_kilo_minorista: e.target.value })}
              />
              <Input
                placeholder="Precio por kg (mayorista)"
                type="number"
                value={form.precio_por_kilo_mayorista}
                onChange={(e) => setForm({ ...form, precio_por_kilo_mayorista: e.target.value })}
              />
            </>
          )}

          <Input
            placeholder="Stock"
            type="number"
            value={form.stock}
            onChange={(e) => setForm({ ...form, stock: e.target.value })}
          />
          <select
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            value={form.id_categoria}
            onChange={(e) => setForm({ ...form, id_categoria: e.target.value })}
          >
            <option value="">Sin categoría</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>{c.nombre}</option>
            ))}
          </select>
          <label className="text-sm font-medium text-gray-700" htmlFor="imagen-producto">
            Imagen del producto
          </label>
          <input
            id="imagen-producto"
            type="file"
            accept="image/avif,image/jpeg,image/png,image/webp"
            onChange={(e) => {
              setArchivoImagen(e.currentTarget.files?.[0] ?? null);
              setForm((actual) => ({ ...actual, imagen_url: "" }));
              setImagenError(false);
              e.currentTarget.value = "";
            }}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-[#edf0e7] file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-oliva-dark"
          />
          <p className="text-xs text-gray-500">
            Selecciona la categoría para clasificar la foto. Se convierte a WebP y se reduce
            antes de subirla (máximo 20 MB de origen).
          </p>
          <Input
            placeholder="O pega la URL de una imagen"
            type="url"
            value={form.imagen_url}
            onChange={(e) => {
              setArchivoImagen(null);
              setForm({ ...form, imagen_url: e.target.value });
              setImagenError(false);
            }}
          />
          {(vistaPreviaArchivo || form.imagen_url) && (
            <div className="rounded-lg border border-[#e9e4d8] bg-[#f8f6f0] p-2">
              {vistaPreviaArchivo || !imagenError ? (
                <img
                  src={vistaPreviaArchivo ?? form.imagen_url}
                  alt="Vista previa del producto"
                  className="h-36 w-full rounded-md object-cover"
                  onError={() => {
                    if (!vistaPreviaArchivo) setImagenError(true);
                  }}
                />
              ) : (
                <p className="px-2 py-4 text-center text-xs text-red-700">
                  No se pudo cargar esta imagen. Revisa que el enlace sea público y válido.
                </p>
              )}
            </div>
          )}

          <div className="flex gap-2 mt-2">
            <Button type="submit" className="flex-1" disabled={guardando}>
              {guardando ? "Procesando imagen..." : editando ? "Guardar cambios" : "Crear producto"}
            </Button>
            {editando && (
              <Button type="button" variant="outline" onClick={limpiar}>
                Cancelar
              </Button>
            )}
          </div>
        </form>
      </Card>
    </div>
  );
}
