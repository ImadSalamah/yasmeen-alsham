import {currentUser,db,upload,setupNumbers} from '../api.js?v=cf19';
setupNumbers();
const app=document.querySelector('#app');
const labels={dashboard:'نظرة عامة',farmers:'المزارعون',orders:'لوحة الطلبات',schedule:'جدول التسليم',finance:'الحسابات والشيكات',content:'محتوى الموقع'};
const views={admin:Object.keys(labels),manager:['dashboard','farmers','orders','schedule','finance','content'],staff:['dashboard','orders','schedule'],finance:['dashboard','farmers','orders','finance']};
const symbols={dashboard:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',farmers:'M16 20v-2a5 5 0 0 0-10 0v2 M15 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M17 13q5 1 5 7',orders:'M3 4h18v16H3z M9 4v16 M15 4v16',schedule:'M3 5h18v16H3z M7 2v6 M17 2v6 M3 11h18',finance:'M3 6h18v14H3z M3 9h18 M15 15h4',content:'M3 3h18v18H3z M4 18l6-7 4 4 3-3 4 5'};
function icon(key){return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="'+symbols[key]+'"/></svg>'}
let context;
async function login(){
 app.textContent='جارٍ فتح لوحة المشتل…';
 try{
 const user=await currentUser();
 context={user,role:user.role,db,upload,go};
 app.innerHTML='<div class="workspace"><aside aria-label="تنقل الموظفين"></aside><section id="panel"></section></div>';
 const aside=app.querySelector('aside');
 aside.id='staff-navigation';
 const menu=document.createElement('button');
 menu.className='staff-menu';menu.setAttribute('aria-controls',aside.id);menu.setAttribute('aria-expanded','false');
 document.querySelector('.mast').append(menu);
 menu.onclick=()=>{const open=aside.classList.toggle('is-open');menu.setAttribute('aria-expanded',String(open));if(open)aside.querySelector('.active')?.focus()};
 document.addEventListener('keydown',e=>{if(e.key==='Escape' && aside.classList.contains('is-open')){aside.classList.remove('is-open');menu.setAttribute('aria-expanded','false');menu.focus()}});
 
 for(const key of views[context.role]){const b=document.createElement('button');b.innerHTML=icon(key)+labels[key];b.onclick=()=>go(key);b.dataset.view=key;aside.append(b)}
 const out=document.createElement('button');out.textContent='تسجيل الخروج';out.onclick=async()=>{if((await fetch('/api/auth/logout',{method:'POST'})).ok)location.reload()};aside.append(out);
 await go('dashboard');
 }catch(error){
 showLogin(false);
 }
}
async function go(view){
 if(!context||!views[context.role].includes(view))return;
 const menu=document.querySelector('.staff-menu');
 if(menu){menu.textContent='القائمة · '+labels[view];menu.setAttribute('aria-expanded','false');app.querySelector('aside').classList.remove('is-open')}
 const root=document.createElement('div');app.querySelector('#panel').replaceChildren(root);window.scrollTo(0,0);
 for(const b of app.querySelectorAll('aside [data-view]')){b.classList.toggle('active',b.dataset.view===view);if(b.dataset.view===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
 root.textContent='جارٍ التحميل…';
 try{const module=await import(view==='content'?'./content.js?v=cf20':view==='finance'?'./finance.js?v=cf20':'./operations.js?v=cf20');await module.render({...context,root},view)}
 catch(e){root.textContent='تعذر عرض البيانات. '+e.message}
}
login();

function showLogin(change){
 app.innerHTML='<section class="login"><h1>'+(change?'تغيير كلمة السر المؤقتة':'دخول الموظفين')+'</h1><form>'+(change?'':'<label>اسم المستخدم<input name="username" dir="ltr" autocomplete="username" required></label>')+'<label>'+(change?'كلمة سر جديدة (10 أحرف على الأقل)':'كلمة السر')+'<input type="password" name="password" autocomplete="'+(change?'new-password':'current-password')+'" required></label><button>'+(change?'حفظ':'دخول')+'</button><p role="status"></p></form></section>';
 const form=app.querySelector('form');
 form.onsubmit=async event=>{
   event.preventDefault();const button=form.querySelector('button');button.disabled=true;
   try{
     const response=await fetch('/api/auth/'+(change?'change':'login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
     const data=await response.json();
     if(!response.ok)throw Error(data.message||'تعذّر تسجيل الدخول');
     if(change){showLogin(false);app.querySelector('[role=status]').textContent='تم الحفظ. ادخل بكلمة السر الجديدة.'}
     else if(data.change)showLogin(true);
     else await login();
   }catch(error){form.querySelector('p').textContent=error instanceof SyntaxError?'خدمة الدخول غير متاحة حاليًا':error.message}
   finally{button.disabled=false}
 };
}
