-- PROTOTIPO REVISABLE: no ejecutar contra producción sin comprobar el esquema real,
-- las políticas y la estrategia de transición. No modifica el stock ni pedidos existentes.
begin;

create schema if not exists elyon_checkout;
revoke all on schema elyon_checkout from public, anon, authenticated;

create table if not exists elyon_checkout.solicitudes (
  cliente_id uuid not null,
  solicitud_id uuid not null,
  hash_payload bytea not null,
  pedido_id uuid unique references public.pedidos(id) on delete set null,
  creado_en timestamptz not null default now(),
  primary key (cliente_id, solicitud_id)
);
revoke all on table elyon_checkout.solicitudes from public, anon, authenticated;
alter table elyon_checkout.solicitudes enable row level security;

-- La identidad y precios se obtienen de la base. El precio esperado solo sirve
-- para rechazar carritos viejos o manipulados; nunca fija el precio de la venta.
create or replace function public.crear_pedido_atomico(
  p_solicitud_id uuid,
  p_payload jsonb
) returns uuid
language plpgsql
security definer
set search_path = pg_catalog
as $checkout$
declare
  v_cliente uuid := auth.uid();
  v_tipo_cliente text;
  v_activo boolean;
  v_hash bytea;
  v_existente elyon_checkout.solicitudes%rowtype;
  v_nueva boolean;
  v_pedido uuid;
  v_linea jsonb;
  v_detalles jsonb := '[]'::jsonb;
  v_ids uuid[] := array[]::uuid[];
  v_id uuid;
  v_prod public.productos%rowtype;
  v_cantidad numeric;
  v_cantidad_esperada numeric;
  v_precio numeric;
  v_precio_esperado numeric;
  v_subtotal numeric;
  v_total numeric := 0;
  v_tasa numeric;
  v_tasa_esperada numeric;
  v_moneda public.pedidos.moneda_pago%type;
  v_metodo public.pedidos.metodo_pago%type;
  v_direccion text;
  v_observaciones text;
