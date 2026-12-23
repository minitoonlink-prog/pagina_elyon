# Prototipo local: checkout atómico e idempotente

**No es una migración activa.** El SQL está fuera de `supabase/migrations/`.
No se aplicó a Supabase, no se cambió el checkout publicado y no se envían
notificaciones. La fuente es la tienda después de PR #7; todas las pruebas usan
PostgreSQL embebido con tablas y datos ficticios.

## Problema y contrato propuesto

`Checkout.tsx` crea primero `pedidos`, luego `detalle_pedido`. Un error
en la segunda llamada puede dejar un pedido sin líneas; perder la respuesta
permite repetir una compra. Un trigger al insertar encabezado avisaría antes
de saber si el pedido está completo.

La RPC autenticada `public.crear_pedido_atomico(uuid,jsonb)` crea encabezado,
detalles y referencia de solicitud en una sola transacción, devolviendo UUID.
El servidor obtiene el cliente desde `auth.uid()` y el perfil activo/tipo
de cliente; usa nombre, precio, tipo de venta y stock vigentes.

Ejemplo de argumentos ficticios:

```json
{
  "p_solicitud_id": "77777777-7777-4777-8777-000000000001",
  "p_payload": {
    "items": [
      {
        "id_producto": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        "cantidad": 0.125,
        "tipo_venta": "PESO",
        "precio_unitario_esperado": 26000
      }
    ],
    "direccion_entrega": "Dirección de prueba",
    "observaciones": null,
    "metodo_pago": "efectivo",
    "moneda_pago": "COP"
  }
}
```

- Peso: kg con tres decimales, igual a gramos enteros. Por monto en COP,
  conservar `Math.round(monto/precioPorKg*1000)/1000` de ProductDetail.
  Venta por unidad admite cantidad entera. Adaptador futuro debe normalizar
  sumas JS a gramos, ordenar ítems por UUID y no mandar duplicados.
- El precio esperado comprueba lo que vio el usuario, no fija el importe.
  Si cambia precio/tipo/stock, rechazar y solicitar revisión. Para VES exigir
  `tasa_cambio_esperada` coincidente con `configuracion.tasa_cambio_ves`; la
  tasa se guarda tanto en COP como VES. No confiar en tasa de respaldo de UI.
- Importe por línea COP redondeado a dos decimales, suma exacta de líneas.
  Preserva impuestos y envío en cero y estado pendiente. Verificar escala
  monetaria real antes de migración; no cambiar reglas de impuestos/envío.
- No se descuenta ni reserva inventario al crear; sigue la regla existente
  de descontar al confirmar y reponer al cancelar. Diferentes pedidos
  pendientes pueden competir por el mismo stock; se revalida al confirmar.
- Unicidad `(cliente_id,solicitud_id)` evita duplicados. Un reintento idéntico
  devuelve el mismo ID aun con nuevo precio/estado; si cambia payload para
  clave ya usada, rechaza. Tabla privada con huella SHA-256, no copia de
  los datos del formulario. RLS y revocación de acceso anónimo/autenticado;
  funciones específicas como única vía. Si se borra un pedido, su solicitud
  queda como tombstone que impide reutilizar la clave.
- `consultar_solicitud_pedido(uuid)` recupera el pedido propio. NULL
  indica que no se ve un commit previo, **no** que una solicitud concurrente
  no pueda terminar luego. Mantener la misma clave.

## Integración cliente pendiente (deliberadamente sin cambiar Checkout.tsx)

1. Crear payload canónico y UUID una vez por intento lógico. Para recuperar
   tras recarga, guardar solo UUID y huella del payload por usuario en
   clave local con namespace propio del checkout. No persistir dirección/
   observaciones nuevas ni limpiar todo el origen (calculadora comparte
   dominio). Antes de generar UUID nuevo verificar operación pendiente.
2. Guard síncrono para evitar doble clic. Invocar RPC. Si se pierde red/
   respuesta, recuperar por clave o reintentar **mismos datos y UUID**.
   Si usuario edita el carrito con resultado incierto, resolver primero
   operación anterior; no generar otra clave silenciosamente.
3. Solo con ID confirmado (crear/recuperar), vaciar carrito, borrar esa
   clave y navegar a confirmación. Distinguir rechazo de precio/stock de
   error de red incierto. Nunca retroceder automáticamente al checkout
   no transaccional si falla RPC.
