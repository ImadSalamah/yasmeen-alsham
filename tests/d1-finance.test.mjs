import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {DatabaseSync} from 'node:sqlite'
import {finance} from '../worker/finance.js'

test('D1 ledger enforces authorization, exact balances, atomic writes and conditional check transitions',async()=>{
  const db=new DatabaseSync(':memory:')
  try {
    db.exec('PRAGMA foreign_keys=ON; CREATE TABLE profiles(id TEXT PRIMARY KEY);CREATE TABLE farmers(id TEXT PRIMARY KEY);CREATE TABLE orders(id TEXT PRIMARY KEY,order_number INTEGER,farmer_id TEXT,status TEXT);CREATE TABLE order_items(order_id TEXT,requested INTEGER,unit_price_minor INTEGER);')
    db.exec(await readFile(new URL('../worker/finance-schema.sql',import.meta.url),'utf8'))
    const actor=crypto.randomUUID(),farmer=crypto.randomUUID(),order=crypto.randomUUID(),payment=crypto.randomUUID()
    db.prepare('INSERT INTO profiles VALUES(?)').run(actor)
    db.prepare('INSERT INTO farmers VALUES(?)').run(farmer)
    db.prepare("INSERT INTO orders VALUES(?,1,?,'new')").run(order,farmer)
    db.prepare('INSERT INTO order_items VALUES(?,3,333)').run(order)
    const DB={
      prepare(sql){return {bind(...args){return {run(){return {meta:db.prepare(sql).run(...args)}}}}}},
      async batch(stmts){db.exec('BEGIN');try{const results=stmts.map(s=>s.run());db.exec('COMMIT');return results}catch(e){db.exec('ROLLBACK');throw e}}
    }
    const rpc=(fn,b,role='finance')=>finance({method:'POST'},{DB},{id:actor,role},fn,undefined,b)
    const balance=()=>db.prepare('select total_minor,received_minor,pending_minor,balance_minor,payment_status from finance_order_balances').get()
    const record={p_id:payment,p_date:'2020-01-01',p_farmer:farmer,p_order:order,p_amount:'749',p_method:'check',p_check_number:'D1-test',p_issued:'2020-01-01',p_due:'2020-02-01'}
    for(const role of ['staff','manager','unregistered'])await assert.rejects(rpc('finance_record',record,role),{status:403})
    await assert.rejects(rpc('finance_record',{...record,p_date:'2020-02-30'}),{status:400})
    await rpc('finance_record',record)
    await assert.rejects(rpc('finance_record',record))
    assert.deepEqual(Object.values(balance()),['999','0','749','999','unpaid'])
    await rpc('finance_update_check',{p_id:payment,p_expected:'received',p_next:'deposited'})
    await assert.rejects(rpc('finance_update_check',{p_id:payment,p_expected:'received',p_next:'cleared'}),{status:409})
    await rpc('finance_update_check',{p_id:payment,p_expected:'deposited',p_next:'bounced',p_reason:'Test'})
    assert.deepEqual(Object.values(balance()),['999','0','0','999','unpaid'])
    await rpc('finance_update_check',{p_id:payment,p_expected:'bounced',p_next:'deposited'})
    await rpc('finance_update_check',{p_id:payment,p_expected:'deposited',p_next:'cleared'})
    assert.deepEqual(Object.values(balance()),['999','749','0','250','partial'])
    await assert.rejects(rpc('finance_void',{p_id:payment,p_reason:'test'}),{status:403})
    await rpc('finance_void',{p_id:payment,p_reason:'correct entry'},'admin')
    assert.deepEqual(Object.values(balance()),['999','0','0','999','unpaid'])
    assert.equal(db.prepare('select count(*) count from finance_events').get().count,6)
    db.exec("CREATE TRIGGER simulate_bank_failure BEFORE INSERT ON checks BEGIN SELECT RAISE(ABORT,'test rejection'); END;")
    await assert.rejects(rpc('finance_record',{...record,p_id:crypto.randomUUID()}))
    assert.equal(db.prepare('select count(*) count from payments').get().count,1)
    db.prepare('insert into order_items values(?,100000000,1000000000)').run(order)
    assert.equal(balance().total_minor,'100000000000000999')
    db.prepare('insert into order_items values(?,1,NULL)').run(order)
    assert.equal(balance().payment_status,'unpriced')
  }finally{db.close()}
})
