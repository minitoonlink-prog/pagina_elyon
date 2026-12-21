begin;
set local lock_timeout='3s';
lock table public.productos in share row exclusive mode;
do $$declare n integer;begin
if exists(select from public.productos p where concat_ws(' ',p.nombre,p.descripcion,p.imagen_url) ~* '(ajo|argentin|garlic|ajillo|argentino)') then raise exception 'Revisar equivalencia';end if;
insert into public.productos(nombre,stock,tipo_venta,id_categoria,imagen_url,precio_por_kilo_minorista,precio_por_kilo_mayorista,precio_minorista,precio_mayorista,activo)
select v.nombre,0,'PESO'::public.tipo_venta_enum,c.id,null,26000,24000,null,null,true from (values ('Chorizo de ajo'),('Chorizo argentino')) v(nombre) cross join public.categorias c where c.nombre='Charcutería' and c.activo;
get diagnostics n=row_count;
if n<>2 then raise exception 'Revisar categoria';end if;end$$;
commit;
