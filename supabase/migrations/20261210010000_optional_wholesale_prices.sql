alter table public.productos
drop constraint if exists chk_precio_segun_tipo_venta;

alter table public.productos
add constraint chk_precio_segun_tipo_venta
check (
  (tipo_venta = 'UNIDAD'::tipo_venta_enum and precio_minorista is not null)
  or (
    tipo_venta = 'PESO'::tipo_venta_enum
    and precio_por_kilo_minorista is not null
  )
);
