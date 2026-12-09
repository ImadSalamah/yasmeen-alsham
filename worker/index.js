import samples from './samples.json';
import assets from './assets.generated.json';
import {read,fail} from './reads.js';
import {operations} from './operations.js';
import {finance} from './finance.js';
import {content,media} from './content.js';
import seed from './content-seed.sql';
async function actor(req,env){
 const id=req.headers.get('oai-authenticated-user-id');
 if(!id)return null;
 let p=await env.DB.prepare('SELECT id,display_name,role,active FROM profiles WHERE id=?').bind(id).first();
 if(p?.active && p.role==='admin'){await env.DB.prepare("INSERT OR IGNORE INTO finance_settings(singleton,currency) VALUES(1,'ILS')").run()}
 return p?.active?p:null;
}
function json(value,status=200){return Response.json(value??null,{status,headers:{'Cache-Control':'private, no-store'}})}
export default {async fetch(req,env){
 try{
 const url=new URL(req.url),path=url.pathname;
 if(!path.startsWith('/api/')&&!path.startsWith('/media/')){
 if(!['GET','HEAD'].includes(req.method))return new Response(null,{status:405});
 const asset=assets[path==='/'?'/index.html':['/admin','/admin/'].includes(path)?'/admin/index.html':path];
 if(!asset)return new Response('الصفحة غير موجودة',{status:404});
 return new Response(req.method==='HEAD'?null:Uint8Array.from(atob(asset.data),c=>c.charCodeAt(0)),{headers:{'Content-Type':asset.type,'X-Content-Type-Options':'nosniff'}});
 }
 if(!['GET','HEAD'].includes(req.method)&&req.headers.get('Origin')!==url.origin)fail(403,'طلب غير مصرح');
 if(path.startsWith('/media/'))return await media(req,env,null,url);
 const user=await actor(req,env);
 if(path==='/api/session'){if(!user)fail(403,'سجّل الدخول بحساب صاحب المشتل.');return json(user)}
 if(path==='/api/media'){if(!user)fail(403,'الدخول مطلوب');return await media(req,env,user,url)}
 if(!path.startsWith('/api/data/'))fail(404,'مسار غير موجود');
 const table=path.slice('/api/data/'.length);
 if(table==='home_slides' && !(await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE name='home_slides' AND type='table'").first())){
 await env.DB.batch([
 env.DB.prepare("CREATE TABLE IF NOT EXISTS home_slides(id TEXT PRIMARY KEY,caption TEXT NOT NULL,image_url TEXT NOT NULL,published INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL)"),
 env.DB.prepare("INSERT OR IGNORE INTO home_slides SELECT ?,COALESCE((SELECT caption FROM gallery WHERE published=1 ORDER BY updated_at DESC LIMIT 1),'نباتات المشتل'),COALESCE((SELECT image_url FROM gallery WHERE published=1 ORDER BY updated_at DESC LIMIT 1),?),1,?").bind('50000000-0000-4000-8000-000000000001',url.origin+'/assets/planting.webp','2026-01-01T00:00:00.000Z'),
 env.DB.prepare("INSERT OR IGNORE INTO home_slides VALUES(?,?,?,1,?)").bind('50000000-0000-4000-8000-000000000002','شعار مشتل ياسمين الشام',url.origin+'/assets/brand.webp','2026-01-01T00:00:00.001Z')]);
 }
 if(req.method==='GET'){
 if(table==='products' && !(await env.DB.prepare("SELECT 1 FROM catalog_releases WHERE version=1").first())){
 const origin=url.origin;
 const inserts=samples.map(([id,name,category,price,image])=>env.DB.prepare("INSERT OR IGNORE INTO products(id,name,category,price_minor,image_url,description,availability,published) SELECT ?,?,?,?,?,'صورة وسعر توضيحيان. تواصل معنا لتأكيد السعر والتوفّر.','inquire',1 WHERE NOT EXISTS(SELECT 1 FROM products WHERE name=? AND category=?) AND NOT EXISTS(SELECT 1 FROM catalog_releases WHERE version=1)").bind(id,name,category,price,origin+image,name,category));
 await env.DB.batch([...inserts,env.DB.prepare("INSERT OR IGNORE INTO catalog_releases(version) VALUES(1)")]);
 }
 if(table==='site_content'&&['admin','manager'].includes(user?.role))await env.DB.prepare(seed.trim().replace(/;$/,'')).run();
 return json(await read(env,user,table,url));
 }
 if(!user)fail(403,'الدخول مطلوب');
 if(!['POST','PATCH'].includes(req.method))fail(405,'طلب غير مدعوم');
 const body=await req.json();
 if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'بيانات غير صالحة');
 if(['products','gallery','home_slides','site_content'].includes(table))return json(await content(req,env,user,table,url,body));
 if(table.startsWith('rpc/finance_'))return json(await finance(req,env,user,table,url,body));
 if(table==='farmers'||table.startsWith('rpc/'))return json(await operations(req,env,user,table,url,body));
 fail(404,'المسار غير موجود');
 }catch(e){return json({message:e.status?e.message:'تعذّر إتمام العملية. حاول مرة ثانية.'},e.status||500)}
}};
