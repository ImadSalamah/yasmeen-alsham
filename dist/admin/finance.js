import {matchesSearch} from './search.js?v=cf20';
import {minorUnits,displayAmount,accountTotals} from './finance-money.mjs'
const css=document.createElement('link')
css.rel='stylesheet';css.href='/admin/finance.css';document.head.append(css)
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const methods={cash:'نقدي',transfer:'تحويل بنكي',check:'شيك',other:'أخرى'}
const statuses={received:'مستلم',deposited:'مودع',cleared:'محصّل',bounced:'مرتجع',cancelled:'ملغى'}
const options=map=>Object.entries(map).map(([k,v])=>`<option value="${esc(k)}">${esc(v)}</option>`).join('')
function dateText(value){
 const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
 return match?match[3]+'/'+match[2]+'/'+match[1]:'—'
}
const dateCell=value=>'<bdi dir="ltr">'+dateText(value)+'</bdi>'
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Hebron'}).format(new Date())
const table=(headers,rows)=>rows.length?`<div style="overflow:auto"><table><thead><tr>${headers.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:'<p>لا توجد سجلات مطابقة.</p>'
async function readAll(db,query) {
 const rows=[]
 for(let offset=0;;) {
  const page=await db(query+'&limit=250&offset='+offset)
  rows.push(...page)
  if(page.length<250)return rows
  offset+=page.length
 }
}
function csvAmount(value){
 const amount=BigInt(value)
 return String(amount/100n)+'.'+String(amount%100n).padStart(2,'0')
}
function exportCsv(headers,rows) {
 const cell=v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"'
 const blob=new Blob(['\ufeff'+[headers,...rows].map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})
 const url=URL.createObjectURL(blob),a=document.createElement('a')
 a.href=url;a.download='سجل-الدفعات-'+today()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export async function render(ctx) {
 const {root,db,role}=ctx
 if(!['admin','manager','finance'].includes(role)){root.textContent='لا تملك صلاحية الوصول للحسابات.';return}
 let farmer='',tab='statement',selected='',editing=false,error=''
 let farmers,orders,receipts,events,currency,paymentId,orderLabels,cropsByOrder
 async function reload() {
  const data=await Promise.all([
   readAll(db,'farmers?select=id,full_name,phone,location&order=id'),readAll(db,'finance_order_balances?select=*&order=order_number.desc'),
   readAll(db,'finance_payment_register?select=*&order=paid_on.desc,id'),readAll(db,'finance_events?select=*&order=id.desc'),
   db('finance_settings?select=currency'),readAll(db,'order_items?select=order_id,crop,requested,unit&order=id')])
  ;[farmers,orders,receipts,events]=data
  currency=data[4]?.[0]?.currency || 'ILS'
  const lines=new Map()
  for(const item of data[5]){
   if(!lines.has(item.order_id))lines.set(item.order_id,[])
   lines.get(item.order_id).push(item.crop+' × '+item.requested+' '+item.unit)
  }
  cropsByOrder=lines
  orderLabels=new Map(orders.map(o=>{
   const crops=lines.get(o.order_id)||[]
   return [o.order_id,['#'+o.order_number,...crops].join(' · ')]
  }))
 }
 const money=v=>displayAmount(v,currency)
 const balanceLabel=value=>value===0n?'مسدّد':money(value<0n?-value:value)+(value<0n?' لصالح المزارع':' على المزارع')
 const farmerName=id=>farmers.find(f=>f.id===id)?.full_name??''
 const orderNo=id=>orderLabels.get(id)??'دفعة على حساب المزارع'
 const farmerOptions=()=>options(Object.fromEntries(farmers.map(f=>[f.id,f.full_name])))
 function paint() {
  const fs=orders.filter(o=>!farmer||o.farmer_id===farmer),ps=receipts.filter(p=>!farmer||p.farmer_id===farmer)
  const sums=accountTotals(fs,ps)
  const checks=ps.filter(p=>p.method==='check'&&!p.voided_at&&['received','deposited'].includes(p.check_status)).sort((a,b)=>a.check_due.localeCompare(b.check_due))
  root.innerHTML=`<section class="finance-pane"><h1>الحسابات والتحصيل</h1><div class="account-filter">
  <span id="farmerCaption">كشف حساب المزارع</span>
  <button type="button" id="finFarmer" aria-expanded="false" aria-controls="farmerChoices" aria-labelledby="farmerCaption finFarmer">${esc(farmerName(farmer)||'جميع المزارعين')}</button>
  <div id="farmerChoices" hidden>
    <input type="search" aria-label="بحث عن مزارع" placeholder="الاسم أو الهاتف أو المنطقة" autocomplete="off">
    <div class="farmer-results"></div>
  </div></div>
  <dl><dt>قيمة الطلبات المسعّرة</dt><dd>${money(sums.due)}</dd><dt>المبلغ المحصّل</dt><dd>${money(sums.received)}</dd><dt>شيكات قيد التحصيل</dt><dd>${money(sums.pending)}</dd><dt>${farmer?'رصيد الحساب':'صافي جميع الحسابات'}</dt><dd>${farmer?balanceLabel(sums.balance):money(sums.balance)}</dd></dl>
  ${sums.unpriced?'<p>توجد طلبات بانتظار التسعير. الرصيد المعروض مؤقت.</p>':''}
  ${sums.pending>0n?'<p>الشيك المستلم يبقى قيد التحصيل. بعد تأكيد البنك، افتح تفاصيل الشيك وغيّر حالته إلى «محصّل» ليُخصم من الرصيد.</p>':''}
  <p><button data-act="new">تسجيل سند قبض</button> <button data-act="csv">تصدير سجل الدفعات CSV</button></p>
  <div role="group" aria-label="عرض الحسابات">${Object.entries({statement:'كشف الحساب',orders:'تفاصيل الطلبات',payments:'سندات القبض',checks:'الشيكات المستحقة',history:'سجل التعديلات'}).map(([k,v])=>`<button data-tab="${k}" aria-pressed="${tab===k}">${v}</button>`).join(' ')}</div>
  <div id="finForm"></div><div id="finBody"></div><p id="finError" role="alert"></p></section>`
  const toggle=root.querySelector('#finFarmer'), panel=root.querySelector('#farmerChoices')
  const search=panel.querySelector('input'), results=panel.querySelector('.farmer-results')
  function filterFarmers(){
   const found=farmers.filter(f=>matchesSearch([f.full_name,f.phone,f.location],search.value))
   const choice=(id,name,info='')=>`<button type="button" data-choice="${esc(id)}" aria-pressed="${id===farmer}">${esc(name)}<small>${esc(info)}</small></button>`
   results.innerHTML=(search.value.trim()?'':choice('','جميع المزارعين'))+
    found.map(f=>choice(f.id,f.full_name,[f.location,f.phone].filter(Boolean).join(' · '))).join('')+
    (!found.length?'<p role="status">لا يوجد مزارع مطابق</p>':'')
   results.scrollTop=0
  }
  function expand(open){
   toggle.setAttribute('aria-expanded',String(open))
   panel.hidden=!open
   if(open){search.value='';filterFarmers();search.focus()}else toggle.focus()
  }
  toggle.onclick=()=>expand(panel.hidden)
  search.oninput=filterFarmers
  panel.onkeydown=e=>{
   if(e.key==='Escape'){e.preventDefault();expand(false)}
   if(e.target===search && e.key==='Enter' && results.childElementCount===1){e.preventDefault();results.querySelector('button')?.click()}
   if(['ArrowDown','ArrowUp'].includes(e.key)){
    e.preventDefault()
    const items=[...results.querySelectorAll('button')]
    const next=items.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)
    if(next<0)search.focus();else items[next]?.focus()
   }
  }
  results.onclick=e=>{
   const pick=e.target.closest('[data-choice]')
   if(!pick)return
   farmer=pick.dataset.choice;selected='';editing=false;paint();root.querySelector('#finFarmer').focus()
  }
  const body=root.querySelector('#finBody')
  if(tab==='statement' && !farmer){
   const accounts=farmers.map(f=>{
    const totals=accountTotals(fs.filter(o=>o.farmer_id===f.id),ps.filter(p=>p.farmer_id===f.id))
    return [esc(f.full_name),money(totals.due),money(totals.received),money(totals.pending),balanceLabel(totals.balance),`<button data-farmer="${esc(f.id)}">كشف الحساب</button>`]
   })
   body.innerHTML=table(['المزارع','قيمة الطلبات','المقبوض','شيكات معلّقة','الرصيد',''],accounts)
   body.querySelectorAll('[data-farmer]').forEach(button=>button.onclick=()=>{farmer=button.dataset.farmer;selected='';editing=false;paint()})
  }else if(tab==='statement'){
   const charges=fs.filter(o=>o.order_status!=='cancelled' && o.total_minor!=null).map(o=>[esc(orderNo(o.order_id)),money(o.total_minor),'—'])
   const credits=ps.filter(p=>BigInt(p.collected_minor)>0n).map(p=>[`<button data-id="${esc(p.id)}">سند قبض</button> · ${dateCell(p.paid_on)} · ${methods[p.method]}`,'—',money(p.collected_minor)])
   body.innerHTML=table(['البيان','مدين · قيمة الطلب','دائن · المبلغ المقبوض'],[...charges,...credits,['المجموع',money(sums.due),money(sums.received)]])+'<p><strong>رصيد الحساب · '+balanceLabel(sums.balance)+'</strong></p>'
  }else if(tab==='orders'){
   body.innerHTML=table(['رقم الطلب','النبتة والكمية','المزارع','قيمة الطلب','حالة التسعير'],fs.map(o=>['<bdi dir="ltr">#'+esc(o.order_number)+'</bdi>',esc((cropsByOrder.get(o.order_id)||[]).join(' · ')||'—'),esc(farmerName(o.farmer_id)),money(o.total_minor),o.order_status==='cancelled'?'ملغى':o.total_minor==null?'بانتظار التسعير':'مسعّر']))
  }else if(tab==='history'){
   body.innerHTML=table(['التاريخ','الدفعة','الإجراء','الحالة السابقة','الحالة الجديدة','السبب','الموظف'],events.filter(e=>ps.some(p=>p.id===e.payment_id)).map(e=>['<bdi dir="ltr">'+esc(new Date(e.at).toLocaleString('en-GB',{timeZone:'Asia/Hebron'}))+'</bdi>',esc(e.payment_id),({recorded:'تسجيل',voided:'إبطال',check_status:'حالة الشيك'})[e.action],statuses[e.previous_status]??'—',statuses[e.new_status]??'—',esc(e.reason),esc(e.actor)]))
  }else{
   body.innerHTML=table(['المزارع','الطلب','تاريخ السند','استحقاق الشيك','المبلغ','الطريقة','الحالة',''],(tab==='checks'?checks:ps).map(p=>[esc(farmerName(p.farmer_id)),esc(orderNo(p.order_id)),dateCell(p.paid_on),p.method==='check'?dateCell(p.check_due):'—',money(p.amount_minor),methods[p.method],p.voided_at?'مبطلة':statuses[p.check_status]??'محصّل',`<button data-id="${esc(p.id)}">تفاصيل</button>`]))
  }
  root.querySelector('#finError').textContent=error
  root.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;selected='';editing=false;paint()})
  root.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>{selected=b.dataset.id;editing=false;paint()})
  root.querySelector('[data-act="new"]').onclick=()=>{editing=true;selected='';paymentId=crypto.randomUUID();paint()}
  root.querySelector('[data-act="csv"]').onclick=()=>{
   const unit=currency==='ILS'?'شيكل':currency
   const headers=['المزارع','البيان','تاريخ السند','طريقة الدفع','حالة السند','استحقاق الشيك','المبلغ ('+unit+')','المحصّل ('+unit+')','قيد التحصيل ('+unit+')']
   const rows=ps.map(p=>[
    farmerName(p.farmer_id),orderNo(p.order_id),dateText(p.paid_on),methods[p.method],
    p.voided_at?'مبطل':statuses[p.check_status]??'محصّل',p.check_due?dateText(p.check_due):'',
    csvAmount(p.amount_minor),csvAmount(p.collected_minor),csvAmount(p.pending_minor)
   ])
   exportCsv(headers,rows)
  }
  if(editing) paymentForm()
  else if(selected)detail(ps.find(p=>p.id===selected))
 }
 function submit(form,createRequest){
  form.onsubmit=async e=>{
   e.preventDefault()
   const button=form.querySelector('button[type=submit]')
   if(button.disabled)return
   button.disabled=true;error=''
   try{
    const [fn,body]=createRequest(new FormData(form))
    await db('rpc/'+fn,{method:'POST',body});editing=false;selected=''
    await reload();paint()
   }catch(err){error=err.message||'تعذّر حفظ العملية.';root.querySelector('#finError').textContent=error;button.disabled=false}
  }
 }
 function paymentForm(){
  const host=root.querySelector('#finForm')
  host.innerHTML=`<h2>تسجيل سند قبض</h2><form class="receipt-entry"><p class="receipt-note">تُسجّل الدفعة على حساب المزارع وتُخصم من رصيده العام.</p><label>المزارع <select name="farmer" required><option value="">اختر المزارع</option>${farmerOptions()}</select></label>
  <label>المبلغ (${esc(currency)}) <input name="amount" dir="ltr" inputmode="decimal" required></label>
  <label>التاريخ <input name="date" type="date" max="${today()}" value="${today()}" required></label><label>الطريقة <select name="method">${options(methods)}</select></label>
  <fieldset hidden disabled><legend>بيانات الشيك</legend><label>رقم الشيك <input name="number" maxlength="100" required></label><label>البنك <input name="bank" maxlength="160"></label>
  <label>تاريخ الإصدار <input type="date" name="issued" required></label><label>الاستحقاق <input type="date" name="due" required></label></fieldset>
  <label class="receipt-notes">ملاحظات <textarea name="notes" maxlength="2000"></textarea></label><div class="receipt-actions"><button type="submit">حفظ الدفعة</button> <button type="button">إغلاق</button></div></form>`
  const form=host.querySelector('form'),fields=form.elements
  fields.farmer.value=farmer
  fields.method.onchange=()=>{const fieldset=form.querySelector('fieldset');fieldset.hidden=fieldset.disabled=fields.method.value!=='check'}
  form.querySelector('[type=button]').onclick=()=>{editing=false;paint()}
  fields.farmer.focus()
  submit(form,f=>['finance_record',{p_id:paymentId,p_farmer:f.get('farmer'),p_order:null,p_amount:minorUnits(f.get('amount')),p_date:f.get('date'),p_method:f.get('method'),p_notes:f.get('notes'),p_check_number:f.get('number'),p_bank:f.get('bank'),p_issued:f.get('issued'),p_due:f.get('due')}])
 }
 function detail(p){
  if(!p)return
  const next=(({received:['deposited','cleared','bounced','cancelled'],deposited:['cleared','bounced','cancelled'],bounced:['deposited']})[p.check_status]??[]).filter(k=>k!=='cleared'||p.check_due<=today())
  const host=root.querySelector('#finForm')
  host.innerHTML=`<h2>تفاصيل الدفعة</h2><dl><dt>رقم الدفعة</dt><dd>${esc(p.id)}</dd><dt>المبلغ</dt><dd>${money(p.amount_minor)}</dd><dt>سُجّلت بواسطة</dt><dd>${esc(p.recorded_by)}</dd><dt>ملاحظات</dt><dd>${esc(p.notes)||'—'}</dd>
  ${p.method==='check'?`<dt>رقم الشيك</dt><dd>${esc(p.check_number)}</dd><dt>البنك</dt><dd>${esc(p.bank)||'—'}</dd><dt>الإصدار / الاستحقاق</dt><dd>${dateCell(p.check_issued)} / ${dateCell(p.check_due)}</dd>`:''}
  ${p.voided_at?`<dt>سبب الإبطال</dt><dd>${esc(p.void_reason)}</dd>`:''}</dl>
  ${!p.voided_at&&p.check_due>today()&&['received','deposited'].includes(p.check_status)?'<p>يتاح تأكيد التحصيل يدويًا من تاريخ الاستحقاق '+dateCell(p.check_due)+'</p>':''}
  ${!p.voided_at&&next.length?`<form id="checkChange"><label>تحديث حالة الشيك <select name="next">${options(Object.fromEntries(next.map(k=>[k,statuses[k]])))}</select></label><label>تفاصيل الإجراء <input name="reason" maxlength="2000" required></label><button type="submit">حفظ الحالة</button></form>`:''}
  ${!p.voided_at&&role==='admin'?'<form id="voidPayment"><label>سبب إبطال الدفعة <input name="reason" maxlength="2000" required></label><button type="submit">إبطال الدفعة</button></form>':''}`
  if(host.querySelector('#checkChange'))submit(host.querySelector('#checkChange'),f=>['finance_update_check',{p_id:p.id,p_expected:p.check_status,p_next:f.get('next'),p_reason:f.get('reason')}])
  if(host.querySelector('#voidPayment'))submit(host.querySelector('#voidPayment'),f=>{
   if(!confirm('تأكيد إبطال الدفعة وإعادة حساب الرصيد؟'))throw Error('تم إلغاء الإجراء.')
   return ['finance_void',{p_id:p.id,p_reason:f.get('reason')}]
  })
 }
 await reload();paint()
}

