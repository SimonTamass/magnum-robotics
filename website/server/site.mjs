import { createServer } from 'node:http';
import { readFile, readdir, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { brotliCompressSync } from 'node:zlib';

const mime = {
  '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.json':'application/json','.webp':'image/webp','.xml':'application/xml; charset=utf-8',
  '.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2','.ico':'image/x-icon',
  '.pdf':'application/pdf','.vtt':'text/vtt; charset=utf-8','.mp4':'video/mp4',
  '.png':'image/png','.avif':'image/avif','.jpg':'image/jpeg','.jpeg':'image/jpeg'
};
export function parseRange(header,size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header || '');
  if(!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0,size-Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]),size-1) : size-1;
  return start<=end && start<size ? {start,end} : null;
}
function security(res,release,file,ga=false) {
  const hashes = release.hashes[file] || [];
  const analytics = release.analytics;
  const scripts = ["'self'", ...hashes, ...(analytics ? ['https://static.cloudflareinsights.com'] : []),
    ...(ga ? ['https://www.googletagmanager.com'] : [])];
  const metrics = ga ? ' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com' : '';
  const policy = [
    "default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'",
    "img-src 'self' data:"+metrics, "style-src 'self' 'unsafe-inline'", "font-src 'self'", "media-src 'self'",
    "script-src "+scripts.join(' '), "script-src-attr 'none'",
    "connect-src 'self'"+(analytics?' https://cloudflareinsights.com':'')+metrics
  ];
  res.setHeader('Content-Security-Policy',policy.join('; '));
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Cache-Control','no-store');
  if (release.mode==='production') res.setHeader('Strict-Transport-Security','max-age=31536000');
  else res.setHeader('X-Robots-Tag','noindex, nofollow');
}

function compressible(url,size) {
  return /\.(?:html|css|js|xml|svg)$/.test(url) && size>1000 && size<1024*1024;
}

