-- Elion: live stock/catalog synchronization rules, backed up from Supabase.
-- Manual recovery only; NOT a database snapshot or a migration to run blindly.
-- Restores six functions and six triggers. Does not reset stock, prices or orders.
-- The public and gestor schemas, their product tables, and existing roles must exist.
-- Review README.md for the private product mapping before restoring.
begin;
set local lock_timeout = '4s';
lock table public.productos, gestor_elyon.productos in share row exclusive mode;

create table if not exists gestor_elyon.catalogo_web_nuevos (
  gestor_id integer primary key references gestor_elyon.productos(id),
  web_id uuid not null unique references public.productos(id)
);
alter table gestor_elyon.catalogo_web_nuevos enable row level security;
revoke all on gestor_elyon.catalogo_web_nuevos from public, anon, authenticated, service_role,
  authenticator, gestor_elyon_admin, gestor_elyon_caja;

CREATE OR REPLACE FUNCTION gestor_elyon.catalogo_actualizar_web()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare w public.productos%rowtype; pasar_precio boolean; pasar_stock boolean;
begin
  if new.id_web is distinct from old.id_web then raise exception 'No cambies el vínculo web manualmente'; end if;
  if new.id_web is null then return new; end if;
  if new.tipo_venta is distinct from old.tipo_venta then raise exception 'No se puede cambiar la unidad de venta de un producto publicado'; end if;
  pasar_stock := new.stock is distinct from old.stock and exists (
    select from gestor_elyon.catalogo_web_nuevos where gestor_id=new.id and web_id=new.id_web);
  pasar_precio := case when new.tipo_venta='PESO' then new.precio_por_kilo is distinct from old.precio_por_kilo else new.precio is distinct from old.precio end
    or new.precio_al_mayor is distinct from old.precio_al_mayor;
  if not pasar_stock and not pasar_precio then return new; end if;
  select * into strict w from public.productos where id=new.id_web for no key update nowait;
  if w.tipo_venta::text<>new.tipo_venta then raise exception 'La unidad de venta no coincide con la web'; end if;
  if pasar_precio and coalesce(case when new.tipo_venta='PESO' then new.precio_por_kilo else new.precio end,0)<=0 then raise exception 'El precio minorista debe ser mayor a cero'; end if;
  if pasar_stock and new.tipo_venta='UNIDAD' and new.stock<>trunc(new.stock) then raise exception 'El stock por unidad debe ser entero'; end if;
  if pasar_precio or (pasar_stock and w.stock is distinct from new.stock) then
    update public.productos set
      stock=case when pasar_stock then new.stock else w.stock end,
      precio_minorista=case when pasar_precio and new.tipo_venta='UNIDAD' then new.precio else w.precio_minorista end,
      precio_mayorista=case when pasar_precio and new.tipo_venta='UNIDAD' then nullif(new.precio_al_mayor,0) else w.precio_mayorista end,
      precio_por_kilo_minorista=case when pasar_precio and new.tipo_venta='PESO' then new.precio_por_kilo else w.precio_por_kilo_minorista end,
      precio_por_kilo_mayorista=case when pasar_precio and new.tipo_venta='PESO' then nullif(new.precio_al_mayor,0) else w.precio_por_kilo_mayorista end
    where id=w.id;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION gestor_elyon.catalogo_alta_web()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare cat uuid; nombre_llave text;
