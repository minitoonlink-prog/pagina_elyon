import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/orderTracking.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { destacarPedido, ESTADO_PEDIDO, progresoPedido, rutaSeguimiento } =
  await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));

test("muestra confirmación, envío y entrega como etapas distintas", () => {
  assert.deepEqual(progresoPedido("enviado"), [
    { etapa: "pendiente", actual: false, completada: true },
    { etapa: "confirmado", actual: false, completada: true },
    { etapa: "enviado", actual: true, completada: false },
    { etapa: "entregado", actual: false, completada: false },
  ]);
  assert.equal(progresoPedido("entregado").filter((x) => x.completada).length, 3);
  assert.match(ESTADO_PEDIDO.pendiente.mensaje, /No tienes que enviarlo por WhatsApp/);
});

test("un cancelado no aparenta avanzar hacia la entrega", () => {
  assert.deepEqual(progresoPedido("cancelado"), []);
  assert.match(ESTADO_PEDIDO.cancelado.mensaje, /no se enviará/);
});

test("el enlace apunta al pedido exacto y solo destaca pedidos ya cargados", () => {
  const pedidos = [{ id: "primero" }, { id: "el&pedido#exacto" }, { id: "otro" }];
  const url = new URL(rutaSeguimiento(pedidos[1].id), "https://example.test");
  assert.equal(url.pathname, "/mis-pedidos");
  assert.equal(url.searchParams.get("pedido"), pedidos[1].id);
  assert.deepEqual(destacarPedido(pedidos, url.searchParams.get("pedido")), [pedidos[1], pedidos[0], pedidos[2]]);
  assert.deepEqual(destacarPedido(pedidos, "ajeno"), pedidos);
  assert.equal(pedidos[0].id, "primero");
});
