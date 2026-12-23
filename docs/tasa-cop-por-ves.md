# Convención de tasa de cambio de la tienda

Decisión de Jender (22 de diciembre): la tasa vigente representa **COP por
un VES**. Por tanto `importe VES = importe COP / tasa`.
Con 36.5 COP por VES, 1.000 COP son 27,40 VES (redondeo de presentación).

- La tienda muestra la tasa únicamente en una cotización actual del checkout.
  Comprueba que el valor configurado sea un decimal positivo y finito. Si no
  está disponible, no inventa 36.5 ni registra un pedido con tasa inválida.
  Se comprueba nuevamente justo antes de registrar; si el cliente eligió VES
  y la tasa cambió, se actualiza el importe y se exige confirmar de nuevo.
  El pedido guarda la tasa consultada como ya lo hacía, ahora bajo convención
  COP/VES. El total almacenado sigue en COP; no altera stock ni pedidos previos.
- No se modificó el valor almacenado en `configuracion.tasa_cambio_ves`.
  La pantalla anterior lo etiquetaba en sentido contrario. Que el valor
  coincida con el dato actual del gestor debe comprobarse por su administrador
  antes de operar en VES; nunca invertirlo automáticamente ni sobrescribirlo
  por defecto.
- El historial continúa mostrando importes COP guardados. Los registros
  históricos tienen campo tasa pero no un campo de convención ni un importe
  VES cobrado verificable; no recalcular o reinterpretar datos antiguos.
  Para auditoría futura, registrar convención explícita y monto aplicado
  por operación mediante una migración aprobada, no parte de este commit.
- `supabase/manual/elyon/01_esquema.sql` es un diseño histórico separado que
  denomina su campo explícitamente `ves_por_cop` y multiplica. Si se retoma
  dicho diseño más adelante, su valor debe ser recíproco (1/tasa COP/VES) o
  rediseñarse con migración explícita; no modificarlo ni aplicarlo ahora.
- Este cambio no resuelve aún la atomicidad del checkout ni la actualización
  concurrente de tasa entre consulta e INSERT. El prototipo transaccional
  posterior debe validar tasa y precios dentro de la misma transacción.
