import {check} from './accounts.mjs';
import {oauth,fields} from './oauth.mjs';
import {mcpRpc} from './mcp-tools.mjs';
import {parseBody} from '../inquiries/index.mjs';

const hour=3600000;
const resourcePaths=['/.well-known/oauth-protected-resource/mcp','/.well-known/oauth-protected-resource'];
const discovery='/.well-known/oauth-authorization-server';
const routes=[...resourcePaths,discovery,'/oauth/register','/oauth/authorize','/oauth/token','/oauth/revoke','/mcp'];
const identifier=value=>Number.isSafeInteger(value) && value>0;
const invalid={status:400,body:{error:'invalid_request'}};

async function form(req) {
  if(!/^application\/x-www-form-urlencoded(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']||'')) return;
  let bytes=0;
  const chunks=[];
  for await (const chunk of req.iterator({destroyOnReturn:false})) {
    if((bytes+=chunk.length)>8192) return;
    chunks.push(chunk);
  }
  return fields(new URLSearchParams(Buffer.concat(chunks).toString('utf8')));
}

// Limit unauthenticated registration, consent requests and token exchanges.
// Only the private HTTPS gateway can set X-Real-IP.
function limiter() {
  const limits=new Map();
  return (ip,key,max)=>{
    const now=Date.now();
    for(const [id,bucket] of limits) if(bucket.expires<=now) limits.delete(id);
    const id=key+' '+ip;
    if(!limits.has(id)) {
      if(limits.size>=4096) return false;
      limits.set(id,{count:0,expires:now+60000});
    }
    return ++limits.get(id).count<=max;
  };
}

export function connections({db,base,allowed,transaction,latestSite,head,apply}) {
  const auth=oauth(db,base.origin,allowed);
  const allow=limiter();
  const read=()=>{
    const row=latestSite();
    return {intro:row.after.intro,version:row.id};
  };
  const pending=`SELECT p.id,p.stamp,p.expires,p.version,p.intro AS after,
    json_extract(r.after,'$.intro') AS before FROM mcp_proposals p
    JOIN mcp_grants g ON g.id=p.connection JOIN revisions r ON r.id=p.version
    WHERE g.account=? AND p.expires>? AND g.expires>? AND g.writable=1`;
  function state(me) {
    const now=Date.now();
    return {url:auth.resource,connections:auth.connections(me),proposals:me.permissions.includes('site')?
      db.prepare(pending+' ORDER BY p.id DESC').all(me.id,now,now):[]};
  }
  function propose(identity,{intro,version}) {
    check(identity.write);
    const before=read();
    check(before.intro!==null && before.version===version,'Versiunea s-a schimbat. Citește din nou introducerea.',409);
    check(intro!==before.intro && !/\p{Bidi_Control}/u.test(intro),'Verifică textul propus.',422);
    const now=Date.now(),expires=Math.min(now+24*hour,identity.expires);
    check(db.prepare('SELECT count(*) AS n FROM ('+pending+')').get(identity.me.id,now,now).n<20,
      'Verifică mai întâi propunerile în așteptare.',429);
    const id=db.prepare('INSERT INTO mcp_proposals(connection,version,intro,stamp,expires) VALUES(?,?,?,?,?)')
      .run(identity.connection,version,intro,now,expires).lastInsertRowid;
    return {id,reviewUrl:base.origin+'/admin/#mcp',expires};
  }
  function admin(me,action,input) {
    check(me,'Autentifică-te din nou.',401);
    if(action==='mcp-consent' || action==='mcp-authorize') return auth.consent(me,input,action==='mcp-authorize');
    if(action==='mcp-revoke') return auth.revoke(me,input);
    check(action==='mcp-review' && me.permissions.includes('site'));
    check(identifier(input.id) && typeof input.approve==='boolean' && identifier(input.version) &&
      Object.keys(input).every(k=>['id','version','approve'].includes(k)),'Cerere nevalidă.',422);
    const now=Date.now();
    const proposal=db.prepare(pending+' AND p.id=?').get(me.id,now,now,input.id);
    check(proposal,'Propunerea nu mai este disponibilă.',409);
    let next;
    if(input.approve) {
      check(input.version===head() && latestSite().id===proposal.version,
        'Textul sau versiunea s-a schimbat. Reîncarcă pagina și verifică modificările.',409);
      next=apply(me,proposal);
    }
    db.prepare('DELETE FROM mcp_proposals WHERE id=?').run(input.id);
    return {ok:true,next};
  }

  async function route(req,path) {
    const h=req.headers;
    if(req.socket.remoteAddress || h.host!==base.host || h['x-magnum-transport']!=='https' ||
       (h.origin!==undefined && h.origin!==base.origin)) return {status:403,body:{error:'forbidden'}};
    if(h['content-encoding']) return invalid;
    const get=path===discovery || resourcePaths.includes(path) || path==='/oauth/authorize';
    const ip=h['x-real-ip'] || 'local';
    const unauthenticated={status:401,headers:{'WWW-Authenticate':auth.challenge},body:{error:'unauthorized'}};
    if(path==='/mcp' && !auth.bearer(h.authorization)) return unauthenticated;
    if(get?req.method!=='GET':req.method!=='POST')
      return {status:405,headers:{Allow:get?'GET':'POST'},body:{error:'method_not_allowed'}};
    if(path===discovery) return {status:200,body:auth.discovery};
    if(resourcePaths.includes(path)) return {status:200,body:auth.protectedResource};
    if(!allow(ip,path,path==='/oauth/register'?12:path==='/mcp'?300:60))
      return {status:429,headers:{'Retry-After':'60'},body:{error:'temporarily_unavailable'}};
    if(path==='/oauth/authorize')
      return transaction(()=>auth.authorize(fields(new URL(req.url,base).searchParams)));
    if(req.url!==path) return invalid;
    if(path==='/oauth/token' || path==='/oauth/revoke') {
      const data=await form(req);
      return transaction(()=>auth.exchange(data,h.authorization,path==='/oauth/revoke'));
    }
    const {input,status}=await parseBody(req);
    if(status) return {status,body:{error:'invalid_request'}};
    if(path==='/oauth/register') {
      if(!input || typeof input!=='object' || Array.isArray(input)) return invalid;
      return transaction(()=>auth.register(input));
    }
    return transaction(()=>{
      // Re-read the grant and the live role after reading the entire request.
      const identity=auth.bearer(h.authorization);
      if(!identity) return unauthenticated;
      return mcpRpc(input,{...identity,read,headers:h,propose:data=>propose(identity,data)});
    });
  }
  async function handle(req,res,path) {
    let reply;
    try { reply=await route(req,path); }
    catch { reply={status:500,body:{error:'server_error'}}; }
    if(!req.complete) { res.setHeader('Connection','close'); req.resume(); }
    res.writeHead(reply.status,{'Cache-Control':'no-store','Referrer-Policy':'no-referrer',
      'Content-Type':'application/json; charset=utf-8',...reply.headers});
    res.end(reply.body===null?undefined:JSON.stringify(reply.body));
  }
  return {matches:path=>routes.includes(path),state,admin,handle};
}
