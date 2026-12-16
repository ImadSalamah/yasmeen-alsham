// Persist public-facing information only. Staff and financial records never enter this module.
const limits = {
  name:150,name_en:150,headline:180,intro:1200,about:4500,services_intro:1200,
  address:250,landmark:250,phone:16,phone_alt:16,whatsapp:15,facebook:2048,map_url:2048,
  description:2500,category:100,image_url:2048,availability:24,caption:240
};
const fields = {
  site_content:['name','headline','intro','about','services_intro','address','landmark','phone','phone_alt','whatsapp','facebook','map_url'],
  products:['name','name_en','category','description','availability','image_url','featured','published','price_minor'],
  home_slides:['caption','image_url','published'],
  gallery:['caption','image_url','published']
};
const required = {site_content:['name','headline','address','phone','whatsapp'],products:['name','category'],home_slides:['caption','image_url'],gallery:['caption','image_url']};
const nullable = new Set(['name_en','phone_alt','facebook','map_url','image_url','price_minor']);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (status,message) => { throw Object.assign(new Error(message),{status}); };
function validated(key,value,table) {
  if(value===null && nullable.has(key) && !required[table].includes(key))return null;
  if(key==='featured'||key==='published'){
    if(typeof value!=='boolean')fail(400,'قيمة النشر غير صالحة.');
    return Number(value);
  }
  if(key==='price_minor'){
    if(!Number.isInteger(value)||value<0||value>2147483647)fail(400,'السعر غير صالح.');
    return value;
  }
  if(typeof value!=='string'||value.length>limits[key])fail(400,'راجع طول النص والقيم المدخلة.');
  const text=value.trim();
  if(!text&&required[table].includes(key))fail(400,'أكمل الحقول المطلوبة.');
  if(['phone','phone_alt'].includes(key)&&!/^\+?[0-9]{7,15}$/.test(text))fail(400,'رقم الهاتف غير صالح.');
  if(key==='whatsapp'&&!/^[1-9][0-9]{6,14}$/.test(text))fail(400,'رقم واتساب غير صالح.');
  if(key==='availability'&&!['available','unavailable','seasonal','inquire'].includes(text))fail(400,'حالة توفر غير صالحة.');
  if(['image_url','facebook','map_url'].includes(key)){
    let link;
    try { link=new URL(text); } catch { fail(400,'أدخل رابطاً صحيحاً.'); }
    if(link.protocol!=='https:'||link.username||link.password)fail(400,'أدخل رابط HTTPS صالحاً.');
  }
  return text;
}
function eq(url,key){
  const raw=url.searchParams.get(key);
  if(!raw?.startsWith('eq.')||raw.length>128)fail(400,'مرجع السجل غير صالح.');
  return raw.slice(3);
}
export async function content(req,env,user,table,url,body){
  if(!['admin','manager'].includes(user?.role))fail(403,'يتطلب هذا الإجراء صلاحية مدير المشتل.');
  if(!Object.hasOwn(fields,table))fail(404,'القسم غير موجود.');
  if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'بيانات غير صالحة.');
  const inserting=req.method==='POST';
  if((inserting && table==='site_content')||(!inserting && req.method!=='PATCH'))fail(405,'عملية غير مدعومة.');
  const values={};
  for(const [key,value] of Object.entries(body)){
    if(key==='id'&&inserting)continue;
    if(!fields[table].includes(key))fail(400,'حقل غير صالح.');
    values[key]=validated(key,value,table);
  }
  if(!Object.keys(values).length)fail(400,'لا توجد بيانات للحفظ.');
  const newVersion=new Date().toISOString();
  if(inserting){
    if(!required[table].every(k=>Object.hasOwn(values,k)))fail(400,'أكمل الحقول المطلوبة.');
    const id=body.id??crypto.randomUUID();
    if(typeof id!=='string'||!uuid.test(id))fail(400,'رقم السجل غير صالح.');
    Object.assign(values,{id,updated_at:newVersion});
    const keys=Object.keys(values);
    const row=await env.DB.prepare(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')}) RETURNING *`).bind(...Object.values(values)).first();
    return [row];
  }
  const id=eq(url,'id'),version=eq(url,'updated_at');
  if(table==='site_content'?id!=='1':!uuid.test(id)&&!(table==='products'&&/^sample-dec26-[0-7]$/.test(id)))fail(400,'رقم سجل غير صالح.');
  // Even edits within the same clock tick need distinct optimistic-lock values.
  const previous=Date.parse(version);
  if(!Number.isFinite(previous))fail(400,'نسخة السجل غير صالحة.');
  values.updated_at=new Date(Math.max(Date.now(),previous+1)).toISOString();
  const setters=Object.keys(values).map(k=>k+'=?').join(',');
  const row=await env.DB.prepare(`UPDATE ${table} SET ${setters} WHERE id=? AND updated_at=? RETURNING *`).bind(...Object.values(values),id,version).first();
  if(!row)fail(409,'تم تعديل السجل. أعد فتحه للاطلاع على أحدث نسخة.');
  return [row];
}
const maxBytes=6*1024*1024;
const types={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
function imageType(bytes){
  if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
  if([137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n))return 'image/png';
  if(bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP')return 'image/webp';
  return '';
}
async function imageBytes(req){
  if(!req.body||Number(req.headers.get('Content-Length'))>maxBytes)fail(413,'الصورة تتجاوز الحد المسموح.');
  const reader=req.body.getReader();const chunks=[];let total=0;
  try{
    while(true){
      const {done,value}=await reader.read();if(done)break;
      total+=value.byteLength;
      if(total>maxBytes){await reader.cancel();fail(413,'الصورة تتجاوز الحد المسموح.');}
      chunks.push(value);
    }
  }finally{reader.releaseLock()}
  const bytes=new Uint8Array(total);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
  return bytes;
}
export async function media(req,env,user,url){
  if(url.pathname==='/api/media'){
    if(req.method!=='POST')fail(405,'عملية غير مدعومة.');
    if(!['admin','manager'].includes(user?.role))fail(403,'رفع الصور متاح لإدارة المشتل.');
    const mime=req.headers.get('Content-Type')?.split(';')[0].toLowerCase().trim();
    if(!Object.hasOwn(types,mime))fail(415,'اختر صورة JPEG أو PNG أو WebP.');
    const bytes=await imageBytes(req);
    if(imageType(bytes)!==mime)fail(415,'نوع الملف لا يتطابق مع الصورة.');
    const name=crypto.randomUUID()+'.'+types[mime];
    if(env.BUCKET)await env.BUCKET.put(name,bytes,{httpMetadata:{contentType:mime}});
    else {
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS nursery_images (name TEXT NOT NULL, part INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(name,part))').run();
      const parts=[];
      for(let i=0;i<bytes.length;i+=512*1024){
        parts.push(env.DB.prepare('INSERT INTO nursery_images(name,part,data) VALUES(?,?,?)').bind(name,parts.length,bytes.slice(i,i+512*1024).buffer));
      }
      await env.DB.batch(parts);
    }
    return Response.json({url:new URL('/media/'+name,url).href},{status:201,headers:{'Cache-Control':'no-store'}});
  }
  if(!['HEAD','GET'].includes(req.method))fail(405,'عملية غير مدعومة.');
  const parts=/^\/media\/([0-9a-f-]{36})\.(jpg|png|webp)$/.exec(url.pathname);
  if(!parts||!uuid.test(parts[1]))return new Response(null,{status:404});
  const name=parts[1]+'.'+parts[2];
  let object=env.BUCKET?await (req.method==='HEAD'?env.BUCKET.head(name):env.BUCKET.get(name)):null;
  if(!object && await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='nursery_images'").first()){
    const meta=await env.DB.prepare('SELECT SUM(length(data)) AS size FROM nursery_images WHERE name=?').bind(name).first();
    if(meta?.size){
      object={size:meta.size};
      if(req.method!=='HEAD'){
        const chunks=await env.DB.prepare('SELECT data FROM nursery_images WHERE name=? ORDER BY part').bind(name).raw();
        object.body=new Blob(chunks.map(([data])=>new Uint8Array(data)));
      }
    }
  }
  if(!object)return new Response(null,{status:404});
  const headers={'Content-Type':parts[2]==='jpg'?'image/jpeg':'image/'+parts[2],'Content-Length':String(object.size),
    'Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"};
  if(object.httpEtag)headers.ETag=object.httpEtag;
  return new Response(req.method==='HEAD'?null:object.body,{headers});
}
