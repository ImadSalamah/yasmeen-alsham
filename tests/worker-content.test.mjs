import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { content,media } from '../worker/content.js';

test('CMS edits require owner and the current record version',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  for(const sql of ['content-schema','content-seed','content-seed'])db.exec(readFileSync(new URL('../worker/'+sql+'.sql',import.meta.url),'utf8'));
  const DB={prepare(sql){return{bind(...args){return{first(){return db.prepare(sql).get(...args)}}}}}};
  const env={DB},url=new URL('https://example.invalid/');
  for(const role of ['staff','manager','finance',undefined]){
   await assert.rejects(content({method:'POST'},env,{role},'products',url,{name:'أشتال',category:'خضار'}),{status:403});
  }
  const admin={role:'admin'};
  const [row]=await content({method:'POST'},env,admin,'products',url,{name:'أشتال',category:'خضار',price_minor:101});
  url.searchParams.set('id','eq.'+row.id);url.searchParams.set('updated_at','eq.'+row.updated_at);
  const [edit]=await content({method:'PATCH'},env,admin,'products',url,{published:true});
  assert.equal(edit.published,1);
  await assert.rejects(content({method:'PATCH'},env,admin,'products',url,{published:false}),{status:409});
  await assert.rejects(content({method:'POST'},env,admin,'gallery',url,{caption:'اختبار',image_url:'javascript:void(0)'}),{status:400});
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM site_content').get().n,1);
 }finally{db.close()}
});
test('image upload requires admin and permitted file signatures, with public retrieval',async()=>{
 const store=new Map();
 const env={BUCKET:{
  put(name,body){store.set(name,{size:body.byteLength,body})},
  get(name){return store.get(name)},head(name){return store.get(name)}
 }};
 const url=new URL('https://example.invalid/api/media'), png=new Uint8Array([137,80,78,71,13,10,26,10,1]);
 const request=(body)=>new Request(url,{method:'POST',headers:{'Content-Type':'image/png'},body});
 await assert.rejects(media(request(png),env,null,url),{status:403});
 await assert.rejects(media(request('invalid'),env,{role:'admin'},url),{status:415});
 const saved=await media(request(png),env,{role:'admin'},url);
 const fileUrl=new URL((await saved.json()).url);
 const fetched=await media(new Request(fileUrl),env,null,fileUrl);
 assert.equal(fetched.headers.get('content-type'),'image/png');
 assert.deepEqual(new Uint8Array(await fetched.arrayBuffer()),png);
});
