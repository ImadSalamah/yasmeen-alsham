const salesUnits=['حبة','شتلة','شجرة','عبوة','ظرف','كيس','صينية','لفة','متر','غرام','كغم','مل','100 مل','لتر'];
const unitTag=/(?:^|\n)وحدة البيع: ([^\n]+)$/;
function saleUnit(p){
 const explicit=p.description?.match(unitTag)?.[1];
 if(salesUnits.includes(explicit))return explicit;
 if(/^عبوة|\d+\s*(مل|لتر)/.test(p.name))return 'عبوة';
 if(/^ظرف|^بذور/.test(p.name))return 'ظرف';
 if(/خرطوم/.test(p.name))return 'لفة';
 if(/كغم/.test(p.name))return 'كيس';
 if(p.name==='سماد عضوي سائل'&&p.price_minor==null)return 'مل';
 if(/^أشتال/.test(p.category))return 'شتلة';
 if(p.category==='أشجار الفاكهة')return 'شجرة';
 return 'حبة'
}
import {configured} from './api.js';
const pages={home:'الرئيسية',about:'عن المشتل',products:'المتجر',services:'خدماتنا',gallery:'المعرض',contact:'تواصل معنا'};
const defaults={name:'مشتل ياسمين الشام الزراعي',intro:'نُنتج الأشتال ونوفّر النباتات والمستلزمات الزراعية للمزارعين وأصحاب الحدائق في عقابا، طوباس.',about:'يجمع مشتل ياسمين الشام في عقابا بين إنتاج الأشتال ومتجر المستلزمات الزراعية. نعمل مع المزارعين وأصحاب الحدائق على اختيار ما يلائم الأرض والموسم، من الأشتال والبذور إلى مستلزمات الري والعناية بالنبات.',address:'عنوان المشتل',landmark:'',phone:'12025550101',phone_alt:'12025550102',whatsapp:'9712025550101',facebook:'https://example.org'};
const cats=['أشتال الخضار','أشتال مطعّمة','نباتات الزينة','أشجار الفاكهة','أزهار ونباتات داخلية','بذور','أسمدة ومستلزمات زراعية','أنظمة الري','أدوات البستنة','أصص وأحواض'];
const services=[['إنتاج الأشتال','تواصل معنا لتحديد الصنف والكمية وموعد الزراعة المطلوب.','sprout'],['تطعيم الأشتال','ناقش خيارات التطعيم المناسبة لمحصولك وظروف الزراعة.','leaf'],['استشارات زراعية','شاركنا تفاصيل محصولك وأسئلتك عن الزراعة والعناية بالنبات.','chat'],['إشراف فني على المشاتل','استفسر عن متابعة أعمال المشتل واحتياجات الإنتاج.','tree'],['تجهيز المزارع','حدّد احتياجات التجهيز قبل بدء الموسم الزراعي.','tools'],['أنظمة ومستلزمات الري','استفسر عن خيارات الري والتجهيزات المناسبة لمساحتك.','water']];
const paths={sprout:'M12 22v-9M12 15C5 16 2 11 2 6c7 0 10 3 10 9Zm0-3C12 5 16 2 22 2c0 6-3 10-10 10Z',leaf:'M3 19C2 7 9 3 21 3c1 11-4 18-14 16M2 22 16 9m-9 8v-5m4 1h5',tree:'M12 22v-9m0 4-4-3m4 1 4-4M6 15a4 4 0 0 1-1-8 5 5 0 0 1 9-4 4 4 0 0 1 6 5 4 4 0 0 1-1 8',pot:'M5 13h14l-2 8H7Zm-2-3h18v3H3Zm9 0V5m0 3C7 8 6 4 6 2c4 0 6 2 6 5m0 0c0-3 3-5 6-5 0 3-2 5-6 6',water:'M12 2s-7 8-7 13a7 7 0 0 0 14 0c0-5-7-13-7-13Zm-4 14c0 2 2 4 4 4',tools:'m5 22 10-12m1-8-4 5a3 3 0 0 0 5 4l4-5M17 8l3-4',chat:'M21 11a9 9 0 0 1-13 8l-5 2 1-5A9 9 0 1 1 21 11ZM8 8c1 4 3 6 7 7l2-2-3-2-1 1-2-2 1-1-2-3Z',pin:'M19 9c0 5-7 12-7 12S5 14 5 9a7 7 0 1 1 14 0ZM14 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',grid:'M2 2h8v8H2Zm12 0h8v8h-8ZM2 14h8v8H2Zm12 0h8v8h-8Z'};
const icon=k=>'<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function safe(s){try{const u=new URL(s);return u.protocol==='https:'?u.href:''}catch{return ''}}
let content={...defaults},products=[],gallery=[],slides=[],slideTimer,loadError=false;
const main=document.getElementById('main'),nav=document.getElementById('nav'),menu=document.querySelector('.menu');
function wa(message){const n=String(content.whatsapp||'').replace(/\D/g,'').replace(/^00/,'').replace(/^(970|972)0(?=5\d{8}$)/,'$1');return /^[1-9]\d{7,14}$/.test(n)&&n!==defaults.whatsapp?'https://wa.me/'+n+'?text='+encodeURIComponent(message):'#contact'}
const link=(url,label,cl='btn',ico='')=>'<a class="'+cl+'" href="'+esc(url)+'">'+(ico?icon(ico):'')+esc(label)+'</a>';
const servicesGrid=limit=>'<div class="service-grid">'+services.slice(0,limit).map(([n,d,i])=>'<article class="service">'+icon(i)+'<h3>'+n+'</h3><p>'+d+'</p>'+link(wa('مرحبا، أود الاستفسار عن خدمة '+n),'استفسر عن الخدمة','textlink')+'</article>').join('')+'</div>';
const titleSection=(title,href,label)=>'<div class="section-head"><h2>'+title+'</h2>'+link(href,label,'textlink')+'</div>';
const bandIcons=['sprout','leaf','pot','tree','pot','sprout','leaf','water','tools','pot'];
const colors=['#e6edde','#f4e9d4','#e6ebe5','#f1e8da'];
const band=(cat,i)=>'<a class="band" style="--t:'+colors[i%4]+'" href="#products?category='+encodeURIComponent(cat)+'">'+icon(bandIcons[i]||'leaf')+'<strong>'+esc(cat)+'</strong></a>';
function productCards(rows){const statuses={available:'متوفر',seasonal:'موسمي',unavailable:'غير متوفر',inquire:'استفسر عن التوفر'};return '<div class="product-grid">'+rows.map(p=>'<article class="product">'+(safe(p.image_url)?'<img loading="lazy" src="'+esc(safe(p.image_url))+'" alt="'+esc(p.name)+'">':'<div class="art">'+icon(bandIcons[cats.indexOf(p.category)]||'leaf')+'</div>')+'<div class="sub">'+esc(p.category)+' · '+esc(statuses[p.availability]||statuses.inquire)+'</div><h3>'+esc(p.name)+'</h3>'+(p.name_en?'<span lang="en">'+esc(p.name_en)+'</span>':'')+'<p>'+esc((p.description||'').replace(unitTag,''))+'</p>'+(p.price_minor!=null?'<strong>'+esc((Number(p.price_minor)/100).toFixed(2))+' ₪ <small>/ '+saleUnit(p)+'</small></strong><br>':'<strong>السعر عند الطلب</strong>')+buy(p)+'</article>').join('')+'</div>'}
function home(){
 const groups=allCats().filter(c=>products.some(p=>p.category===c)).map((c,i)=>[c,products.filter(p=>p.category===c).length+' من المنتجات',i%10]);if(!groups.length)groups.push(...groupsOld);
 const featured=products.filter(p=>p.featured);
 const photo=slides[0];
 const groupsOld=[['أشتال الخضار','شتلات للموسم الزراعي',0],['أشجار الفاكهة','غراس للبستان والحديقة',3],['نباتات الزينة','نباتات للبيت والمساحات الخارجية',2],['أنظمة الري','تجهيزات الري وملحقاتها',7]];
 return `<section class="cover wrap"><div class="cover-copy"><a class="place" href="#contact">${icon('pin')}${esc(content.address)}</a><h1>${esc(content.headline||content.name||defaults.name)}</h1><p>${esc(content.intro)}</p><div class="actions">${link('#products','تصفّح المنتجات','btn')}${link(wa('مرحبا، أود الاستفسار عن منتجات المشتل'),'استفسر عبر واتساب','quiet','chat')}</div></div><figure class="cover-photo"><img fetchpriority="high" src="${photo?esc(safe(photo.image_url)):'/assets/planting.webp'}" alt="${photo?esc(photo.caption):'نبات صغير في أصيص بين نباتات الزينة'}"></figure></section>
 <section class="wrap collection">${titleSection('دليل المنتجات','#products','كل الأقسام')}<div class="catalog-index">${groups.map(([name,desc,i])=>`<a href="#products?category=${encodeURIComponent(name)}">${icon(bandIcons[cats.indexOf(name)]||"leaf")}<strong>${esc(name)}</strong><span>${desc}</span></a>`).join('')}</div></section>
 ${featured.length?'<section class="section wrap">'+titleSection('اختيارات المشتل','#products','دليل المنتجات')+productCards(featured)+'</section>':''}
 <section class="services-feature"><div class="wrap feature-layout"><div><h2>الخدمات الزراعية</h2><p>${esc(content.services_intro||'إنتاج الأشتال وتطعيمها وتجهيز المزرعة للموسم.')}</p>${link('#services','كل الخدمات','textlink')}</div>${servicesGrid(3)}</div></section>
 <section class="wrap visit"><div><h2>زورونا في عقابا</h2><p>${esc(content.landmark)}</p></div>${link('#contact','العنوان والتواصل','btn')}</section>`;
}
const allCats=()=>[...new Set([...cats,...products.map(p=>p.category).filter(Boolean)])];
function productPage(params){let cat=params.get('category')||'';return '<p>حدّد الكمية وأضف الأصناف، ثم افتح سلة الطلب لتأكيدها عبر واتساب.</p><div class="filters"><label>بحث في المنتجات<input id="q" type="search" placeholder="اسم المنتج أو وصفه"></label><label>القسم<select id="category"><option value="">جميع الأقسام</option>'+allCats().map(c=>'<option '+(c===cat?'selected':'')+' value="'+esc(c)+'">'+esc(c)+'</option>').join('')+'</select></label></div><div id="results" aria-live="polite"></div>'}
function filter(){let q=document.getElementById('q').value.trim().toLocaleLowerCase(),c=document.getElementById('category').value;let rows=products.filter(p=>(!c||p.category===c)&&[p.name,p.name_en,p.description].some(s=>String(s||'').toLocaleLowerCase().includes(q)));document.getElementById('results').innerHTML=rows.length?productCards(rows):'<div class="empty"><p>'+esc(q?'لا توجد منتجات مطابقة لهذا البحث.':c?'استفسر عن الأصناف والكميات المتاحة في قسم '+c+'.':'اختر من أقسام المشتل أو تواصل معنا للاستفسار عن التوفر.')+'</p>'+link(wa('مرحبا، أود الاستفسار عن '+(q||c||'الأصناف المتاحة في المشتل')),'استفسر عن التوفر','textlink')+'</div>'+(!c&&!q?'<h2>الأقسام</h2><div class="bands">'+allCats().map(band).join('')+'</div>':'')}
function contact(){let map=safe(content.map_url)||'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(content.address+' '+content.name);return '<div class="contact-grid"><div class="panel"><h2>زيارة المشتل والمتجر</h2><p>'+esc(content.address)+'<br>'+esc(content.landmark)+'</p>'+link(map,'فتح الموقع على الخريطة','textlink')+'<h2>اتصل بنا</h2>'+[content.phone,content.phone_alt].filter(Boolean).map(n=>'<a dir="ltr" href="tel:'+esc(String(n).replace(/[^\d+]/g,''))+'">'+esc(n)+'</a>').join('')+link(wa('مرحبا، أتواصل مع مشتل ياسمين الشام'),'واتساب المشتل','textlink')+(safe(content.facebook)?link(safe(content.facebook),'صفحتنا على فيسبوك','textlink'):'')+'</div><form class="panel" id="enquiry"><h2>استفسار للمشتل</h2><label>اسمك<input name="name" autocomplete="name" required maxlength="100"></label><label>موضوع الاستفسار<select name="topic"><option>المنتجات والتوفر</option><option>طلب أشتال</option><option>الخدمات الزراعية</option><option>استفسار آخر</option></select></label><label>رسالتك<textarea rows="4" name="message" required maxlength="1500"></textarea></label><p>ستفتح الرسالة في واتساب لتراجعها وترسلها بنفسك.</p><button class="btn" type="submit">'+icon('chat')+'متابعة عبر واتساب</button></form></div>'}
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
const cartKey='yasmeen.basket.v1';
let basket=new Map();
try{basket=new Map(JSON.parse(localStorage.getItem(cartKey)||'[]').filter(([id,n])=>typeof id==='string'&&Number.isInteger(n)&&n>0&&n<=99999))}catch{}
const floating=document.createElement('button'),bag=document.createElement('dialog');
floating.className='basket';bag.className='bag';bag.setAttribute('aria-label','سلة الطلب');document.body.append(floating,bag);
const lines=()=>products.filter(p=>basket.has(String(p.id))&&p.availability!=='unavailable');
const money=n=>(n/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₪';
function syncBag(){
 try{localStorage.setItem(cartKey,JSON.stringify([...basket]))}catch{}
 floating.innerHTML='سلة الطلب <b>'+lines().length+'</b>';
 floating.hidden=!lines().length&&document.body.dataset.page!=='products';
}
const measure=p=>saleUnit(p)==='100 مل'?'مل':saleUnit(p);
const basis=p=>saleUnit(p)==='100 مل'?100:1;
const lineAmount=(p,n)=>Math.round(p.price_minor*n/basis(p));
function quantityStatus(p,n){return n?'✓ في السلة: '+n+' '+measure(p):''}
function reflectCard(p){
 const id=String(p.id),input=document.getElementById('pick-'+id);
 if(!input)return;
 const pick=input.closest('.pick'),saved=basket.get(id);
 input.value=saved||basis(p);
 pick.querySelector('small').textContent=quantityStatus(p,saved);
 pick.querySelector('button.add').textContent=saved?'تحديث الكمية':'أضف للسلة';
 pick.querySelector('output').textContent=saved&&p.price_minor!=null?money(lineAmount(p,saved)):'';
}
function buy(p){
 const saved=basket.get(String(p.id));
 if(p.availability==='unavailable')return '';
 return '<div class="pick"><div class="picktop"><label for="pick-'+esc(p.id)+'">الكمية ('+measure(p)+')</label><output>'+(saved&&p.price_minor!=null?money(lineAmount(p,saved)):'')+'</output></div><div class="pickrow"><div class="counter"><button type="button" data-delta="-1" aria-label="إنقاص الكمية">−</button><input id="pick-'+esc(p.id)+'" aria-label="كمية '+esc(p.name)+'" type="number" inputmode="numeric" min="1" max="99999" required value="'+(saved||basis(p))+'" ><button type="button" data-delta="1" aria-label="زيادة الكمية">+</button></div><button class="btn add" data-buy="'+esc(p.id)+'">'+(saved?'تحديث الكمية':'أضف للسلة')+'</button></div><small role="status">'+quantityStatus(p,saved)+'</small></div>'
}
function totalLabel(rows){
 const partial=rows.some(p=>p.price_minor==null);
 return rows.every(p=>p.price_minor==null)?'السعر بعد التأكيد':(partial?'مجموع الأصناف المسعّرة فقط':'المجموع التقديري')+' · '+money(rows.reduce((s,p)=>s+lineAmount(p,basket.get(String(p.id))),0))
}
function showBag(){
 const rows=lines(),old=bag.querySelector('form'),values=old?Object.fromEntries(new FormData(old)):{};
 bag.innerHTML='<div class="baghead"><h2>سلة الطلب</h2><button aria-label="إغلاق" data-close>×</button></div>'+(rows.length?'<form>'+rows.map((p,i)=>'<section><strong>'+esc(p.name)+' · الكمية ('+measure(p)+')</strong><button type="button" data-remove="'+i+'">حذف</button><div class="qty"><button type="button" aria-label="إنقاص" data-step="-1">−</button><input aria-label="كمية '+esc(p.name)+'" type="number" required min="1" max="99999" value="'+basket.get(String(p.id))+'" data-line="'+i+'"><button type="button" aria-label="زيادة" data-step="1">+</button><span>'+(p.price_minor==null?'استفسار':money(p.price_minor)+' / '+saleUnit(p))+'</span></div></section>').join('')+
 '<h3></h3><p>نؤكد السعر والتوفر وأجرة التوصيل معك قبل اعتماد الطلب.</p><label>الاسم<input required maxlength="60" name="customer" autocomplete="name"></label><label>طريقة الاستلام<select name="mode"><option>استلام من المشتل</option><option>طلب توصيل</option></select></label><label id="area">المدينة أو القرية<input name="area" maxlength="90"></label><label>ملاحظات<input name="note" maxlength="200"></label><button class="btn send">متابعة عبر واتساب</button><textarea readonly aria-label="نص الطلب" hidden></textarea><small role="status"></small></form>':'<p>سلّتك فارغة</p>')+'<a href="#products" data-close>متابعة التسوق</a>';
 if(!bag.open)bag.showModal();
 if(!rows.length)return;
 const f=bag.querySelector('form'),e=f.elements;
 for(const key of Object.keys(values))e.namedItem(key).value=values[key];
 const phone=String(content.whatsapp||'').replace(/\D/g,'').replace(/^00/,'').replace(/^(970|972)0(?=5\d{8}$)/,'$1');
 const ready=/^[1-9]\d{7,14}$/.test(phone)&&phone!==defaults.whatsapp;
 if(!ready)f.querySelector('.send').textContent='عرض الطلب للنسخ';
 function update(){
 f.querySelector('h3').textContent=totalLabel(rows);
 const delivery=e.mode.selectedIndex===1;
 e.area.required=delivery;e.area.parentElement.hidden=!delivery;
 f.querySelector('textarea').hidden=true;f.querySelector('small').textContent='';
 }
 update();
 f.oninput=ev=>{
 const input=ev.target;
 if(input.hasAttribute('data-line')&&input.validity.valid){basket.set(String(rows[input.dataset.line].id),Number(input.value));reflectCard(rows[input.dataset.line]);syncBag()}
 update()
 };
 f.onclick=ev=>{
 const d=ev.target.dataset;
 if(d.step){const input=ev.target.parentElement.querySelector('input');input.value=Math.max(1,Math.min(99999,(Number(input.value)||0)+Number(d.step)));input.dispatchEvent(new Event('input',{bubbles:true}))}
 if(d.remove!=null){basket.delete(String(rows[d.remove].id));reflectCard(rows[d.remove]);syncBag();showBag()}
 };
 f.onsubmit=ev=>{
 ev.preventDefault();
 const msg=['طلب من ياسمين الشام',e.customer.value.trim(),...rows.map(p=>p.name+' × '+basket.get(String(p.id))+' '+measure(p)+(p.price_minor==null?' (استفسار)':' · '+money(lineAmount(p,basket.get(String(p.id)))))),totalLabel(rows),e.mode.value+(e.area.required?' · '+e.area.value:''),e.note.value,'يرجى تأكيد التوفر والسعر'].join('\n');
 const url='https://wa.me/'+phone+'?text='+encodeURIComponent(msg);
 const box=f.querySelector('textarea');box.value=msg;box.hidden=false;
 if(ready&&url.length<7500){window.open(url,'_blank','noopener,noreferrer');f.querySelector('small').textContent='اضغط إرسال داخل واتساب لإتمام الطلب.'}
 else{box.select();f.querySelector('small').textContent='انسخ النص وشاركه مع المشتل. '+(!ready?'رقم واتساب غير مهيأ بعد.':'الطلب طويل.')}
 };
}
floating.onclick=showBag;
bag.onclick=ev=>{if(ev.target.hasAttribute('data-close'))bag.close()};
function pickChange(ev){
 const pick=ev.target.closest('.pick');if(!pick)return;
 const input=pick.querySelector('input'),button=pick.querySelector('[data-buy]'),id=button.dataset.buy,p=products.find(x=>String(x.id)===id);
 const feedback=pick.querySelector('small');
 if(ev.type==='click'&&ev.target!==button){
  if(!ev.target.dataset.delta)return;
  input.value=Math.max(1,Math.min(99999,(Number(input.value)||0)+Number(ev.target.dataset.delta)))
 }
 feedback.textContent=basket.has(id)&&Number(input.value)!==basket.get(id)?'اضغط تحديث الكمية للحفظ':quantityStatus(p,basket.get(id));
 const n=input.valueAsNumber;
 pick.querySelector('output').textContent=input.validity.valid&&p.price_minor!=null?money(lineAmount(p,n)):'';
 if(ev.target!==button||!input.reportValidity())return;
 basket.set(id,n);syncBag();reflectCard(p);
}
main.addEventListener('click',pickChange);
main.addEventListener('input',pickChange);
function render(focus=false){clearInterval(slideTimer);let [route,query]=(location.hash.slice(1)||'home').split('?');if(route==='main')route='home';const valid=Object.hasOwn(pages,route),current=valid?route:'missing';document.body.dataset.page=current;syncBag();nav.innerHTML=Object.entries(pages).map(([key,label])=>'<a href="#'+key+'"'+(key===current?' aria-current="page"':'')+'>'+label+'</a>').join('');nav.classList.remove('open');menu.setAttribute('aria-expanded','false');document.title=(pages[current]||'صفحة غير موجودة')+' | '+content.name;
let body='';if(current==='home')body=home();else{const title=({products:'متجر المشتل',about:'عن ياسمين الشام',services:'الخدمات الزراعية',gallery:'معرض المشتل',contact:'زيارة وتواصل'})[current]||'الصفحة غير موجودة';let inner='';if(current==='about')inner='<div class="about-grid"><div class="panel"><h2>قصتنا في عقابا</h2><p>'+esc(content.about)+'</p></div><div class="panel"><h2>لماذا ياسمين الشام؟</h2><ul><li>إنتاج الأشتال ومستلزمات الزراعة في مكان واحد.</li><li>تواصل مباشر للاستفسار عن الصنف والكمية قبل الزيارة.</li><li>خدمات تمتد من تجهيز المزرعة إلى الري والعناية بالنبات.</li></ul>'+link('#services','اكتشف خدماتنا','textlink')+'</div></div>';if(current==='services')inner='<p>'+esc(content.services_intro||'من تجهيز الأرض إلى العناية بالمحصول، تواصل معنا لترتيب الخدمة التي تحتاجها.')+'</p>'+servicesGrid(6);if(current==='products')inner=productPage(new URLSearchParams(query));if(current==='gallery')inner=gallery.some(g=>safe(g.image_url))?'<div class="gallery">'+gallery.filter(g=>safe(g.image_url)).map(g=>'<figure><a href="'+esc(safe(g.image_url))+'"><img loading="lazy" src="'+esc(safe(g.image_url))+'" alt="'+esc(g.caption||'صورة من المشتل')+'"></a><figcaption>'+esc(g.caption)+'</figcaption></figure>').join('')+'</div>':'<div class="empty"><p>لم تُنشر صور للمشتل بعد.</p>'+link(wa('مرحبا، ممكن أشوف صور الأصناف المتوفرة؟'),'اطلب صور الأصناف عبر واتساب','textlink')+'</div>';if(current==='contact')inner=contact();if(!valid)inner=link('#home','العودة إلى الرئيسية');body='<div class="wrap page"><div class="crumb">'+link('#home','الرئيسية','')+' / '+title+'</div><h1>'+title+'</h1>'+inner+'</div>'}
main.innerHTML=(loadError?'<p class="data-error" role="status">تعذّر تحميل آخر تحديث للمحتوى. يمكنك الاستفسار عبر الهاتف أو واتساب.</p>':'')+body;if(current==='home')startSlides();document.getElementById('foot-location').textContent=content.address;if(current==='products'){document.getElementById('q').oninput=filter;document.getElementById('category').onchange=filter;filter()}if(current==='contact')document.getElementById('enquiry').onsubmit=e=>{e.preventDefault();const data=new FormData(e.target);location.href=wa('مرحبا، أنا '+data.get('name')+'\n'+data.get('topic')+'\n'+data.get('message'))};if(focus){main.focus({preventScroll:true});window.scrollTo(0,0)}}
nav.addEventListener('click',e=>{if(e.target.closest('a')&&nav.classList.contains('open')){nav.classList.remove('open');menu.setAttribute('aria-expanded','false');main.focus({preventScroll:true})}});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('header')&&nav.classList.contains('open')){nav.classList.remove('open');menu.setAttribute('aria-expanded','false')}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open')){nav.classList.remove('open');menu.setAttribute('aria-expanded','false');menu.focus()}});menu.onclick=()=>menu.setAttribute('aria-expanded',String(nav.classList.toggle('open')));window.addEventListener('hashchange',()=>render(true));document.querySelector('.skip').onclick=e=>{e.preventDefault();main.focus()};render();
if(configured)try{const {loadPublic}=await import('./public-data.js');const live=await loadPublic();slides=(live.slides||[]).filter(p=>safe(p.image_url));content={...defaults,...Object.fromEntries(Object.entries(live.content||{}).filter(([,v])=>v!=null&&v!==''))};products=Array.isArray(live.products)?live.products:[];gallery=Array.isArray(live.gallery)?live.gallery:[];render()}catch{loadError=true;render()}
