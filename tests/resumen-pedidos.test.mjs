import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/resumenPedidos.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
});
const { resumirPedidos, consultarResumenPedidos } =
  await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));

const pedidos = [
  { estado: "pendiente", total: 3100 },
  { estado: "confirmado", total: "2000" },
  { estado: "enviado", total: 1500 },
  { estado: "entregado", total: 1000 },
  { estado: "cancelado", total: 66666 },
];

test("todos los estados cuentan como pedidos; importe excluye cancelados; cobros no verificados", () => {
  assert.deepEqual(resumirPedidos(pedidos), {
    totalPedidos: 5, pendientes: 1, entregados: 1, cancelados: 1,
    noCancelados: 4, importeNoCancelados: 7600, cobrosVerificados: null,
  });
});

test("cobros desconocidos incluso en pedidos entregados y listados vacíos", () => {
  assert.equal(resumirPedidos([{ estado: "entregado", total: 1000 }]).cobrosVerificados, null);
  assert.equal(resumirPedidos([]).importeNoCancelados, 0);
  assert.equal(resumirPedidos([]).cobrosVerificados, null);
});

test("rechaza datos inválidos en lugar de mostrar totales engañosos", () => {
  for (const valor of [null, "", " ", "error", -1, Infinity]) {
    assert.throws(() => resumirPedidos([{ estado: "pendiente", total: valor }]));
  }
  assert.throws(() => resumirPedidos([{ estado: "otro", total: 1 }]));
});

test("la consulta recorre todas las páginas incluso si hay más de mil registros", async () => {
  const datos = Array.from({ length: 1205 }, (_, i) => ({
    id: "p"+i, estado: i === 1204 ? "cancelado" : "pendiente", total: 1,
  }));
  const llamadas = [];
  const resumen = await consultarResumenPedidos(async (desde, hasta) => {
    llamadas.push([desde, hasta]);
    return { data: datos.slice(desde, hasta + 1), error: null, count: datos.length };
  });
  assert.deepEqual(llamadas, [[0, 499], [500, 999], [1000, 1499]]);
  assert.equal(resumen.totalPedidos, 1205);
  assert.equal(resumen.importeNoCancelados, 1204);
  assert.equal(resumen.cobrosVerificados, null);
});

test("rechaza paginación incompleta y fallos de API, no reporta importes parciales como definitivos", async () => {
  const filas = pedidos.map((p, i) => ({ ...p, id: "p" + i }));
  let n = 0;
  await assert.rejects(consultarResumenPedidos(async () => ++n === 1 ?
    { data: filas.slice(0, 2), count: 5, error: null } :
    { data: [], count: 5, error: null }, 2));
  await assert.rejects(consultarResumenPedidos(async () => ({ data: null, count: null, error: "sin conexión" })));
  n = 0;
  await assert.rejects(consultarResumenPedidos(async () => ++n === 1 ?
    { data: filas.slice(0, 2), count: 5, error: null } :
    { data: filas.slice(2, 4), count: 6, error: null }, 2));
});

test("rechaza pedidos duplicados entre páginas, aunque el conteo coincida", async () => {
  const fila = { id: "a", estado: "pendiente", total: 10 };
  await assert.rejects(consultarResumenPedidos(async () => ({ data: [fila], count: 2, error: null }), 1));
});
