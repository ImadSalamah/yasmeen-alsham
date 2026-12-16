import {departments,prepare,basis,measure,unit,maxQty,weighed,validQty,lineMinor,equation} from './catalog.js?v=cf19';
const productById=id=>products.find(p=>String(p.id)===id);
const rounded=n=>Math.round(n*1000)/1000;
import {configured,setupNumbers,digits} from './api.js?v=cf19';
setupNumbers();
const pages={home:'الرئيسية',products:'المنتجات',services:'خدماتنا',gallery:'المعرض',about:'عن المشتل',contact:'تواصل معنا'};
const defaults={name:'مشتل ياسمين الشام الزراعي',intro:'نُنتج الأشتال ونوفّر النباتات والمستلزمات الزراعية للمزارعين وأصحاب الحدائق في عقابا، طوباس.',about:'يجمع مشتل ياسمين الشام في عقابا بين إنتاج الأشتال ومتجر المستلزمات الزراعية. نعمل مع المزارعين وأصحاب الحدائق على اختيار ما يلائم الأرض والموسم، من الأشتال والبذور إلى مستلزمات الري والعناية بالنبات.',address:'عنوان المشتل',landmark:'',phone:'12025550101',phone_alt:'12025550102',whatsapp:'9712025550101',facebook:'https://example.org'};
const services=[['إنتاج الأشتال','تواصل معنا لتحديد الصنف والكمية وموعد الزراعة المطلوب.','sprout'],['تطعيم الأشتال','ناقش خيارات التطعيم المناسبة لمحصولك وظروف الزراعة.','leaf'],['استشارات زراعية','شاركنا تفاصيل محصولك وأسئلتك عن الزراعة والعناية بالنبات.','chat'],['إشراف فني على المشاتل','استفسر عن متابعة أعمال المشتل واحتياجات الإنتاج.','tree'],['تجهيز المزارع','حدّد احتياجات التجهيز قبل بدء الموسم الزراعي.','tools'],['أنظمة ومستلزمات الري','استفسر عن خيارات الري والتجهيزات المناسبة لمساحتك.','water']];
const paths={sprout:'M12 22v-9M12 15C5 16 2 11 2 6c7 0 10 3 10 9Zm0-3C12 5 16 2 22 2c0 6-3 10-10 10Z',leaf:'M3 19C2 7 9 3 21 3c1 11-4 18-14 16M2 22 16 9m-9 8v-5m4 1h5',tree:'M12 22v-9m0 4-4-3m4 1 4-4M6 15a4 4 0 0 1-1-8 5 5 0 0 1 9-4 4 4 0 0 1 6 5 4 4 0 0 1-1 8',pot:'M5 13h14l-2 8H7Zm-2-3h18v3H3Zm9 0V5m0 3C7 8 6 4 6 2c4 0 6 2 6 5m0 0c0-3 3-5 6-5 0 3-2 5-6 6',water:'M12 2s-7 8-7 13a7 7 0 0 0 14 0c0-5-7-13-7-13Zm-4 14c0 2 2 4 4 4',tools:'m5 22 10-12m1-8-4 5a3 3 0 0 0 5 4l4-5M17 8l3-4',chat:'M21 11a9 9 0 0 1-13 8l-5 2 1-5A9 9 0 1 1 21 11ZM8 8c1 4 3 6 7 7l2-2-3-2-1 1-2-2 1-1-2-3Z',pin:'M19 9c0 5-7 12-7 12S5 14 5 9a7 7 0 1 1 14 0ZM14 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',grid:'M2 2h8v8H2Zm12 0h8v8h-8ZM2 14h8v8H2Zm12 0h8v8h-8Z'};
const icon=k=>'<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function safe(s){try{const u=new URL(s);return u.protocol==='https:'?u.href:''}catch{return ''}}
let content={...defaults},products=[],gallery=[],slides=[],slideTimer,loadError=false;
const main=document.getElementById('main'),nav=document.getElementById('nav'),menu=document.querySelector('.menu');
function wa(message){const n=digits(content.whatsapp||'').replace(/\D/g,'').replace(/^00/,'').replace(/^(970|972)0(?=5\d{8}$)/,'$1');return /^[1-9]\d{7,14}$/.test(n)&&n!==defaults.whatsapp?'https://wa.me/'+n+'?text='+encodeURIComponent(digits(message)):'#contact'}
const link=(url,label,cl='btn',ico='')=>'<a class="'+cl+'" href="'+esc(url)+'">'+(ico?icon(ico):'')+esc(label)+'</a>';
const servicesGrid=limit=>'<div class="service-grid">'+services.slice(0,limit).map(([n,d,i])=>'<article class="service">'+icon(i)+'<h3>'+n+'</h3><p>'+d+'</p>'+link(wa('مرحبا، أود الاستفسار عن خدمة '+n),'استفسر عن الخدمة','textlink')+'</article>').join('')+'</div>';
const titleSection=(title,href,label)=>'<div class="section-head"><h2>'+title+'</h2>'+link(href,label,'textlink')+'</div>';
const bandIcons=['sprout','leaf','pot','tree','pot','sprout','leaf','water','tools','pot'];
const colors=['#e6edde','#f4e9d4','#e6ebe5','#f1e8da'];
const band=(cat,i)=>'<a class="band" style="--t:'+colors[i%4]+'" href="#products?category='+encodeURIComponent(cat)+'">'+icon(bandIcons[i]||'leaf')+'<strong>'+esc(cat)+'</strong></a>';
const cartKey='yasmeen.basket.v1';
const basket=new Map();
try{
 for(const [id,n] of JSON.parse(localStorage.getItem(cartKey)||'[]'))
  if(typeof id==='string'&&Number.isFinite(n)&&n>0&&n<=99999)basket.set(id,n);
}catch{}
const drawer=document.querySelector('#basket'),trigger=document.querySelector('#openBasket');
let loaded=!configured;
function orderSummary(rows){
 let total=0,priced=0;
 const lines=rows.map(({p,n})=>{
  if(p.price_minor!=null){total+=lineMinor(p,n);priced++}
  return '• '+p.name+' — '+equation(p,n);
 });
 const estimate=priced?(priced===rows.length?'المجموع التقديري':'مجموع الأصناف المسعّرة فقط')+': '+(total/100).toFixed(2)+' ₪':'السعر حسب الاستفسار';
 return {estimate,message:['مرحبًا مشتل ياسمين الشام، أرغب بطلب الأصناف التالية:',...lines,estimate,'هل يمكن تأكيد التوفر والسعر النهائي وموعد الاستلام؟'].join('\n')};
}
function updateBasket(){
 const count=basket.size;
 trigger.querySelector('b').textContent=count;
 trigger.setAttribute('aria-label','السلة، عدد الأصناف '+count);
 for(const box of main.querySelectorAll('.quickBuy'))syncQuantity(box);
 const review=document.getElementById('reviewCart');
 review.hidden=!count||!['products','home'].includes(document.body.dataset.page);
 review.textContent='مراجعة السلة · عدد الأصناف '+count+'';
 orderPanel();
 if(!drawer.open)return;
 const body=drawer.querySelector('#cartBody');
 if(!loaded){body.textContent=loadError?'تعذّر تحميل المنتجات. أعد تحميل الصفحة للمحاولة مجددًا.':'جارٍ تحميل المنتجات…';return}
 const rows=[...basket].map(([id,n])=>({id,n,p:products.find(p=>String(p.id)===id)}));
 if(!rows.length){body.innerHTML='<p>سلّتك فارغة. اختر الأصناف التي ترغب بطلبها.</p><a href="#products" class="btn" data-close>تصفّح المنتجات</a>';return}
 const blocked=rows.some(({p})=>!p||p.availability==='unavailable');
 body.innerHTML=rows.map(({p,id,n})=>{
  const name=esc(p?.name||'صنف لم يعد معروضًا');
  return `<section class="cartLine" data-item="${esc(id)}"><div class="lineInfo"><strong>${name}</strong>
  <small dir="rtl">${!p||p.availability==='unavailable'?'غير متوفر حاليًا':esc(equation(p,n))}</small>
  <span class="limit">الحد لكل طلب: ${maxQty(p)} ${measure(p)}</span></div>
  <button data-action="remove" aria-label="حذف ${name}">حذف</button>
  <div class="stepper" dir="ltr"><button data-action="minus" aria-label="تقليل كمية ${name}" ${n<=(weighed(unit(p))?0.5:1)?'disabled':''}>−</button>
  <input required type="text" inputmode="${weighed(unit(p))?'decimal':'numeric'}"  value="${n}" aria-label="كمية ${name}">
  <button data-action="plus" aria-label="زيادة كمية ${name}" ${n>=maxQty(p)?'disabled':''}>+</button></div></section>`;
 }).join('')+'<div id="cartSummary" aria-live="polite"></div>';
 if(blocked){body.querySelector('#cartSummary').textContent='احذف الأصناف غير المتوفرة قبل إرسال الطلب.';return}
 refreshRequest();
}
const delivery={customer:'',mode:'استلام من المشتل',area:'',note:''};
function refreshRequest(){
 const summary=drawer.querySelector('#cartSummary');
 const rows=[...basket].map(([id,n])=>({p:products.find(p=>String(p.id)===id),n}));
 if(rows.some(({p})=>!p||p.availability==='unavailable'))return;
 const invalid=rows.find(({p,n})=>!validQty(p,n));
 if(invalid||drawer.querySelector('.cartLine input:invalid')){summary.textContent='راجع الكمية والحد الأقصى لكل صنف قبل المتابعة.';return}
 const {estimate}=orderSummary(rows);
 let form=summary.querySelector('form');
 if(!form){
  summary.innerHTML='<strong></strong><form class="handoff"><label>الاسم<input required maxlength="60" name="customer" autocomplete="name"></label><label>طريقة الاستلام<select name="mode"><option>استلام من المشتل</option><option>طلب توصيل</option></select></label><label hidden>المدينة أو القرية<input name="area" maxlength="90"></label><label>ملاحظات (اختياري)<input name="note" maxlength="200"></label><p>نؤكد السعر والتوفر وأجرة التوصيل معك قبل اعتماد الطلب.</p><button class="btn" type="submit">متابعة الطلب عبر واتساب</button><textarea readonly aria-label="نص الطلب" hidden></textarea><small role="status"></small></form>';
  form=summary.querySelector('form');
  const fields=form.elements;
  for(const k of Object.keys(delivery))fields.namedItem(k).value=delivery[k];
  const sync=()=>{
   for(const k of Object.keys(delivery))delivery[k]=fields.namedItem(k).value;
   fields.area.required=fields.mode.selectedIndex===1;fields.area.parentElement.hidden=!fields.area.required;
   form.querySelector('textarea').hidden=true;form.querySelector('small').textContent='';
  };
  form.oninput=sync;sync();
  form.onsubmit=event=>{
   event.preventDefault();sync();
   const latest=[...basket].map(([id,n])=>({p:productById(id),n}));
   if(!latest.length||latest.some(({p,n})=>!p||!validQty(p,n)||p.availability==='unavailable'))return;
   const msg=digits([delivery.customer.trim(),orderSummary(latest).message,delivery.mode,fields.area.required?delivery.area.trim():'',delivery.note.trim()].filter(Boolean).join('\n'));
   const url=wa(msg),box=form.querySelector('textarea'),status=form.querySelector('small');
   box.value=msg;box.hidden=false;
   if(url.startsWith('https://wa.me/')&&url.length<7500){window.open(url,'_blank','noopener,noreferrer');status.textContent='اضغط إرسال داخل واتساب لإتمام الطلب.'}
   else{box.select();status.textContent='انسخ النص وشاركه مع المشتل.'}
  };
 }
 summary.querySelector('strong').textContent=estimate;
 form.querySelector('textarea').hidden=true;
 form.querySelector('small').textContent='';
}
function saveCart(){try{localStorage.setItem(cartKey,JSON.stringify([...basket]))}catch{}}
function readQty(input){
 const text=input.value.trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));
 const value=text.replace(/[٫,]/,'.');
 return /^[0-9]{1,5}(?:[.][0-9]{1,3})?$/.test(value)?Number(value):NaN;
}
function quickBuy(p){
 return `<div class="quickBuy" data-price="${p.price_minor??''}">
 <div class="quantityRow"><span>الكمية (${measure(p)})</span><div class="stepper" dir="ltr">
 <button type="button" data-step="-1" aria-label="تقليل كمية ${esc(p.name)}" disabled>−</button>
 <input type="text" inputmode="${weighed(unit(p))?'decimal':'numeric'}" required value="${basis(p)}"  aria-label="كمية ${esc(p.name)}">
 <button type="button" data-step="1" aria-label="زيادة كمية ${esc(p.name)}">+</button>
 </div></div>
 <span class="limit">الحد لكل طلب: ${maxQty(p)} ${measure(p)}</span><output></output><button class="btn addCart" data-add="${esc(p.id)}">أضف إلى السلة</button>
 <div class="inCart" role="status"></div></div>`;
}
function syncQuantity(box){
 const input=box.querySelector('input'),button=box.querySelector('[data-add]');
 const p=productById(button.dataset.add),already=basket.get(button.dataset.add)||0,remaining=Math.max(0,rounded(maxQty(p)-already));
 const n=readQty(input),valid=validQty(p,n)&&n<=remaining;
 input.max=String(remaining);
 input.setAttribute('aria-invalid',String(!valid&&remaining>0));
 input.disabled=remaining===0;
 box.querySelector('[data-step="-1"]').disabled=!remaining||n<=(weighed(unit(p))?0.5:1);
 box.querySelector('[data-step="1"]').disabled=!remaining||n>=remaining;
 button.disabled=!valid;
 const out=box.querySelector('output');
 out.dir='rtl';
 out.textContent=!remaining?'بلغت الحد الأقصى للطلب':!valid?(weighed(unit(p))?'أدخل كمية أكبر من 0 وحتى ':'أدخل عددًا صحيحًا من 1 إلى ')+remaining+' '+measure(p):equation(p,n);
 box.querySelector('.inCart').textContent=already?'في السلة: '+already:'';
}
main.addEventListener('input',e=>{
 const box=e.target.closest('.quickBuy');if(box)syncQuantity(box);
});
main.addEventListener('click',e=>{
 const more=e.target.closest('[data-more]');
 if(more){
  const grid=more.previousElementSibling;
  for(const item of [...grid.children].filter(el=>el.hidden).slice(0,6))item.hidden=false;
  more.hidden=![...grid.children].some(el=>el.hidden);
  return;
 }
 const box=e.target.closest('.quickBuy');if(!box)return;
 const input=box.querySelector('input'),step=e.target.closest('[data-step]');
 if(step){
  const current=readQty(input)||0,delta=Number(step.dataset.step)*(weighed(unit(productById(box.querySelector('[data-add]').dataset.add)))?0.5:1);
  input.value=String(Math.min(Number(input.max),rounded(current+delta>0?current+delta:current||1)));
  syncQuantity(box);return;
 }
 const button=e.target.closest('[data-add]');if(!button)return;
 const id=button.dataset.add,n=readQty(input),total=rounded((basket.get(id)||0)+n);
 if(!validQty(productById(id),n)||!validQty(productById(id),total))return;
 basket.set(id,total);input.value=String(Math.min(basis(productById(id)),rounded(maxQty(productById(id))-total))||basis(productById(id)));
 saveCart();updateBasket();
});
document.getElementById("reviewCart").onclick=()=>trigger.click();
trigger.onclick=()=>{drawer.showModal();updateBasket();drawer.scrollTop=0};
function changeLine(e){
 if(e.target.closest('[data-close]')){drawer.close();return}
 const b=e.target.closest('[data-action]');if(!b)return;
 const line=b.closest('[data-item]'),id=line.dataset.item,action=b.dataset.action;
 if(action==='remove')basket.delete(id);
 else {
  const p=productById(id),n=basket.get(id),step=weighed(unit(p))?0.5:1;
  basket.set(id,Math.min(maxQty(p),rounded(action==='plus'?n+step:n>step?n-step:n)));
 }
 saveCart();updateBasket();
 const owner=drawer.open?drawer:main;
 const current=[...owner.querySelectorAll('[data-item]')].find(l=>l.dataset.item===id);
 (current?.querySelector('[data-action="'+action+'"]:enabled')||current?.querySelector('input')||owner.querySelector('[data-close]')||trigger).focus({preventScroll:true});
};
drawer.onclick=changeLine;
main.addEventListener('click',e=>{
 if(e.target.closest('.orderLine'))changeLine(e);
 const group=e.target.closest('[data-group]');
 if(group){
  main.dataset.group=main.dataset.group===group.dataset.group?'':group.dataset.group;
  document.getElementById('category').value='';
  filter();
 }
});
drawer.oninput=e=>{
 const input=e.target;if(!input.matches('.cartLine input'))return;
 const line=input.closest('[data-item]'),id=line.dataset.item,n=readQty(input),p=productById(id);
 const valid=validQty(p,n);
 input.setCustomValidity(valid?'':'راجع الكمية');
 if(p&&p.availability!=='unavailable'){
  const note=line.querySelector('small');
  note.dir='rtl';
  note.textContent=valid?equation(p,n):'الكمية غير صالحة، الحد '+maxQty(p)+' '+measure(p);
 }
 if(valid){
  basket.set(id,n);saveCart();
  line.querySelector('[data-action="minus"]').disabled=n<=(weighed(unit(p))?0.5:1);
  line.querySelector('[data-action="plus"]').disabled=n>=maxQty(p);
 }
 refreshRequest();
};
drawer.onclose=updateBasket;

