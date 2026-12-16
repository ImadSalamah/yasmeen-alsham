const now = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
const transitions = {new:'planned',planned:'planted',planted:'in_production',in_production:'ready'};
const names = ['farmers','create_order','move_order','set_production','record_delivery','record_care','update_followup','revise_order','close_short_order','delete_cancelled','transfer_cancelled'];
function fail(message,status=400){throw Object.assign(new Error(message),{status});}
function str(v,max,min=0){if(typeof v!=='string'||v.trim().length<min||v.length>max)fail('تحقق من النص المدخل');return v.trim();}
function id(v){if(typeof v!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v))fail('معرّف غير صالح');return v;}
function int(v,min=0,max=2147483647){if(!Number.isSafeInteger(v)||v<min||v>max)fail('قيمة رقمية غير صالحة');return v;}
function bool(v){if(typeof v!=='boolean')fail('قيمة غير صالحة');return +v;}
function date(v,optional=false){if(optional&&v==null)return null;if(typeof v!=='string'||!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)fail('تاريخ غير صالح');return v;}
function phone(v){
 let n=str(v,45,6).replace(/[٠-٩]/g,c=>c.charCodeAt(0)-1632).replace(/[۰-۹]/g,c=>c.charCodeAt(0)-1776).replace(/[\s()-]/g,'').replace(/^00/,'+');
 if(/^0[25-9]\d{7,8}$/.test(n))n='+970'+n.slice(1);
 if(/^970\d+$/.test(n))n='+'+n;
 if(!/^\+?[1-9]\d{5,14}$/.test(n))fail('رقم الهاتف غير صالح');
 return n;
}
export async function operations(req,env,user,table,url,b){
 const name=table.replace(/^rpc\//,'');
 if(!names.includes(name)||(name==='farmers'&&req.method==='GET'))return undefined;
 if(name==='farmers'?!['POST','PATCH'].includes(req.method):req.method!=='POST')fail('عملية غير متاحة',405);
 const manager=['admin','manager'].includes(user?.role);
 const manage=['farmers','create_order','revise_order','close_short_order','delete_cancelled','transfer_cancelled'].includes(name)||(name==='move_order'&&b?.p_to==='cancelled');
 if(!user?.id||(!manager&&(manage||user.role!=='staff')))fail('صلاحيات غير كافية',403);
 if(!b||typeof b!=='object'||Array.isArray(b))fail('بيانات غير صالحة');
 const db=env.DB, batch=[];
 const add=(sql,...args)=>batch.push(db.prepare(sql).bind(...args));
 // Guard queries run in the write transaction so assignment and state cannot race.
 const guard=(sql,...args)=>add('INSERT INTO ops_assertion(ok) SELECT CASE WHEN ('+sql+') THEN 1 ELSE 0 END',...args);
 const audit=(order,action,details)=>add('INSERT INTO audit_logs(order_id,actor_id,action,details) VALUES(?,?,?,?)',order,user.id,action,JSON.stringify(details));
 const history=(order,from,to)=>add('INSERT INTO order_status_history(order_id,old_status,new_status,actor_id) VALUES(?,?,?,?)',order,from,to,user.id);
 guard('EXISTS(SELECT 1 FROM profiles WHERE id=? AND active=1 AND role=?)',user.id,user.role);
 let result=null,order;
 if(name==='farmers'){
   const fields={full_name:v=>str(v,180,2),phone,location:v=>str(v,300),notes:v=>str(v,5000)}, keys=Object.keys(b);
   if(!keys.length||keys.some(k=>!Object.hasOwn(fields,k)))fail('حقول مزارع غير صالحة');
   const vals=keys.map(k=>fields[k](b[k]));let farmer;
   if(req.method==='POST'){
     if(!keys.includes('full_name')||!keys.includes('phone'))fail('أدخل الاسم والهاتف');
     farmer=crypto.randomUUID();add('INSERT INTO farmers(id,'+keys.join(',')+') VALUES(?,'+keys.map(()=>'?').join(',')+')',farmer,...vals);
   }else{
     farmer=id(url.searchParams.get('id')?.replace(/^eq\./,''));guard('EXISTS(SELECT 1 FROM farmers WHERE id=?)',farmer);
     add('UPDATE farmers SET '+keys.map(k=>k+'=?').join(',')+' WHERE id=?',...vals,farmer);
   }
   audit(null,req.method==='POST'?'farmer.insert':'farmer.update',{farmer_id:farmer});result=[{id:farmer}];
 }else{
   if(['set_production','record_delivery','record_care'].includes(name)){
     const row=await db.prepare('SELECT order_id FROM order_items WHERE id=?').bind(id(b.p_item)).first();
     if(!row)fail('تعذّر الوصول للطلب',404);order=row.order_id;
   }else order=id(b.p_order);
   const resolving=['delete_cancelled','transfer_cancelled'].includes(name);
   if(!resolving && name!=='create_order')guard("EXISTS(SELECT 1 FROM orders WHERE id=? AND (?=1 OR assigned_to=?) AND status NOT IN ('delivered','cancelled'))",order,+manager,user.id);
   if(resolving){
     const previous=id(b.p_previous_farmer);
     guard("EXISTS(SELECT 1 FROM orders WHERE id=? AND status='cancelled' AND farmer_id=?)",order,previous);
     guard('NOT EXISTS(SELECT 1 FROM deliveries WHERE order_id=?)',order);
     add('UPDATE payments SET order_id=NULL WHERE order_id=?',order);
     if(name==='transfer_cancelled'){
       const target=id(b.p_farmer);
       if(target===previous)fail('اختر مزارعاً آخر');
       guard('EXISTS(SELECT 1 FROM farmers WHERE id=?)',target);
       guard("EXISTS(SELECT 1 FROM order_items WHERE order_id=? AND planted>lost) OR (EXISTS(SELECT 1 FROM order_items WHERE order_id=? AND planted=0) AND (SELECT old_status FROM order_status_history WHERE order_id=? AND new_status='cancelled' ORDER BY id DESC LIMIT 1) IN ('planted','in_production','ready'))",order,order,order);
       add("UPDATE orders SET farmer_id=?,status=CASE WHEN EXISTS(SELECT 1 FROM order_items WHERE order_id=? AND ready>delivered) THEN 'ready' ELSE 'planted' END,notified=0,readiness_confirmed=0,followup_note='',updated_at="+now+" WHERE id=?",target,order,order);
       add("INSERT INTO order_status_history(order_id,old_status,new_status,actor_id) SELECT id,'cancelled',status,? FROM orders WHERE id=?",user.id,order);
       audit(order,'order.transfer',{previous_farmer:previous,new_farmer:target});
     }else{
       audit(order,'order.delete',{farmer_id:previous});
       add("UPDATE audit_logs SET details=json_set(details,'$.deleted_order_id',order_id,'$.deleted_order_number',(SELECT order_number FROM orders WHERE id=?)),order_id=NULL WHERE order_id=?",order,order);
       add('DELETE FROM order_status_history WHERE order_id=?',order);
       add('DELETE FROM order_items WHERE order_id=?',order);
       add('DELETE FROM orders WHERE id=?',order);
     }
   }else if(['create_order','revise_order'].includes(name)){
     const planting=date(b.p_planting,true),ready=date(b.p_ready,true),delivery=date(b.p_delivery),assigned=b.p_assigned==null?null:str(b.p_assigned,256,1),notes=str(b.p_notes??'',5000);
     if((planting&&ready&&planting>ready)||(planting&&planting>delivery)||(ready&&ready>delivery))fail('رتّب المواعيد بحيث تسبق الزراعة الجاهزية والتسليم أو تتزامن معها.');
     if(assigned)guard("EXISTS(SELECT 1 FROM profiles WHERE id=? AND active=1 AND role IN ('admin','manager','staff'))",assigned);
     if(name==='create_order'){
       if(!Array.isArray(b.p_items)||!b.p_items.length||b.p_items.length>200)fail('اختر من بند واحد حتى 200 بند');
       const rows=b.p_items.map(i=>({id:crypto.randomUUID(),crop:str(i?.crop,180,1),unit:str(i?.unit||'شتلة',40,1),qty:int(i?.requested,1,100000000),price:i?.unit_price_minor==null?null:int(i.unit_price_minor,0,1000000000)}));
       add('INSERT INTO orders(id,farmer_id,planting_date,ready_date,delivery_date,assigned_to,notes,created_by) VALUES(?,?,?,?,?,?,?,?)',order,id(b.p_farmer),planting,ready,delivery,assigned,notes,user.id);
       add("INSERT INTO order_items(id,order_id,crop,unit,requested,unit_price_minor) SELECT value->>'$.id',?,value->>'$.crop',value->>'$.unit',value->>'$.qty',value->>'$.price' FROM json_each(?)",order,JSON.stringify(rows));
       history(order,null,'new');audit(order,'order.status',{from:null,to:'new'});result=order;
     }else{
       add("INSERT INTO audit_logs(order_id,actor_id,action,details) SELECT id,?,'order.revise',json_object('old_delivery',delivery_date,'new_delivery',?,'old_assignee',assigned_to,'new_assignee',?) FROM orders WHERE id=?",user.id,delivery,assigned,order);
       add('UPDATE orders SET planting_date=?,ready_date=?,notified=CASE WHEN delivery_date<>? THEN 0 ELSE notified END,delivery_date=?,assigned_to=?,notes=?,updated_at='+now+' WHERE id=?',planting,ready,delivery,delivery,assigned,notes,order);
     }
   }else if(name==='move_order'){
     const from=str(b.p_from,40,1),to=str(b.p_to,40,1);
     if(to!=='cancelled'&&(!Object.hasOwn(transitions,from)||(transitions[from]!==to && !(from==='new'&&to==='planted') && !(from==='planted'&&to==='ready'))))fail('مرحلة غير متاحة');
     guard('EXISTS(SELECT 1 FROM orders WHERE id=? AND status=?)',order,from);
     if(to==='cancelled')guard('NOT EXISTS(SELECT 1 FROM deliveries WHERE order_id=?)',order);
     if(to==='ready')guard('EXISTS(SELECT 1 FROM order_items WHERE order_id=? AND ready>delivered)',order);
     add('UPDATE orders SET status=?,updated_at='+now+' WHERE id=?',to,order);history(order,from,to);audit(order,'order.status',{from,to});
   }else if(name==='record_care'){
     const kind=str(b.p_kind,40,1);
     if(!['ري','تسميد','رش','فحص','عناية أخرى'].includes(kind))fail('نوع عناية غير صالح');
     const time=b.p_time??'';
     if(time!==''&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))fail('ساعة العمل غير صالحة');
     const material=str(b.p_material??'',120,kind==='تسميد'&&b.p_time!==undefined?1:0);
     const local=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Hebron',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
     const t=Object.fromEntries(local.map(x=>[x.type,x.value]));
     if(date(b.p_date)+' '+(time||'00:00')>t.year+'-'+t.month+'-'+t.day+' '+t.hour+':'+t.minute)fail('وقت العناية لا يمكن أن يكون في المستقبل.');
     if(await db.prepare('SELECT 1 FROM orders WHERE id=? AND planting_date>? AND (?=1 OR assigned_to=?)').bind(order,b.p_date,+manager,user.id).first())fail('تاريخ العناية يسبق تاريخ الزراعة.');
     guard('EXISTS(SELECT 1 FROM orders WHERE id=? AND (planting_date IS NULL OR planting_date<=?))',order,b.p_date);
     const details={key:id(b.p_id),item:b.p_item,kind,date:date(b.p_date),time,material,note:str(b.p_note??'',1000)};
     add("INSERT INTO audit_logs(order_id,actor_id,action,details) SELECT ?,?,'crop.care',? WHERE NOT EXISTS(SELECT 1 FROM audit_logs WHERE order_id=? AND action='crop.care' AND json_extract(details,'$.key')=?)",order,user.id,JSON.stringify(details),order,details.key);
   }else if(name==='set_production'){
     const values=[int(b.p_planted),int(b.p_lost),int(b.p_ready)];
     if(values[1]+values[2]>values[0])fail('مجموع التالف والجاهز أكبر من عدد الشتلات المزروعة.');
     add("INSERT INTO audit_logs(order_id,actor_id,action,details) SELECT order_id,?,'production.update',json_object('item',id,'before',json_array(planted,lost,ready),'after',json_array(?,?,?)) FROM order_items WHERE id=?",user.id,...values,b.p_item);
     add('UPDATE order_items SET planted=?,lost=?,ready=? WHERE id=? AND order_id=?',...values,b.p_item,order);
     add('UPDATE orders SET updated_at='+now+' WHERE id=?',order);
   }else if(name==='update_followup'){
     const confirmed=bool(b.p_confirmed),notified=bool(b.p_notified),note=str(b.p_note??'',5000);
     add('UPDATE orders SET readiness_confirmed=?,notified=?,followup_note=?,updated_at='+now+' WHERE id=?',confirmed,notified,note,order);
     audit(order,'delivery.followup',{confirmed,notified,note});
   }else{
     guard("EXISTS(SELECT 1 FROM orders WHERE id=? AND status IN ('ready','in_production'))",order);
     let complete='1';
     if(name==='record_delivery'){
       const key=id(b.p_id),quantity=int(b.p_quantity,1),dt=date(b.p_date);
       const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Hebron',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
       if(dt>today)fail('لا يمكن تسجيل تسليم في المستقبل');
       guard('EXISTS(SELECT 1 FROM orders WHERE id=? AND (planting_date IS NULL OR planting_date<=?))',order,dt);
       add('INSERT INTO deliveries(id,order_id,item_id,quantity,delivery_date,notes,actor_id) VALUES(?,?,?,?,?,?,?)',key,order,b.p_item,quantity,dt,str(b.p_notes??'',5000),user.id);
       add('UPDATE order_items SET delivered=delivered+? WHERE id=? AND order_id=?',quantity,b.p_item,order);
       audit(order,'delivery.record',{delivery:key,quantity});result=key;complete='NOT EXISTS(SELECT 1 FROM order_items i WHERE i.order_id=orders.id AND i.delivered<i.requested)';
     }else{
       guard('EXISTS(SELECT 1 FROM deliveries WHERE order_id=?)',order);audit(order,'order.short_closure',{reason:str(b.p_reason,5000,3)});
     }
     add("INSERT INTO order_status_history(order_id,old_status,new_status,actor_id) SELECT id,status,'delivered',? FROM orders WHERE id=? AND "+complete,user.id,order);
     add("INSERT INTO audit_logs(order_id,actor_id,action,details) SELECT id,?,'order.status',json_object('from',status,'to','delivered') FROM orders WHERE id=? AND "+complete,user.id,order);
     add("UPDATE orders SET status='delivered',actual_delivery_date=(SELECT MAX(delivery_date) FROM deliveries WHERE order_id=orders.id) WHERE id=? AND "+complete,order);
     add('UPDATE orders SET updated_at='+now+' WHERE id=?',order);
   }
 }
 add('DELETE FROM ops_assertion');
 try{await db.batch(batch);}catch(e){
   if(name==='farmers'&&/unique.*farmers.phone/i.test(e.message+' '+(e?.cause?.message??'')))fail('رقم الهاتف مسجل لمزارع آخر. ابحث عنه قبل الإضافة.',409);
   if(/constraint|unique|foreign key/i.test(e.message+' '+(e?.cause?.message??'')))fail('تعذّر حفظ التعديل. تحقق من حالة الطلب والصلاحيات والكميات والتكرار.',409);
   throw e;
 }
 return result;
}

