// Manual browser integration test against a local fixture, never live Supabase.
// Build first with VITE_SUPABASE_URL=http://localhost:54326 and a dummy anon key.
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
assert.ok(readdirSync(join(dist, "assets")).filter(f=>f.startsWith("index-")&&f.endsWith(".js")).some(f=>readFileSync(join(dist,"assets",f),"utf8").includes("http://localhost:54326")), "Refusing non-fixture build");
const userId = "00000000-0000-4000-a000-000000000001";
const profile = { id: userId, nombre: "Fixture", email: "fixture@example.test", rol: "cliente", activo: true, tipo_cliente: "minorista" };
const pedido = { id:"00000000-0000-4000-a000-000000000011", id_cliente:userId, estado:"entregado", total:1000, fecha:"2026-12-15T12:00:00Z" };
const detalle = [
  { id_pedido:pedido.id, id_producto:"jamon", nombre_producto:"Jamón", cantidad:.2 },
  { id_pedido:pedido.id, id_producto:"agotado", nombre_producto:"Agotado", cantidad:1 },
  { id_pedido:pedido.id, id_producto:null, nombre_producto:"Sin referencia", cantidad:1 },
];
let precio=26000;
const productos=()=>[
  {id:"jamon",nombre:"Jamón",stock:5,activo:true,tipo_venta:"PESO",precio_por_kilo_minorista:precio},
  {id:"agotado",nombre:"Agotado",stock:0,activo:true,tipo_venta:"UNIDAD",precio_minorista:2000}
];
const consultas=[];
const escrituras=[];
const server=createServer((req,res)=>{
  const url=new URL(req.url,"http://localhost:54326");
  function respond(data,status=200) {
    res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"});
    res.end(JSON.stringify(data));
  }
  if(url.pathname.startsWith("/rest/")) {
    consultas.push(url.search);
    if(req.method!=="GET" && req.method!=="HEAD"){escrituras.push(req.method); return respond({},405);}
  }
  if(url.pathname==="/rest/v1/perfiles")return respond(profile);
  if(url.pathname==="/rest/v1/pedidos")return respond(url.searchParams.get("id_cliente")==="eq."+userId?[pedido]:[]);
  if(url.pathname==="/rest/v1/detalle_pedido") {
    const ids=url.searchParams.get("id_pedido")??"";
    return respond(ids.includes(pedido.id)?detalle:[]);
  }
  if(url.pathname==="/rest/v1/productos")return respond(productos());
  if(url.pathname.startsWith("/rest/")||url.pathname.startsWith("/auth/"))return respond({},404);
  if(!url.pathname.startsWith("/pagina_elyon/")){res.writeHead(404);return res.end();}
  let file=resolve(dist,decodeURIComponent(url.pathname.slice("/pagina_elyon/".length)));
  if(file!==dist&&!file.startsWith(dist+sep)){res.writeHead(403);return res.end();}
  if(!existsSync(file)||!statSync(file).isFile())file=join(dist,"index.html");
  const mime={".js":"text/javascript",".css":"text/css",".html":"text/html",".png":"image/png",".svg":"image/svg+xml"};
  res.writeHead(200,{"Content-Type":mime[extname(file)]??"application/octet-stream","Cache-Control":"no-store"});
  res.end(readFileSync(file));
});
await new Promise((ok, reject) => { server.once("error", reject); server.listen(54326, "localhost", ok); });
const dataDir = mkdtempSync(join(tmpdir(), "elyon-recompra-fixture-"));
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
  await cdp("Page.addScriptToEvaluateOnNewDocument",{source:"if(location.origin==='http://localhost:54326') localStorage.setItem('sb-localhost-auth-token',"+JSON.stringify(JSON.stringify(session))+");"});
  const url = "http://localhost:54326/pagina_elyon/";
  const waitText=async(regex)=>{
    for(let i=0;i<120;i++){
      let t;
      try{ t=await evalJS("document.body?.innerText ?? ''"); }catch{}
      if(regex.test(t??"")) return t;
      await sleep(100);
    }
    throw new Error("Missing expected text "+regex+" in "+await evalJS("document.body?.innerText ?? ''"));
  };
  const checkWidth=async()=>{
    const d=await evalJS("({scroll:document.documentElement.scrollWidth,view:document.documentElement.clientWidth})");
    assert.equal(d.scroll,d.view,"Horizontal overflow "+JSON.stringify(d));
  };
  const click=async label=>evalJS("Array.from(document.querySelectorAll('button')).find(x=>x.innerText==="+JSON.stringify(label)+").click()");
  const cart=()=>evalJS("JSON.parse(localStorage.getItem('elion-cart')||'{\"state\":{\"items\":[]}}').state.items");
  for(const width of [320,390]){
    precio=26000;
    await cdp("Emulation.setDeviceMetricsOverride",{width,height:850,deviceScaleFactor:1,mobile:true});
    await cdp("Page.navigate",{url:url+"mis-pedidos"});
    await waitText(/Repetir pedido/);
    await evalJS("localStorage.removeItem('elion-cart')");
    await cdp("Page.navigate",{url:url+"mis-pedidos?pedido="+pedido.id});
    await waitText(/Repetir pedido/);
    await click("Repetir pedido");
    const review=await waitText(/No se agregarán:/);
    assert.match(review,/26\.000/);
    assert.match(review,/Sin referencia/);
    assert.match(review,/Agotado o ya no disponible/);
    assert.equal((await cart()).length,0);
    await checkWidth();
    await click("Cerrar revisión");
    await waitText(/Repetir pedido/);
    assert.equal((await cart()).length,0);
    await click("Repetir pedido");
    await waitText(/No se agregarán:/);
    precio=28000;
    await click("Agregar al carrito y revisar");
    await waitText(/Cambió el carrito o la disponibilidad/);
    assert.equal((await cart()).length,0);
    await click("Agregar al carrito y revisar");
    await waitText(/Carrito de compras/);
    const items=await cart();
    assert.equal(items.length,1);
    assert.equal(items[0].producto.id,"jamon");
    assert.equal(items[0].cantidad,.2);
    assert.equal(items[0].precioUnitarioAplicado,28000);
    assert.equal(items[0].subtotal,5600);
    assert.ok((await evalJS("location.pathname")).endsWith("/carrito"));
    assert.equal(escrituras.length,0);
    console.log("PASS "+width+"px: preview, omitted, no cart changes on cancel, price-change re-review, cart only");
  }
  assert.ok(consultas.some(x=>x.includes("id_pedido=eq."+pedido.id)));
  assert.ok(consultas.some(x=>x.includes("id_cliente=eq."+userId)));
} finally {
  ws?.close();
  proc.kill();
  server.closeAllConnections();
  await new Promise(ok=>server.close(ok));
  console.log("Isolated Chromium test complete; temporary profile "+dataDir);
}
