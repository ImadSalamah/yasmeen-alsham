import test from 'node:test'
import assert from 'node:assert/strict'
import {minorUnits,accountTotals} from '../dist/admin/finance-money.mjs'
test('exact currency conversion and limits',()=>{
 assert.equal(minorUnits('٠٫١٠'),'10')
 assert.equal(minorUnits('9999999999.99'),'999999999999')
 for(const amount of ['0','1.111','1e2','-0.4','10000000000',''])assert.throws(()=>minorUnits(amount))
})
test('unpriced orders, unapplied receipts and pending checks',()=>{
 assert.deepEqual(accountTotals([{total_minor:'1010'},{total_minor:null},{order_status:'cancelled',total_minor:'9999'}],[{collected_minor:2010,pending_minor:0},{collected_minor:0,pending_minor:500}]),{due:1010n,received:2010n,pending:500n,balance:-1000n,unpriced:true})
})
