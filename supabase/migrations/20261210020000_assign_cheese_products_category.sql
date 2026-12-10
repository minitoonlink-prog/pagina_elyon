update public.productos p
set id_categoria = c.id
from public.categorias c
where c.nombre = 'Quesos'
  and p.nombre in ('Duro Prensado', 'Merideño')
  and p.activo = true
  and p.id_categoria is distinct from c.id;
