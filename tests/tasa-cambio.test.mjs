import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/format.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
});
const { validarTasaCOPPorVES, convertirCOPaVES, formatVES, formatCOP, formatCantidadPedido } =
  await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));

test("convención del gestor: 1.000 COP / 36.5 COP por VES = 27,40 Bs", () => {
  assert.equal(convertirCOPaVES(1000, 36.5), 1000/36.5);
  assert.match(formatVES(1000, 36.5), /27,40/);
  assert.equal(convertirCOPaVES(3650, 36.5), 100);
  assert.equal(convertirCOPaVES(1000, "36.5"), 1000/36.5);
  assert.ok(convertirCOPaVES(1000, 40) < convertirCOPaVES(1000, 36.5));
});

test("tasa válida es COP por VES, positiva, finita y decimal completa", () => {
  for (const [v, esperado] of [[36.5,36.5], ["36.500",36.5], [" 36.5 ",36.5], [".25",.25]]) {
    assert.equal(validarTasaCOPPorVES(v), esperado);
  }
  for (const no of [null, undefined, "", " ", "36.5resto", "36,5", "0x24", "1e10", "Infinity", NaN, Infinity, -1, "0", 0, "-1", true, [], {}]) {
    assert.equal(validarTasaCOPPorVES(no), null, String(no));
    assert.equal(formatVES(1000, no), "No disponible");
  }
});

test("importe no válido nunca se presenta como cotización monetaria", () => {
  for (const v of [NaN, Infinity, -1, -Infinity]) {
    assert.equal(convertirCOPaVES(v, 36.5), null);
    assert.equal(formatVES(v, 36.5), "No disponible");
  }
  assert.equal(convertirCOPaVES(Number.MAX_VALUE, Number.MIN_VALUE), null);
  assert.equal(convertirCOPaVES(0, 36.5), 0);
});

test("se conserva la representación COP y las unidades de pedidos", () => {
  assert.match(formatCOP(3100), /3\.100/);
  assert.equal(formatCantidadPedido(0.125, "PESO"), "125 g");
  assert.equal(formatCantidadPedido(2, "UNIDAD"), "2 u.");
});