begin
  if v_cliente is null then
    raise exception using errcode='42501', message='Debes iniciar sesión.';
  end if;
  -- Bloqueo compartido: el tipo de cliente no cambia a mitad de la operación.
  select activo, tipo_cliente::text into v_activo, v_tipo_cliente
    from public.perfiles where id=v_cliente for share;
  if not found or v_activo is distinct from true
     or coalesce(v_tipo_cliente,'') not in ('minorista','mayorista') then
    raise exception using errcode='42501', message='Cuenta no habilitada para realizar pedidos.';
  end if;
  if p_solicitud_id is null or jsonb_typeof(p_payload) is distinct from 'object'
     or octet_length(p_payload::text)>65536
     or p_payload - array['items','direccion_entrega','observaciones','metodo_pago','moneda_pago','tasa_cambio_esperada'] <> '{}'::jsonb
     or jsonb_typeof(p_payload->'items') is distinct from 'array' then
    raise exception using errcode='22023', message='Solicitud no válida.';
  end if;
  if jsonb_array_length(p_payload->'items') not between 1 and 100 then
    raise exception using errcode='22023', message='El carrito debe contener entre 1 y 100 productos.';
  end if;

  -- La unicidad impide dos ejecuciones para un mismo cliente/clave. La inserción
  -- espera si otra transacción ya está creando el pedido. Cualquier error posterior
  -- revierte la fila, el encabezado y todos los detalles en la misma transacción.
  v_hash := sha256(convert_to(p_payload::text,'UTF8'));
  insert into elyon_checkout.solicitudes(cliente_id,solicitud_id,hash_payload)
    values(v_cliente,p_solicitud_id,v_hash)
    on conflict(cliente_id,solicitud_id) do nothing;
  v_nueva := found;

  if not v_nueva then
    select * into v_existente from elyon_checkout.solicitudes
      where cliente_id=v_cliente and solicitud_id=p_solicitud_id for update;
    if not found then
      raise exception using errcode='40001', message='Conflicto concurrente; reintenta con la misma solicitud.';
    end if;
    if v_existente.hash_payload is distinct from v_hash then
      raise exception using errcode='22023', message='La solicitud ya fue usada para datos diferentes.';
    end if;
    if v_existente.pedido_id is null then
      raise exception using errcode='23514', message='El pedido de esta solicitud ya no está disponible.';
    end if;
    return v_existente.pedido_id;
  end if;

  if jsonb_typeof(p_payload->'direccion_entrega') is distinct from 'string'
     or length(btrim(p_payload->>'direccion_entrega')) not between 5 and 500
     or (p_payload ? 'observaciones' and jsonb_typeof(p_payload->'observaciones') not in ('string','null'))
     or length(coalesce(p_payload->>'observaciones',''))>1000
     or coalesce(p_payload->>'metodo_pago','') not in ('efectivo','tarjeta','transferencia')
     or coalesce(p_payload->>'moneda_pago','') not in ('COP','VES') then
    raise exception using errcode='22023', message='Revisa los datos de entrega y pago.';
  end if;
  v_direccion := p_payload->>'direccion_entrega';
  v_observaciones := nullif(p_payload->>'observaciones','');
  v_metodo := p_payload->>'metodo_pago';
  v_moneda := p_payload->>'moneda_pago';

  -- El checkout anterior almacenaba la tasa vigente también en pedidos COP.
  -- No confiar en la tasa de respaldo del navegador.
  select valor::numeric into v_tasa
    from public.configuracion where clave='tasa_cambio_ves' for share;
  if not found or v_tasa is null or v_tasa<=0 or v_tasa>='Infinity'::numeric then
    raise exception using errcode='23514', message='La tasa de cambio no está disponible.';
  end if;
  if v_moneda::text='VES' then
    if jsonb_typeof(p_payload->'tasa_cambio_esperada') is distinct from 'number' then
      raise exception using errcode='22023', message='El importe en bolívares requiere una tasa confirmada.';
    end if;
    v_tasa_esperada := (p_payload->>'tasa_cambio_esperada')::numeric;
    if v_tasa_esperada is distinct from v_tasa then
      raise exception using errcode='23514', message='La tasa de cambio cambió. Revisa el total antes de enviar.';
    end if;
  end if;

  -- Orden estable de bloqueo de productos. No se separa ni cobra stock aquí.
  -- El disparador existente sigue descontándolo únicamente al confirmar.
  for v_linea in
    select value from jsonb_array_elements(p_payload->'items') order by value->>'id_producto'
  loop
    if jsonb_typeof(v_linea) is distinct from 'object'
       or v_linea - array['id_producto','cantidad','tipo_venta','precio_unitario_esperado'] <> '{}'::jsonb
       or jsonb_typeof(v_linea->'id_producto') is distinct from 'string'
       or jsonb_typeof(v_linea->'cantidad') is distinct from 'number'
       or jsonb_typeof(v_linea->'precio_unitario_esperado') is distinct from 'number'
       or coalesce(v_linea->>'tipo_venta','') not in ('PESO','UNIDAD') then
      raise exception using errcode='22023', message='Un producto del carrito tiene datos no válidos.';
    end if;
    v_id := (v_linea->>'id_producto')::uuid;
    -- El carrito real agrupa cada referencia; rechazar duplicados evita dividir
    -- cantidades para superar el stock o eludir reglas de precio.
    if v_id=any(v_ids) then
      raise exception using errcode='22023', message='El carrito contiene un producto repetido.';
    end if;
    v_ids := array_append(v_ids,v_id);
    v_cantidad_esperada := (v_linea->>'cantidad')::numeric;
    if v_cantidad_esperada<=0 or v_cantidad_esperada>='Infinity'::numeric then
      raise exception using errcode='22023', message='La cantidad debe ser positiva y finita.';
    end if;
    select * into v_prod from public.productos where id=v_id for share;
    if not found or v_prod.activo is distinct from true then
      raise exception using errcode='23514', message='Un producto está agotado o no disponible.';
    end if;
    if v_prod.tipo_venta::text is distinct from v_linea->>'tipo_venta' then
      raise exception using errcode='23514', message='Cambió el tipo de venta. Revisa el carrito.';
    end if;
    if v_prod.tipo_venta::text='PESO' then
      -- La UI convierte gramos o monto a kilos de gramos enteros. Se acepta
      -- únicamente esa precisión; el adaptador debe normalizar sumas de JS.
      if v_cantidad_esperada<>round(v_cantidad_esperada,3) then
        raise exception using errcode='22023', message='El peso debe expresarse en gramos enteros.';
      end if;
      v_cantidad := v_cantidad_esperada;
      v_precio := case when v_tipo_cliente='mayorista' then v_prod.precio_por_kilo_mayorista else v_prod.precio_por_kilo_minorista end;
    else
      if v_cantidad_esperada<>trunc(v_cantidad_esperada) then
        raise exception using errcode='22023', message='La venta por unidad requiere una cantidad entera.';
      end if;
      v_cantidad := v_cantidad_esperada;
      v_precio := case when v_tipo_cliente='mayorista' then v_prod.precio_mayorista else v_prod.precio_minorista end;
    end if;
    if v_prod.stock is null or v_prod.stock>='Infinity'::numeric or v_prod.stock<v_cantidad then
      raise exception using errcode='23514', message='Stock insuficiente. Revisa el carrito.';
    end if;
    if v_precio is null or v_precio<=0 or v_precio>='Infinity'::numeric then
      raise exception using errcode='23514', message='El producto no tiene un precio disponible para tu tipo de cliente.';
    end if;
    v_precio_esperado := (v_linea->>'precio_unitario_esperado')::numeric;
    if v_precio_esperado is distinct from v_precio then
      raise exception using errcode='23514', message='El precio cambió. Revisa el carrito antes de enviar.';
    end if;
    v_subtotal := round(v_cantidad*v_precio,2);
    v_total := v_total + v_subtotal;
    v_detalles := v_detalles || jsonb_build_array(jsonb_build_object(
      'id_producto',v_id,'nombre_producto',v_prod.nombre,'cantidad',v_cantidad,
      'precio_unitario',v_precio,'subtotal',v_subtotal));
  end loop;
  if v_total<=0 then
    raise exception using errcode='22023', message='El total del pedido no es válido.';
  end if;
  -- La UI anterior guardaba impuestos y envío en cero; preservar esta regla.
  insert into public.pedidos(id_cliente,subtotal,impuestos,costo_envio,total,moneda_pago,
    tasa_cambio,direccion_entrega,observaciones,metodo_pago,estado)
  values(v_cliente,v_total,0,0,v_total,v_moneda,v_tasa,v_direccion,v_observaciones,v_metodo,'pendiente')
  returning id into v_pedido;
  insert into public.detalle_pedido(id_pedido,id_producto,nombre_producto,cantidad,precio_unitario,subtotal)
    select v_pedido,d.id_producto,d.nombre_producto,d.cantidad,d.precio_unitario,d.subtotal
      from jsonb_to_recordset(v_detalles) as d(id_producto uuid,nombre_producto text,cantidad numeric,
        precio_unitario numeric,subtotal numeric);
  -- Próxima fase: insertar un evento de outbox aquí, con UNIQUE(pedido_id,tipo),
  -- únicamente una vez que encabezado y detalles existan. Aún no hay notificaciones.
  update elyon_checkout.solicitudes set pedido_id=v_pedido
    where cliente_id=v_cliente and solicitud_id=p_solicitud_id;
  return v_pedido;
