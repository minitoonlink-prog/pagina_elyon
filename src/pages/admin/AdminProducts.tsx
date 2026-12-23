import { useEffect, useRef, useState } from "react";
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
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const titulo = useRef<HTMLHeadingElement>(null);
  const origen = useRef<HTMLButtonElement | null>(null);

  function abrir(boton: HTMLButtonElement, producto?: Producto) {
    origen.current = boton;
    setMensaje("");
    if (producto) editar(producto);
    else limpiar();
    setMostrarFormulario(true);
    requestAnimationFrame(() => {
      titulo.current?.closest("[data-editor]")?.scrollTo(0, 0);
      titulo.current?.focus({ preventScroll: true });
      if (titulo.current) {
        window.scrollBy(0, titulo.current.getBoundingClientRect().top - 128);
      }
    });
  }

  function volver() {
    limpiar();
    setMensaje("");
    setMostrarFormulario(false);
    requestAnimationFrame(() => {
      origen.current?.focus({ preventScroll: true });
      origen.current?.scrollIntoView({ block: "center" });
    });
  }

  const [busqueda, setBusqueda] = useState("");
  const [filtroStock, setFiltroStock] = useState<"todos" | "agotado" | "bajo" | "inactivo">("todos");
  const [umbralKg, setUmbralKg] = useState("");
  const [umbralUnidades, setUmbralUnidades] = useState("");
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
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
    setCargando(true);
    setErrorCarga(null);
    try {
      const [{ data: p, error: errorP }, { data: c, error: errorC }] = await Promise.all([
        supabase.from("productos").select("*").order("nombre"),
        supabase.from("categorias").select("*").order("nombre"),
      ]);
      if (errorP || errorC) {
        setErrorCarga("No se pudo cargar el inventario. Actualiza para volver a intentar.");
        return;
      }
      setProductos((p as Producto[]) ?? []);
      setCategorias((c as Categoria[]) ?? []);
    } catch {
      setErrorCarga("No se pudo conectar para cargar el inventario.");
    } finally {
      setCargando(false);
    }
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
    setMensaje("");
    if (archivoImagen && !form.id_categoria) {
      setMensaje("Selecciona una categoría para subir la foto.");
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
          setMensaje("No se pudo subir la foto. Revisa el formato y vuelve a intentarlo.");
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
        setMensaje("No se pudo guardar. Revisa los datos del producto e inténtalo de nuevo.");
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

      volver();
      await cargar();
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No se pudo guardar el producto.");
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

  function bajoStock(p: Producto) {
    const umbral = p.tipo_venta === "PESO" ? umbralKg : umbralUnidades;
    return p.activo && p.stock > 0 && umbral.trim() !== "" && Number.isFinite(Number(umbral)) &&
      Number(umbral) >= 0 && (p.tipo_venta === "PESO" || Number.isInteger(Number(umbral))) &&
      p.stock <= Number(umbral);
  }
  const normalizar = (valor: string) => valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const agotados = productos.filter(p => p.activo && p.stock <= 0);
  const bajos = productos.filter(bajoStock);
  const visibles = productos.filter(p => normalizar(p.nombre).includes(normalizar(busqueda)) &&
    (filtroStock === "todos" || (filtroStock === "agotado" && agotados.includes(p)) ||
      (filtroStock === "bajo" && bajoStock(p)) || (filtroStock === "inactivo" && !p.activo)));

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px] [&_button]:min-h-11 lg:[&_button]:min-h-0">
      <div className={`min-w-0 flex-col gap-3 ${mostrarFormulario ? "hidden lg:flex" : "flex"}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold text-vino">Productos</h1>
          <Button disabled={guardando} onClick={e => abrir(e.currentTarget)}>Nuevo producto</Button>
        </div>
        <Card className="grid gap-3 p-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h2 className="font-semibold text-vino">Control de stock</h2>
            <Button size="sm" variant="outline" disabled={cargando} onClick={cargar}>Actualizar</Button>
          </div>
          <label className="grid min-w-0 gap-1 text-sm font-medium">
            Buscar producto
            <Input value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Nombre" className="min-h-11 min-w-0 text-base" />
          </label>
          <p className="text-sm text-gray-600">Define el umbral de stock bajo para esta consulta. Vacío significa sin umbral; usa un número entero para unidades. No modifica el inventario.</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid min-w-0 gap-1 text-sm font-medium">Umbral (kg)
              <Input type="number" min="0" step="any" inputMode="decimal" value={umbralKg} onChange={e => setUmbralKg(e.target.value)} placeholder="Sin umbral" className="min-h-11 min-w-0 text-base"/>
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-medium">Umbral (unidades)
              <Input type="number" min="0" step="1" inputMode="numeric" value={umbralUnidades} onChange={e => setUmbralUnidades(e.target.value)} placeholder="Sin umbral" className="min-h-11 min-w-0 text-base"/>
            </label>
          </div>
          <div role="group" aria-label="Filtrar inventario" className="grid grid-cols-2 gap-2">
            {([{valor: "todos", titulo:"Todos"}, {valor:"agotado", titulo:"Agotados"}, {valor:"bajo", titulo:"Stock bajo"}, {valor:"inactivo", titulo:"Inactivos"}] as const).map(({valor,titulo}) => (
              <Button key={valor} size="sm" variant={filtroStock === valor ? "primary" : "outline"} aria-pressed={filtroStock === valor} onClick={() => setFiltroStock(valor)}>
                {titulo}{errorCarga || cargando ? "" : valor === "agotado" ? " (" + agotados.length + ")" : valor === "bajo" ? " (" + bajos.length + ")" : ""}
              </Button>
            ))}
          </div>
        </Card>
        {cargando && <p role="status">Cargando inventario...</p>}
        {!cargando && errorCarga && <p role="alert" className="text-red-700">{errorCarga}</p>}
        {!cargando && !errorCarga && visibles.length === 0 && <p role="status">No hay productos que coincidan con los filtros.</p>}
        {!cargando && !errorCarga && visibles.map((p) => (
          <Card key={p.id} className="grid min-w-0 gap-3 p-3 sm:flex sm:items-center sm:justify-between">
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <p className="font-medium">{p.nombre}</p>
              {!p.activo ? <span className="text-xs font-semibold text-gray-600">Inactivo</span> : p.stock <= 0 ? <span className="text-xs font-semibold text-red-700">Agotado</span> : bajoStock(p) ? <span className="text-xs font-semibold text-amber-800">Stock bajo</span> : null}
              <p className="text-xs text-gray-500">
                {p.tipo_venta === "PESO"
                  ? `${formatCOP(p.precio_por_kilo_minorista ?? 0)}/kg`
                  : formatCOP(p.precio_minorista ?? 0)}
                {" · Stock: "}{p.stock} {p.tipo_venta === "PESO" ? "kg" : "unidades"}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
              <Button size="sm" variant="outline" disabled={guardando} onClick={e => abrir(e.currentTarget, p)}>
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

      <Card data-editor className={`min-w-0 p-4 h-fit lg:sticky lg:top-28 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto ${mostrarFormulario ? "" : "hidden lg:block"}`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 ref={titulo} tabIndex={-1} className="scroll-mt-32 text-lg font-bold text-vino">
            {editando ? "Editar producto" : "Nuevo producto"}
          </h2>
          <Button type="button" variant="outline" size="sm" disabled={guardando} className="lg:hidden" onClick={volver}>Volver</Button>
        </div>
        <form onSubmit={guardar} onInvalid={e => {
          const campo = e.target as HTMLInputElement;
          setMensaje((campo.labels?.[0]?.textContent || "Campo") + " · " + campo.validationMessage);
        }} onInput={() => setMensaje("")}
          className="flex min-w-0 flex-col gap-2 [&_label]:text-sm [&_label]:font-medium [&_input]:min-w-0 [&_input]:max-w-full [&_input]:scroll-mt-32 [&_select]:scroll-mt-32 max-lg:[&_input]:min-h-11 max-lg:[&_select]:min-h-11 max-lg:[&_input]:text-base max-lg:[&_select]:text-base max-lg:[&_textarea]:text-base">
          <label htmlFor="producto-nombre">Nombre del producto</label>
          <Input
            id="producto-nombre"
            placeholder="Nombre"
            value={form.nombre}
            onChange={(e) => setForm({ ...form, nombre: e.target.value })}
            required
          />
          <label htmlFor="producto-descripcion">Descripción</label>
          <textarea
            id="producto-descripcion"
            placeholder="Descripción"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            value={form.descripcion}
            onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
          />
          <label htmlFor="producto-tipo_venta">Tipo de venta</label>
          <select
            id="producto-tipo_venta"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            value={form.tipo_venta}
            onChange={(e) => setForm({ ...form, tipo_venta: e.target.value as TipoVenta })}
          >
            <option value="UNIDAD">Por unidad</option>
            <option value="PESO">Por peso (kg)</option>
          </select>

          {form.tipo_venta === "UNIDAD" ? (
            <>
              <label htmlFor="producto-precio_minorista">Precio minorista por unidad (COP)</label>
              <Input
                id="producto-precio_minorista"
                placeholder="Precio minorista"
                type="number"
                value={form.precio_minorista}
                onChange={(e) => setForm({ ...form, precio_minorista: e.target.value })}
              />
              <label htmlFor="producto-precio_mayorista">Precio mayorista por unidad (COP, opcional)</label>
              <Input
                id="producto-precio_mayorista"
                placeholder="Precio mayorista"
                type="number"
                value={form.precio_mayorista}
                onChange={(e) => setForm({ ...form, precio_mayorista: e.target.value })}
              />
            </>
          ) : (
            <>
              <label htmlFor="producto-precio_por_kilo_minorista">Precio minorista por kilo (COP)</label>
              <Input
                id="producto-precio_por_kilo_minorista"
                placeholder="Precio por kg (minorista)"
                type="number"
                value={form.precio_por_kilo_minorista}
                onChange={(e) => setForm({ ...form, precio_por_kilo_minorista: e.target.value })}
              />
              <label htmlFor="producto-precio_por_kilo_mayorista">Precio mayorista por kilo (COP, opcional)</label>
              <Input
                id="producto-precio_por_kilo_mayorista"
                placeholder="Precio por kg (mayorista)"
                type="number"
                value={form.precio_por_kilo_mayorista}
                onChange={(e) => setForm({ ...form, precio_por_kilo_mayorista: e.target.value })}
              />
            </>
          )}

          <label htmlFor="producto-stock">{form.tipo_venta === "PESO" ? "Stock en kilos" : "Stock en unidades"}</label>
          <Input
            id="producto-stock"
            placeholder="Stock"
            type="number"
            value={form.stock}
            onChange={(e) => setForm({ ...form, stock: e.target.value })}
          />
          <label htmlFor="producto-id_categoria">Categoría</label>
          <select
            id="producto-id_categoria"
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
          <label htmlFor="producto-imagen_url">Enlace de imagen (opcional)</label>
          <Input
            id="producto-imagen_url"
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

          {mensaje && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800 [overflow-wrap:anywhere]">{mensaje}</p>}
          <div className="mt-2 grid gap-2 lg:flex">
            <Button type="submit" className="flex-1" disabled={guardando}>
              {guardando ? "Procesando imagen..." : editando ? "Guardar cambios" : "Crear producto"}
            </Button>
            {(editando || mostrarFormulario) && (
              <Button type="button" variant="outline" disabled={guardando} onClick={volver}>
                Cancelar
              </Button>
            )}
          </div>
        </form>
      </Card>
    </div>
  );
}
