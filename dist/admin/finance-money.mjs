export function minorUnits(input) {
  const value=String(input).trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace('٫','.')
  if(!/^\d{1,10}(\.\d{1,2})?$/.test(value))throw Error('أدخل مبلغاً بمنزلتين عشريتين كحد أقصى.')
  const [whole,fraction='']=value.split('.')
  const amount=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'))
  if(amount<1n||amount>999999999999n)throw Error('قيمة الدفعة خارج النطاق.')
  return String(amount)
}
export function displayAmount(value,currency) {
  if(value==null)return 'غير مسعّر'
  const n=BigInt(value),v=n<0n?-n:n
  return (n<0n?'−':'')+(v/100n).toLocaleString('ar-PS-u-nu-latn')+'.'+String(v%100n).padStart(2,'0')+' '+currency
}
export function accountTotals(orders,payments) {
  const active=orders.filter(o=>o.order_status!=='cancelled')
  const due=active.reduce((s,o)=>s+BigInt(o.total_minor??0),0n)
  const received=payments.reduce((s,p)=>s+BigInt(p.collected_minor),0n)
  const pending=payments.reduce((s,p)=>s+BigInt(p.pending_minor),0n)
  return {due,received,pending,balance:due-received,unpriced:active.some(o=>o.total_minor==null)}
}
