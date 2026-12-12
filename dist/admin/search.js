function normalize(value){
 return String(value??'').toLowerCase().normalize('NFKD')
  .replace(/[\u0640\u064b-\u065f\u0670]/g,'').replace(/ى/g,'ي').replace(/ة/g,'ه')
  .replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)%16))
  .replace(/(\d)[\s()-]+(?=\d)/g,'$1').trim()
}
export function matchesSearch(fields,query){
 const text=fields.map(normalize).join(' ')
 return normalize(query).split(/\s+/).every(word=>text.includes(word))
}