end;
$checkout$;

revoke all on function public.crear_pedido_atomico(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.crear_pedido_atomico(uuid,jsonb) to authenticated;

-- Permite recuperar el folio tras perder la respuesta o recargar la página.
-- NULL significa que no hay una solicitud comprometida visible todavía: NO
-- prueba que otro intento concurrente no vaya a confirmarse.
create or replace function public.consultar_solicitud_pedido(p_solicitud_id uuid)
returns uuid language plpgsql stable security definer set search_path=pg_catalog
as $consulta$
declare
  v_cliente uuid := auth.uid();
  v_pedido uuid;
begin
  if v_cliente is null or not exists (
    select from public.perfiles where id=v_cliente and activo is true
  ) then
    raise exception using errcode='42501', message='Cuenta no habilitada.';
  end if;
  if p_solicitud_id is null then
    raise exception using errcode='22023', message='Solicitud no válida.';
  end if;
  select pedido_id into v_pedido from elyon_checkout.solicitudes
    where cliente_id=v_cliente and solicitud_id=p_solicitud_id;
  if found and v_pedido is null then
    raise exception using errcode='23514', message='El pedido de esta solicitud ya no está disponible.';
  end if;
  return v_pedido;
end;
$consulta$;
revoke all on function public.consultar_solicitud_pedido(uuid) from public, anon, authenticated;
grant execute on function public.consultar_solicitud_pedido(uuid) to authenticated;
commit;
