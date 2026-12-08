function reject(status,message){throw Object.assign(new Error(message),{status})}
function id(v){
 if(typeof v!=='string'||!/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(v))reject(400,'معرّف السجل غير صالح.')
 return v
}
function str(v,max,required=false){
 const s=v??''
 if(typeof s!=='string'||s.length>max||(required&&!s.trim()))reject(400,'تحقق من الحقول النصية المطلوبة وطولها.')
 return s.trim()
}
function day(v){
 if(typeof v!=='string'||!/^\d{4}-\d\d-\d\d$/.test(v))reject(400,'أدخل تاريخاً صالحاً.')
 const d=new Date(v+'T00:00:00Z')
 if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v)reject(400,'أدخل تاريخاً صالحاً.')
 return v
}
const allowed={received:['deposited','cleared','bounced','cancelled'],deposited:['cleared','bounced','cancelled'],bounced:['deposited']}
export async function finance(req,env,user,table,url,b){
 if(req.method!=='POST')reject(405,'العملية تتطلب طلب حفظ.')
 if(!user||!['finance','manager','admin'].includes(user.role))reject(403,'لا تملك صلاحية إدارة الحسابات.')
 if(!b||typeof b!=='object'||Array.isArray(b))reject(400,'بيانات العملية غير صالحة.')
 const fn=table.replace(/^rpc\//,''),db=env.DB,p=db.prepare.bind(db),payment=id(b.p_id)
 if(fn==='finance_record'){
  const farmer=id(b.p_farmer),order=b.p_order==null?null:id(b.p_order),paid=day(b.p_date)
  if(paid>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Hebron'}).format(new Date())||!['cash','transfer','check','other'].includes(b.p_method))reject(400,'تحقق من تاريخ الدفعة وطريقتها.')
  if(!['number','string'].includes(typeof b.p_amount)||!/^\d{1,12}$/.test(String(b.p_amount))||Number(b.p_amount)<1)reject(400,'المبلغ غير صالح.')
  const writes=[p('INSERT INTO payments(id,farmer_id,order_id,amount_minor,paid_on,method,notes,recorded_by) VALUES(?,?,?,?,?,?,?,?)').bind(payment,farmer,order,Number(b.p_amount),paid,b.p_method,str(b.p_notes,2000),user.id)]
  if(b.p_method==='check'){
   const issued=day(b.p_issued),due=day(b.p_due)
   if(due<issued)reject(400,'الاستحقاق يسبق تاريخ الإصدار.')
   writes.push(p("INSERT INTO checks(payment_id,check_number,bank,issued_on,due_on,status,changed_by) VALUES(?,?,?,?,?,'received',?)").bind(payment,str(b.p_check_number,100,true),str(b.p_bank,160),issued,due,user.id))
  }
  await db.batch(writes)
  return payment
 }
 let result
 if(fn==='finance_update_check'){
  if(!Object.hasOwn(allowed,b.p_expected)||!allowed[b.p_expected].includes(b.p_next))reject(400,'تغيير حالة الشيك غير صالح.')
  result=await p('UPDATE checks SET status=?,changed_by=?,reason=? WHERE payment_id=? AND status=? AND EXISTS(SELECT 1 FROM payments WHERE id=? AND voided_at IS NULL)').bind(b.p_next,user.id,str(b.p_reason,2000,['bounced','cancelled'].includes(b.p_next)),payment,b.p_expected,payment).run()
 }else if(fn==='finance_void'){
  if(user.role!=='admin')reject(403,'إبطال دفعة يتطلب صلاحية المدير.')
  result=await p("UPDATE payments SET voided_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),voided_by=?,void_reason=? WHERE id=? AND voided_at IS NULL").bind(user.id,str(b.p_reason,2000,true),payment).run()
 }else reject(404,'العملية غير موجودة.')
 if(!result.meta.changes)reject(409,'تغيرت بيانات الدفعة. حدّث الصفحة.')
 return null
}
