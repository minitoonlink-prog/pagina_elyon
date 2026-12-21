# El Elyon · Registro de migraciones manuales

Ya aplicadas manualmente en xbfjhleuiqjhmknosuhx (PostgreSQL 17.11). No ejecutar de nuevo sobre ese proyecto. El directorio manual queda fuera de las migraciones automáticas para evitar reaplicaciones. Los scripts conservan las transacciones originales. Los UUID de catálogo se generaron en destino. Una reproducción aislada genera otros UUID.

Orden y consultas del SQL Editor

1. 01_esquema.sql — fe1a0aaf-b375-4a5a-a679-1ce368b898ef. Esquema elyon con 13 tablas RLS, dos tipos de cliente y sin saldos operativos. Sin permisos de uso para anon, authenticated, service_role y authenticator.
2. 02_catalogo.sql — 56b56cac-146f-40f7-87f7-3c128cd9b86a. 16 altas minoristas. De 21 a 37 productos, 36 activos. El precio por barra no se convierte en tarifa por kilo.
3. 03_chorizos.sql — 21660c88-bdd1-4e18-8e92-c5ca23fe6057. Dos altas por kilo. Resultado observado de 39 productos, 38 activos. Las 18 altas se hicieron con imagen nula y saldo cero. No sustituir imágenes ni saldos posteriores.

## Comprobación

04_verificar.sql solo lee y permite comparar con el estado observado al aplicar. Cambios de catálogo posteriores requieren revisión. En una base desechable con roles Supabase y sin esquema elyon, ejecutar 01 y luego 05_ensayo.sql con psql -X -v ON_ERROR_STOP=1 -f por archivo. El ensayo usa datos ficticios y rollback. Las altas requieren además el esquema web previo, tipo_venta_enum, categorías activas y el catálogo inicial de 21 referencias. El repositorio carece del DDL inicial completo. No se validó una reconstrucción desde cero ni concurrencia entre sesiones independientes.

## Límites de la integración

No conectar ambas aplicaciones todavía. public.pedidos ya tiene trg_gestionar_stock. La operación privada registrar descuenta una vez y requiere pedidos con precios pactados por un servidor de confianza. Antes del corte conciliar los UUID y definir una sola ruta de descuento. Mantener Parrillero excluido y dejar Merideño Duro y Muslos y alas pendientes. No se incorporan datos del respaldo privado.
