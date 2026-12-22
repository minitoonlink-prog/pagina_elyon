import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/stock.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { tieneStock, validarStockCarrito } = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
const producto = { id: "A", nombre: "Choripan", tipo_venta: "PESO" };
const existencia = { ...producto, activo: true, stock: 0.65 };
const linea = (cantidad) => ({ producto, cantidad });

test("blocks sold-out, inactive, or missing products", () => {
  assert.equal(tieneStock({ ...existencia, stock: 0 }), false);
  assert.equal(tieneStock({ ...existencia, activo: false }), false);
  assert.equal(tieneStock(existencia), true);
  assert.match(validarStockCarrito([linea(0.35)], []), /agotado/);
  assert.match(validarStockCarrito([linea(0.35)], [{ ...existencia, stock: 0 }]), /agotado/);
});

test("uses live stock and checks the sum of all lines for the same product", () => {
  assert.equal(validarStockCarrito([linea(0.35), linea(0.30)], [existencia]), null);
  assert.match(validarStockCarrito([linea(0.35), linea(0.301)], [existencia]), /suficiente/);
  assert.match(validarStockCarrito([linea(0.3255), linea(0.3255)], [existencia]), /suficiente/);
});

test("rejects invalid quantities and stale sale units", () => {
  for (const n of [0, -1, NaN, Infinity, 0.0001]) {
    assert.match(validarStockCarrito([linea(n)], [existencia]), /cantidad/);
  }
  assert.match(validarStockCarrito([linea(1)], [{ ...existencia, tipo_venta: "UNIDAD" }]), /unidad/);
});
