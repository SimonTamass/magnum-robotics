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

export function connections({db,base,allowed,transaction,latestSite,head,content,apply}) {
  const auth=oauth(db,base.origin,allowed);
  const allow=limiter();
  const read=()=>{
    const row=latestSite();
    return {intro:row.after.intro,version:row.id};
  };
  const pending=`SELECT p.id,p.stamp,p.expires,p.version,p.intro AS after,e.edits,
    json_extract(r.after,'$.intro') AS before FROM mcp_proposals p
    JOIN mcp_grants g ON g.id=p.connection JOIN revisions r ON r.id=p.version
    LEFT JOIN mcp_edits e ON e.proposal=p.id
    LEFT JOIN mcp_content_access c ON c.connection=g.id
    WHERE g.account=? AND p.expires>? AND g.expires>? AND g.writable=1
      AND (e.proposal IS NULL OR (c.writable=1 AND ?=1))`;
  function decode({before,after,edits,...row}) {
    if(edits===null) return {...row,before,after};
    const changes=JSON.parse(edits);
    const verification=changes.some(({id,path})=>/^product:[^:]+:specs\./.test(id) ||
      ['/ro/confidentialitate/','/ro/cookie/','/ro/date-legale/'].includes(path));
    return {...row,edits:changes,verification};
  }
  function state(me) {
    const now=Date.now();
    return {url:auth.resource,connections:auth.connections(me),proposals:me.permissions.includes('site')?
      db.prepare(pending+' ORDER BY p.id DESC').all(me.id,now,now,+me.permissions.includes('content')).map(decode):[]};
  }
  function propose(identity,{intro,changes,version}) {
    check(identity.write && (changes===undefined || identity.content));
    const before=read();
    check(before.version===version,'Versiunea s-a schimbat. Citește din nou conținutul.',409);
    const now=Date.now(),expires=Math.min(now+24*hour,identity.expires);
    check(db.prepare('SELECT count(*) AS n FROM ('+pending+')').get(identity.me.id,now,now,1).n<20,
      'Verifică mai întâi propunerile în așteptare.',429);
    let edits;
    if (changes!==undefined) {
      edits=content().validate({changes});
      check(Array.isArray(edits) && edits.length,'Nu există modificări de propus.',422);
    } else {
      check(before.intro!==null,'Această versiune nu poate fi editată.',409);
      check(intro!==before.intro && !/\p{Bidi_Control}/u.test(intro),'Verifică textul propus.',422);
    }
    // Keep the original NOT NULL column. Empty text can never be published
    // as a valid introduction, even by an earlier release of the admin UI.
    const id=db.prepare('INSERT INTO mcp_proposals(connection,version,intro,stamp,expires) VALUES(?,?,?,?,?)')
      .run(identity.connection,version,edits?'':intro,now,expires).lastInsertRowid;
    if (edits) db.prepare('INSERT INTO mcp_edits(proposal,edits) VALUES(?,?)').run(id,JSON.stringify(edits));
    return {id,reviewUrl:base.origin+'/admin/#mcp',expires};
  }
  function admin(me,action,input) {
    check(me,'Autentifică-te din nou.',401);
    if(action==='mcp-consent' || action==='mcp-authorize') return auth.consent(me,input,action==='mcp-authorize');
    if(action==='mcp-revoke') return auth.revoke(me,input);
    check(action==='mcp-review' && me.permissions.includes('site'));
    check(identifier(input.id) && typeof input.approve==='boolean' && identifier(input.version) &&
      Object.keys(input).every(k=>['id','version','approve','verified'].includes(k)),'Cerere nevalidă.',422);
    const now=Date.now();
    const row=db.prepare(pending+' AND p.id=?').get(me.id,now,now,+me.permissions.includes('content'),input.id);
    check(row,'Propunerea nu mai este disponibilă.',409);
    const proposal=decode(row);
    let next;
    if(input.approve) {
      check(input.version===head() && latestSite().id===proposal.version,
        'Textul sau versiunea s-a schimbat. Reîncarcă pagina și verifică modificările.',409);
      check(!proposal.verification || input.verified===true,
        'Confirmă separat verificarea informațiilor tehnice sau juridice.',422);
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
      // The RPC layer reports tool errors as results instead of throwing.
      // Keep both rows of a content proposal atomic in that case too.
      db.exec('SAVEPOINT mcp_call');
      const reply=mcpRpc(input,{...identity,read,headers:h,
        list:({kind})=>({...content().list({kind}),version:latestSite().id}),
        getItem:({id})=>({...content().getItem({id}),version:latestSite().id}),
        propose:({intro,version})=>propose(identity,{intro,version}),
        proposeContent:({changes,version})=>propose(identity,{changes,version})});
      if (reply.body?.error || reply.body?.result?.isError) db.exec('ROLLBACK TO mcp_call');
      db.exec('RELEASE mcp_call');
      return reply;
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