begin
  if new.id_web is not null then
    -- Allow an unchanged re-import of an already linked item to reach ON CONFLICT;
    -- never let the insert path attach an arbitrary existing web product.
    if exists (select from gestor_elyon.productos where id_web=new.id_web) then return new; end if;
    raise exception 'No se puede dar de alta usando un vínculo web manual';
  end if;
  nombre_llave := translate(lower(regexp_replace(btrim(new.nombre),'[[:space:]]+',' ','g')), 'áéíóúü', 'aeiouu');
  perform pg_advisory_xact_lock(hashtextextended('gestor_elyon.catalogo:'||nombre_llave,0));
  if exists (select from public.productos p where translate(lower(regexp_replace(btrim(p.nombre),'[[:space:]]+',' ','g')), 'áéíóúü', 'aeiouu')=nombre_llave) then
    raise exception 'Ya existe un producto con ese nombre en la web; revisa el vínculo antes de darlo de alta';
  end if;
  select id into strict cat from public.categorias c where c.activo and c.nombre=case new.categoria
    when 'Charcuteria' then 'Charcutería' when 'Pollo' then 'Pollo' when 'Quesos' then 'Quesos' end;
  if coalesce(case when new.tipo_venta='PESO' then new.precio_por_kilo else new.precio end,0)<=0 then
    raise exception 'El precio minorista debe ser mayor a cero para publicar';
  end if;
  if new.tipo_venta='UNIDAD' and new.stock<>trunc(new.stock) then raise exception 'El stock por unidad debe ser entero'; end if;
  insert into public.productos(nombre,descripcion,id_categoria,tipo_venta,stock,activo,
    precio_minorista,precio_mayorista,precio_por_kilo_minorista,precio_por_kilo_mayorista)
  values (new.nombre,new.descripcion,cat,new.tipo_venta::public.tipo_venta_enum,new.stock,new.activo,
    case when new.tipo_venta='UNIDAD' then new.precio end,
    case when new.tipo_venta='UNIDAD' then nullif(new.precio_al_mayor,0) end,
    case when new.tipo_venta='PESO' then new.precio_por_kilo end,
    case when new.tipo_venta='PESO' then nullif(new.precio_al_mayor,0) end)
  returning id into new.id_web;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION gestor_elyon.catalogo_registrar_vinculo()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
begin
  insert into gestor_elyon.catalogo_web_nuevos(gestor_id,web_id) values(new.id,new.id_web);
  return new;
end $function$;

CREATE OR REPLACE FUNCTION gestor_elyon.catalogo_stock_desde_web()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare g gestor_elyon.productos%rowtype; gid integer;
begin
  select gestor_id into gid from gestor_elyon.catalogo_web_nuevos where web_id=old.id;
  if not found then return new; end if;
  if new.tipo_venta is distinct from old.tipo_venta then raise exception 'No se puede cambiar la unidad de un artículo vinculado al gestor'; end if;
  if new.stock is not distinct from old.stock then return new; end if;
  if new.stock<'0'::numeric or new.stock>='Infinity'::numeric or (new.tipo_venta::text='UNIDAD' and new.stock<>trunc(new.stock)) then
    raise exception 'Saldo no válido para el catálogo compartido';
  end if;
  select * into strict g from gestor_elyon.productos where id=gid for no key update nowait;
  if g.id_web is distinct from new.id or g.tipo_venta<>new.tipo_venta::text then raise exception 'Vínculo de inventario incorrecto'; end if;
  if g.stock is distinct from new.stock then update gestor_elyon.productos set stock=new.stock where id=gid; end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION gestor_elyon.choripan_desde_gestor()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare actual public.productos%rowtype;
begin
  if new.id <> 5 or new.id_web is distinct from '7af50d9c-2d33-4076-8b8a-5f2c363e63dc'::uuid or new.tipo_venta <> 'PESO' then
    raise exception 'No se puede modificar el vínculo o la unidad del Choripán';
  end if;
  if new.stock is not distinct from old.stock and new.precio_por_kilo is not distinct from old.precio_por_kilo
     and new.precio_al_mayor is not distinct from old.precio_al_mayor then return new; end if;
  select * into strict actual from public.productos where id = new.id_web for no key update nowait;
  if actual.tipo_venta::text <> 'PESO' then raise exception 'Unidad web incorrecta para Choripán'; end if;
  if (old.stock is distinct from new.stock and actual.stock is distinct from new.stock)
     or (old.precio_por_kilo is distinct from new.precio_por_kilo and actual.precio_por_kilo_minorista is distinct from new.precio_por_kilo)
     or (old.precio_al_mayor is distinct from new.precio_al_mayor and actual.precio_por_kilo_mayorista is distinct from new.precio_al_mayor) then
    update public.productos set
      stock = case when old.stock is distinct from new.stock then new.stock else actual.stock end,
      precio_por_kilo_minorista = case when old.precio_por_kilo is distinct from new.precio_por_kilo then new.precio_por_kilo else actual.precio_por_kilo_minorista end,
      precio_por_kilo_mayorista = case when old.precio_al_mayor is distinct from new.precio_al_mayor then new.precio_al_mayor else actual.precio_por_kilo_mayorista end
    where id = actual.id;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION gestor_elyon.choripan_desde_web()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare actual gestor_elyon.productos%rowtype;
