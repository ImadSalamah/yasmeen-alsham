import {writeFileSync} from 'node:fs';
const url=new URL(process.env.SUPABASE_URL);
const key=process.env.SUPABASE_PUBLISHABLE_KEY||'';
const local=url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname);
if((!local&&url.protocol!=='https:')||url.href!==url.origin+'/')throw Error('Invalid project origin');
if(!/^sb_publishable_[\w-]+$/.test(key))throw Error('Expected publishable key');
writeFileSync(new URL('../dist/config.js',import.meta.url),'export const config=Object.freeze('+JSON.stringify({url:url.origin,key})+');\n');
