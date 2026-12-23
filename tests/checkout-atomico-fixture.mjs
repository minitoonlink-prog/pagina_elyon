// Isolated Postgres/WASM fixture. Never connects to a remote database.
// Usage: PGLITE_PACKAGE_JSON=<local installed package.json> node tests/checkout-atomico-fixture.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const packageJson = process.env.PGLITE_PACKAGE_JSON;
assert.ok(packageJson, "Set PGLITE_PACKAGE_JSON to a local fixture project's package.json");
const require = createRequire(packageJson);
const { PGlite } = require("@electric-sql/pglite");
const db = new PGlite();
const sql = readFileSync(new URL("../supabase/prototypes/checkout-atomico/01_crear_pedido_atomico.sql", import.meta.url), "utf8");
const guard = readFileSync(new URL("../supabase/migrations/20261222015400_proteger_estados_pedidos.sql", import.meta.url), "utf8");
const uid = "11111111-1111-4111-8111-111111111111";
const mayor = "22222222-2222-4222-8222-222222222222";
const disabled = "33333333-3333-4333-8333-333333333333";
const unit = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const peso = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const bad = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const missing = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const inactive = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const key = n => "77777777-7777-4777-8777-" + String(n).padStart(12,"0");
const line = (id=unit,cantidad=1,tipo_venta="UNIDAD",precio_unitario_esperado=4000)=>({id_producto:id,cantidad,tipo_venta,precio_unitario_esperado});
const payload = (items=[line()],extra={})=>({items,direccion_entrega:"Dirección de prueba",observaciones:"Fixture local",metodo_pago:"efectivo",moneda_pago:"COP",...extra});
const q = (text, params=[]) => db.query(text,params);
const exec = text => db.exec(text);
const scalar = async (text, params=[]) => Object.values((await q(text,params)).rows[0])[0];
const setUser = async id => { await q("select set_config('fixture.uid',$1,false)",[id]); };
const invoke = (n,data) => scalar("select public.crear_pedido_atomico($1::uuid,$2::jsonb)", [key(n),JSON.stringify(data)]);
const counts = async () => (await q("select (select count(*)::int from public.pedidos) pedidos,(select count(*)::int from public.detalle_pedido) lineas,(select count(*)::int from elyon_checkout.solicitudes) solicitudes")).rows[0];
let assertions=0;
async function checked(name,fn) { await fn(); assertions++; console.log("PASS", name); }
async function callAs(id,fn){
  await setUser(id);
  await exec("set role authenticated");
  try{return await fn();} finally {await exec("reset role");}
}
async function expectRollback(n,p,match,id=uid){
  const prev=await counts();
  await assert.rejects(callAs(id,()=>invoke(n,p)),match);
  assert.deepEqual(await counts(),prev);
}
try {
  // Explicit synthetic schema based on documented names; enum names/defaults/scales
  // are fixture assumptions, not an assertion that production has identical DDL.
  await exec(`
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('fixture.uid',true),'')::uuid$$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
create type public.tipo_venta_enum as enum('UNIDAD','PESO');
create type public.estado_pedido_enum as enum('pendiente','confirmado','enviado','entregado','cancelado');
create type public.moneda_enum as enum('COP','VES');
create type public.metodo_enum as enum('efectivo','tarjeta','transferencia');
create type public.tipo_cliente_enum as enum('minorista','mayorista');
create table public.perfiles(id uuid primary key,activo boolean not null,tipo_cliente public.tipo_cliente_enum not null,rol text not null default 'cliente');
create table public.configuracion(clave text primary key, valor text not null);
create table public.productos(id uuid primary key,nombre text not null, activo boolean not null,tipo_venta public.tipo_venta_enum not null,
  stock numeric(14,3) not null,precio_minorista numeric(14,2),precio_mayorista numeric(14,2),precio_por_kilo_minorista numeric(14,2),precio_por_kilo_mayorista numeric(14,2));
create table public.pedidos(id uuid primary key default gen_random_uuid(),fecha timestamptz not null default now(),id_cliente uuid not null references public.perfiles,
  subtotal numeric(14,2) not null, impuestos numeric(14,2) not null,costo_envio numeric(14,2) not null,total numeric(14,2) not null,
  moneda_pago public.moneda_enum not null,tasa_cambio numeric(14,6) not null,direccion_entrega text not null,observaciones text,metodo_pago public.metodo_enum not null,
  estado public.estado_pedido_enum not null default 'pendiente');
create table public.detalle_pedido(id uuid primary key default gen_random_uuid(),id_pedido uuid not null references public.pedidos,
  id_producto uuid references public.productos(id),nombre_producto text not null,cantidad numeric(14,3) not null,precio_unitario numeric(14,2) not null,subtotal numeric(14,2) not null);
create table public.pedido_estado_historial(id bigint generated always as identity primary key,id_pedido uuid not null references public.pedidos,
  estado_anterior public.estado_pedido_enum,estado_nuevo public.estado_pedido_enum not null);
create function public.fixture_historia() returns trigger language plpgsql as $$begin
  if new.estado is distinct from old.estado then insert into public.pedido_estado_historial(id_pedido,estado_anterior,estado_nuevo) values(old.id,old.estado,new.estado); end if; return new; end$$;
create trigger fixture_historia after update of estado on public.pedidos for each row execute function public.fixture_historia();
-- Fail deliberately after creating the header, during insertion of a line.
create function public.fixture_linea_fallida() returns trigger language plpgsql as $$begin
  if new.id_producto='cccccccc-cccc-4ccc-8ccc-cccccccccccc' then raise exception 'Falla de detalle simulada'; end if; return new; end$$;
create trigger fixture_linea_fallida before insert on public.detalle_pedido for each row execute function public.fixture_linea_fallida();
insert into public.perfiles(id,activo,tipo_cliente) values
  ('11111111-1111-4111-8111-111111111111',true,'minorista'),
  ('22222222-2222-4222-8222-222222222222',true,'mayorista'),
  ('33333333-3333-4333-8333-333333333333',false,'minorista');
insert into public.configuracion values('tasa_cambio_ves','36.5');
insert into public.productos values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Unidad fixture',true,'UNIDAD',10,4000,3500,null,null),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Peso fixture',true,'PESO',5,null,null,26000,23000),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','Detalle con falla',true,'UNIDAD',10,4000,3500,null,null),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','Inactivo',false,'UNIDAD',10,4000,3500,null,null);
`);
  await exec(guard);
  // The production migration replaces the existing function/INSERT guard; its
  // pre-existing update trigger is replicated here on the synthetic tables.
  await exec("create trigger fixture_stock before update of estado on public.pedidos for each row execute function public.gestionar_stock_pedido()");
  await exec(sql);
  await checked("solo autenticado puede ejecutar y la tabla de idempotencia es privada",async()=>{
    await exec("set role anon");
    try { await assert.rejects(invoke(1,payload()),/permission denied/); await assert.rejects(q("select public.consultar_solicitud_pedido($1::uuid)",[key(1)]),/permission denied/); } finally {await exec("reset role");}
    await callAs(uid,()=>assert.rejects(q("select * from elyon_checkout.solicitudes"),/permission denied/));
    await expectRollback(1,payload(),/iniciar sesión/,"");
    await expectRollback(1,payload(),/Cuenta no habilitada/,disabled);
  });

  let id;
  let duplicateId;
  const pedidoMixto=payload([line(unit,2),line(peso,0.125,"PESO",26000)]);
  await checked("gramos/peso y unidades: precios actuales, total y detalles, stock intacto",async()=>{
    id=await callAs(uid,()=>invoke(2,pedidoMixto));
    const result=(await q("select id_cliente,total::text,subtotal::text,impuestos::text,costo_envio::text,estado,moneda_pago from public.pedidos where id=$1",[id])).rows[0];
    assert.deepEqual(result,{id_cliente:uid,total:"11250.00",subtotal:"11250.00",impuestos:"0.00",costo_envio:"0.00",estado:"pendiente",moneda_pago:"COP"});
    const details=(await q("select id_producto,cantidad::text,precio_unitario::text,subtotal::text from public.detalle_pedido where id_pedido=$1 order by id_producto",[id])).rows;
    assert.deepEqual(details,[{id_producto:unit,cantidad:"2.000",precio_unitario:"4000.00",subtotal:"8000.00"},{id_producto:peso,cantidad:"0.125",precio_unitario:"26000.00",subtotal:"3250.00"}]);
    assert.equal(await scalar("select stock::text from public.productos where id=$1",[peso]),"5.000");
  });

  await checked("reintento después de respuesta perdida y cambio de precio devuelve la misma ID",async()=>{
    await q("update public.productos set precio_minorista=4200 where id=$1",[unit]);
    const same=await callAs(uid,()=>invoke(2,pedidoMixto));
    assert.equal(same,id);
    assert.deepEqual(await counts(),{pedidos:1,lineas:2,solicitudes:1});
    await q("update public.productos set precio_minorista=4000 where id=$1",[unit]);
    await expectRollback(2,payload([line(unit,3)]),/datos diferentes/);
  });

  await checked("dos solicitudes simultáneas a la misma clave regresan una sola ID (motor local serializado)",async()=>{
    const result=await callAs(uid,()=>Promise.all([invoke(3,payload()),invoke(3,payload())]));
    assert.equal(result[0],result[1]);
    duplicateId=result[0];
    assert.deepEqual(await counts(),{pedidos:2,lineas:3,solicitudes:2});
  });

  await checked("cantidad inválida, stock insuficiente, desconocido/inactivo y duplicados no crean registros",async()=>{
    await expectRollback(4,payload([line(unit,11)]),/Stock insuficiente/);
    await expectRollback(4,payload([line(missing)]),/no disponible/);
    await expectRollback(4,payload([line(inactive)]),/no disponible/);
    await expectRollback(4,payload([line(unit,1.1)]),/cantidad entera/);
    await expectRollback(4,payload([line(peso,0.0009,"PESO",26000)]),/gramos enteros/);
    await expectRollback(4,payload([line(unit,-1)]),/positiva y finita/);
    await expectRollback(4,payload([line(unit,1,"PESO",26000)]),/tipo de venta/);
    await expectRollback(4,payload([line(unit,6),line(unit,6)]),/repetido/);
  });
  await checked("precio adulterado, inyección de id_cliente/total o datos de línea rechazados",async()=>{
    await expectRollback(5,payload([line(unit,1,"UNIDAD",1)]),/precio cambió/);
    await expectRollback(5,payload([line()],{id_cliente:mayor,total:1}),/Solicitud no válida/);
    await expectRollback(5,payload([{...line(),subtotal:1}]),/datos no válidos/);
    await expectRollback(5,payload([line(unit,1,"UNIDAD",3500)]),/precio cambió/);
  });
  await checked("mayorista recibe únicamente su tarifa, mismo UUID solicitud independiente por cliente",async()=>{
    const wholesale=await callAs(mayor,()=>invoke(3,payload([line(unit,1,"UNIDAD",3500)])));
    assert.notEqual(wholesale,duplicateId);
    assert.equal(await scalar("select total::text from public.pedidos where id=$1",[wholesale]),"3500.00");
    await q("update public.productos set precio_mayorista=null where id=$1",[unit]);
    await expectRollback(6,payload([line(unit,1,"UNIDAD",3500)]),/precio disponible/,mayor);
    await q("update public.productos set precio_mayorista=3500 where id=$1",[unit]);
  });
  await checked("recuperar clave solo revela pedidos del usuario autenticado",async()=>{
    const status = n => scalar("select public.consultar_solicitud_pedido($1::uuid)", [key(n)]);
    assert.equal(await callAs(uid,()=>status(2)),id);
    assert.equal(await callAs(mayor,()=>status(2)),null);
    assert.equal(await callAs(uid,()=>status(3)),duplicateId);
    assert.ok(await callAs(mayor,()=>status(3)));
    assert.equal(await callAs(uid,()=>status(99)),null);
    await assert.rejects(callAs(disabled,()=>status(2)),/Cuenta no habilitada/);
  });
  await checked("monto COP convierte a gramos enteros y conserva el importe calculado",async()=>{
    const gramos=Math.round(2000/26000*1000);
    assert.equal(gramos,77);
    const porMonto=await callAs(uid,()=>invoke(9,payload([line(peso,gramos/1000,"PESO",26000)])));
    assert.equal(await scalar("select total::text from public.pedidos where id=$1",[porMonto]),"2002.00");
    assert.equal(await scalar("select cantidad::text from public.detalle_pedido where id_pedido=$1",[porMonto]),"0.077");
  });
  await checked("monto en VES conserva tasa de servidor y exige que el cliente haya visto la tasa",async()=>{
    await expectRollback(7,payload([line()],{moneda_pago:"VES",tasa_cambio_esperada:1}),/tasa de cambio cambió/);
    const bolivares=await callAs(uid,()=>invoke(7,payload([line()],{moneda_pago:"VES",tasa_cambio_esperada:36.5})));
    assert.equal(await scalar("select tasa_cambio::text from public.pedidos where id=$1",[bolivares]),"36.500000");
  });
  await checked("fallo después de insertar encabezado revierte pedido, todas las líneas e idempotencia",async()=>{
    await expectRollback(8,payload([line(),line(bad)]),/Falla de detalle simulada/);
    const recovered=await callAs(uid,()=>invoke(8,payload([line()])));
    assert.ok(recovered);
  });
  await checked("confirmación descuenta solo una vez y cancelación repone una vez",async()=>{
    await q("update public.pedidos set estado='confirmado' where id=$1",[id]);
    assert.equal(await scalar("select stock::text from public.productos where id=$1",[unit]),"8.000");
    assert.equal(await scalar("select stock::text from public.productos where id=$1",[peso]),"4.875");
    assert.equal(await callAs(uid,()=>invoke(2,pedidoMixto)),id);
    await q("update public.pedidos set estado='confirmado' where id=$1",[id]);
    assert.equal(await scalar("select stock::text from public.productos where id=$1",[peso]),"4.875");
    await q("update public.pedidos set estado='cancelado' where id=$1",[id]);
    await q("update public.pedidos set estado='cancelado' where id=$1",[id]);
    assert.equal(await scalar("select stock::text from public.productos where id=$1",[peso]),"5.000");
    assert.equal(await scalar("select stock::text from public.productos where id=$1",[unit]),"10.000");
    assert.equal(await callAs(uid,()=>invoke(2,pedidoMixto)),id);
    await assert.rejects(q("update public.pedidos set estado='confirmado' where id=$1",[id]),/No se puede cambiar/);
  });
  console.log(assertions+" fixture scenarios passed. No remote DB access. PGlite serializes requests; multi-session PostgreSQL race test remains after preflight.");
}finally{await db.close();}
