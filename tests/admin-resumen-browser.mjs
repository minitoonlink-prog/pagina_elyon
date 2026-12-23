// Manual browser integration test against a local fixture, never live Supabase.
// Build first with VITE_SUPABASE_URL=http://localhost:54321 and a dummy anon key.
// Requires Node 22+ and CHROME_PATH pointing to an installed Chromium browser.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, existsSync, readFileSync, statSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const chrome = process.env.CHROME_PATH;
assert.ok(chrome && existsSync(chrome), "Set CHROME_PATH");
assert.ok(readFileSync(new URL("../dist/index.html", import.meta.url), "utf8").includes("/pagina_elyon/"), "Build app first");
const dist = resolve("dist");
assert.ok(readdirSync(join(dist, "assets")).filter(f=>f.startsWith("index-")&&f.endsWith(".js")).some(f=>readFileSync(join(dist,"assets",f),"utf8").includes("http://localhost:54321")), "Refusing non-fixture build");
const userId = "00000000-0000-4000-a000-000000000001";
const profile = { id: userId, nombre: "Fixture", email: "fixture@example.test", rol: "admin", activo: true, tipo_cliente: "minorista" };
const estados = ["pendiente", "confirmado", "enviado", "entregado", "cancelado"];
const rows = estados.map((estado, i) => ({
  id: "00000000-0000-4000-a000-00000000001" + i,
  id_cliente: userId, estado, total: [3100, 2000, 1500, 1000, 66666][i],
  fecha: "2026-12-" + (10 + i) + "T12:00:00Z",
  metodo_pago: "efectivo", moneda_pago: "COP", tasa_cambio: 1,
}));
let fail = false;
const queries = [];
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost:54321");
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  function respond(data, status = 200, count = null) {
    if (count !== null) headers["Content-Range"] = count ? "0-" + (count - 1) + "/" + count : "*/0";
    res.writeHead(status, headers);
    res.end(req.method === "HEAD" ? "" : JSON.stringify(data));
  }
  if (url.pathname === "/rest/v1/perfiles") return respond(profile);
  if (url.pathname === "/rest/v1/productos") return respond([], 200, 38);
  if (url.pathname === "/rest/v1/pedidos") {
    const campos = url.searchParams.get("select");
    queries.push(url.search);
    if (fail && campos === "id,estado,total") return respond({ message: "Falla de prueba" }, 503);
    let result = rows.slice();
    for (const [key, value] of url.searchParams) {
      if (key === "fecha") {
        const date = value.slice(value.indexOf(".") + 1);
        if (value.startsWith("gte.")) result = result.filter(x => x.fecha >= date);
        if (value.startsWith("lt.")) result = result.filter(x => x.fecha < date);
      }
      if (key === "estado" && value.startsWith("eq.")) result = result.filter(x => x.estado === value.slice(3));
      if (key === "id_cliente" && value.startsWith("eq.")) result = result.filter(x => x.id_cliente === value.slice(3));
    }
    const count = result.length;
    const offset = Number(url.searchParams.get("offset") || 0);
    const limit = Number(url.searchParams.get("limit") || count);
    if (req.method !== "HEAD") result = result.slice(offset, offset + limit);
    return respond(result, 200, count);
  }
  if (url.pathname === "/rest/v1/detalle_pedido") return respond(rows.map(p => ({id_pedido:p.id,nombre_producto:"Producto de prueba"})));
  if (url.pathname.startsWith("/rest/") || url.pathname.startsWith("/auth/")) return respond({}, 404);
  if (!url.pathname.startsWith("/pagina_elyon/")) { res.writeHead(404); return res.end(); }
  let file = resolve(dist, decodeURIComponent(url.pathname.slice("/pagina_elyon/".length)));
  if (file !== dist && !file.startsWith(dist + sep)) { res.writeHead(403); return res.end(); }
  if (!existsSync(file) || !statSync(file).isFile()) file = join(dist, "index.html");
  const mime = {".js":"text/javascript",".css":"text/css",".html":"text/html",".png":"image/png",".svg":"image/svg+xml",".woff2":"font/woff2"};
  res.writeHead(200, {"Content-Type":mime[extname(file)] ?? "application/octet-stream", "Cache-Control":"no-store"});
  res.end(readFileSync(file));
});
await new Promise((ok, reject) => { server.once("error", reject); server.listen(54321, "localhost", ok); });
const dataDir = mkdtempSync(join(tmpdir(), "elyon-resumen-fixture-"));
const proc = spawn(chrome, ["--headless=new", "--remote-debugging-port=0", "--disable-gpu",
  "--disable-background-networking", "--disable-sync", "--no-first-run",
  "--user-data-dir=" + dataDir, "about:blank"], { stdio: "ignore", windowsHide:true });
