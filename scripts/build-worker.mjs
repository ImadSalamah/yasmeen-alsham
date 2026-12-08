import fs from 'node:fs';
import path from 'node:path';
import {build} from 'esbuild';
const mime={'.webp':'image/webp','.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.woff':'font/woff','.txt':'text/plain'};
const assets={};
for(const dir of ['dist','dist/assets','dist/admin'])for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
 if(!entry.isFile())continue;
 const p=path.join(dir,entry.name),type=mime[path.extname(p)];
 if(type)assets['/'+p.slice(5)]={type,data:fs.readFileSync(p).toString('base64')};
}
fs.writeFileSync('worker/assets.generated.json',JSON.stringify(assets));
await build({entryPoints:['worker/index.js'],bundle:true,format:'esm',target:'es2022',outfile:'dist/server/index.js',loader:{'.sql':'text'}});
