-- Keep the order lifecycle in the database; older clients must obey it too.
begin;
set local lock_timeout = '4s';
lock table public.pedidos in share row exclusive mode;

create or replace function public.gestionar_stock_pedido() returns trigger
language plpgsql security definer set search_path = pg_catalog as $estado_elyon$
declare
  saldo_historial bigint;
  partida record;
  hay_partidas boolean := false;
begin
  if tg_op = 'INSERT' then
    if new.estado::text is distinct from 'pendiente' then
      raise exception using errcode='23514', message='Un pedido nuevo debe comenzar pendiente.';
    end if;
    return new;
  end if;

  if new.estado is not distinct from old.estado then return new; end if;
  if not coalesce((old.estado::text='pendiente' and new.estado::text in ('confirmado','cancelado'))
       or (old.estado::text='confirmado' and new.estado::text in ('enviado','cancelado'))
       or (old.estado::text='enviado' and new.estado::text in ('entregado','cancelado')),false) then
    raise exception using errcode='23514', message=format('No se puede cambiar el pedido de %s a %s.',old.estado,new.estado);
  end if;

  select coalesce(sum(case
    when estado_anterior::text='pendiente' and estado_nuevo::text='confirmado' then 1
    when estado_anterior::text in ('confirmado','enviado','entregado') and estado_nuevo::text='cancelado' then -1
    else 0 end),0) into saldo_historial
    from public.pedido_estado_historial where id_pedido=old.id;
  if saldo_historial <> (case when old.estado::text='pendiente' then 0 else 1 end) then
    raise exception using errcode='23514', message='El historial de inventario de este pedido requiere revisión antes de cambiar su estado.';
  end if;

  if new.estado::text='confirmado' or (new.estado::text='cancelado' and old.estado::text in ('confirmado','enviado')) then
    if exists (select from public.detalle_pedido where id_pedido=old.id and
       (id_producto is null or cantidad is null or cantidad<=0 or cantidad>='Infinity'::numeric)) then
      raise exception using errcode='23514', message='El pedido tiene un producto o una cantidad no válida.';
    end if;
    for partida in select id_producto, sum(cantidad) as cantidad from public.detalle_pedido
       where id_pedido=old.id group by id_producto order by id_producto loop
      hay_partidas := true;
      if new.estado::text='confirmado' then
        update public.productos set stock=stock-partida.cantidad
          where id=partida.id_producto and activo and stock>=partida.cantidad;
        if not found then raise exception using errcode='23514', message='Stock insuficiente o producto inactivo. El pedido sigue pendiente.'; end if;
      else
        update public.productos set stock=stock+partida.cantidad where id=partida.id_producto;
        if not found then raise exception using errcode='23514', message='No se encontró un producto para devolver al inventario.'; end if;
      end if;
    end loop;
    if not hay_partidas then raise exception using errcode='23514', message='El pedido no tiene productos registrados.'; end if;
  end if;
  return new;
end;
$estado_elyon$;

create or replace trigger trg_pedido_estado_inicial
before insert on public.pedidos for each row
execute function public.gestionar_stock_pedido();
commit;
