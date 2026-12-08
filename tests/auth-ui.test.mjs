import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../dist/server/index.js';
import {LocalD1} from './d1-fixture.mjs';
test('hosted staff entry point binds only the owner, rejects anonymous writes and keeps farmer data private',async()=>{
 const DB=new LocalD1();try{
 DB.sqlite.exec(readFileSync(new URL('../drizzle/0000_nursery.sql',import.meta.url),'utf8'));
 DB.sqlite.prepare("INSERT INTO profiles(id,display_name,role) VALUES(?,?,?)").run('site-id-42','Test','admin');
 const origin='https://nursery.test',headers={'oai-authenticated-user-id':'site-id-42',Origin:origin};
 const call=(path,opts)=>worker.fetch(new Request(origin+path,opts),{DB});
 assert.equal((await call('/api/session')).status,403);
 assert.equal((await call('/api/session',{headers:{...headers,'oai-authenticated-user-id':'unknown'}})).status,403);
 assert.equal((await (await call('/api/session',{headers})).json()).role,'admin');
 assert.equal((await call('/api/data/farmers',{method:'POST',headers:{...headers,Origin:'https://other.test'},body:'{}'})).status,403);
 const created=await call('/api/data/farmers',{method:'POST',headers,body:JSON.stringify({full_name:'مزارع تجريبي',phone:'+12025550123'})});
 assert.equal(created.status,200);
 assert.equal((await (await call('/api/data/farmers',{headers})).json()).length,1);
 assert.equal((await call('/api/data/farmers')).status,403);
 assert.equal((await call('/api/data/site_content?id=eq.1',{headers})).status,200);
 assert.equal((await call('/admin/')).status,200);
 }finally{DB.close()}
});
