import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {LocalD1} from './d1-fixture.mjs';

const ids=Object.fromEntries(['admin','finance','manager','staff','otherStaff'].map(role=>[role,randomUUID()]));
const user=name=>({id:ids[name],role:name==='otherStaff'?'staff':name});
const readSchema=file=>readFile(new URL('../worker/'+file,import.meta.url),'utf8');

async function setup(t) {
 const DB=new LocalD1(); t.after(()=>DB.close());
 await DB.exec('CREATE TABLE profiles(id TEXT PRIMARY KEY, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, display_name TEXT NOT NULL)');
 for(const name of Object.keys(ids)) {
  const profile=user(name);
  await DB.prepare('INSERT INTO profiles(id,role,display_name) values(?,?,?)').bind(profile.id,profile.role,name).run();
 }
 await DB.exec(await readSchema('ops-schema.sql'));
 return {DB};
}

async function invoke(handler,env,name,table,body,method='POST') {
 const url=new URL('https://test.invalid/api/'+table);
 const request=new Request(url,{method,headers:{'Content-Type':'application/json'}});
 const result=await handler(request,env,user(name),table,url,body);
 if(result instanceof Response && !result.ok) throw Error('Handler responded '+result.status+': '+await result.text());
 return result;
}

async function orderFixture(env) {
 const {operations}=await import('../worker/operations.js');
 const run=(name,table,body)=>invoke(operations,env,name,table,body);
 await run('manager','farmers',{full_name:'Fixture farmer',phone:'0590000001',location:'Test location',notes:''});
 const farmer=await env.DB.prepare('SELECT id FROM farmers').first('id');
 const order=randomUUID();
 const form={p_order:order,p_farmer:farmer,p_assigned:ids.staff,p_planting:'2001-01-01',p_ready:'2001-01-10',p_delivery:'2001-01-15',p_notes:'',
  p_items:[{crop:'Test crop',unit:'شتلة',requested:3,unit_price_minor:333}]};
 await run('manager','rpc/create_order',form);
 const item=await env.DB.prepare('SELECT id FROM order_items WHERE order_id=?').bind(order).first('id');
 assert.ok(item);
 return {farmer,order,item,form,run};
}
test('D1 validates role and assignment, reconciles losses and partial deliveries atomically', async t=>{
 const env=await setup(t);
 const {order,item,form,run}=await orderFixture(env);
 const stage=(name,from,to)=>run(name,'rpc/move_order',{p_order:order,p_from:from,p_to:to});
 const qty=(planted,lost,ready)=>run('staff','rpc/set_production',{p_item:item,p_planted:planted,p_lost:lost,p_ready:ready});
 const deliver=(id,quantity)=>run('staff','rpc/record_delivery',{p_id:id,p_item:item,p_quantity:quantity,p_date:'2001-01-14',p_notes:''});
 await assert.rejects(run('manager','rpc/create_order',form));
 assert.equal(await env.DB.prepare('select count(*) n from orders').first('n'),1);
 await assert.rejects(stage('otherStaff','new','planned'));
 await assert.rejects(stage('finance','new','planned'));
 await assert.rejects(stage('staff','new','ready'));
 await stage('staff','new','planned');
 await assert.rejects(stage('staff','new','planned'));
 await stage('staff','planned','planted');
 await stage('staff','planted','in_production');
 await assert.rejects(qty(3,2,2));
 await qty(4,1,3);
 await stage('staff','in_production','ready');
 const deliveryId=randomUUID();
 await deliver(deliveryId,1);
 await assert.rejects(deliver(deliveryId,1));
 await assert.rejects(deliver(randomUUID(),3));
 assert.equal(await env.DB.prepare('select delivered from order_items where id=?').bind(item).first('delivered'),1);
 await deliver(randomUUID(),2);
 assert.equal(await env.DB.prepare('select status from orders where id=?').bind(order).first('status'),'delivered');
 assert.equal(await env.DB.prepare('select count(*) n from deliveries').first('n'),2);
 assert.equal(await env.DB.prepare('select count(*) n from order_status_history where order_id=?').bind(order).first('n'),6);
});

