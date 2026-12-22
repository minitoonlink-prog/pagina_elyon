import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/avisosPedidos.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } });
const { contarPedidosNuevos } = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
const pedido = (id, segundo) => ({ id, fecha: new Date(Date.UTC(2026, 11, 22, 1, 0, segundo)).toISOString() });

test("la primera consulta no anuncia pedidos anteriores", () => {
  assert.equal(contarPedidosNuevos(null, [pedido("a", 0), pedido("b", 1)]).nuevos, 0);
});

test("detecta un pedido nuevo una vez incluso si comparte fecha", () => {
  const base = contarPedidosNuevos(null, [pedido("a", 0)]).marca;
  const consulta = contarPedidosNuevos(base, [pedido("a", 0), pedido("b", 0)]);
  assert.equal(consulta.nuevos, 1);
  assert.equal(contarPedidosNuevos(consulta.marca, [pedido("a", 0), pedido("b", 0)]).nuevos, 0);
});

test("una consulta vacía posterior no borra la marca y un pedido viejo no dispara avisos", () => {
  const base = contarPedidosNuevos(null, [pedido("b", 2)]).marca;
  const intermedio = contarPedidosNuevos(base, []).marca;
  assert.equal(contarPedidosNuevos(intermedio, [pedido("a", 1), pedido("b", 2), pedido("c", 3)]).nuevos, 1);
});

test("una tienda inicialmente vacía sí avisa de su primer pedido", () => {
  const base = contarPedidosNuevos(null, []).marca;
  assert.equal(contarPedidosNuevos(base, [pedido("a", 0)]).nuevos, 1);
});
