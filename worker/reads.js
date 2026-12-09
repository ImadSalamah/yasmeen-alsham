const catalog=new Set(['site_content','products','home_slides','gallery']);
const operations=new Set(['farmers','orders','order_items','deliveries','order_status_history','audit_logs','profiles']);
const finance=new Set(['finance_settings','finance_order_balances','finance_payment_register','finance_events']);
export function fail(status,message){throw Object.assign(new Error(message),{status})}
export async function read(env,user,table,url){
 if(!catalog.has(table)&&!operations.has(table)&&!finance.has(table))fail(404,'المسار غير موجود');
 if(!catalog.has(table)&&!user)fail(403,'الدخول مخصص للموظفين');
 if(finance.has(table)&&!['admin','manager','finance'].includes(user?.role))fail(403,'صلاحية مالية مطلوبة');
 const p=url.searchParams,filters=[],values=[];
 if(['gallery','home_slides','products'].includes(table)&&(!['admin','manager'].includes(user?.role)||p.get('published')==='eq.true'))filters.push('published=1');
 if(table==='profiles'&&!['admin','manager'].includes(user.role)){filters.push('id=?');values.push(user.id)}
 if(user?.role==='staff'&&operations.has(table)&&table!=='profiles'){
 const scope={orders:'assigned_to=?',farmers:'id IN (SELECT farmer_id FROM orders WHERE assigned_to=?)',order_items:'order_id IN (SELECT id FROM orders WHERE assigned_to=?)',deliveries:'order_id IN (SELECT id FROM orders WHERE assigned_to=?)',order_status_history:'order_id IN (SELECT id FROM orders WHERE assigned_to=?)',audit_logs:'order_id IN (SELECT id FROM orders WHERE assigned_to=?)'};
 filters.push(scope[table]);values.push(user.id);
 }
 for(const key of ['id','order_id','farmer_id','active']){
 const v=p.get(key);if(!v)continue;if(!v.startsWith('eq.'))fail(400,'فلتر غير صالح');filters.push(key+'=?');values.push(v.slice(3)==='true'?1:v.slice(3));
 }
 const orders=(p.get('order')||'').split(',').filter(Boolean).map(part=>{
 const [name,direction='asc']=part.split('.');
 if(!['id','order_number','created_at','updated_at','delivery_date','order_id','paid_on','full_name','name'].includes(name)||!['asc','desc'].includes(direction))fail(400,'ترتيب غير صالح');
 return name+' '+direction;
 });
 const pageSize=Number(p.get('limit')||1000),offset=Number(p.get('offset')||0);
 if(!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>1000||!Number.isSafeInteger(offset)||offset<0)fail(400,'صفحة غير صالحة');
 const sql='SELECT * FROM '+table+(filters.length?' WHERE '+filters.join(' AND '):'')+(orders.length?' ORDER BY '+orders.join(','):'')+' LIMIT ? OFFSET ?';
 const {results}=await env.DB.prepare(sql).bind(...values,pageSize,offset).all();
 if(table==='orders'&&results.length){
 for(let i=0;i<results.length;i+=80){
 const chunk=results.slice(i,i+80),marks=chunk.map(()=>'?').join(',');
 const [fs,items]=await env.DB.batch([env.DB.prepare('SELECT id,full_name,phone FROM farmers WHERE id IN ('+marks+')').bind(...chunk.map(o=>o.farmer_id)),env.DB.prepare('SELECT * FROM order_items WHERE order_id IN ('+marks+')').bind(...chunk.map(o=>o.id))]);
 const farmers=new Map(fs.results.map(f=>[f.id,f]));
 for(const o of chunk){o.farmers=farmers.get(o.farmer_id);o.order_items=items.results.filter(x=>x.order_id===o.id)}
 }}
 return results;
}
