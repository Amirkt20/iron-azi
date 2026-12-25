import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const root=path.resolve(process.argv[2]||'.'),port=+process.argv[3]||8123;
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.jpg':'image/jpeg','.png':'image/png','.mp4':'video/mp4','.svg':'image/svg+xml','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
http.createServer((q,s)=>{const u=decodeURIComponent(new URL(q.url,'http://x').pathname);let f=path.join(root,u);if(!f.startsWith(root)){s.writeHead(403);return s.end()}
 if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');if(!fs.existsSync(f)){s.writeHead(404);return s.end('404')}
 const b=fs.readFileSync(f),h={'content-type':T[path.extname(f)]||'application/octet-stream','cache-control':'no-store','accept-ranges':'bytes'};
 const r=/bytes=(\d+)-(\d*)/.exec(q.headers.range||'');if(r){const a=+r[1],e=r[2]?+r[2]:b.length-1;s.writeHead(206,{...h,'content-range':`bytes ${a}-${e}/${b.length}`,'content-length':e-a+1});return s.end(b.subarray(a,e+1))}
 s.writeHead(200,h);s.end(b)}).listen(port,()=>console.log('up',port));
