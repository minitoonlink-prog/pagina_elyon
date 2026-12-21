-- Comparación con la publicación inicial. No corrige ni modifica datos.
begin read only;
-- Se esperaban 13 tablas, todas con RLS, y cero roles con USAGE.
select count(*) tablas, count(*) filter (where relrowsecurity) con_rls
from pg_class where relnamespace='elyon'::regnamespace and relkind='r';
select rolname from pg_roles
where rolname in ('anon','authenticated','service_role','authenticator')
  and has_schema_privilege(rolname,'elyon','USAGE');
-- Se esperaban 39 referencias y 38 activas justo después de las altas.
select count(*) total, count(*) filter (where activo) activas from public.productos;
-- Cero filas indica coincidencia con las 18 altas. Revisar cambios posteriores manualmente.
with esperado(nombre,cop,categoria) as (values
  ('Fiambre',24000,'Charcutería'),
  ('Chuleta',26000,'Charcutería'),
  ('Tocineta',50000,'Charcutería'),
  ('Huesito',10000,'Charcutería'),
  ('Costilla',25000,'Charcutería'),
  ('Lomo',45000,'Charcutería'),
  ('Selva Negra (Tender)',45000,'Charcutería'),
  ('Mozarela',22000,'Quesos'),
  ('Mozarela Amarillo',24000,'Quesos'),
  ('Cheddar Amarillo',27000,'Quesos'),
  ('Pardito (Amarillo)',38000,'Quesos'),
  ('Gouda (Amarillo)',42000,'Quesos'),
  ('Americano / Muster',45000,'Quesos'),
  ('Edam',47000,'Quesos'),
  ('Tipo Paisa',25000,'Quesos'),
  ('Pechuga',16300,'Pollo'),
  ('Chorizo de ajo',26000,'Charcutería'),
  ('Chorizo argentino',26000,'Charcutería')
)
select e.nombre,count(p.id) coincidencias
from esperado e
left join public.productos p on lower(trim(p.nombre))=lower(e.nombre)
left join public.categorias c on c.id=p.id_categoria
group by e.nombre,e.cop,e.categoria
having count(p.id)<>1 or count(*) filter (where
  p.nombre=e.nombre and c.nombre=e.categoria and c.activo and p.activo
  and p.tipo_venta='PESO' and p.stock=0 and p.imagen_url is null
  and p.precio_minorista is null and p.precio_mayorista is null
  and p.precio_por_kilo_minorista=e.cop
  and p.precio_por_kilo_mayorista is not distinct from
      (case when e.nombre in ('Chorizo de ajo','Chorizo argentino') then 24000 end)
)<>1;
rollback;
