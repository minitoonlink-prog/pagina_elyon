import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";
const src = readFileSync(new URL("../src/lib/recompra.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
const { prepararRecompra } = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
const p = (id, props={}) => ({ id, nombre:id, tipo_venta:"PESO", stock:10, activo:true, precio_por_kilo_minorista:26000, precio_por_kilo_mayorista:24000, ...props });
const d = (id, cantidad, nombre=id) => ({ id_producto:id, nombre_producto:nombre, cantidad, precio_unitario:1 });
const c = (producto, cantidad, precio=1) => ({ producto, cantidad, precioUnitarioAplicado:precio, subtotal:cantidad*precio });

test("usa precio actual por perfil y suma duplicados en gramos", () => {
  const actual=p("jamón");
  const anterior = c(actual, .1);
  const otro=c(p("otro"), .2);
  const carrito=[anterior,otro];
  const plan=prepararRecompra([d("jamón",.2),d("jamón",.1)], [actual], carrito, "mayorista");
  assert.equal(plan.lineas[0].agregada,.3);
  assert.equal(plan.lineas[0].item.cantidad,.4);
  assert.equal(plan.items[0].precioUnitarioAplicado,24000);
  assert.equal(plan.items[0].subtotal,9600);
  assert.equal(plan.items[1],otro);
  assert.equal(carrito[0].precioUnitarioAplicado,1);
  assert.equal(carrito[0].cantidad,.1);
});
test("omite agotados, faltantes, inactivos, precio mayorista ausente y stock insuficiente", () => {
  const catalogo=[p("agotado",{stock:0}),p("inactivo",{activo:false}),p("sin precio",{precio_por_kilo_mayorista:null}),p("poco",{stock:.3})];
  const carrito=[c(p("poco"),.2)];
  const plan=prepararRecompra([d(null,1,"sin referencia"),d("agotado",.2),d("inactivo",.2),d("sin precio",.2),d("poco",.2),d("faltante",1)],catalogo,carrito,"mayorista");
  assert.equal(plan.lineas.length,0);
  assert.equal(plan.omitidas.length,6);
  assert.deepEqual(plan.items,carrito);
});
test("no redondea cantidades inválidas ni convierte automáticamente cambios de unidad", () => {
  const unit=p("caja",{tipo_venta:"UNIDAD",precio_minorista:1000});
  const plan=prepararRecompra([d("caja",.3),d("jamón",.0001)],[unit,p("jamón")],[],"minorista");
  assert.equal(plan.lineas.length,0);
  assert.equal(plan.omitidas.length,2);
  const plan2=prepararRecompra([d("caja",1)],[unit],[c(p("caja"),1)],"minorista");
  assert.equal(plan2.lineas.length,0);
  assert.match(plan2.omitidas[0].motivo,/carrito/);
});
test("una unidad se cobra por unidad y no por kg", () => {
  const unit=p("caja",{tipo_venta:"UNIDAD",precio_minorista:1000});
  const plan=prepararRecompra([d("caja",3)],[unit],[],"minorista");
  assert.equal(plan.items[0].subtotal,3000);
});
