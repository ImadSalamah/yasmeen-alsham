import {matchesSearch} from './search.js?v=cf20';
import {departments,units as salesUnits,prepare,maxQty} from '../catalog.js?v=cf19';
const categories=Object.values(departments).flat();
const availability=[['inquire','للاستفسار'],['available','متوفر'],['seasonal','موسمي'],['unavailable','غير متوفر']];
const sections={site_content:'بيانات المشتل',products:'كتالوج المنتجات',home_slides:'صور الرئيسية',gallery:'معرض الصور'};
const fields={
 site_content:[
 ['name','اسم المشتل','text',150,true],['headline','العنوان الرئيسي','text',180,true],['intro','مقدمة الصفحة الرئيسية','textarea',1200],
 ['about','نبذة عن المشتل','textarea',4500],['services_intro','مقدمة الخدمات','textarea',1200],['address','العنوان','text',250,true],
 ['landmark','أقرب معلم','text',250],['phone','الهاتف الأساسي','tel',16,true],['phone_alt','الهاتف الإضافي','tel',16],
 ['whatsapp','رقم واتساب مع رمز الدولة','tel',15,true],['facebook','رابط فيسبوك','url',2048],['map_url','رابط الخريطة','url',2048]],
 products:[['name','اسم المنتج','text',150,true],['name_en','الاسم بالإنجليزية','text',150],['category','الفئة',categories,0,true],
 ['description','الوصف','textarea',2500],['availability','التوفر',availability,0,true],['saleUnit','وحدة البيع والتسعير',salesUnits,0,true],['limit','أقصى كمية في الطلب الواحد','text',5,true],['price','سعر الوحدة بالشيكل (اختياري)','text',11],
 ['featured','عرض ضمن المنتجات المميزة','checkbox']],
 home_slides:[['caption','وصف الصورة','text',240,true]],
 gallery:[['caption','وصف الصورة','text',240,true]]
};
const photoFields=[['image_url','رابط الصورة','url',2048],['upload','أو ارفع صورة للمشتل (حتى 6 ميغابايت)','file'],['published','نشر على الموقع العام','checkbox']];
function el(tag,text,attrs={}) {
 const node=document.createElement(tag);
 if(text!=null)node.textContent=text;
 for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
 return node;
}
function button(text,click) {
 const node=el('button',text,{type:'button'});
 node.onclick=click;
 return node;
}
function priceMinor(value) {
 if(!value)return null;
 if(!/^[0-9]{1,8}([.][0-9]{1,2})?$/.test(value))throw Error('أدخل السعر بالشيكل وبمنزلتين عشريتين كحد أقصى.');
 const [whole,fraction='']=value.split('.');
 const amount=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
 if(amount>2147483647n)throw Error('السعر أعلى من الحد المسموح.');
 return Number(amount);
}
function addField(form,[key,label,type,max,required],row) {
 const group=el('label',label);
 const choices=Array.isArray(type);
 const control=el(choices?'select':type==='textarea'?'textarea':'input',null,{name:key});
 if(choices)for(const item of type){
  const [value,name]=Array.isArray(item)?item:[item,item];control.append(el('option',name,{value}));
 }
 else if(type!=='textarea')control.type=type;
 control.required=!!required;
 if(max)control.maxLength=max;
 if(type==='checkbox')control.checked=Boolean(row[key]);
 else if(type==='file')control.accept='image/jpeg,image/png,image/webp';
 else if(row[key]!=null)control.value=row[key];
 if(type==='url')control.pattern='https://.+';
 if(type==='tel')control.pattern=key==='whatsapp'?'[1-9][0-9]{6,14}':'[+]?[0-9]{7,15}';
 if(key==='limit'){control.inputMode='numeric';control.pattern='[1-9][0-9]{0,4}'}
 if(key==='price')control.inputMode='decimal';
 group.append(control);
 if(key==='image_url'){
   const preview=el('img',null,{alt:'معاينة الصورة',referrerpolicy:'no-referrer'});
   preview.style.cssText='width:100%;max-width:320px;height:160px;object-fit:contain;border-radius:8px';
   const status=el('small','',{role:'status'});
   const update=()=>{preview.hidden=true;status.textContent='';preview.removeAttribute('src');if(!control.value.trim())return;
     try{const url=new URL(control.value.trim());if(url.protocol!=='https:')throw Error();preview.src=url.href}
     catch{status.textContent='أدخل رابط صورة مباشر يبدأ بـ https://'}}
   preview.onload=()=>{preview.hidden=false;status.textContent=''};
   preview.onerror=()=>{preview.hidden=true;status.textContent='تعذّر عرض الصورة. تحقق من الرابط المباشر.'};
   control.dir='ltr';control.addEventListener('change',update);group.append(preview,status);update();
 }
 form.append(group);
}
function editor(ctx,section,row,change,show) {
 const form=el('form',null,{class:'cms-editor'});
 const defs=section==='site_content'?fields[section]:fields[section].concat(photoFields);
 const initial={...row};
 if(section==='products'){
  const product=prepare(row.id?row:{category:categories[0]});
  initial.saleUnit=product.sale_unit;initial.description=product.description;initial.limit=maxQty(product);
  if(row.category&&!categories.includes(row.category))categories.push(row.category);
 }
 if(row.price_minor!=null)initial.price=Math.floor(row.price_minor/100)+'.'+String(row.price_minor%100).padStart(2,'0');
 for(const def of defs)addField(form,def,initial);
 if(section==='products'){
  const field=k=>form.elements.namedItem(k);
  const help=el('p','',{class:'saleHint',role:'status'});
  function update(){const u=field('saleUnit').value;help.textContent='سعر كل '+u+': '+(field('price').value?field('price').value+' ₪':'حسب الاستفسار')+' · الحد لكل طلب: '+field('limit').value+' '+(u==='100 مل'?'مل':u)}
  if(!row.id)field('category').onchange=()=>{const product=prepare({category:field('category').value});field('saleUnit').value=product.sale_unit;field('limit').value=maxQty(product);update()};
  form.addEventListener('input',update);form.append(help);update();
 }
 const feedback=el('p','',{role:'status'});
 const submit=el('button','حفظ التغييرات',{type:'submit'});
 form.append(submit);
 if(section!=='site_content')form.append(button('العودة إلى القائمة',()=>change(section)));
 form.append(feedback);
 const draftId=row.id??crypto.randomUUID();
 form.onsubmit=async event=>{
  event.preventDefault();if(submit.disabled)return;submit.disabled=true;feedback.textContent='جارٍ الحفظ…';
  try{
   const body={};
   for(const [key,,type] of defs){
    const input=form.elements.namedItem(key);if(type==='file')continue;
    const value=type==='checkbox'?input.checked:input.value.trim();
    if(key==='saleUnit'||key==='limit')continue;
    if(key==='price')body.price_minor=priceMinor(value);
    else body[key]=['image_url','phone_alt','facebook','map_url'].includes(key)&&!value?null:value;
   }
   if(section==='products'){
    body.description=(body.description+'\nوحدة البيع: '+form.elements.saleUnit.value+'\nحد الطلب: '+form.elements.limit.value).trim();
    if(body.description.length>2500)throw Error('اختصر وصف المنتج قليلاً لحفظ وحدة البيع.')
   }
   const file=form.elements.namedItem('upload')?.files[0];
   if(file){
    if(file.size>6291456||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('اختر صورة JPEG أو PNG أو WebP حتى 6 ميغابايت.');
    body.image_url=await ctx.upload(file);form.elements.image_url.value=body.image_url;form.elements.upload.value='';
   }
   if(section==='gallery'&&!body.image_url)throw Error('أضف صورة للمعرض.');
   const filter=row.id?'?id=eq.'+encodeURIComponent(row.id)+'&updated_at=eq.'+encodeURIComponent(row.updated_at):'';
   if(!row.id)body.id=draftId;
   const result=await ctx.db(section+filter,{method:row.id?'PATCH':'POST',body,headers:{Prefer:'return=representation'}});
   if(!Array.isArray(result)||result.length!==1)throw Error('لم يُحفظ التغيير. أعد فتح السجل للاطلاع على أحدث نسخة.');
   await change(section,'تم الحفظ.');
  }catch(error){feedback.textContent=error.message}finally{submit.disabled=false}
 };
 show(form);
}
export async function render(ctx) {
 if(!document.getElementById('cms-styles'))document.head.append(el('link',null,{id:'cms-styles',rel:'stylesheet',href:'/admin/content.css?v=cf19'}));
 ctx.root.replaceChildren();
 if(!['admin','manager'].includes(ctx.role)){ctx.root.append(el('p','إدارة المحتوى متاحة لإدارة المشتل.'));return}
 const shell=el('section',null,{class:'cms-shell'});
 const nav=el('nav',null,{'aria-label':'أقسام إدارة المحتوى'});
 const notice=el('p','',{role:'status'}),body=el('div',null);
 shell.append(el('h1','إدارة محتوى الموقع'),el('a','فتح الموقع العام',{href:'/',target:'_blank',rel:'noopener'}),nav,notice,body);ctx.root.append(shell);
 let sequence=0;
 const show=node=>body.replaceChildren(node);
 async function change(section,message=''){
  const token=++sequence;notice.textContent=message;
  for(const item of nav.children)item.setAttribute('aria-pressed',String(item.dataset.section===section));
  show(el('p','جارٍ تحميل المحتوى…'));
  try{
   const rows=await ctx.db(section+(section==='site_content'?'?id=eq.1':'?order=updated_at.desc'));
   if(token!==sequence||!shell.isConnected)return;
   if(section==='site_content'){
    if(!rows[0])throw Error('تعذر تحميل بيانات المشتل.');
    editor(ctx,section,rows[0],change,show);return;
   }
   const list=el('div',null);list.append(button(section==='products'?'إضافة منتج':'إضافة صورة',()=>editor(ctx,section,{},change,show)));
   if(!rows.length)list.append(el('p',section==='products'?'لا توجد منتجات مسجلة بعد.':'لا توجد صور مسجلة بعد.'));
   const entries=[];
   if(section==='products'){
    const search=el('input',null,{type:'search',placeholder:'بحث بالاسم أو الفئة أو الوصف','aria-label':'بحث في الكتالوج'});
    const status=el('select',null,{'aria-label':'حالة التوفر'});
    for(const [value,title] of [['','كل حالات التوفر'],...availability])status.append(el('option',title,{value}));
    const count=el('span','عدد المنتجات: '+rows.length,{role:'status'});
    const run=()=>{
     let n=0;
     for(const [row,entry] of entries){
      entry.hidden=!!((status.value&&row.availability!==status.value)||!matchesSearch([row.name,row.name_en,row.category,row.description],search.value));
      if(!entry.hidden)n++;
     }
     count.textContent='عدد المنتجات: '+n;
    };
    search.oninput=status.onchange=run;
    const tools=el('div',null,{class:'catalog-tools'});
    tools.append(search,status,count);list.append(tools);
   }
   for(const row of rows){
    const entry=el('p',null);entry.append(button((row.name||row.caption)+' · '+(row.published?'منشور':'مسودة'),()=>editor(ctx,section,row,change,show)));if(section==='products'){
     entries.push([row,entry]);
     entry.append(el('span','  '+row.category+' · '+(availability.find(([key])=>key===row.availability)?.[1]||'للاستفسار')));
    }
    list.append(entry);
   }
   show(list);
  }catch(error){if(token===sequence){notice.textContent=error.message;show(button('إعادة المحاولة',()=>change(section)))}}
 }
 for(const [key,label] of Object.entries(sections)){const item=button(label,()=>change(key));item.dataset.section=key;nav.append(item)}
 await change('site_content');
}
