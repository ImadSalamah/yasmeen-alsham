export const departments={
 'الأشتال والبذور':['أشتال الخضار','أشتال مطعّمة','أشجار الفاكهة','بذور','أعشاب ونباتات عطرية'],
 'الزينة والحدائق':['نباتات الزينة','أزهار ونباتات داخلية','أصص وأحواض','أدوات البستنة'],
 'الأسمدة والتربة':['أسمدة ومستلزمات زراعية','أسمدة عضوية','أسمدة معدنية','عناصر صغرى ومغذيات ورقية','تربة وبيتموس','محسنات التربة'],
 'المبيدات ومكافحة الآفات':['مبيدات حشرية','مبيدات فطرية','مبيدات أعشاب','مبيدات أكاروسية','مصائد ومكافحة حيوية'],
 'المرشّات ولوازم الرش':['مرشات يدوية','مرشات ظهرية وكهربائية','فوهات وقطع غيار الرش','معدات الوقاية الشخصية'],
 'الري والمياه':['أنظمة الري','خراطيم وتنقيط','وصلات ومحابس','فلاتر ومضخات','رشاشات ري ومؤقتات'],
 'البيوت المحمية':['نايلون وشبك تظليل','صواني التشتيل','خيوط ومشابك ودعامات'],
 'الأدوات والمعدات':['أدوات يدوية','مقصات ومناشير تقليم','معدات زراعية','أجهزة قياس']
};
export const units=['حبة','قطعة','غرسة','صندوق','طقم','شتلة','شجرة','عبوة','ظرف','كيس','صينية','لفة','متر','غرام','كغم','مل','100 مل','لتر'];
const unitTag=/(?:^|\n)وحدة البيع: ([^\n]+)$/;
function saleUnit(p){
 const explicit=p.description?.match(unitTag)?.[1];
 if(units.includes(explicit))return explicit;
 if(/^عبوة|\d+\s*(مل|لتر)/.test(p.name))return 'عبوة';
 if(/^ظرف|^بذور/.test(p.name))return 'ظرف';
 if(/خرطوم/.test(p.name))return 'لفة';
 if(/كغم/.test(p.name))return 'كيس';
 if(p.name==='سماد عضوي سائل'&&p.price_minor==null)return 'مل';
 if(/^أشتال/.test(p.category))return 'شتلة';
 if(p.category==='أشجار الفاكهة')return 'شجرة';
 return 'حبة'
}
export const weighed=u=>['كغم','لتر','متر'].includes(u);
export const limitTag=/(?:^|\n)حد الطلب: ([1-9][0-9]{0,4})$/;
export function prepare(p){
 const description=p.description||'';
 const max_qty=Number(description.match(limitTag)?.[1])||undefined;
 const bare={...p,description:description.replace(limitTag,'')};
 return {...bare,sale_unit:saleUnit(bare),description:bare.description.replace(unitTag,''),max_qty};
}
export const unit=p=>p?.sale_unit||'حبة';
export const measure=p=>unit(p)==='100 مل'?'مل':unit(p);
export const basis=p=>unit(p)==='100 مل'?100:1;
export function maxQty(p){return p?.max_qty|| (unit(p)==='شتلة'?1000:100)}
export function validQty(p,n){return n>0&&n<=maxQty(p)&&(Number.isInteger(n)||(weighed(unit(p))&&Number(n.toFixed(3))===n))}
export const lineMinor=(p,n)=>Math.round(p.price_minor*Math.round(n*1000)/(1000*basis(p)));
export function equation(p,n){
 return p.price_minor==null?n+' '+measure(p)+' · السعر حسب الاستفسار':(basis(p)===100?'الكمية '+n+' مل · السعر لكل 100 مل':'سعر الوحدة ('+unit(p)+') × الكمية')+'\n'+String.fromCharCode(0x2066)+(p.price_minor/100).toFixed(2)+' × '+(n/basis(p))+' = '+(lineMinor(p,n)/100).toFixed(2)+' ₪'+String.fromCharCode(0x2069);
}
