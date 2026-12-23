// Manual browser integration test against a local fixture, never live Supabase.
// Build first with VITE_SUPABASE_URL=http://localhost:54325 and a dummy anon key.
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
assert.ok(readdirSync(join(dist, "assets")).filter(f=>f.startsWith("index-")&&f.endsWith(".js")).some(f=>readFileSync(join(dist,"assets",f),"utf8").includes("http://localhost:54325")), "Refusing non-fixture build");
const userId = "00000000-0000-4000-a000-000000000001";
const profile = { id: userId, nombre: "Fixture", email: "fixture@example.test", rol: "admin", activo: true, tipo_cliente: "minorista" };
const estados = ["pendiente", "confirmado", "enviado", "entregado", "cancelado"];
const rows = estados.map((estado, i) => ({
  id: (i+1).toString().padStart(8,"0") + "-0000-4000-a000-000000000001",
  id_cliente: userId, estado, total: [3100, 2000, 1500, 1000, 66666][i],
  fecha: "2026-12-" + (10 + i) + "T12:00:00Z",
  metodo_pago: "efectivo", moneda_pago: "COP", tasa_cambio: 1,
}));
rows.push({ ...rows[0], id:"00000006-0000-4000-a000-000000000001", fecha:"2026-12-09T12:00:00Z" });
const products = [
  {id:"1",nombre:"Jamón agotado",tipo_venta:"PESO",activo:true,stock:0,precio_por_kilo_minorista:26000},
  {id:"2",nombre:"Jamón bajo",tipo_venta:"PESO",activo:true,stock:1.25,precio_por_kilo_minorista:26000},
  {id:"3",nombre:"Chorizo alto",tipo_venta:"PESO",activo:true,stock:12,precio_por_kilo_minorista:26000},
  {id:"4",nombre:"Paquete bajo",tipo_venta:"UNIDAD",activo:true,stock:2,precio_minorista:1000},
  {id:"5",nombre:"Paquete inactivo",tipo_venta:"UNIDAD",activo:false,stock:0,precio_minorista:1000},
];
let fail = false;
const queries = [];
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost:54325");
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  function respond(data, status = 200, count = null) {
    if (count !== null) headers["Content-Range"] = count ? "0-" + (count - 1) + "/" + count : "*/0";
    res.writeHead(status, headers);
    res.end(req.method === "HEAD" ? "" : JSON.stringify(data));
  }
  if (url.pathname === "/rest/v1/perfiles") return respond(url.searchParams.get("select")==="id,nombre" ? [profile] : profile);
  if (url.pathname === "/rest/v1/productos") return fail ? respond({message:"Falla fixture"},503) : respond(products,200,products.length);
  if (url.pathname === "/rest/v1/categorias") return respond([]);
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
    if (url.searchParams.get("order")?.includes("fecha.asc")) result.sort((a,b)=>a.fecha.localeCompare(b.fecha));
    else if (url.searchParams.get("order")?.includes("fecha.desc")) result.sort((a,b)=>b.fecha.localeCompare(a.fecha));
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
await new Promise((ok, reject) => { server.once("error", reject); server.listen(54325, "localhost", ok); });
const dataDir = mkdtempSync(join(tmpdir(), "elyon-admin-flujo-fixture-"));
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
    if(result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  await cdp("Page.enable"); await cdp("Runtime.enable"); await cdp("Network.enable");
  await cdp("Network.setBlockedURLs", {urls:["https://*"]});
  const token = Buffer.from(JSON.stringify({alg:"HS256",typ:"JWT"})).toString("base64url") + "." +
    Buffer.from(JSON.stringify({sub:userId,exp:Math.floor(Date.now()/1000)+7200,role:"authenticated"})).toString("base64url") + ".fixture";
  const session={access_token:token,refresh_token:"fixture-only",expires_at:Math.floor(Date.now()/1000)+7200,
    expires_in:7200,token_type:"bearer",user:{id:userId,aud:"authenticated",email:profile.email,role:"authenticated",app_metadata:{},user_metadata:{}}};
  await cdp("Page.addScriptToEvaluateOnNewDocument",{source:"if(location.origin==='http://localhost:54325') localStorage.setItem('sb-localhost-auth-token',"+JSON.stringify(JSON.stringify(session))+");"});
  const url = "http://localhost:54325/pagina_elyon/";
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
  const click = async label => evalJS("Array.from(document.querySelectorAll('button')).find(x=>x.textContent.trim()==="+JSON.stringify(label)+").click()");
  const typeInput = async (placeholder,value) => evalJS("(()=>{const e=document.querySelector('input[placeholder="+JSON.stringify(placeholder)+"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,"+JSON.stringify(value)+"); e.dispatchEvent(new Event('input',{bubbles:true}));})()");
  for (const width of [320,390]) {
    await cdp("Emulation.setDeviceMetricsOverride",{width,height:850,deviceScaleFactor:1,mobile:true});
    await cdp("Page.navigate",{url:url+"admin/pedidos"});
    let t=await waitText(/#00000006/);
    assert.ok(t.indexOf("#00000006")<t.indexOf("#00000001"));
    assert.ok(!t.includes("#00000002"));
    await checkWidth();
    await click("todos");
    t=await waitText(/#00000002/);
    assert.ok(t.indexOf("#00000006")<t.indexOf("#00000001"));
    assert.ok(t.indexOf("#00000001")<t.indexOf("#00000002"));
    await typeInput("Ej. nombre o #7DA267FE","#00000002");
    t=await waitText(/1 pedidos en la vista/);
    assert.ok(t.includes("#00000002") && !t.includes("#00000001"));
    assert.ok(t.includes("Marcar enviado") && t.includes("Cancelar pedido") && !t.includes("Confirmar pedido"));
    await checkWidth();
    await cdp("Page.navigate",{url:url+"admin/productos"});
    t=await waitText(/Agotados \(1\)/);
    await click("Agotados (1)");
    t=await waitText(/Jamón agotado/);
    assert.ok(!t.includes("Paquete inactivo"));
    assert.ok(t.includes("0 kg"));
    await checkWidth();
    await evalJS("(()=>{const els=[...document.querySelectorAll('input[placeholder=\"Sin umbral\"]')]; for(let i=0;i<2;i++){Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(els[i],i===0?'1.5':'2');els[i].dispatchEvent(new Event('input',{bubbles:true}));}})()");
    await waitText(/Stock bajo \(2\)/);
    await click("Stock bajo (2)");
    t=await waitText(/Paquete bajo/);
    assert.ok(t.includes("Jamón bajo") && t.includes("1.25 kg") && t.includes("2 unidades") && !t.includes("Chorizo alto"));
    await checkWidth();
    fail=true;
    await click("Actualizar");
    t=await waitText(/No se pudo cargar el inventario/);
    assert.ok(!t.includes("Jamón bajo"));
    fail=false;
    await click("Actualizar");
    await waitText(/Jamón bajo/);
    console.log("PASS "+width+"px: prioridad, búsqueda, acciones, umbrales separados, agotados, fallo de inventario y recuperación");
  }
} finally {
  ws?.close();
  proc.kill();
  server.closeAllConnections();
  await new Promise(ok=>server.close(ok));
  console.log("Isolated Chromium test complete; temporary profile "+dataDir);
}
