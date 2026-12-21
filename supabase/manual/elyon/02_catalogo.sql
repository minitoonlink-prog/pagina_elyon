begin;
set local lock_timeout='3s';
lock table public.productos in share row exclusive mode;
do $$declare n integer; begin
if (select count(*) from public.productos)<>21 then raise exception 'Revisar catalogo';end if;
insert into public.productos(nombre,stock,tipo_venta,id_categoria,imagen_url,precio_por_kilo_minorista,precio_por_kilo_mayorista,precio_minorista,precio_mayorista,activo)
select x.nombre,0,'PESO'::public.tipo_venta_enum,c.id,null,x.cop,null,null,null,true from (values
('Fiambre',24000,'Charcutería'),('Chuleta',26000,'Charcutería'),('Tocineta',50000,'Charcutería'),('Huesito',10000,'Charcutería'),('Costilla',25000,'Charcutería'),('Lomo',45000,'Charcutería'),('Selva Negra (Tender)',45000,'Charcutería'),
('Mozarela',22000,'Quesos'),('Mozarela Amarillo',24000,'Quesos'),('Cheddar Amarillo',27000,'Quesos'),('Pardito (Amarillo)',38000,'Quesos'),('Gouda (Amarillo)',42000,'Quesos'),('Americano / Muster',45000,'Quesos'),('Edam',47000,'Quesos'),('Tipo Paisa',25000,'Quesos'),('Pechuga',16300,'Pollo')) x(nombre,cop,categoria) join public.categorias c on c.nombre=x.categoria and c.activo where not exists(select from public.productos p where lower(trim(p.nombre))=lower(x.nombre));
get diagnostics n=row_count;
if n<>16 or (select count(*) from public.productos where activo and stock=0 and imagen_url is null and tipo_venta='PESO' and precio_por_kilo_minorista>0 and precio_por_kilo_mayorista is null)<>16 then raise exception 'Altas incompletas';end if;end$$;
commit;