let ws;
try {
  const portFile = join(dataDir, "DevToolsActivePort");
  for (let i=0; i<100 && !existsSync(portFile); i++) await sleep(100);
  const port = readFileSync(portFile, "utf8").split(/\r?\n/)[0];
  const pages = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
  ws = new WebSocket(pages.find(x=>x.type==="page").webSocketDebuggerUrl);
  await new Promise((ok, reject) => { ws.addEventListener("open", ok, {once:true}); ws.addEventListener("error", reject, {once:true}); });
  let serial=0;
  const pending=new Map();
  ws.addEventListener("message", ({data})=>{
    const m=JSON.parse(data);
    if (!m.id || !pending.has(m.id)) return;
    const {ok,reject}=pending.get(m.id); pending.delete(m.id);
    if (m.error) reject(new Error(JSON.stringify(m.error))); else ok(m.result);
  });
  const cdp=(method,params={})=>new Promise((ok,reject)=>{
    const id=++serial;
    pending.set(id,{ok,reject});
    ws.send(JSON.stringify({id,method,params}));
    setTimeout(()=>{ if(pending.delete(id)) reject(new Error("CDP timeout: "+method)); },10000).unref();
  });
  const evalJS=async expression=>{
    const result=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  };
  await cdp("Page.enable"); await cdp("Runtime.enable"); await cdp("Network.enable");
  await cdp("Network.setBlockedURLs", {urls:["https://*"]});
  const token = Buffer.from(JSON.stringify({alg:"HS256",typ:"JWT"})).toString("base64url") + "." +
    Buffer.from(JSON.stringify({sub:userId,exp:Math.floor(Date.now()/1000)+7200,role:"authenticated"})).toString("base64url") + ".fixture";
  const session={access_token:token,refresh_token:"fixture-only",expires_at:Math.floor(Date.now()/1000)+7200,
    expires_in:7200,token_type:"bearer",user:{id:userId,aud:"authenticated",email:profile.email,role:"authenticated",app_metadata:{},user_metadata:{}}};
  await cdp("Page.addScriptToEvaluateOnNewDocument",{source:"if(location.origin==='http://localhost:54321') localStorage.setItem('sb-localhost-auth-token',"+JSON.stringify(JSON.stringify(session))+");"});
  const url = "http://localhost:54321/pagina_elyon/";
  const waitText=async(regex)=>{
    for(let i=0;i<120;i++){
      let t;
      try{ t=await evalJS("document.body?.innerText ?? ''"); }catch{}
      if(regex.test(t??"")) return t;
      await sleep(100);
    }
    throw new Error("Missing expected text "+regex+" in "+await evalJS("document.body?.innerText ?? ''"));
  };
  const assertCard=async(label, contains)=>{
    const text=await evalJS("Array.from(document.querySelectorAll('p')).find(x=>x.textContent==="+JSON.stringify(label)+")?.parentElement.innerText");
    assert.ok(text?.includes(contains), label+": "+text);
  };
  const checkWidth=async()=>{
    const dimensions=await evalJS("({scroll:document.documentElement.scrollWidth,view:document.documentElement.clientWidth})");
    assert.equal(dimensions.scroll,dimensions.view,"Horizontal overflow "+JSON.stringify(dimensions));
  };
  for (const width of [320,390]) {
    await cdp("Emulation.setDeviceMetricsOverride",{width,height:850,deviceScaleFactor:1,mobile:true});
    await cdp("Page.navigate",{url:url+"admin"});
    const t=await waitText(/Cobros verificados[\s\S]*No disponible/);
    assert.ok(!t.includes("Ventas totales"));
    await assertCard("Pedidos totales","5");
    await assertCard("Pedidos pendientes","1");
    await assertCard("Pedidos entregados","1");
    await assertCard("Pedidos cancelados","1");
    await assertCard("Productos activos","38");
    await assertCard("Importe de pedidos no cancelados","7.600");
    await checkWidth();
    fail=true;
    await evalJS("Array.from(document.querySelectorAll('button')).find(x=>x.innerText==='Actualizar').click()");
    await waitText(/No se pudieron cargar las cifras/);
    const errBody=await evalJS("document.body.innerText");
    assert.ok(!errBody.includes("7.600"));
    fail=false;
    await evalJS("Array.from(document.querySelectorAll('button')).find(x=>x.innerText==='Actualizar').click()");
    await waitText(/Cobros verificados/);
    await cdp("Page.navigate",{url:url+"admin/reportes"});
    await waitText(/Generar reporte/);
    await evalJS("Array.from(document.querySelectorAll('button')).find(x=>x.innerText==='Generar reporte').click()");
    await waitText(/Cobros verificados[\s\S]*No disponible/);
    await assertCard("Importe de pedidos no cancelados","7.600");
    await checkWidth();
    await evalJS("(()=>{const [desde,hasta]=document.querySelectorAll('input[type=date]');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(desde,'2026-12-11');desde.dispatchEvent(new Event('input',{bubbles:true}));set.call(hasta,'2026-12-13');hasta.dispatchEvent(new Event('input',{bubbles:true}));})()");
    await sleep(100);
    await evalJS("Array.from(document.querySelectorAll('button')).find(x=>x.innerText==='Generar reporte').click()");
    await waitText(/4\.500/);
    await assertCard("Pedidos totales","3");
    assert.ok(queries.some(x=>x.includes("fecha=gte.2026-12-11")&&x.includes("fecha=lt.2026-12-14")));
    console.log("PASS "+width+"px: resumen exacto, sin overflow; error y recuperación; reportes y fechas");
  }
  // The existing tracking client also sees the distinct logistics states.
  await cdp("Page.navigate",{url:url+"mis-pedidos?pedido="+rows[0].id});
  await waitText(/Avance|Pendiente/);
  for(const stage of ["confirmado","enviado","entregado"]){
    rows[0].estado=stage;
    await evalJS("Array.from(document.querySelectorAll('button')).find(x=>x.innerText==='Actualizar').click()");
    for(let i=0;i<100;i++){
      const state=await evalJS("document.querySelector('article li[aria-current=step]')?.innerText");
      if(state?.toLowerCase().includes(stage))break;
      if(i===99)throw new Error("Tracking estado "+stage+": "+state);
      await sleep(100);
    }
  }
  console.log("PASS client tracking fixture: pendiente -> confirmado -> enviado -> entregado");
} finally {
  ws?.close();
  proc.kill();
  server.closeAllConnections();
  await new Promise(ok=>server.close(ok));
  console.log("Isolated Chromium test complete; temporary profile "+dataDir);
}