begin
  if new.id is distinct from '7af50d9c-2d33-4076-8b8a-5f2c363e63dc'::uuid or new.tipo_venta::text <> 'PESO' then
    raise exception 'No se puede modificar el vínculo o la unidad del Choripán';
  end if;
  if new.stock is not distinct from old.stock then return new; end if;
  if new.stock < 0 or new.stock >= 'Infinity'::numeric or new.stock <> round(new.stock,3) then
    raise exception 'Stock inválido para Choripán: debe expresarse en kilos con hasta tres decimales';
  end if;
  select * into strict actual from gestor_elyon.productos where id=5 for no key update nowait;
  if actual.id_web is distinct from new.id or actual.tipo_venta <> 'PESO' then raise exception 'Vínculo del Choripán inválido'; end if;
  if actual.stock is distinct from new.stock then
    update gestor_elyon.productos set stock=new.stock where id=actual.id;
  end if;
  return new;
end $function$;

revoke all on function gestor_elyon.catalogo_actualizar_web(),
  gestor_elyon.catalogo_alta_web(),
  gestor_elyon.catalogo_registrar_vinculo(),
  gestor_elyon.catalogo_stock_desde_web(),
  gestor_elyon.choripan_desde_gestor(),
  gestor_elyon.choripan_desde_web() from public, anon, authenticated, service_role, authenticator;

CREATE OR REPLACE TRIGGER catalogo_actualizar_web AFTER UPDATE OF id_web, tipo_venta, stock, precio, precio_por_kilo, precio_al_mayor ON gestor_elyon.productos FOR EACH ROW WHEN ((old.id <> 5)) EXECUTE FUNCTION gestor_elyon.catalogo_actualizar_web();

CREATE OR REPLACE TRIGGER catalogo_alta_web BEFORE INSERT ON gestor_elyon.productos FOR EACH ROW EXECUTE FUNCTION gestor_elyon.catalogo_alta_web();

CREATE OR REPLACE TRIGGER catalogo_registrar_vinculo AFTER INSERT ON gestor_elyon.productos FOR EACH ROW EXECUTE FUNCTION gestor_elyon.catalogo_registrar_vinculo();

CREATE OR REPLACE TRIGGER catalogo_stock_desde_web AFTER UPDATE OF stock, tipo_venta ON public.productos FOR EACH ROW EXECUTE FUNCTION gestor_elyon.catalogo_stock_desde_web();

CREATE OR REPLACE TRIGGER sincronizar_choripan_gestor AFTER UPDATE OF id, id_web, tipo_venta, stock, precio_por_kilo, precio_al_mayor ON gestor_elyon.productos FOR EACH ROW WHEN ((old.id = 5)) EXECUTE FUNCTION gestor_elyon.choripan_desde_gestor();

CREATE OR REPLACE TRIGGER sincronizar_choripan_web AFTER UPDATE OF id, tipo_venta, stock ON public.productos FOR EACH ROW WHEN ((old.id = '7af50d9c-2d33-4076-8b8a-5f2c363e63dc'::uuid)) EXECUTE FUNCTION gestor_elyon.choripan_desde_web();

commit;
