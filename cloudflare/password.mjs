import nursery from '../dist/server/index.js';
import schema from '../drizzle/0000_nursery.sql';
const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const hash = async value => hex(await crypto.subtle.digest('SHA-256',encoder.encode(value)));
async function passwordHash(password,salt) {
  const key = await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(salt),iterations:100000,hash:'SHA-256'},key,256));
}
function json(body,status=200,token) {
  const headers={'Cache-Control':'no-store'};
  if(token!==undefined) headers['Set-Cookie']='__Host-nursery='+token+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age='+(token?28800:0);
  return Response.json(body,{status,headers});
}
let initialized;
function initialize(db) {
  const statements=schema.replace('CREATE TABLE profiles','CREATE TABLE IF NOT EXISTS profiles').split('--> statement-breakpoint').concat([
    "INSERT OR IGNORE INTO finance_settings(singleton,currency) VALUES(1,'ILS')",
    'CREATE TABLE IF NOT EXISTS catalog_releases(version INTEGER PRIMARY KEY)',
    'CREATE TABLE IF NOT EXISTS nursery_credentials(id TEXT PRIMARY KEY,salt TEXT NOT NULL,verifier TEXT NOT NULL,temporary INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS nursery_sessions(token TEXT PRIMARY KEY,id TEXT NOT NULL,expires INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS nursery_attempts(ip TEXT PRIMARY KEY,window INTEGER,count INTEGER)'
  ]);
  // One-time sample catalog. Keep edits, unpublished rows and later deletions intact.
  const release=2026121101;
  const samples=[
    ['سماد عناصر صغرى','أسمدة ومستلزمات زراعية'],
    ['سماد عضوي سائل','أسمدة ومستلزمات زراعية'],
    ['بيتموس للتشتيل','أسمدة ومستلزمات زراعية'],
    ['بيرلايت زراعي','أسمدة ومستلزمات زراعية'],
    ['مرشّة يدوية للحديقة','أدوات البستنة'],
    ['مرشّة ظهر','أدوات البستنة'],
    ['فلتر ري شبكي','أنظمة الري'],
    ['بذور خيار','بذور']
  ];
  return db.batch([...statements.map(s=>db.prepare(s.trim())),...samples.map(([name,category],i)=>
    db.prepare("INSERT OR IGNORE INTO products(id,name,category,description,availability,published) SELECT ?,?,?,?,'inquire',1 WHERE NOT EXISTS(SELECT 1 FROM catalog_releases WHERE version=?) AND NOT EXISTS(SELECT 1 FROM products WHERE trim(name)=?)")
      .bind('sample-dec26-'+i,name,category,'صنف توضيحي · تواصل معنا لتأكيد المواصفات والسعر والتوفر.',release,name)),
    db.prepare('INSERT OR IGNORE INTO catalog_releases(version) VALUES(?)').bind(release)]);

}
export default {async fetch(request,env,ctx) {
  const url=new URL(request.url),path=url.pathname;
  if(!path.startsWith('/api/')&&!path.startsWith('/media/'))return nursery.fetch(request,env,ctx);
  try{
    if(!env.DB)return json({message:'قاعدة البيانات غير متصلة'},503);
    await (initialized??=initialize(env.DB).catch(e=>{initialized=null;throw e}));
    const query=(sql,...args)=>env.DB.prepare(sql).bind(...args);
    const now=Math.floor(Date.now()/1000);
    const token=request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-nursery=([0-9a-f]{64})(?:;|$)/)?.[1];
    const key=token?await hash(token):'';
    const session=key&&await query('SELECT c.id,c.temporary FROM nursery_sessions s JOIN nursery_credentials c ON c.id=s.id JOIN profiles p ON p.id=c.id WHERE token=? AND expires>? AND p.active=1',key,now).first();
    if(path.startsWith('/api/auth/')){
      if(request.method!=='POST'||request.headers.get('Origin')!==url.origin)return json({},403);
      if(path==='/api/auth/logout'){await query('DELETE FROM nursery_sessions WHERE token=?',key).run();return json({},200,'')}
      const form=await request.json();
      if(typeof form.password!=='string'||form.password.length>256)return json({},400);
      if(path==='/api/auth/login'){
        const bucket=Math.floor(now/600);
        const attempts=await query('INSERT INTO nursery_attempts VALUES(?,?,1) ON CONFLICT(ip) DO UPDATE SET count=CASE WHEN window=excluded.window THEN count+1 ELSE 1 END,window=excluded.window RETURNING count',request.headers.get('CF-Connecting-IP')||'unknown',bucket).first();
        if(attempts.count>12)return json({message:'حاول بعد عشر دقائق'},429);
        const denied=()=>json({message:'تحقق من اسم المستخدم وكلمة السر'},401);
        if(String(form.username).trim().toLowerCase()!=='amr.salamah')return denied();
        const id='nursery-amr-salamah';
        let account=await query('SELECT * FROM nursery_credentials WHERE id=?',id).first();
        if(!account){
          if(!env.NURSERY_INITIAL_PASSWORD)return json({message:'الحساب بانتظار ضبط كلمة السر المؤقتة'},503);
          if(form.password!==env.NURSERY_INITIAL_PASSWORD)return denied();
          const salt=random(),verifier=await passwordHash(form.password,salt);
          await env.DB.batch([query("INSERT OR IGNORE INTO profiles(id,display_name,role) VALUES(?,?,'staff')",id,'Amr.salamah'),query('INSERT OR IGNORE INTO nursery_credentials VALUES(?,?,?,1)',id,salt,verifier)]);
          account=await query('SELECT * FROM nursery_credentials WHERE id=?',id).first();
        }
        if(await passwordHash(form.password,account.salt)!==account.verifier)return denied();
        const fresh=random();
        const result=await query('INSERT INTO nursery_sessions SELECT ?,c.id,? FROM nursery_credentials c JOIN profiles p ON p.id=c.id WHERE c.id=? AND verifier=? AND p.active=1',await hash(fresh),now+28800,id,account.verifier).run();
        return result.meta.changes?json({change:!!account.temporary},200,fresh):denied();
      }
      if(path==='/api/auth/change'&&session){
        if(form.password.length<10||form.password===env.NURSERY_INITIAL_PASSWORD)return json({message:'اختر كلمة سر جديدة من عشرة أحرف على الأقل'},400);
        const salt=random(),verifier=await passwordHash(form.password,salt);
        const [result]=await env.DB.batch([query('UPDATE nursery_credentials SET salt=?,verifier=?,temporary=0 WHERE id=? AND EXISTS(SELECT 1 FROM nursery_sessions WHERE token=? AND expires>?)',salt,verifier,session.id,key,now),query('DELETE FROM nursery_sessions WHERE id=? AND EXISTS(SELECT 1 FROM nursery_sessions WHERE token=?)',session.id,key)]);
        return json({},result.meta.changes?200:403,'');
      }
      return json({},403);
    }
    if(session?.temporary)return json({message:'غيّر كلمة السر المؤقتة'},403);
    const headers=new Headers(request.headers);
    headers.delete('oai-authenticated-user-email');
    headers.delete('oai-authenticated-user-id');
    if(session)headers.set('oai-authenticated-user-id',session.id);
    return nursery.fetch(new Request(request,{headers}),env,ctx);
  }catch{return json({message:'تعذّر إتمام الطلب'},500)}
}};
