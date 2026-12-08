import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const migrations = new URL('../supabase/migrations/', import.meta.url);
const users = Object.fromEntries(['admin','manager','finance','staff','otherStaff','outsider'].map((name,i) =>
  [name, `10000000-0000-4000-8000-00000000000${i + 1}`]));
let database;
const query = (sql, params) => database.query(sql,params);
const scalar = async (sql, params) => Object.values((await query(sql,params)).rows[0])[0];
async function asUser(name, run) {
  await database.exec(`set role ${name === 'anon' ? 'anon' : 'authenticated'}`);
  try {
    await query("select set_config('request.jwt.claim.sub',$1,false)", [users[name] || '']);
    return await run();
  } finally {
    await database.exec('reset role');
    await query("select set_config('request.jwt.claim.sub','',false)");
  }
}
async function cannotRead(name, table) {
  await asUser(name,async () => {
    try {
      assert.equal(await scalar(`select count(*)::int from public.${table}`),0, `${name} read ${table}`);
    } catch(error) {
      if(error.code !== '42501') throw error;
    }
  });
}
before(async () => {
  database = new PGlite();
  await database.exec(await readFile(new URL('./supabase-fixture.sql',import.meta.url),'utf8'));
  const files = (await readdir(migrations)).filter(x=>x.endsWith('.sql')).sort();
  assert.ok(files.length >= 4, 'all four ordered migrations required');
  for(const file of files) {
    try { await database.exec(await readFile(new URL(file,migrations),'utf8')); }
    catch(error) { throw new Error(`Migration ${file} failed: ${error.message}`, {cause:error}); }
  }
  for (const [name,id] of Object.entries(users)) {
    await query('insert into auth.users(id,email) values ($1,$2)',[id,`${name}@example.invalid`]);
    if (name !== 'outsider') await query('insert into public.profiles(id,role,display_name) values ($1,$2,$3)',[id,name === 'otherStaff' ? 'staff' : name,name]);
  }
});
after(async () => database?.close());
test('anonymous and uninvited users cannot see a staff directory',async () => {
  await cannotRead('anon','profiles');
  await cannotRead('outsider','profiles');
});
test('staff cannot assign themselves owner permissions',async () => {
  await asUser('staff',async () => {
    try { await query("update profiles set role='admin' where id=$1",[users.staff]); }
    catch(error) { assert.equal(error.code,'42501'); }
    assert.equal(await scalar('select public.staff_role()'),'staff');
  });
});
test('only administrators publish catalog entries and upload media',async () => {
  const product = await asUser('admin', () => scalar("insert into products(name,category) values ('Test crop','test') returning id"));
  await asUser('anon', async () => {
    assert.equal(await scalar('select count(*)::int from products where id=$1',[product]),0);
    assert.equal(await scalar('select count(*)::int from site_content'),1);
  });
  await asUser('manager', () => assert.rejects(query("insert into products(name,category) values ('x','y')"),{code:'42501'}));
  await asUser('admin', () => query('update products set published=true where id=$1',[product]));
  await asUser('anon',async () => assert.equal(await scalar('select count(*)::int from products where id=$1',[product]),1));
  const bucket = await scalar('select id from storage.buckets limit 1');
  await asUser('admin',async () => {
    await query("insert into storage.objects(bucket_id,name) values ($1,'fixture/photo.jpg')",[bucket]);
    await assert.rejects(query("insert into storage.objects(bucket_id,name) values ($1,'fixture/page.html')",[bucket]),{code:'42501'});
  });
  for(const name of ['anon','outsider','manager','finance','staff']) {
    await asUser(name, () => assert.rejects(query("insert into storage.objects(bucket_id,name) values ($1,'image.jpg')",[bucket]),{code:'42501'}));
  }
});
test('assigned orders, protected receipts, check clearing, reversals and exact balances', async () => {
  const order = '20000000-0000-4000-8000-000000000001';
  const cash = '20000000-0000-4000-8000-000000000002';
  const check = '20000000-0000-4000-8000-000000000003';
  const farmer = await asUser('manager', () => scalar("insert into farmers(full_name,phone) values('Fixture farmer','0590000001') returning id"));
  await asUser('manager', () => query("select create_order($1,$2,date '2001-01-01',date '2001-01-15',date '2001-01-17',$3,'',$4::jsonb)",[
    order,farmer,users.staff,JSON.stringify([{crop:'Test crop',requested:3,unit_price_minor:333}])
  ]));
  for(const table of ['farmers','orders','order_items','order_status_history','audit_logs']) {
    for(const user of ['anon','outsider','otherStaff']) await cannotRead(user,table);
  }
  await asUser('staff',async () => assert.equal(await scalar('select count(*)::int from orders where id=$1',[order]),1));
  const record = (id,amount,method) => query("select finance_record($1,$2,$3,$4,'2001-01-10',$5,'','TEST-001','Test bank','2001-01-10','2001-02-10')",[id,farmer,order,amount,method]);
  for(const role of ['staff','otherStaff','outsider','anon','manager']) {
    await asUser(role, () => assert.rejects(record(cash,250,'cash'),{code:'42501'}));
  }
  async function balance(expected) {
    const columns = 'total_minor,received_minor,pending_minor,balance_minor,payment_status';
    const result = await query(`select ${columns} from finance_order_balances where order_id=$1`,[order]);
    assert.deepEqual(Object.values(result.rows[0]),expected);
  }
  await asUser('finance',async () => {
    await balance(['999','0','0','999','unpaid']);
    await record(cash,250,'cash');
    await assert.rejects(record(cash,250,'cash'),{code:'23505'});
    await record(check,749,'check');
    await balance(['999','250','749','749','partial']);
    await query("select finance_update_check($1,'received','deposited','deposit')",[check]);
    await balance(['999','250','749','749','partial']);
    await query("select finance_update_check($1,'deposited','bounced','bank returned')",[check]);
    await balance(['999','250','0','749','partial']);
    await query("select finance_update_check($1,'bounced','deposited','retry')",[check]);
    await query("select finance_update_check($1,'deposited','cleared','settled')",[check]);
    await balance(['999','999','0','0','paid']);
    await assert.rejects(query("select finance_void($1,'Posting correction')",[cash]),{code:'42501'});
  });
  await asUser('admin',async () => {
    await query("select finance_void($1,'Posting correction')",[cash]);
    await balance(['999','749','0','250','partial']);
    await assert.rejects(query('delete from payments where id=$1',[cash]),{code:'42501'});
    assert.equal(await scalar('select count(*)::int from finance_events where payment_id=$1',[check]),5);
  });
  for(const role of ['anon','outsider','manager','staff']) {
    for(const table of ['payments','checks','finance_events','finance_payment_register','finance_order_balances']) {
      await cannotRead(role,table);
    }
  }
});
for(const file of ['operations.integration.sql','finance-integration.sql']) {
  test(`PostgreSQL integration scenario: ${file}`,async () => {
    await database.exec(await readFile(new URL(file,import.meta.url),'utf8'));
  });
}
