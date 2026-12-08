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