export async function makeServer({root,env,inquiries}) {
  const dir=join(root,'dist');
  const release=JSON.parse(await readFile(join(dir,'.release.json'),'utf8'));
  const mode=env.SITE_MODE || 'local';
  const base=new URL(env.SITE_URL || 'http://127.0.0.1:4321');
  if (release.mode!==mode || (mode==='production' && (base.protocol!=='https:' || base.origin!==release.origin))) throw new Error('Runtime origin or mode does not match the reviewed build');
  const hosted = mode==='preview' && env.ADMIN_HOSTED==='1';
  if (hosted && !release.local) throw Error('Build lacks hosted admin metadata');
  const withAdmin = (mode==='local' || hosted) && !!release.local;
  const files=new Map();
  for(const entry of await readdir(dir,{recursive:true,withFileTypes:true})) {
    if(entry.isSymbolicLink()) throw new Error('Site cannot contain symbolic links');
    if(!entry.isFile() || !mime[extname(entry.name)]) continue;
    const disk=join(entry.parentPath,entry.name);
    const url='/'+relative(dir,disk).split(sep).join('/');
    if(url.split('/').some(s=>s.startsWith('.'))) continue;
    const size=(await stat(disk)).size;
    const compressed=!withAdmin && compressible(url,size) ?
      brotliCompressSync(await readFile(disk),{params:{1:4}}) : null;
    files.set(url,{disk,size,compressed});
  }
  if(!files.has('/ro/index.html') || !files.has('/404.html')) throw new Error('Incomplete static release');
  const initial = {files,release};
  const admin = withAdmin && (await import('./admin/index.mjs')).openAdmin({
    root,env,base,inquiries,initial,compressible
  });
  async function handle(req,res) {
    const {url,method}=req;
    if (!url?.startsWith('/') || url.startsWith('//') || url.includes('\\')) { res.writeHead(400); return res.end(); }
    const {pathname,search}=new URL(url,base);
    if(admin && (pathname==='/admin' || pathname.startsWith('/admin/'))) {
      security(res,initial.release,'');
      return admin.handle(req,res,pathname);
    }
    const {files,release,catalog} = admin ? admin.current() : initial;
    if(pathname.startsWith('/api/')) {
      security(res,release,'');
      if (hosted && !req.socket.remoteAddress && !req.headers['x-magnum-transport'] && req.headers.host === '127.0.0.1:4322') {
        // Validate the SSH browser's actual origin before normalizing for the public API.
        if (req.headers.origin && req.headers.origin !== 'http://127.0.0.1:4322') {
          res.writeHead(403);
          return res.end();
        }
        req.headers.host = base.host;
        if (req.headers.origin) req.headers.origin = base.origin;
      }
      if (admin && pathname === '/api/analytics') return admin.metrics.handle(req,res);
      return inquiries.handle(req,res,catalog);
    }
    const candidate=pathname.endsWith('/') ? pathname+'index.html' : pathname;
    const file=files.has(candidate) ? candidate : '/404.html';
    security(res,release,file,admin && file.endsWith('.html') && admin.metrics.active());
    if(method!=='GET' && method!=='HEAD') { res.writeHead(405,{Allow:'GET, HEAD'});return res.end(); }
    if(pathname==='/healthz') {
      const ok=await inquiries.ready();
      res.writeHead(ok ? 200 : 503,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({ok,revision:env.RELEASE_SHA || 'local'}));
    }
    let destination;
    if(pathname==='/' || pathname==='/index.html') destination='/ro/';
    else if(Object.hasOwn(release.redirects,pathname)) destination=release.redirects[pathname];
    else if(pathname.endsWith('/index.html') && files.has(pathname)) destination=pathname.slice(0,-10);
    else if(!pathname.endsWith('/') && files.has(pathname+'/index.html')) destination=pathname+'/';
    if(destination) {res.writeHead(308,{Location:destination+search});return res.end();}
    const {size,disk,compressed,bytes}=files.get(file);
    const missing=file==='/404.html';
    const status=missing ? 404 : 200;
    res.setHeader('Content-Type',mime[extname(file)]);
    if(!missing) res.setHeader('Cache-Control',admin ? 'no-cache' : file.startsWith('/_astro/') ?
      'public, max-age=31536000, immutable' : file.endsWith('.html') ? 'no-cache' : 'public, max-age=3600');
    if(file.endsWith('.mp4') || file.endsWith('.pdf')) {
      res.setHeader('Accept-Ranges','bytes');
      if(req.headers.range) {
        const range=parseRange(req.headers.range,size);
        if(!range) {res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end();}
        res.writeHead(206,{'Content-Range':'bytes '+range.start+'-'+range.end+'/'+size,'Content-Length':range.end-range.start+1});
        if(method==='HEAD') return res.end();
        if(bytes) return res.end(bytes.subarray(range.start,range.end+1));
        return pipeline(createReadStream(disk,range),res);
      }
    }
    if(compressed) res.setHeader('Vary','Accept-Encoding');
    if(compressed && /(?:^|,)\s*br\s*(?:,|$)/i.test(req.headers['accept-encoding'] || '')) {
      res.writeHead(status,{'Content-Encoding':'br','Content-Length':compressed.length});
      return res.end(method==='HEAD'?undefined:compressed);
    }
    res.writeHead(status,{'Content-Length':size});
    if(method==='HEAD') return res.end();
    if(bytes) return res.end(bytes);
    return pipeline(createReadStream(disk),res);
  }
  const server = createServer({requestTimeout:30000,headersTimeout:12000}, (req,res)=>{
    handle(req,res).catch(error=>{
      if(req.destroyed || res.destroyed) return;
      console.error(JSON.stringify({event:'request_failed',kind:error.name}));
      if(!res.headersSent) res.writeHead(500,{'Cache-Control':'no-store'});
      res.end();
    });
  });
  if(admin) server.once('close',admin.close);
  return server;
}