const favoriteKey='yasmeen.favorites.v1';
let favorites=new Set();
try{
 const saved=JSON.parse(localStorage.getItem(favoriteKey)||'[]');
 if(Array.isArray(saved))favorites=new Set(saved.filter(id=>typeof id==='string'));
}catch{}
function favoriteButton(p){
 const saved=favorites.has(String(p.id));
 return `<button type="button" class="favorite" data-favorite="${esc(p.id)}" aria-pressed="${saved}" aria-label="حفظ ${esc(p.name)} في المفضلة"><svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 3.5 12C-2 5 7 0 12 6 17 0 26 5 20.5 12Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg><span>${saved?'محفوظ':'حفظ'}</span></button>`;
}
main.addEventListener('click',e=>{
 const button=e.target.closest('[data-favorite]');
 if(!button)return;
 const id=button.dataset.favorite;
 if(favorites.has(id))favorites.delete(id);else favorites.add(id);
 try{localStorage.setItem(favoriteKey,JSON.stringify([...favorites]))}catch{}
 const saved=favorites.has(id);
 button.setAttribute('aria-pressed',String(saved));
 button.querySelector('span').textContent=saved?'محفوظ':'حفظ';
 const shortcut=document.getElementById('savedShortcut');
 if(shortcut)shortcut.hidden=!favorites.size;
 if(document.getElementById('onlySaved')?.getAttribute('aria-pressed')==='true'){
  filter();document.getElementById('onlySaved').focus({preventScroll:true});
 }
});
function productCards(rows,limit=Infinity){
 const statuses={available:'متوفر',seasonal:'موسمي',unavailable:'غير متوفر',inquire:'استفسر عن التوفر'};
 return '<div class="product-grid">'+rows.map((p,i)=>`<article class="product"${i>=limit?' hidden':''}>
 <div class="productTop">
 ${safe(p.image_url)?'<button type="button" class="viewPhoto" aria-label="تكبير صورة '+esc(p.name)+'"><img loading="lazy" decoding="async" src="'+esc(safe(p.image_url))+'" alt="'+esc(p.name)+'"></button>':'<span class="noPhoto" aria-hidden="true">'+icon('leaf')+'</span>'}
 <div><div class="sub">${esc(p.category)} · ${esc(statuses[p.availability]||statuses.inquire)}</div>
 <h3>${esc(p.name)}</h3>
 ${p.price_minor!=null?'<strong>'+esc((Number(p.price_minor)/100).toFixed(2))+' ₪ / '+unit(p)+'</strong>'+(p.description?.includes('توضيحيان')?' <small>سعر توضيحي</small>':''):'<strong>السعر عند الطلب</strong>'}</div>
 </div>
 ${p.name_en||p.description?'<details class="productInfo"><summary>تفاصيل الصنف</summary>'+(p.name_en?'<span lang="en">'+esc(p.name_en)+'</span>':'')+'<p>'+esc(p.description)+'</p></details>':''}
 ${p.availability!=='unavailable'&&p.id?quickBuy(p):''}
 <div class="productTools">${favoriteButton(p)}${link(wa('مرحبا، أود الاستفسار عن '+p.name),'استفسر عبر واتساب','directChat','chat')}</div>
 </article>`).join('')+'</div>';
}
function startSlides(){
 const img=main.querySelector('.cover-photo img');
 if(!img)return;
 let index=0;
 function fit(){const logo=img.src.endsWith('/assets/brand.webp');img.style.objectFit=logo?'contain':'cover';img.style.objectPosition=logo?'left center':'center';img.style.backgroundColor=logo?'#dfe8cf':'';img.style.padding=logo?'2rem':''}
 fit();
 if(slides.length<2 || matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 slideTimer=setInterval(()=>{
   if(document.hidden)return;
   index=(index+1)%slides.length;
   img.src=safe(slides[index].image_url);img.alt=slides[index].caption;fit();
 },5500);
}
const groups=[
 ['شتلات',['أشتال الخضار','أشتال مطعّمة']],
 ['نباتات زينة',['نباتات الزينة','أزهار ونباتات داخلية']],
 ['أشجار مثمرة',['أشجار الفاكهة']],
 ['نباتات عطرية',['أعشاب ونباتات عطرية']],
 ['بذور',['بذور']],
 ['الري',departments['الري والمياه']],
 ['تربة وأسمدة',departments['الأسمدة والتربة']],
 ['أدوات زراعية',[...departments['الأدوات والمعدات'],'أدوات البستنة']]
];
function home(params){
 const photo=slides[0];
 return `<section class="orchard"><div class="cover-photo"><img fetchpriority="high" src="${photo?esc(safe(photo.image_url)):'/assets/greenhouse.webp'}" alt=""></div>
 <div class="wrap"><h1>${esc(content.headline||'من مشتلنا إلى أرضك')}</h1><p>${esc(content.intro)}</p></div></section>
 <div class="market wrap"><section class="shop">${productPage(params,true)}
 </section><aside class="order"><h2>${trigger.querySelector('svg').outerHTML} سلة الطلب</h2><div id="orderLines"></div></aside></div> <section class="wrap collection">${titleSection('أقسام المحل','#products','كل المنتجات')}${departmentList()}</section>
 <section class="services-feature"><div class="wrap feature-layout"><div><h2>الخدمات الزراعية</h2><p>${esc(content.services_intro||'إنتاج الأشتال وتطعيمها وتجهيز المزرعة للموسم.')}</p>${link('#services','كل الخدمات','textlink')}</div>${servicesGrid(3)}</div></section>
 <section class="wrap visit"><div><h2>زورونا في عقابا</h2><p>${esc(content.landmark)}</p></div>${link('#contact','العنوان والتواصل','btn')}</section>`;
}

function categoryStrip(){
 return '<div class="circles">'+groups.map(([label],i)=>`<button data-group="${i}" aria-pressed="false"><i style="background-position:${i%4*100/3}% ${i<4?0:100}%"></i>${label}</button>`).join('')+'</div>';
}
function orderPanel(){
 const panel=document.getElementById('orderLines');
 if(!panel)return;
 const rows=[...basket].map(([id,n])=>({id,n,p:productById(id)}));
 if(!rows.length){
  panel.innerHTML='<div class="blankCart">'+trigger.querySelector('svg').outerHTML+'<strong>سلّتك فارغة</strong><p>حدّد الكمية واضغط «أضف إلى السلة» لتجميع طلبك هنا.</p><a class="textlink" href="#products">تصفّح كل المنتجات</a></div>';
  return;
 }
 const ready=rows.every(({p,n})=>p&&p.availability!=='unavailable'&&validQty(p,n));
 panel.innerHTML=rows.map(({p,id,n})=>`<div class="orderLine" data-item="${esc(id)}">
 ${safe(p?.image_url)?'<img src="'+esc(safe(p.image_url))+'" alt="">':''}
 <div><b>${esc(p?.name||'صنف غير متاح')}</b>
 <small>${p?n+' '+measure(p):''} ${p?.price_minor!=null?' · '+(lineMinor(p,n)/100).toFixed(2)+' ₪':''}</small>
 ${p&&p.availability!=='unavailable'?`<div dir="ltr"><button data-action="minus" aria-label="تقليل الكمية" ${n<=(weighed(unit(p))?.5:1)?'disabled':''}>−</button> ${n} <button data-action="plus" aria-label="زيادة الكمية" ${n>=maxQty(p)?'disabled':''}>+</button></div>`:''}</div>
 <button data-action="remove" aria-label="حذف الصنف">×</button></div>`).join('')+
 '<strong class="sum">'+(ready?esc(orderSummary(rows).estimate):'راجع الأصناف والكميات')+'</strong><button class="btn checkout">'+icon('chat')+' متابعة الطلب عبر واتساب</button>';
 panel.querySelector('.checkout').onclick=()=>trigger.click();
}
const allCats=()=>[...new Set([...Object.values(departments).flat(),...products.map(p=>p.category).filter(Boolean)])];
function departmentList(){
 return '<div class="departments">'+Object.entries(departments).map(([name,items])=>'<details><summary>'+esc(name)+'</summary>'+items.map(c=>'<a href="#products?category='+encodeURIComponent(c)+'">'+esc(c)+'</a>').join('')+'</details>').join('')+'</div>';
}
function productPage(params,quick=false){let cat=params.get('category')||'';return (quick?'<div class="shopSearch"><h2>طلب سريع</h2>':'')+'<div class="searchBar"><input id="q" aria-label="بحث في المنتجات" type="search" placeholder="ابحث عن صنف أو قسم"><button type="button" id="options" aria-expanded="false" aria-controls="filters">تصفية</button></div>'+(quick?'</div>'+categoryStrip():'')+'<div class="filters" id="filters" hidden><label>القسم<select id="category"><option value="">جميع الأقسام</option>'+Object.entries({...departments,'أخرى':allCats().filter(c=>!Object.values(departments).flat().includes(c))}).filter(([,items])=>items.length).map(([name,items])=>'<optgroup label="'+esc(name)+'">'+items.map(c=>'<option '+(c===cat?'selected':'')+' value="'+esc(c)+'">'+esc(c)+'</option>').join('')+'</optgroup>').join('')+'</select></label><label>التوفر<select id="stock"><option value="">كل الحالات</option><option value="available">متوفر</option><option value="seasonal">موسمي</option><option value="inquire">للاستفسار</option><option value="unavailable">غير متوفر</option></select></label><label>الترتيب<select id="sort"><option value="">ترتيب المشتل</option><option value="low">الأقل سعرًا</option><option value="high">الأعلى سعرًا</option><option value="name">الاسم</option></select></label></div><div class="search-summary"><span id="total" role="status"></span><button type="button" id="onlySaved" aria-pressed="false">المفضلة</button><button type="button" hidden id="reset-search">مسح البحث والفلاتر</button></div><div id="results"></div>'}
function normalized(value){
 return String(value||'').replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)).toLowerCase().replace(/[ـً-ْٰ]/g,'').replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي')
}
const searchIndex=new WeakMap();
function filter(){
 const q=document.getElementById('q').value.trim(),c=document.getElementById('category').value;
 const stock=document.getElementById('stock').value,sort=document.getElementById('sort').value;
 const terms=normalized(q).split(/\s+/);
 const savedOnly=document.getElementById('onlySaved')?.getAttribute('aria-pressed')==='true';
 const group=/^[0-7]$/.test(main.dataset.group)?groups[main.dataset.group]:null;
 main.querySelectorAll('[data-group]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.group===main.dataset.group)));
 const rows=products.filter(p=>{
  if(group&&!group[1].includes(p.category)&&group[0]!==p.category)return false;
  if(savedOnly&&!favorites.has(String(p.id)))return false;
  if(stock&&(p.availability||'inquire')!==stock)return false;
  if(c&&p.category!==c)return false;
  if(!searchIndex.has(p))searchIndex.set(p,normalized([p.name,p.name_en,p.description,p.category,...Object.keys(departments).filter(k=>departments[k].includes(p.category)).map(k=>k+(k.startsWith('المبيدات')?' أدوية ادويه زراعية':k.startsWith('المرش')?' رشوش رشاشة':''))].join(" ")));
  const text=searchIndex.get(p);
  return terms.every(term=>text.includes(term))
 });
 if(!sort&&document.body.dataset.page==='home')rows.sort((a,b)=>Number(!!b.featured)-Number(!!a.featured));
 if(sort==='name')rows.sort((a,b)=>a.name.localeCompare(b.name,'ar'));
 if(sort==='low'||sort==='high')rows.sort((a,b)=>a.price_minor==null||b.price_minor==null?Number(a.price_minor==null)-Number(b.price_minor==null):(a.price_minor-b.price_minor)*(sort==='low'?1:-1));
 document.getElementById('total').textContent=(group?group[0]:q||c||stock||savedOnly?'نتائج البحث':'منتجات المشتل')+' ('+rows.length+')';
 document.getElementById('reset-search').hidden=!(q||c||stock||sort||group||savedOnly);
 const params=new URLSearchParams();
 if(savedOnly)params.set('saved','1');
 if(c)params.set('category',c);
 if(stock)params.set('stock',stock);
 if(sort)params.set('sort',sort);
 if(q)params.set('q',q);
 if(group)params.set('group',main.dataset.group);
 const hash='#'+document.body.dataset.page+(params.size?'?'+params:'');
 if(location.hash!==hash&&(location.hash||params.size))try{history.replaceState(history.state,'',hash)}catch{}
 document.getElementById('results').innerHTML=rows.length?productCards(rows,12)+(rows.length>12?'<button class="btn moreProducts" data-more>عرض المزيد من المنتجات</button>':''):savedOnly?'<div class="empty"><p>ما في أصناف مطابقة بالمفضلة. اضغط «حفظ» على الصنف لتلاقيه هون من نفس المتصفح.</p><a class="btn" href="#products">عرض كل المنتجات</a></div>':'<div class="empty"><p>'+esc(stock?'لا توجد منتجات مطابقة للفلاتر المختارة.':q?'لا توجد منتجات مطابقة لهذا البحث.':c?'لا توجد أصناف معروضة حاليًا في قسم '+c+'.':'اختر من أقسام المشتل أو تواصل معنا للاستفسار عن التوفر.')+'</p>'+link(wa('مرحبا، أود الاستفسار عن '+(q||c||'الأصناف المتاحة في المشتل')),'استفسر عن التوفر','textlink')+'</div>'+(!c&&!stock?departmentList():'');updateBasket()}
function contact(){let map=safe(content.map_url)||'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(content.address+' '+content.name);return '<div class="contact-grid"><div class="panel"><h2>زيارة المشتل والمتجر</h2><p>'+esc(content.address)+'<br>'+esc(content.landmark)+'</p>'+link(map,'فتح الموقع على الخريطة','textlink')+'<h2>اتصل بنا</h2>'+[content.phone,content.phone_alt].filter(Boolean).map(n=>'<a dir="ltr" href="tel:'+esc(digits(n).replace(/[^\d+]/g,''))+'">'+esc(n)+'</a>').join('')+link(wa('مرحبا، أتواصل مع مشتل ياسمين الشام'),'واتساب المشتل','textlink')+(safe(content.facebook)?link(safe(content.facebook),'صفحتنا على فيسبوك','textlink'):'')+'</div><form class="panel" id="enquiry"><h2>استفسار للمشتل</h2><label>اسمك<input name="name" autocomplete="name" required maxlength="100"></label><label>موضوع الاستفسار<select name="topic"><option>المنتجات والتوفر</option><option>طلب أشتال</option><option>الخدمات الزراعية</option><option>استفسار آخر</option></select></label><label>رسالتك<textarea rows="4" name="message" required maxlength="1500"></textarea></label><p>ستفتح الرسالة في واتساب لتراجعها وترسلها بنفسك.</p><button class="btn" type="submit">'+icon('chat')+'متابعة عبر واتساب</button></form></div>'}
function render(focus=false){clearInterval(slideTimer);let [route,query]=(location.hash.slice(1)||'home').split('?');if(route==='main')route='home';const valid=Object.hasOwn(pages,route),current=valid?route:'missing';document.body.dataset.page=current;nav.innerHTML=Object.entries(pages).map(([key,label])=>'<a href="#'+key+'"'+(key===current?' aria-current="page"':'')+'>'+label+'</a>').join('');nav.classList.remove('open');menu.setAttribute('aria-expanded','false');document.title=(pages[current]||'صفحة غير موجودة')+' | '+content.name;
let body='';if(current==='home')body=home(new URLSearchParams(query));else{const title=({products:'دليل المنتجات',about:'عن ياسمين الشام',services:'الخدمات الزراعية',gallery:'معرض المشتل',contact:'زيارة وتواصل'})[current]||'الصفحة غير موجودة';let inner='';if(current==='about')inner='<div class="about-grid"><div class="panel"><h2>قصتنا في عقابا</h2><p>'+esc(content.about)+'</p></div><div class="panel"><h2>لماذا ياسمين الشام؟</h2><ul><li>إنتاج الأشتال ومستلزمات الزراعة في مكان واحد.</li><li>تواصل مباشر للاستفسار عن الصنف والكمية قبل الزيارة.</li><li>خدمات تمتد من تجهيز المزرعة إلى الري والعناية بالنبات.</li></ul>'+link('#services','اكتشف خدماتنا','textlink')+'</div></div>';if(current==='services')inner='<p>'+esc(content.services_intro||'من تجهيز الأرض إلى العناية بالمحصول، تواصل معنا لترتيب الخدمة التي تحتاجها.')+'</p>'+servicesGrid(6);if(current==='products')inner=productPage(new URLSearchParams(query));if(current==='gallery')inner=gallery.some(g=>safe(g.image_url))?'<div class="gallery">'+gallery.filter(g=>safe(g.image_url)).map(g=>'<figure><a href="'+esc(safe(g.image_url))+'"><img loading="lazy" src="'+esc(safe(g.image_url))+'" alt="'+esc(g.caption||'صورة من المشتل')+'"></a><figcaption>'+esc(g.caption)+'</figcaption></figure>').join('')+'</div>':'<div class="empty"><p>لم تُنشر صور للمشتل بعد.</p>'+link(wa('مرحبا، ممكن أشوف صور الأصناف المتوفرة؟'),'اطلب صور الأصناف عبر واتساب','textlink')+'</div>';if(current==='contact')inner=contact();if(!valid)inner=link('#home','العودة إلى الرئيسية');body='<div class="wrap page"><div class="crumb">'+link('#home','الرئيسية','')+' / '+title+'</div><h1>'+title+'</h1>'+inner+'</div>'}
main.innerHTML=(loadError?'<p class="data-error" role="status">تعذّر تحميل آخر تحديث للمحتوى. يمكنك الاستفسار عبر الهاتف أو واتساب.</p>':'')+body;if(current==='home')startSlides();document.getElementById('foot-location').textContent=content.address;if(current==='products'||current==='home'){const input=document.getElementById('q');
 main.dataset.group=current==='home'?(new URLSearchParams(query).get('group')||''):'';
 input.value=new URLSearchParams(query).get('q')||'';
 for(const key of ['stock','sort']){
  const field=document.getElementById(key);
  field.value=new URLSearchParams(query).get(key)||'';
  if(field.selectedIndex<0)field.selectedIndex=0;
  field.onchange=filter;
 }
 const options=document.getElementById('options'),filters=document.getElementById('filters');
 filters.hidden=!['stock','category','sort'].some(k=>document.getElementById(k).value);
 options.setAttribute('aria-expanded',String(!filters.hidden));
 options.onclick=()=>{filters.hidden=!filters.hidden;options.setAttribute('aria-expanded',String(!filters.hidden))};
 const savedBtn=document.getElementById('onlySaved');
 savedBtn.setAttribute('aria-pressed',String(new URLSearchParams(query).get('saved')==='1'));
 savedBtn.onclick=()=>{savedBtn.setAttribute('aria-pressed',String(savedBtn.getAttribute('aria-pressed')!=='true'));filter()};
 input.oninput=filter;
 document.getElementById('reset-search').onclick=()=>{
  main.dataset.group='';savedBtn.setAttribute('aria-pressed','false');input.value='';for(const key of ['stock','sort','category'])document.getElementById(key).value='';filter();input.focus()
 };
 document.getElementById('category').onchange=()=>{main.dataset.group='';filter()};filter()}if((current==='products'||current==='home')&&!loaded){
 document.getElementById('total').textContent=loadError?'تعذّر تحميل الأصناف':'جارٍ تحميل الأصناف…';
 document.getElementById('results').innerHTML=loadError?'<button class="btn" id="retry">إعادة المحاولة</button>':'';
 if(loadError)document.getElementById('retry').onclick=()=>location.reload();
}
if(current==='contact')document.getElementById('enquiry').onsubmit=e=>{e.preventDefault();const data=new FormData(e.target);location.href=wa('مرحبا، أنا '+data.get('name')+'\n'+data.get('topic')+'\n'+data.get('message'))};updateBasket();if(focus){main.focus({preventScroll:true});window.scrollTo(0,0)}}
if(window.self===window.top&&location.search==='?preview=phone'){
 const frame=document.createElement('iframe');
 frame.title='معاينة الطلب على الهاتف';
 frame.width='393';frame.height='852';
 frame.style.cssText='display:block;border:none;max-width:100%;margin:auto;background:white';
 frame.src='/#products';
 document.body.replaceChildren(frame);
 document.body.style.background='#dde6db';
}else{
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open')){nav.classList.remove('open');menu.setAttribute('aria-expanded','false');menu.focus()}});document.addEventListener('click',e=>{if(!e.target.closest('header')||e.target.closest('nav a')){nav.classList.remove('open');menu.setAttribute('aria-expanded','false')}});
menu.onclick=()=>menu.setAttribute('aria-expanded',String(nav.classList.toggle('open')));window.addEventListener('hashchange',()=>render(true));document.querySelector('.skip').onclick=e=>{e.preventDefault();main.focus()};render();
if(configured)try{const {loadPublic}=await import('./public-data.js?v=cf19');const live=await loadPublic();slides=(live.slides||[]).filter(p=>safe(p.image_url));content={...defaults,...Object.fromEntries(Object.entries(live.content||{}).filter(([,v])=>v!=null&&v!==''))};products=Array.isArray(live.products)?live.products.map(prepare):[];gallery=Array.isArray(live.gallery)?live.gallery:[];loaded=true;render()}catch{loadError=true;render()}

}


document.addEventListener('click',event=>{
 const target=event.target.closest('.viewPhoto');
 if(!target)return;
 const image=target.querySelector('img'),viewer=document.createElement('dialog');
 viewer.className='pictureViewer';viewer.setAttribute('aria-label',image.alt);
 const close=document.createElement('button');close.textContent='إغلاق ×';
 const full=new Image();full.alt=image.alt;full.src=image.src;
 viewer.append(close,full);document.body.append(viewer);
 viewer.onclick=e=>{if(e.target!==full)viewer.close()};
 viewer.onclose=()=>{viewer.remove();target.focus({preventScroll:true})};viewer.showModal();
});
