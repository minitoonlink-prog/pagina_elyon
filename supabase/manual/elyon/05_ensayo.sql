-- Solo para una base desechable con 01_esquema.sql y sin operaciones previas.
begin;
set local search_path=elyon,pg_catalog;
do $$
declare
  p uuid:=gen_random_uuid(); a uuid:=gen_random_uuid();
  x uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
  v uuid:=gen_random_uuid(); k uuid:=gen_random_uuid();
begin
  insert into producto values(p,null,'Prueba',null,'KG');
  insert into saldo(producto) values(p);
  insert into presentacion values(x,p,'KG');
  insert into pedido(id,tipo) values(b,'minorista');
  insert into pedido_linea values(b,1,x,250,null,22000,5500);
  perform registrar(k,a,'entrada','inicio',p,1);
  perform registrar(k,a,'entrada','inicio',p,1);
  perform registrar(gen_random_uuid(),a,'salida','retiro',p,0.1);
  perform registrar(gen_random_uuid(),a,'ajuste','conteo',p,0.1);
  perform registrar(v,a,'venta','prueba',b,null,'VES',55,0.01);
  perform registrar(v,a,'venta','prueba',b,null,'VES',55,0.01);
  begin
    perform registrar(gen_random_uuid(),a,'salida','exceso',p,1);
    raise exception 'sobregiro';
  exception when sqlstate 'P1001' then null;
  end;
  perform cerrar(array[v]);
  if cerrar(array[v])<>0 or not exists(select from historial where id=v)
     or not exists(select from ventas_dia((select (fecha at time zone 'America/Caracas')::date from operacion where id=v),'America/Caracas') where id=v)
  then raise exception 'cierre'; end if;
  if (select cantidad from saldo where producto=p) is distinct from 0.750
     or (select count(*) from movimiento)<>4
     or (select count(*) from operacion)<>4
     or not exists(select from ventas where id=v and cerrada_en is not null and moneda='VES' and ves_por_cop=0.01 and monto=55)
     or not exists(select from venta_linea where venta=v and cantidad=250 and importe_cop=5500 and precio_cop=22000)
  then raise exception 'Prueba fallida'; end if;
end $$;
rollback;
-- Debe devolver cero tras revertir las filas ficticias.
select count(*) operaciones_restantes from elyon.operacion;
