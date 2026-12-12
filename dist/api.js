export const configured=true;
async function call(path,options={}){
 const res=await fetch(path,{credentials:'same-origin',...options});
 const data=await res.json();if(!res.ok)throw Object.assign(new Error(data.message||'تعذّر الاتصال بقاعدة البيانات'),{status:res.status});
 return data;
}
export const currentUser=()=>call('/api/session');
export const db=(path,opts={})=>call('/api/data/'+path,{...opts,headers:{'Content-Type':'application/json',...opts.headers},body:opts.body===undefined?undefined:JSON.stringify(opts.body)});
export const dbPublic=db;
export async function upload(file){const result=await call('/api/media',{method:'POST',headers:{'Content-Type':file.type},body:file});return result.url}
// Normalize display and numeric entry without rewriting existing records.
export function digits(value){
 return String(value??'').replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15));
}
export function numericEntry(event){
 const el=event.target;
 if(el.closest('.login'))return;
 if(event.isComposing||!el.matches('input:not([type]),input:is([type=text],[type=tel],[type=search])'))return;
 let next=digits(el.value);
 if(el.inputMode==='decimal')next=next.replace(/٫/g,'.');
 if(next===el.value)return;
 const a=el.selectionStart,b=el.selectionEnd;
 el.value=next;
 if(a!==null)el.setSelectionRange(a,b);
}
export function setupNumbers(){
 document.addEventListener('input',numericEntry,true);
 document.addEventListener('compositionend',numericEntry,true);
 function normalize(node){
  if(node.nodeType===3){
   if(/[٠-٩۰-۹]/.test(node.data)&&!node.parentElement?.closest('textarea,script,style'))node.data=digits(node.data);
   return;
  }
  if(node.nodeType!==1)return;
  if(node.matches('input[type=date],input[type=number],input[type=tel],input[inputmode=numeric],input[inputmode=decimal]')){
   node.lang='en';node.dir='ltr';
   if(node.type==='number')node.inputMode='numeric';
   if(/[٠-٩۰-۹]/.test(node.value))node.value=digits(node.value);
  }
  for(const child of node.childNodes)normalize(child);
 }
 normalize(document.body);
 new MutationObserver(records=>{
  for(const record of records){
   if(record.type==='characterData')normalize(record.target);
   else for(const node of record.addedNodes)normalize(node);
  }
 }).observe(document.body,{childList:true,subtree:true,characterData:true});
}
