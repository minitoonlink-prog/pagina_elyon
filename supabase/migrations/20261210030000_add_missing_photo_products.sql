insert into public.productos (
  nombre,
  stock,
  tipo_venta,
  descripcion,
  id_categoria,
  imagen_url,
  precio_mayorista,
  precio_minorista,
  precio_por_kilo_mayorista,
  precio_por_kilo_minorista,
  activo
)
select
  producto.nombre,
  0,
  'PESO'::tipo_venta_enum,
  null,
  categoria.id,
  'https://xbfjhleuiqjhmknosuhx.supabase.co/storage/v1/object/public/productos/' || producto.imagen,
  null,
  null,
  null,
  producto.precio_minorista,
  true
from (
  values
    ('Boloña Pequeña', 24000::numeric, 'bolona-pequena.jpeg', 'Charcutería'),
    ('Mortadela Tapara', 26000::numeric, 'mortadela-tapara.jpeg', 'Charcutería'),
    ('Boloña Grande', 24000::numeric, 'bolona-grande.jpeg', 'Charcutería'),
    ('Salchicha de Queso', 28000::numeric, 'salchicha-queso.jpeg', 'Charcutería'),
    ('Salchicha Frankfurt', 28000::numeric, 'salchicha-frankfurt.jpeg', 'Charcutería'),
    ('Choripan', 26000::numeric, 'choripan.jpeg', 'Charcutería'),
    ('Cuajada', 22000::numeric, 'cuajada.jpeg', 'Quesos'),
    ('Requesón', 22000::numeric, 'requeson.jpeg', 'Quesos')
) as producto(nombre, precio_minorista, imagen, categoria_nombre)
join public.categorias categoria
  on categoria.nombre = producto.categoria_nombre
where not exists (
  select 1
  from public.productos existente
  where lower(existente.nombre) = lower(producto.nombre)
);
