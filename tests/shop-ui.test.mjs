import test from 'node:test';
import assert from 'node:assert/strict';
import {prepare,unit,maxQty,validQty,measure,lineMinor} from '../dist/catalog.js';
test('Cloudflare product records and sale limits',()=>{
 const old=prepare({name:'عبوة',description:'وصف المنتج\nوحدة البيع: 100 مل',price_minor:600});
 assert.equal(old.description,'وصف المنتج');
 assert.equal(measure(old),'مل');
 assert.equal(lineMinor(old,50),300);
 const kg=prepare({name:'وزن',price_minor:125,description:'وحدة البيع: كغم\nحد الطلب: 3'});
 assert.equal(kg.description,'');
 assert.ok(validQty(kg,1.5)&&!validQty(kg,3.001));
 assert.equal(lineMinor(kg,1.5),188);
 const bag=prepare({name:'سماد عضوي 5 كغم',price_minor:1800});
 assert.equal(unit(bag),'كيس');
 assert.equal(lineMinor(bag,2),3600);
 assert.ok(!validQty(bag,1.5));
 assert.equal(maxQty(prepare({category:'أشتال الخضار'})),1000);
});
