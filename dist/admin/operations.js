import {matchesSearch} from './search.js?v=cf20';
import {accountTotals,displayAmount} from './finance-money.mjs';
const style=document.createElement('link');style.rel='stylesheet';style.href='/admin/operations.css?v=cf19';document.head.append(style);
const stages={new:'طلب جديد',planned:'مخطط',planted:'مزروع',in_production:'قيد الإنتاج',ready:'جاهز للتسليم',delivered:'مسلّم',cancelled:'ملغى'};
const displayDate=v=>v?'<bdi dir="ltr">'+esc(v.split('-').reverse().join('/'))+'</bdi>':'غير محدد';
const paid={unpaid:'راجع حساب المزارع',partial:'مدفوع جزئياً',paid:'مدفوع',credit:'رصيد دائن',unpriced:'غير مسعّر'};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const field=(label,k,type='text',value='',attrs='')=>`<label>${label}<input name="${k}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
const opt=(v,t,selected)=>`<option value="${esc(v)}" ${v===selected?'selected':''}>${esc(t)}</option>`;
const select=(t,k,options)=>`<label>${t}<select name="${k}">${options}</select></label>`;
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Hebron'}).format(new Date());
function dayAfter(day,offset){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10)}
const finance=c=>['admin','manager','finance'].includes(c.role),manage=c=>['admin','manager'].includes(c.role);
const active=o=>!['cancelled','delivered'].includes(o.status);
const msg=t=>`<p class="op-muted">${t}</p>`,empty=()=>msg('لا توجد سجلات مطابقة.');
const rpc=(c,k,body)=>c.db('rpc/'+k,{method:'POST',body});
async function all(c,query){const result=[];for(let offset=0;;offset+=250){const rows=await c.db(query+'&limit=250&offset='+offset);result.push(...rows);if(rows.length<250)return result}}
function modal(root,title){const d=document.createElement('dialog');d.innerHTML=`<header><h3>${esc(title)}</h3><button type="button">إغلاق</button></header><section></section>`;d.querySelector('button').onclick=()=>d.close();d.onclose=()=>d.remove();root.append(d);d.showModal();return d}
function on(root,sel,fn){root.querySelectorAll(sel).forEach(el=>el.onclick=async()=>{try{await fn(el)}catch(e){const d=modal(root,'تعذّر تنفيذ العملية');d.querySelector('section').textContent=e.message}})}
function submit(f,save,done){const status=document.createElement('p');status.setAttribute('role','alert');f.append(status);f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('[type=submit]');if(b.disabled)return;b.disabled=true;try{await save(Object.fromEntries(new FormData(f)));await done()}catch(e){status.textContent=e.message;b.disabled=false}}}
function lineTotal(quantity,minor){
 if(minor==null||!Number.isSafeInteger(quantity)||quantity<1)return 'غير مسعّر';
 const total=BigInt(quantity)*BigInt(minor);
 return (total/100n).toLocaleString('ar-PS-u-nu-latn')+'.'+String(total%100n).padStart(2,'0')+' ₪';
}
const clock=value=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Hebron',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(value);
function price(v){if(!v)return null;v=v.replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace('٫','.');if(!/^\d{1,8}(\.\d{1,2})?$/.test(v))throw Error('أدخل سعر الوحدة بمنزلتين عشريتين كحد أقصى.');const [a,b='']=v.split('.');return Number(BigInt(a)*100n+BigInt(b.padEnd(2,'0')))}
const staffList=c=>all(c,'profiles?select=id,display_name,role&active=eq.true&order=id');
const assignField=(users,value)=>select('المسؤول','assigned',opt('','دون تعيين')+users.filter(u=>u.role!=='finance').map(u=>opt(u.id,u.display_name||u.id,value)).join(''));
const dates=o=>field('الزراعة','planting','date',o.planting_date)+field('الجاهزية المتوقعة','ready','date',o.ready_date)+field('التسليم المتوقع','delivery','date',o.delivery_date,'required');
const boardStage=status=>({planned:'new',in_production:'planted'})[status]||status;
const boardStages={new:'طلب جديد',planted:'مزروع',ready:'جاهز للتسليم',delivered:'مسلّم',cancelled:'ملغى'};
const nextStage={new:'planted',planned:'planted',planted:'ready',in_production:'ready'};
const formatDay=value=>new Intl.DateTimeFormat('ar-PS-u-nu-latn',{day:'numeric',month:'short'}).format(new Date(value+'T12:00:00Z'));
function card(o){
 const overdue=active(o)&&o.delivery_date<today();
 return `<button class="op-card" data-order="${esc(o.id)}"><span class="card-meta"><bdi>#${esc(o.order_number)}</bdi><span class="stage-chip" data-stage="${esc(o.status)}">${boardStages[boardStage(o.status)]}</span></span><strong>${esc(o.farmers?.full_name)}</strong><span>${esc(o.order_items.map(i=>i.crop+' · '+i.requested+' '+i.unit).join('، '))}</span><small class="card-due ${overdue?'overdue':''}">${overdue?'متأخر · ':''}تسليم ${formatDay(o.delivery_date)} ${paid[o.finance?.payment_status]?' · '+paid[o.finance.payment_status]:''}</small></button>`;
}
async function orders(c){const [rows,balances]=await Promise.all([all(c,'orders?select=*,farmers(full_name,phone),order_items(*)&order=delivery_date,id'),finance(c)?all(c,'finance_order_balances?order=order_id'):[]]);const byID=new Map(balances.map(b=>[b.order_id,b]));rows.forEach(o=>o.finance=byID.get(o.id));return rows}
function farmerForm(c,root,f,refresh){
 const d=modal(root,f.id?'تعديل مزارع':'إضافة مزارع');d.querySelector('section').innerHTML=`<form>${field('الاسم الكامل','full_name','text',f.full_name,'required maxlength="180"')}${field('الهاتف','phone','tel',f.phone,'required dir="ltr"')}${field('المنطقة','location','text',f.location)}${field('ملاحظات','notes','text',f.notes)}<button type="submit">حفظ البيانات</button></form>`;
 submit(d.querySelector('form'),v=>c.db('farmers'+(f.id?'?id=eq.'+f.id:''),{method:f.id?'PATCH':'POST',body:v}),()=>{d.close();return refresh()});
}
async function farmers(c,root,refresh){
 const data=await all(c,'farmers?order=full_name,id');root.innerHTML=`<header><h2>المزارعون</h2>${manage(c)?'<button data-add>إضافة مزارع</button>':''}</header><div class="op-filters">${field('بحث عن مزارع','q','search','','placeholder="الاسم أو الهاتف أو المنطقة"')}</div><div data-list></div>`;const q=root.querySelector('input'),list=root.querySelector('[data-list]');let page=0;
 function draw(){const found=data.filter(f=>matchesSearch([f.full_name,f.phone,f.location],q.value));list.innerHTML=found.slice(page*20,page*20+20).map(f=>`<article><strong>${esc(f.full_name)}</strong><span>${esc(f.location)} · <bdi>${esc(f.phone)}</bdi></span><button data-id="${f.id}">ملف المزارع</button>${manage(c)?`<button data-edit="${f.id}">تعديل</button>`:''}</article>`).join('')||empty();if(found.length>20)list.insertAdjacentHTML('beforeend',`<footer><button data-prev ${page?'':'disabled'}>السابق</button> ${page+1} / ${Math.ceil(found.length/20)} <button data-next ${(page+1)*20>=found.length?'disabled':''}>التالي</button></footer>`);on(list,'[data-prev]',()=>{page--;draw()});on(list,'[data-next]',()=>{page++;draw()});on(list,'[data-edit]',b=>farmerForm(c,root,data.find(f=>f.id===b.dataset.edit),refresh));on(list,'[data-id]',async b=>{const f=data.find(f=>f.id===b.dataset.id);const [os,ps,settings]=await Promise.all([orders(c),finance(c)?all(c,'finance_payment_register?farmer_id=eq.'+f.id+'&order=paid_on.desc,id'):[],finance(c)?c.db('finance_settings?select=currency'):[]]);const d=modal(root,f.full_name),s=d.querySelector('section'),history=os.filter(o=>o.farmer_id===f.id);s.innerHTML=`<p>${esc(f.phone)} · ${esc(f.location)}</p><p>${esc(f.notes)}</p><small>رقم الملف ${esc(f.id)} · ${esc(f.created_at.slice(0,10))}</small><h3>سجل الطلبات</h3>${history.map(card).join('')||empty()}${finance(c)?`<h3>الرصيد وفق الطلبات المسعّرة</h3><p>${displayAmount(accountTotals(history.map(o=>o.finance).filter(Boolean),ps).balance,settings[0].currency)}</p><h3>سجل الدفعات</h3>${ps.map(p=>`<article>${esc(p.paid_on)} · ${displayAmount(p.amount_minor,settings[0].currency)} ${p.voided_at?'· معكوسة':''}</article>`).join('')||empty()}`:''}`;on(s,'[data-order]',b=>detail(c,root,b.dataset.order,refresh))})}
 q.oninput=()=>{page=0;draw()};draw();on(root,'[data-add]',()=>farmerForm(c,root,{},refresh));
}
async function create(c,root,refresh){
 const [fs,us]=await Promise.all([all(c,'farmers?select=id,full_name&order=full_name,id'),staffList(c)]);const d=modal(root,'إنشاء طلب مشتل'),s=d.querySelector('section');
 if(!fs.length){s.innerHTML='<p>أضف المزارع لربط الطلب بحسابه.</p><button>إضافة مزارع</button>';s.querySelector('button').onclick=()=>{d.close();farmerForm(c,root,{},()=>create(c,root,refresh))};return}
 s.innerHTML=`<form><div class="op-grid">${select('المزارع','farmer',fs.map(f=>opt(f.id,f.full_name)).join(''))}${assignField(us)}${dates({})}</div><h3>الأصناف</h3><div data-lines></div><button type="button" data-add>إضافة صنف</button>${field('ملاحظات','notes')}<button type="submit">إنشاء الطلب</button></form>`;const container=s.querySelector('[data-lines]');function line(){const el=document.createElement('fieldset');el.className='op-grid';el.innerHTML=field('المحصول','crop','text','','required maxlength="180"')+field('الكمية','qty','number','','required min="1" max="100000000"')+field('الوحدة','unit','text','شتلة','required')+field('سعر الوحدة (اختياري)','price','text','','inputmode="decimal"')+'<output aria-live="polite">إجمالي الصنف —</output><button type="button">حذف الصنف</button>';el.oninput=()=>{const out=el.querySelector('output');try{out.textContent='إجمالي الصنف: '+lineTotal(Number(el.elements.qty.value),price(el.elements.price.value))}catch{out.textContent='تحقق من سعر الوحدة'}};el.querySelector('button').onclick=()=>{if(container.children.length>1)el.remove()};container.append(el)}line();on(s,'[data-add]',line);const id=crypto.randomUUID();
 submit(s.querySelector('form'),v=>rpc(c,'create_order',{p_order:id,p_farmer:v.farmer,p_assigned:v.assigned||null,p_planting:v.planting||null,p_ready:v.ready||null,p_delivery:v.delivery,p_notes:v.notes,p_items:[...container.children].map(el=>{const get=k=>el.querySelector('[name='+k+']').value;return{crop:get('crop'),unit:get('unit'),requested:Number(get('qty')),unit_price_minor:price(get('price'))}})}),()=>{d.close();return refresh()});
}
function timelineMarkup(events){
 let previous='';
 return events.map(e=>{
   const heading=e.date===previous?'':'<h4><bdi>'+esc(e.date.split('-').reverse().join('/'))+'</bdi></h4>';
   previous=e.date;
   return heading+'<article data-kind="'+esc(e.kind)+'" style="display:flex;align-items:baseline;gap:.8rem;flex-wrap:wrap;padding:.65rem;border-inline-start:4px solid '+({'ري':'#3384aa','تسميد':'#638137','رش':'#97654c','مرحلة':'#5e698b'}[e.kind]||'#637b70')+';border-bottom:1px solid #d7dfda"><time dir="ltr">'+esc(e.time||'وقت غير مسجّل')+'</time><strong>'+esc(e.kind==='مرحلة'?e.text:e.kind)+'</strong>'+ (e.kind==='مرحلة'?'':'<span>'+esc(e.text)+'</span>')+ (e.activity?'<small>'+esc(e.activity)+'</small>':'')+'</article>';
 }).join('')||'<p>لا توجد حركات مسجّلة.</p>';
}
function printOrder(order,shop,title,body){
 const page=window.open('','_blank');
 if(!page){alert('اسمح بفتح نافذة الطباعة لهذا الموقع.');return}
 page.opener=null;
 page.document.write('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>'+esc(title)+' · '+esc(order.order_number)+'</title><style>@page{margin:16mm}body{font:16px/1.7 Tahoma,Arial,sans-serif;color:#183e30;max-width:800px;margin:24px auto;padding:0 12px}header{border-bottom:2px solid;padding-bottom:8px}h1,h2,h4,p{margin:.45em 0}table{width:100%;border-collapse:collapse}td,th{text-align:start;padding:8px;border-bottom:1px solid #aaa}article,tr{break-inside:avoid}h4{break-after:avoid}</style><header><strong>'+esc(shop)+'</strong><h1>'+esc(title)+'</h1></header><p>طلب رقم <bdi>#'+esc(order.order_number)+'</bdi> · '+esc(order.farmers?.full_name)+'</p><p>تاريخ الطباعة <bdi>'+today().split('-').reverse().join('/')+'</bdi></p>'+body+'</html>');
 page.document.close();page.focus();page.print();
}
async function detail(c,root,id,refresh){
 const [[o],deliveries,hist,logs,shopRows]=await Promise.all([c.db('orders?id=eq.'+id+'&select=*,farmers(full_name,phone),order_items(*)'),all(c,'deliveries?order_id=eq.'+id+'&order=created_at.desc,id'),all(c,'order_status_history?order_id=eq.'+id+'&order=created_at.desc,id'),all(c,'audit_logs?order_id=eq.'+id+'&order=created_at.desc,id'),c.db('site_content?id=eq.1').catch(()=>[])]);if(!o)throw Error('تعذّر الوصول للطلب');
 const write=active(o)&&(manage(c)||c.role==='staff'&&o.assigned_to===c.user.id),manager=write&&manage(c),users=manager?await staffList(c):[];
 const next=nextStage[o.status],choices=write?[...(next&&next!=='delivered'?[next]:[]),...(manager&&!deliveries.length?['cancelled']:[])]:[];
 const d=modal(root,'طلب #'+o.order_number),s=d.querySelector('section');
 const group=(title,k,body)=>`<details><summary>${title}</summary><form data-form="${k}">${body}<button type="submit">حفظ</button></form></details>`;
 const timeline=[];
 const dayFormatter=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Hebron'});
 const timeFormatter=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Hebron',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 function append(row,kind,text,activity=''){
   const at=new Date(row.created_at);
   timeline.push({stamp:at.getTime(),sequence:Number(row.id)||0,date:dayFormatter.format(at),time:timeFormatter.format(at),kind,text,activity});
 }
 const remainingHistory=[...hist].sort((a,b)=>Number(a.id)-Number(b.id));
 const remainingDeliveries=new Map(deliveries.map(row=>[row.id,row]));
 const cropFor=id=>o.order_items.find(i=>i.id===id);
 function deliveryEntry(row,delivery){
   const item=cropFor(delivery.item_id);
   append(row,'تسليم',[item?.crop,delivery.quantity,item?.unit,delivery.notes].filter(Boolean).join(' · '),'تاريخ التسليم '+delivery.delivery_date.split('-').reverse().join('/'));
 }
 for(const row of [...logs].sort((a,b)=>Number(a.id)-Number(b.id))){
   const data=JSON.parse(row.details);
   if(row.action==='order.status'||row.action==='order.transfer'){
     const index=remainingHistory.findIndex(h=>row.action==='order.transfer'?h.old_status==='cancelled':h.new_status===data.to&&(h.old_status??null)===(data.from??null));
     const history=index<0?null:remainingHistory.splice(index,1)[0];
     append(row,'مرحلة',stages[history?.new_status||data.to]||'نقل الطلب');
   }else if(row.action==='crop.care'){
     append(row,data.kind,[cropFor(data.item)?.crop,data.material,data.note].filter(Boolean).join(' · '),'وقت العمل '+data.date.split('-').reverse().join('/')+(data.time?' '+data.time:''));
   }else if(row.action==='production.update'&&Array.isArray(data.after)){
     append(row,'تحديث الكميات',(cropFor(data.item)?.crop||'')+' · مزروع '+data.after[0]+' · تالف '+data.after[1]+' · جاهز '+data.after[2]);
   }else if(row.action==='delivery.record'&&remainingDeliveries.has(data.delivery)){
     deliveryEntry(row,remainingDeliveries.get(data.delivery));remainingDeliveries.delete(data.delivery);
   }
 }
 for(const h of remainingHistory)append(h,'مرحلة',stages[h.new_status]);
 for(const delivery of remainingDeliveries.values())deliveryEntry(delivery,delivery);
 timeline.sort((a,b)=>a.stamp-b.stamp||a.sequence-b.sequence);
 s.innerHTML=`<h3>${esc(o.farmers?.full_name)} · ${boardStages[boardStage(o.status)]}</h3><section class="crop-history"><h3>سجل الطلب حسب وقت التسجيل</h3>${timelineMarkup(timeline)}</section><nav class="order-actions" aria-label="تعديل الطلب"></nav><p>موعد التسليم ${displayDate(o.delivery_date)} · الزراعة ${displayDate(o.planting_date)} · الجاهزية ${displayDate(o.ready_date)}</p><p>${esc(o.notes)}</p><h3>الإنتاج حسب الصنف</h3>${o.order_items.map(i=>`<section class="op-box"><b>${esc(i.crop)} · ${esc(i.requested)} ${esc(i.unit)}</b><p>إجمالي الصنف: ${lineTotal(i.requested,i.unit_price_minor)}</p><p>مزروع ${i.planted} · تالف ${i.lost} · جاهز تراكمي ${i.ready} · مسلّم ${i.delivered}</p>${write?group('تسجيل عناية بالمحصول','care-'+i.id,select('نوع العناية','kind',['ري','تسميد','رش','فحص','عناية أخرى'].map(x=>opt(x,x)).join(''))+field('تاريخ العمل','date','date',today(),'required max="'+today()+'"')+field('ساعة العمل','time','time',clock(new Date()),'required')+'<label hidden data-material>نوع السماد<input name="material" list="fertilizer-types" maxlength="120"></label>'+field('ملاحظات','note','text','','maxlength="1000"')):''}${write?group('تحديث كميات الإنتاج','qty-'+i.id,['planted','lost','ready'].map((k,j)=>field(['إجمالي المزروع','إجمالي التالف','إجمالي الجاهز شاملاً المسلّم'][j],k,'number',i[k],'required min="0"')).join('')):''}${write&&['ready','in_production'].includes(o.status)&&Math.min(i.ready,i.requested)>i.delivered?group('تسجيل دفعة تسليم','del-'+i.id,field('الكمية المسلّمة الآن','qty','number','','required min="1" max="'+(Math.min(i.ready,i.requested)-i.delivered)+'"')+field('التاريخ الفعلي','date','date',today(),'required max="'+today()+'"')+field('ملاحظات','notes')):''}</section>`).join('')}${choices.length?group(nextStage[o.status]?'الخطوة التالية · '+stages[nextStage[o.status]]:'خيارات المرحلة','stage',select('المرحلة التالية','status',choices.map(k=>opt(k,stages[k])).join(''))):''}${manager?group('تعديل المسؤول والمواعيد','revise',dates(o)+assignField(users,o.assigned_to)+field('ملاحظات','notes','text',o.notes)):''}<h3>متابعة التسليم</h3><p>${o.readiness_confirmed?'تم تأكيد الجاهزية':'بانتظار تأكيد الجاهزية'} · ${o.notified?'تم التواصل مع المزارع':'بانتظار التواصل مع المزارع'}</p><p>${esc(o.followup_note)}</p>${write?group('تحديث المتابعة','follow',select('الجاهزية','ready',opt('0','بانتظار التأكيد',String(+o.readiness_confirmed))+opt('1','جاهز',String(+o.readiness_confirmed)))+select('إشعار المزارع','notified',opt('0','لم يتم التواصل',String(+o.notified))+opt('1','تم التواصل',String(+o.notified)))+field('نتيجة المتابعة / خطة التسليم','notes','text',o.followup_note)):''}${manager&&deliveries.length?group('إقفال طلب بتسليم جزئي','short',field('سبب الاتفاق على الإقفال','reason','text','','required minlength="3"')):''}<h3>دفعات التسليم</h3>${deliveries.map(i=>`<article>${displayDate(i.delivery_date)} · ${esc(o.order_items.find(j=>j.id===i.item_id)?.crop)} · ${i.quantity} · ${esc(i.notes)}</article>`).join('')||empty()}`;
 let phone=(o.farmers?.phone||'').replace(/\D/g,'');if(phone.startsWith('0'))phone='970'+phone.slice(1);if(phone){const a=document.createElement('a');a.href='https://wa.me/'+phone;a.target='_blank';a.rel='noopener';a.textContent='فتح محادثة واتساب مع المزارع';s.append(a)}
 s.insertAdjacentHTML('beforeend','<datalist id="fertilizer-types"><option value="عضوي"><option value="مركّب NPK"><option value="عناصر صغرى"></datalist>');
 for(const form of s.querySelectorAll('form[data-form^="care-"]')){
   const toggle=()=>{const enabled=form.elements.kind.value==='تسميد';form.querySelector('[data-material]').hidden=!enabled;form.elements.material.required=enabled;form.elements.material.disabled=!enabled};
   form.elements.kind.addEventListener('change',toggle);toggle();
 }
 const actions=s.querySelector('.order-actions');
 s.querySelector('.crop-history').before(actions);
 actions.style.cssText='display:flex;flex-wrap:wrap;gap:.45rem;margin-block:1rem';
 const action=(label,fn)=>{const btn=document.createElement('button');btn.type='button';btn.textContent=label;btn.onclick=fn;actions.append(btn)};
 const shop=shopRows[0]?.name||'مشتل ياسمين الشام الزراعي';
 for(const [prefix,label] of [['care-','تسجيل عناية'],['qty-','تحديث الكميات'],['del-','تسجيل تسليم']]){
   const forms=[...s.querySelectorAll('form[data-form^="'+prefix+'"]')];
   if(!forms.length)continue;
   const open=form=>{form.closest('details').open=true;form.scrollIntoView({block:'center'});form.querySelector('select,input')?.focus({preventScroll:true})};
   action(label,()=>{
     if(forms.length===1){open(forms[0]);return}
     const picker=modal(root,label+' · اختر الصنف'),box=picker.querySelector('section');
     forms.forEach(form=>{const item=o.order_items.find(i=>prefix+i.id===form.dataset.form);const b=document.createElement('button');b.textContent=item.crop+' · '+item.requested+' '+item.unit;b.onclick=()=>{picker.close();open(form)};box.append(b)});
   });
 }
 if(finance(c)&&o.status!=='cancelled'&&o.order_items.length&&o.order_items.every(i=>i.unit_price_minor!=null))action('طباعة فاتورة',()=>{
   const rows=o.order_items.map(i=>'<tr><td>'+esc(i.crop)+'</td><td>'+esc(i.requested)+' '+esc(i.unit)+'</td><td>'+lineTotal(1,i.unit_price_minor)+'</td><td>'+lineTotal(i.requested,i.unit_price_minor)+'</td></tr>').join('');
   const total=o.order_items.reduce((sum,i)=>sum+BigInt(i.requested)*BigInt(i.unit_price_minor),0n);
   printOrder(o,shop,'فاتورة طلب','<table><thead><tr><th>الصنف</th><th>الكمية المطلوبة</th><th>سعر الوحدة</th><th>القيمة</th></tr></thead><tbody>'+rows+'</tbody></table><h2>إجمالي الطلب '+lineTotal(1,total)+'</h2>');
 });
 action('طباعة سجل الشتلات',()=>printOrder(o,shop,'سجل أعمال الشتلات',timelineMarkup(timeline)));
 if(o.status==='cancelled'&&manage(c)&&!deliveries.length){
   const prior=hist.find(h=>h.new_status==='cancelled')?.old_status;
   const transferable=o.order_items.some(i=>i.planted>i.lost)||(o.order_items.some(i=>i.planted===0)&&['planted','in_production','ready'].includes(prior));
   if(transferable){
     const others=(await all(c,'farmers?select=id,full_name&order=id')).filter(f=>f.id!==o.farmer_id);
     if(others.length)actions.insertAdjacentHTML('beforeend',group('نقل الشتلات لمزارع آخر','transfer',select('المزارع المستلم','farmer',opt('','اختر المزارع')+others.map(f=>opt(f.id,f.full_name)).join(''))+'<p>ينتقل الطلب كاملاً بالكميات والأسعار المسجّلة. دفعات المزارع السابق تبقى في حسابه.</p>'));
   }
   actions.insertAdjacentHTML('beforeend',group('حذف الطلب الملغى','remove','<p>تبقى دفعات المزارع في حسابه بعد حذف الطلب.</p>'));
 }
 for(const [selector,label] of [['[data-form="stage"]','تغيير المرحلة'],['[data-form="revise"]','تعديل المواعيد والمسؤول']]){
   const form=s.querySelector(selector);
   if(!form)continue;
   const button=document.createElement('button');
   button.type='button';button.textContent=label;
   button.onclick=()=>{form.closest('details').open=true;form.scrollIntoView({block:'center'});form.querySelector('select,input')?.focus({preventScroll:true})};
   actions.append(button);
 }
 for(const f of s.querySelectorAll('[data-form]')){const k=f.dataset.form,key=crypto.randomUUID();submit(f,v=>{
 if(k==='remove'||k==='transfer'){
   if(k==='transfer'&&!v.farmer)throw Error('اختر المزارع المستلم');
   if(!confirm(k==='remove'?'حذف الطلب الملغى نهائياً؟':'نقل كامل الطلب وقيمته للمزارع المحدد؟'))throw Error('لم يتم تنفيذ الإجراء');
   return rpc(c,k==='remove'?'delete_cancelled':'transfer_cancelled',{p_order:id,p_previous_farmer:o.farmer_id,p_farmer:v.farmer});
 }
 if(k==='stage'){if(v.status==='ready'&&!o.order_items.some(i=>i.ready>i.delivered))throw Error('سجّل الكمية الجاهزة للصنف أولاً.');if(v.status==='cancelled'&&!confirm('إلغاء الطلب وإزالة قيمته من حساب المزارع؟ تبقى الدفعات المسجّلة في حسابه.'))throw Error('لم يتم الإلغاء.');return rpc(c,'move_order',{p_order:id,p_from:o.status,p_to:v.status})}
 if(k==='revise')return rpc(c,'revise_order',{p_order:id,p_planting:v.planting||null,p_ready:v.ready||null,p_delivery:v.delivery,p_assigned:v.assigned||null,p_notes:v.notes});
 if(k.startsWith('care-'))return rpc(c,'record_care',{p_id:key,p_item:k.slice(5),p_kind:v.kind,p_date:v.date,p_time:v.time,p_material:v.material||'',p_note:v.note});
 if(k==='short')return rpc(c,'close_short_order',{p_order:id,p_reason:v.reason});
 if(k==='follow')return rpc(c,'update_followup',{p_order:id,p_confirmed:v.ready==='1',p_notified:v.notified==='1',p_note:v.notes});
 if(k.startsWith('qty-'))return rpc(c,'set_production',{p_item:k.slice(4),p_planted:Number(v.planted),p_lost:Number(v.lost),p_ready:Number(v.ready)});
 return rpc(c,'record_delivery',{p_id:key,p_item:k.slice(4),p_quantity:Number(v.qty),p_date:v.date,p_notes:v.notes});
 },()=>{d.close();return refresh()})}
}
const periodLabels={all:'كل المواعيد',today:'اليوم',tomorrow:'غداً',late:'متأخر',active:'الطلبات النشطة',production:'قيد الإنتاج',ready:'شتلات جاهزة'};
function inPeriod(o,k){const t=today();return k==='all'||active(o)&&({today:o.delivery_date===t,tomorrow:o.delivery_date===dayAfter(t,1),late:o.delivery_date<t,active:true,production:o.order_items.some(i=>i.planted-i.lost-i.ready>0),ready:o.order_items.some(i=>i.ready>i.delivered)})[k]}
let period='all';
function enableDrag(board,orders,c,refresh){
 let busy=false;
 for(const card of board.querySelectorAll('[data-order]')){
  const o=orders.find(row=>row.id===card.dataset.order),next=nextStage[o.status];
  if(!next||!(manage(c)||c.role==='staff'&&o.assigned_to===c.user.id))continue;
  const grip=document.createElement('span');grip.className='order-grip';grip.textContent='⠿ اسحب للنقل';card.append(grip);
  let drag=null,skip=false;
  function clear(){
   if(!drag)return;
   clearTimeout(drag.timer);drag.zone?.remove();drag.badge?.remove();drag.lane?.classList.remove('drop-ready');card.classList.remove('lifted');drag=null;
  }
  function hit(e){const el=document.elementFromPoint(e.clientX,e.clientY);return el&&(drag.zone.contains(el)||drag.lane?.contains(el))}
  card.addEventListener('pointerdown',e=>{
   if(busy||drag||!e.isPrimary||e.button!==0)return;
   skip=false;drag={x:e.clientX,y:e.clientY,id:e.pointerId};card.setPointerCapture(e.pointerId);
   drag.timer=setTimeout(()=>{
    if(!card.isConnected){clear();return}
    skip=true;card.classList.add('lifted');
    drag.lane=board.querySelector('section[data-stage="'+next+'"]');drag.lane?.classList.add('drop-ready');
    drag.zone=document.createElement('div');drag.zone.className='order-drop';drag.zone.textContent='أفلت هنا للنقل إلى '+stages[next];document.body.append(drag.zone);
    drag.badge=document.createElement('div');drag.badge.className='order-ghost';drag.badge.textContent='طلب #'+o.order_number;document.body.append(drag.badge);
    drag.badge.style.left=drag.x+'px';drag.badge.style.top=drag.y+'px';
   },380);
  });
  card.addEventListener('pointermove',e=>{
   if(!drag||drag.id!==e.pointerId)return;
   if(!drag.zone){if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>10)clear();return}
   drag.badge.style.left=e.clientX+'px';drag.badge.style.top=e.clientY+'px';drag.zone.classList.toggle('over',!!hit(e));
  });
  card.addEventListener('pointerup',async e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const move=drag.zone&&hit(e);clear();if(!move||busy)return;busy=true;
   try{if(next==='ready'&&!o.order_items.some(i=>i.ready>i.delivered))throw Error('افتح الطلب وسجّل الكمية الجاهزة لكل صنف قبل نقله إلى جاهز للتسليم.');await rpc(c,'move_order',{p_order:o.id,p_from:o.status,p_to:next});await refresh()}
   catch(error){const status=document.createElement('p');status.setAttribute('role','alert');status.textContent=error.message;card.after(status)}
   finally{busy=false}
  });
  for(const type of ['pointercancel','lostpointercapture'])card.addEventListener(type,clear);
  card.addEventListener('contextmenu',e=>{if(drag)e.preventDefault()});
  card.addEventListener('click',e=>{if(skip&&e.detail){skip=false;e.preventDefault();e.stopImmediatePropagation()}},true);
 }
}
async function board(c,root,view,refresh){
 const rows=await orders(c),schedule=view==='schedule';root.innerHTML=`<header><h2>${schedule?'جدول التسليم':'لوحة طلبات المشتل'}</h2>${manage(c)?'<button data-create>إنشاء طلب</button>':''}</header>${schedule&&rows.some(o=>inPeriod(o,'tomorrow'))?msg('يوجد تسليم غداً. افتح الطلب لتأكيد الجاهزية وتسجيل التواصل مع المزارع.'):''}${schedule?'<section data-calendar class="op-box"></section>':''}<div class="op-filters">${field('بحث في الطلبات','q','search','','placeholder="رقم الطلب، الاسم، الهاتف أو المحصول"')}${select('المرحلة','stage',opt('','كل المراحل')+Object.entries(boardStages).map(([k,t])=>opt(k,t)).join(''))}${select('الفترة','period',Object.entries(periodLabels).map(([k,t])=>opt(k,t,period)).join(''))}${field('تاريخ التسليم','day','date')}<button data-reset type="button">مسح الفلاتر</button></div><div role="status" class="matchCount"></div><section data-list></section>`;period='all';
 const list=root.querySelector('[data-list]'),filter=root.querySelector('.op-filters'),value=k=>filter.querySelector('[name='+k+']').value;
 function draw(){const matches=rows.filter(o=>(schedule||o.status!=='delivered'||!o.actual_delivery_date||today()<dayAfter(o.actual_delivery_date,30))&&inPeriod(o,value('period'))&&(!value('day')||o.delivery_date===value('day'))&&(!value('stage')||boardStage(o.status)===value('stage'))&&matchesSearch([o.order_number,o.farmers?.full_name,o.farmers?.phone,...o.order_items.map(i=>i.crop)],value('q')));root.querySelector('.matchCount').textContent='عدد الطلبات: '+matches.length;list.innerHTML=schedule?[...new Set(matches.map(o=>o.delivery_date))].map(dt=>`<section class="op-box"><h3>${displayDate(dt)}</h3>${matches.filter(o=>o.delivery_date===dt).map(card).join('')}</section>`).join('')||empty():`<div class="op-board" tabindex="0">${Object.entries(boardStages).filter(([k])=>!value('stage')||k===value('stage')).map(([k,t])=>`<section data-stage="${k}"><h3>${t}<span class="lane-count">${matches.filter(o=>boardStage(o.status)===k).length}</span></h3>${matches.filter(o=>boardStage(o.status)===k).map(card).join('')||'<p class="lane-empty">لا طلبات في هذه المرحلة</p>'}</section>`).join('')}</div>`;if(!schedule)enableDrag(list.querySelector('.op-board'),matches,c,refresh);on(list,'[data-order]',b=>detail(c,root,b.dataset.order,refresh))}
 draw();filter.oninput=draw;filter.querySelector('[data-reset]').onclick=()=>{for(const el of filter.querySelectorAll('input,select'))el.value=el.name==='period'?'all':'';draw();filter.querySelector('[name=q]').focus()};on(root,'[data-create]',()=>create(c,root,refresh));
 if(schedule){const cal=root.querySelector('[data-calendar]');let month=today().slice(0,7)+'-01';function drawMonth(){const d=new Date(month+'T12:00:00Z'),begin=dayAfter(month,-((d.getUTCDay()+1)%7));const title=new Intl.DateTimeFormat('ar-PS-u-nu-latn',{month:'long',year:'numeric'}).format(d);cal.innerHTML=`<header><h3>${title}</h3><div><button data-m="-1">الشهر السابق</button> <button data-m="1">الشهر التالي</button></div></header><div class="op-cal">${['سبت','أحد','إثنين','ثلاثاء','أربعاء','خميس','جمعة'].map(s=>'<small>'+s+'</small>').join('')}${Array.from({length:42},(_,j)=>{const day=dayAfter(begin,j),count=rows.filter(o=>active(o)&&o.delivery_date===day).length;return day.slice(0,7)===month.slice(0,7)?`<button data-day="${day}" aria-label="${day} · ${count} طلب" class="${count?'busy':''}">${Number(day.slice(-2))} ${count?'('+count+')':''}</button>`:'<span></span>'}).join('')}</div>`;on(cal,'[data-m]',b=>{d.setUTCMonth(d.getUTCMonth()+Number(b.dataset.m));month=d.toISOString().slice(0,10);drawMonth()});on(cal,'[data-day]',b=>{filter.querySelector('[name=day]').value=b.dataset.day;filter.querySelector('[name=period]').value='all';draw();list.scrollIntoView({block:'nearest'})})}drawMonth()}
}
function productionSummary(items){
 const totals=new Map();
 for(const i of items){
  const key=JSON.stringify([i.crop,i.unit]);
  const t=totals.get(key)||{crop:i.crop,unit:i.unit,growing:0,ready:0,lost:0};
  t.growing+=i.planted-i.ready-i.lost;
  t.ready+=i.ready-i.delivered;
  t.lost+=Number(i.lost);
  totals.set(key,t);
 }
 if(!totals.size)return '';
 return `<section class="op-box"><h3>إنتاج الطلبات النشطة حسب المحصول</h3>
 <div class="crop-scroll" tabindex="0"><table><thead><tr><th>المحصول</th><th>الوحدة</th><th>قيد الإنتاج</th><th>جاهز للتسليم</th><th>تالف</th></tr></thead>
 <tbody>${[...totals.values()].sort((a,b)=>b.ready-a.ready).map(t=>`<tr><th scope="row">${esc(t.crop)}</th><td>${esc(t.unit)}</td><td>${t.growing}</td><td>${t.ready}</td><td>${t.lost}</td></tr>`).join('')}</tbody></table></div></section>`;
}
async function dashboard(c,root,refresh){
 const [os,ps,logs,settings]=await Promise.all([orders(c),finance(c)?all(c,'finance_payment_register?order=paid_on.desc,id'):[],c.db('audit_logs?select=action,created_at&order=created_at.desc,id.desc&limit=8'),finance(c)?c.db('finance_settings?select=currency'):[]]);const live=os.filter(active),items=live.flatMap(o=>o.order_items),money=v=>displayAmount(v,settings[0]?.currency);
 const metrics=[['طلبات نشطة',live.length,'orders','active'],['تسليمات اليوم',os.filter(o=>inPeriod(o,'today')).length,'schedule','today'],['شتلات قيد الإنتاج',items.reduce((a,i)=>a+i.planted-i.ready-i.lost,0),'orders','production'],['شتلات جاهزة للتسليم',items.reduce((a,i)=>a+i.ready-i.delivered,0),'orders','ready'],['تسليمات الغد',os.filter(o=>inPeriod(o,'tomorrow')).length,'schedule','tomorrow'],['طلبات متأخرة',os.filter(o=>inPeriod(o,'late')).length,'schedule','late']];
 if(finance(c))metrics.push(['أرصدة الطلبات المستحقة',money(os.filter(o=>o.status!=='cancelled').reduce((a,o)=>{const b=BigInt(o.finance?.balance_minor||0);return a+(b>0n?b:0n)},0n)),'finance','all'],['شيكات قادمة',ps.filter(p=>!p.voided_at&&['received','deposited'].includes(p.check_status)&&p.check_due>=today()).length,'finance','all']);
 root.innerHTML=`<div class="garden-hero"><div><time>${new Intl.DateTimeFormat('ar-PS-u-nu-latn',{weekday:'long',day:'numeric',month:'long',timeZone:'Asia/Hebron'}).format(new Date())}</time><h2>المشتل اليوم</h2><p>${live.length?'لديك '+live.length+' طلب نشط للمتابعة.':'لا توجد طلبات نشطة حاليًا.'}</p><button data-view="orders" data-period="active">فتح لوحة الطلبات</button></div></div><div class="op-stats">${metrics.map(([t,n,v,p])=>`<button data-view="${v}" data-period="${p}">${t}<strong>${esc(n)}</strong></button>`).join('')}</div>${productionSummary(items)}<section class="op-box"><h3>تسليمات الغد · ${dayAfter(today(),1)}</h3>${os.filter(o=>inPeriod(o,'tomorrow')).map(card).join('')||empty()}</section>${finance(c)?`<section class="op-box"><h3>أحدث الدفعات</h3>${ps.slice(0,5).map(p=>`<article>${esc(p.paid_on)} · ${money(p.amount_minor)} ${p.voided_at?'· معكوسة':''}</article>`).join('')||empty()}</section>`:''}<section class="op-box"><h3>آخر الأنشطة</h3>${logs.map(l=>`<article>${esc(l.created_at.slice(0,10))} · ${esc(activity[l.action]||l.action)}</article>`).join('')||empty()}</section>`;
 on(root,'[data-view]',b=>{period=b.dataset.period;c.go(c.role==='finance'&&b.dataset.view==='schedule'?'orders':b.dataset.view)});on(root,'[data-order]',b=>detail(c,root,b.dataset.order,refresh));
}
const activity={'farmer.insert':'إضافة مزارع','farmer.update':'تعديل مزارع','order.status':'تحديث مرحلة طلب','production.update':'تحديث كميات إنتاج','delivery.record':'تسجيل دفعة تسليم','delivery.followup':'متابعة تسليم','order.revise':'تعديل طلب'};
export async function render(c,view){const root=document.createElement('section');root.className='op';root.dir='rtl';c.root.replaceChildren(root);root.textContent='جارٍ تحميل السجلات…';const refresh=()=>render(c,view);try{if(view==='farmers')await farmers(c,root,refresh);else if(['schedule','orders'].includes(view))await board(c,root,view,refresh);else await dashboard(c,root,refresh)}catch(e){root.innerHTML='<p role="alert"></p><button>إعادة المحاولة</button>';root.querySelector('p').textContent=e.message;root.querySelector('button').onclick=refresh}}

