# Respaldo manual de la sincronización de Elión

**Fecha de exportación:** 21 de diciembre de 2026 (Colombia). Las 12 definiciones SQL se compararon con los valores de integridad de la exportación de Supabase.

- La tienda lee `public.productos`; el gestor Java usa `gestor_elyon.productos`.
- El alta y los precios viajan del gestor a la web sin cambiar las fotos. El stock de los productos vinculados se actualiza en ambos sentidos. El pedido web descuenta al confirmar y repone al cancelar una reserva válida.
- La protección del estado de los pedidos se respalda por separado en `supabase/migrations/20261222015400_proteger_estados_pedidos.sql`.

## Si hace falta restaurar

1. En una copia de prueba comprueba que ya existen ambos esquemas, tablas de productos, roles y vínculos `id_web`. Revisa también que el par del piloto de Choripán corresponda a esta instancia: el SQL exportado conserva los identificadores de ese producto.
2. Restaura primero la tabla privada `gestor_elyon.catalogo_web_nuevos` y sus vínculos desde un respaldo privado autorizado. El archivo público **no** contiene filas, saldos, pedidos, datos de clientes ni credenciales. Si se perdieron los vínculos, reconstruye el cruce por `id_web` solo después de conciliar cada saldo; no copies ni sumes cantidades por suposición.
3. Ejecuta `inventario_compartido.sql` sobre la copia. El script restaura las reglas, no reconcilia el inventario. Antes de aplicar a producción, compara saldos, valida permisos y prueba una confirmación y una cancelación reversibles. No desactives RLS ni expongas el esquema privado.