test('D1 ledger reflects a nursery order, check settlement, and audited void',async t=>{
 const env=await setup(t);
 await env.DB.exec(await readSchema('finance-schema.sql'));
 const {finance}=await import('../worker/finance.js');
 const {farmer,order}=await orderFixture(env);
 const call=(role,fn,body)=>invoke(finance,env,role,'rpc/'+fn,body);
 const p_id=randomUUID();
 const payment={p_id,p_farmer:farmer,p_order:order,p_amount:'250',p_date:'2001-01-15',p_method:'check',p_notes:'',p_check_number:'TEST-ONLY',p_bank:'',p_issued:'2001-01-15',p_due:'2001-01-22'};
 const balance=()=>env.DB.prepare('SELECT total_minor,received_minor,pending_minor,balance_minor,payment_status FROM finance_order_balances WHERE order_id=?').bind(order).first();
 const expectBalance=async values=>assert.deepEqual(Object.values(await balance()),values);
 await expectBalance(['999','0','0','999','unpaid']);
 await assert.rejects(call('manager','finance_record',payment));
 await call('finance','finance_record',payment);
 await assert.rejects(call('finance','finance_record',payment));
 await expectBalance(['999','0','250','999','unpaid']);
 await call('finance','finance_update_check',{p_id,p_expected:'received',p_next:'cleared',p_reason:''});
 await expectBalance(['999','250','0','749','partial']);
 await assert.rejects(call('finance','finance_void',{p_id,p_reason:'test correction'}));
 await call('admin','finance_void',{p_id,p_reason:'test correction'});
 await expectBalance(['999','0','0','999','unpaid']);
 const trail=await env.DB.prepare('SELECT action FROM finance_events WHERE payment_id=? ORDER BY id').bind(p_id).all();
 assert.ok(trail.results.some(row=>row.action==='voided'));
});

test('D1 catalog persists updates and rejects non-admin mutations',async t=>{
 const env=await setup(t);
 await env.DB.exec(await readSchema('content-schema.sql'));
 await env.DB.exec(await readSchema('content-seed.sql'));
 const {content}=await import('../worker/content.js');
 const product={name:'Test crop',category:'test',published:false};
 await assert.rejects(invoke(content,env,'manager','products',product));
 await invoke(content,env,'admin','products',product);
 const row=await env.DB.prepare('SELECT * FROM products').first();
 assert.equal(row.name,'Test crop'); assert.equal(row.published,0);
 const url=new URL('https://test.invalid/api/products?id=eq.'+row.id);
 url.searchParams.set('updated_at','eq.'+row.updated_at);
 await content(new Request(url,{method:'PATCH'}),env,user('admin'),'products',url,{published:true});
 assert.equal(await env.DB.prepare('SELECT published FROM products WHERE id=?').bind(row.id).first('published'),1);
});

test('D1 read paths enforce assignment, finance access and visibility of unpublished products',async t=>{
 const env=await setup(t);
 await env.DB.exec(await readSchema('finance-schema.sql'));
 await env.DB.exec(await readSchema('content-schema.sql'));
 const {read}=await import('../worker/reads.js');
 const {order,farmer}=await orderFixture(env);
 const rows=(role,table,search='')=>read(env,role?user(role):null,table,new URL('https://test.invalid/api/data/'+table+search));
 for(const table of ['farmers','orders','order_items','order_status_history','audit_logs','profiles','finance_order_balances']) {
   await assert.rejects(rows(null,table),{status:403});
 }
 for(const table of ['farmers','orders','order_items','order_status_history','audit_logs']) {
   assert.deepEqual(await rows('otherStaff',table),[]);
 }
 const [assigned]=await rows('staff','orders','?id=eq.'+order);
 assert.equal(assigned.farmers.id,farmer);
 assert.equal(assigned.order_items[0].requested,3);
 for(const role of ['staff','manager']) {
   await assert.rejects(rows(role,'finance_payment_register'),{status:403});
 }
 assert.equal((await rows('finance','finance_order_balances'))[0].order_id,order);
 await env.DB.prepare("INSERT INTO products(id,name,category,published) VALUES('draft','Draft','test',0),('live','Live','test',1)").run();
 assert.deepEqual((await rows(null,'products')).map(row=>row.id),['live']);
 assert.equal((await rows('admin','products')).length,2);
});
