import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const asModule = (source) => {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  });
  return "data:text/javascript;base64," + Buffer.from(outputText).toString("base64");
};
const dominio = asModule(readFileSync(new URL("../src/lib/avisosPedidos.ts", import.meta.url), "utf8"));
const fuente = readFileSync(new URL("../src/pages/admin/useAvisosPedidos.ts", import.meta.url), "utf8")
  .replace('from "../../lib/avisosPedidos"', "from " + JSON.stringify(dominio))
  .replace(/^import .* from "(react|react-router-dom|sonner|\.\.\/\.\.\/lib\/supabaseClient)";\r?\n/gm, "")
  .replace(/^const INTERVALO_MS/m, "const { useEffect, useRef, useState, useNavigate, toast, supabase, document, window } = globalThis.elyonAvisosFixture;\nconst INTERVALO_MS");
const turno = () => new Promise((resolve) => setImmediate(resolve));
const item = (id, second) => ({ id, fecha: new Date(Date.UTC(2026, 10, 25, 0, 0, second)).toISOString() });

test("notificador admin: primer conteo silencioso, segundo aviso único, reanuda al volver y limpia", async () => {
  const eventos = new Map();
  const efectos = [];
  const valores = [];
  const avisos = [];
  const rutas = [];
  let consultas = 0;
  let errores = false;
  let registros = [item("a", 0)];
  let pendientes = 1;
  const documento = {
    hidden: false,
    addEventListener: (evento, fn) => eventos.set(evento, fn),
    removeEventListener: (evento) => eventos.delete(evento),
  };
  globalThis.elyonAvisosFixture = {
    useEffect: (fn) => efectos.push(fn),
    useRef: (x) => ({ current: x }),
    useState: (inicial) => {
      const pos = valores.push(inicial) - 1;
      return [inicial, (v) => { valores[pos] = typeof v === "function" ? v(valores[pos]) : v; }];
    },
    useNavigate: () => (url) => rutas.push(url),
    toast: { info: (titulo, opciones) => avisos.push({ titulo, opciones }), dismiss: () => {} },
    supabase: { from(tabla) {
      assert.equal(tabla, "pedidos");
      return { select(campos, opciones) {
        consultas++;
        if (opciones?.head) assert.equal(campos, "id");
        else assert.equal(campos, "id,fecha");
        const builder = {
          order: () => builder, limit: () => builder, eq: () => builder,
          abortSignal: async () => errores ? { error: "caída", data: null, count: null } :
            { error: null, data: registros, count: pendientes },
        };
        return builder;
      }};
    } },
    document: documento,
    window: {
      setInterval(fn, ms) { assert.equal(ms, 15000); eventos.set("intervalo", fn); return 1; },
      clearInterval() { eventos.delete("intervalo"); },
      addEventListener: (evento, fn) => eventos.set(evento, fn),
      removeEventListener: (evento) => eventos.delete(evento),
    },
  };
  const { useAvisosPedidos } = await import(asModule(fuente));
  useAvisosPedidos();
  const limpiezas = efectos.map((fn) => fn());
  try {
    await turno();
    assert.deepEqual(valores, [1, 0]);
    assert.equal(avisos.length, 0);

    documento.hidden = true;
    eventos.get("intervalo")();
    assert.equal(consultas, 2);
    documento.hidden = false;
    registros = [item("b", 1), item("a", 0)];
    pendientes = 2;
    eventos.get("visibilitychange")();
    await turno();
    assert.deepEqual(valores, [2, 1]);
    assert.equal(avisos[0].titulo, "Llegó un pedido nuevo");
    avisos[0].opciones.action.onClick();
    assert.deepEqual(rutas, ["/admin/pedidos"]);

    eventos.get("intervalo")();
    await turno();
    assert.equal(avisos.length, 1);
    errores = true;
    eventos.get("focus")();
    await turno();
    assert.deepEqual(valores, [2, 1]);
    assert.equal(avisos.length, 1);
  } finally {
    for (const limpiar of limpiezas) limpiar?.();
    delete globalThis.elyonAvisosFixture;
  }
  assert.equal(eventos.size, 0);
});