4. Habilitar tras autorización, preflight y ensayo staging. Publicar la
   adaptación y comprobarla, después autorización separada para retirar
   escrituras directas antiguas. No activar avisos mientras una versión
   vieja pueda insertar encabezados sin detalles.

## Preflight necesario (NO ejecutado)

No hay DDL/políticas completas de producción en Git. La prueba usa tipos
deducidos del código y migraciones, **no demuestra compatibilidad exacta**.
Antes de aplicar en producción, verificar en copia sin datos o staging:

- Columnas, tipos/enum, escalas, defaults y FK/constraints de perfiles,
  productos, pedidos, detalle_pedido, configuracion y pedido_estado_historial;
  unicidad perfiles.id y configuracion.clave. Revisar límites propuestos:
  payload 64 KB, 100 líneas, dirección 500 y observaciones 1000 caracteres.
- Propietario SECURITY DEFINER, search_path fijo, RLS y grants efectivos.
  Verificar JWT real de cuentas ficticias. Un cliente no debe poder
  cambiar su tipo_cliente/activo, precios, stock ni estado, ni consultar
  pedidos ajenos. Confirmar esquema privado fuera de Data API.
- Revisar todos los triggers de encabezado, detalle, estado/inventario:
  la prueba recrea el UPDATE que llama a la función de stock existente,
  no asegura instalación real. Ensayar concurrencia real con dos sesiones
  PostgreSQL nativas (PGlite serializa aunque Node dispare dos llamadas),
  contención con actualizaciones de inventario/precios y reintentos
  SQLSTATE 40001/40P01.
- Preparar rollback de código y conservar solicitudes/UUID mientras haya
  reintentos posibles. Antes de purgar tombstones definir retención.

## Ensayo local

Node y un proyecto local que tenga `@electric-sql/pglite` instalado. Definir
`PGLITE_PACKAGE_JSON` (ruta a su package.json), ejecutar
`node tests/checkout-atomico-fixture.mjs`. No usa URLs, claves ni red.
Prueba permisos, identidad, stock, tarifas, VES, gramos/monto, rollback por
detalle fallido después de encabezado, doble solicitud, recuperación y
transiciones. No acceder a datos operativos para correrla.

## Siguiente fase

Cuando el checkout atómico esté instalado y la ruta antigua cerrada,
agregar un evento outbox privado `UNIQUE(pedido_id,tipo_evento)` en la misma
transacción luego de insertar todas las líneas y antes de retornar.
NO disparar el aviso al INSERT del encabezado. Worker/suscripciones
requieren pruebas y autorización independientes.
### Bloqueador de moneda VES (auditoría cruzada posterior)

La web actual calcula VES = COP × tasa; el gestor Java utiliza VES = COP ÷ tasa.
Ambos usan una referencia de 36.5; esto expresa dos convenciones incompatibles.
No se ha confirmado cuál convención representa el dato vigente. La RPC de
prototipo solo guarda la tasa de servidor y rechaza una tasa esperada distinta;
no convierte el monto ni valida ninguna convención. Su prueba VES NO demuestra
que el precio en bolívares sea correcto. Mantener el prototipo en revisión, sin
habilitar VES ni desplegar checkout nuevo hasta que Jender confirme convención,
se unifiquen ambas aplicaciones con unidad explícita (COP por VES o VES por COP),
se verifique la tasa inicial y se congelen tasa, moneda y total aplicado por
pedido/venta. No recalcular ventas históricas ni modificar datos existentes
sin revisión de datos y autorización explícita.
### Peso solicitado por monto COP

La UI redondea a gramos enteros y el importe final se deriva de esos gramos
(también por RPC). Ejemplo ficticio: COP 2.000 a COP 26.000/kg se aproxima a
77 g; 0,077 kg × COP 26.000 = COP 2.002. El monto ingresado es aproximado, no
un precio fijo. Antes de enviar el pedido el adaptador debe mostrar gramos y
costo final recalculado con el precio vigente, aviso si difiere del monto
pedido y confirmación explícita si cambian precio/tasa/importe. Si cambia
precio durante el checkout, la RPC rechaza la solicitud en lugar de cobrar
más sin revisión. No se cambió aquí la lógica de redondeo existente; decidir
con Jender si se conserva aproximación al gramo más cercano o si el monto debe
ser un máximo estricto (redondeo hacia abajo). La prueba demuestra el cálculo
actual, no una regla comercial nueva.
