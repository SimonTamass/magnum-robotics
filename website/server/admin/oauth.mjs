import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {check,rolePermissions} from './accounts.mjs';

const minute=60000, day=1440*minute;
const random=()=>randomBytes(32).toString('base64url');
const digest=value=>createHash('sha256').update(value).digest('base64url');
const valid=value=>typeof value==='string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const matches=(actual,expected)=>valid(expected) && timingSafeEqual(Buffer.from(digest(actual)),Buffer.from(expected));
const read='magnum:read',write='magnum:write';
const methods=['none','client_secret_post','client_secret_basic'];
const scopes=writable=>writable ? read+' '+write : read;
const challengeMethod='S256';
const fail=(error='invalid_request',status=400)=>({status,body:{error}});
const ok=body=>({status:200,body});
const list=(values,allowed)=>Array.isArray(values) && values.length>0 && values.every(v=>allowed.includes(v));
const verifier=value=>typeof value==='string' && /^[a-zA-Z0-9._~-]{43,128}$/.test(value);
const keys=(data,allowed)=>check(Object.keys(data).every(key=>allowed.includes(key)),'Cerere nevalidă.',422);

function access(permissions,writable,approved) {
  const write=!!writable && permissions.includes('site');
  return {write,browse:approved===0 || approved===1,content:write && approved===1 && permissions.includes('content')};
}

export function fields(params) {
  const values=Object.fromEntries(params);
  return Object.keys(values).length===params.size ? values : null;
}

// Web clients must match a complete operator-controlled URI. Native clients
// can use a numeric loopback listener with a dynamic, unprivileged port.
function permitted(value,allowed) {
  if(typeof value!=='string' || value.length>1024 || /[\s#\\]/.test(value)) return false;
  try {
    const uri=new URL(value);
    if(uri.href!==value || uri.username || uri.password) return false;
    if(uri.protocol==='https:') return allowed.includes(value);
    return uri.protocol==='http:' && ['127.0.0.1','[::1]'].includes(uri.hostname) &&
      Number(uri.port)>=1024 && /^\/callback(?:\/[a-zA-Z0-9_-]{1,128})?$/.test(uri.pathname) && !uri.search;
  } catch { return false; }
}

export function oauth(db,origin,allowed=[]) {
  if(!Array.isArray(allowed) || !allowed.every(url=>permitted(url,allowed))) throw Error('Invalid callback configuration');
  const resource=origin+'/mcp';
  const metadata=origin+'/.well-known/oauth-protected-resource/mcp';
  const supported=[read,write];
  const discovery={
    issuer:origin,authorization_endpoint:origin+'/oauth/authorize',token_endpoint:origin+'/oauth/token',
    registration_endpoint:origin+'/oauth/register',revocation_endpoint:origin+'/oauth/revoke',
    scopes_supported:supported,response_types_supported:['code'],grant_types_supported:['authorization_code','refresh_token'],
    token_endpoint_auth_methods_supported:methods,revocation_endpoint_auth_methods_supported:methods,
    code_challenge_methods_supported:[challengeMethod],authorization_response_iss_parameter_supported:true
  };
  const protectedResource={resource,authorization_servers:[origin],scopes_supported:supported,bearer_methods_supported:['header']};
  const getClient=id=>valid(id) && db.prepare('SELECT * FROM mcp_clients WHERE client=?').get(id);
  function cleanup(now) {
    db.prepare('DELETE FROM mcp_grants WHERE expires<=?').run(now);
    db.prepare('DELETE FROM mcp_proposals WHERE expires<=?').run(now);
  }

  function register(input) {
    const uris=input.redirect_uris, method=input.token_endpoint_auth_method ?? 'none';
    if(!Array.isArray(uris) || !uris.length || uris.length>5 || !uris.every(url=>permitted(url,allowed)))
      return fail('invalid_redirect_uri');
    if(!methods.includes(method) || !list(input.response_types??['code'],['code']) ||
        !list(input.grant_types??['authorization_code'],discovery.grant_types_supported) ||
        (input.grant_types && !input.grant_types.includes('authorization_code')))
      return fail('invalid_client_metadata');
    const now=Date.now();
    cleanup(now);
    db.prepare(`DELETE FROM mcp_clients WHERE stamp<? AND NOT EXISTS
      (SELECT 1 FROM mcp_grants WHERE client=mcp_clients.client)`).run(now-90*day);
    if(db.prepare('SELECT count(*) AS n FROM mcp_clients').get().n>=4096) return fail('temporarily_unavailable',503);
    const client=random(), secret=method==='none'?null:random();
    db.prepare('INSERT INTO mcp_clients(client,redirects,method,secretHash,stamp) VALUES(?,?,?,?,?)')
      .run(client,JSON.stringify(uris),method,secret && digest(secret),now);
    return {status:201,body:{client_id:client,client_id_issued_at:Math.floor(now/1000),
      ...(secret?{client_secret:secret,client_secret_expires_at:0}:{}),
      token_endpoint_auth_method:method,redirect_uris:uris,grant_types:discovery.grant_types_supported,
      response_types:['code'],scope:scopes(true)}};
  }

  function authorize(params) {
    if(!params || params.response_type!=='code' || params.code_challenge_method!==challengeMethod ||
       !valid(params.code_challenge) || (params.state!==undefined && (!params.state || params.state.length>1024 ||
       /[\p{Cc}]/u.test(params.state)))) return fail();
    const client=getClient(params.client_id);
    if(!client || !permitted(params.redirect_uri,allowed) || !JSON.parse(client.redirects).includes(params.redirect_uri)) return fail();
    if(params.resource!==resource) return fail('invalid_target');
    const requested=(params.scope ?? read).split(' ');
    if(!list(requested,supported) || !requested.includes(read)) return fail('invalid_scope');
    const now=Date.now();
    cleanup(now);
    if(db.prepare('SELECT count(*) AS n FROM mcp_grants WHERE requestHash IS NOT NULL').get().n>=512)
      return fail('temporarily_unavailable',503);
    const request=random();
    db.prepare(`INSERT INTO mcp_grants(client,redirect,resource,challenge,state,writable,requestHash,stamp,expires)
      VALUES (?,?,?,?,?,?,?,?,?)`).run(client.client,params.redirect_uri,resource,params.code_challenge,params.state??null,
      +requested.includes(write),digest(request),now,now+10*minute);
    return {status:302,headers:{Location:'/admin/?mcp='+request},body:null};
  }

  function consent(me,input,decide) {
    keys(input,decide?['request','approve']:['request']);
    const row=valid(input.request) && db.prepare('SELECT * FROM mcp_grants WHERE requestHash=? AND expires>?')
      .get(digest(input.request),Date.now());
    check(row && row.resource===resource && permitted(row.redirect,allowed) && (!row.account || row.account===me.id),
      'Solicitarea de conectare a expirat sau nu este validă. Reia conectarea din aplicație.',409);
    if(!decide) {
      // Pin the capabilities displayed to this user before approval. Neither
      // the callback nor a token refresh can extend an older authorization.
      const rights=access(me.permissions,row.writable,1);
      db.prepare('UPDATE mcp_grants SET account=?,writable=? WHERE id=?').run(me.id,+rights.write,row.id);
      db.prepare(`INSERT INTO mcp_content_access(connection,writable) VALUES(?,?)
        ON CONFLICT(connection) DO UPDATE SET writable=excluded.writable`).run(row.id,+rights.content);
      return {redirect:row.redirect,...rights};
    }
    check(row.account===me.id && typeof input.approve==='boolean');
    const callback=new URL(row.redirect);
    callback.searchParams.set('iss',origin);
    if(row.state) callback.searchParams.set('state',row.state);
    if(input.approve) {
      const code=random();
      db.prepare('UPDATE mcp_grants SET requestHash=NULL,state=NULL,codeHash=?,expires=? WHERE id=?')
        .run(digest(code),Date.now()+minute,row.id);
      callback.searchParams.set('code',code);
    } else {
      db.prepare('DELETE FROM mcp_grants WHERE id=?').run(row.id);
      callback.searchParams.set('error','access_denied');
    }
    return {location:callback.href};
  }

  function authenticate(input,header) {
    let {client_id:id,client_secret:secret}=input;
    const method=header?'client_secret_basic':secret!==undefined?'client_secret_post':'none';
    if(header) {
      if(secret!==undefined || !/^Basic [a-zA-Z0-9+/]+=*$/i.test(header)) return;
      const parts=Buffer.from(header.slice(6),'base64').toString('utf8').split(':');
      if(parts.length!==2 || (id!==undefined && id!==parts[0])) return;
      [id,secret]=parts;
    }
    const client=getClient(id);
    if(client && client.method===method && (method==='none' || matches(secret,client.secretHash))) return client.client;
  }

  function account(grant) {
    if(!grant || grant.resource!==resource || !permitted(grant.redirect,allowed) || grant.expires<=Date.now()) return;
    const user=db.prepare(`SELECT u.name,u.id,u.role,r.permissions,c.writable AS approved
      FROM users u JOIN roles r ON r.id=u.role LEFT JOIN mcp_content_access c ON c.connection=?
      WHERE u.id=? AND u.active=1 AND r.archived=0`).get(grant.id,grant.account);
    if(user) return {me:{id:user.id,name:user.name},
      ...access(rolePermissions(user.role,user.permissions),grant.writable,user.approved)};
  }

  function exchange(input,header,revoke) {
    if(!input) return fail();
    const client=authenticate(input,header);
    if(!client) return fail('invalid_client',401);
    if(revoke) {
      if(!input.token) return fail();
      const hash=digest(input.token);
      db.prepare('DELETE FROM mcp_grants WHERE client=? AND (accessHash=? OR refreshHash=?)').run(client,hash,hash);
      return ok({});
    }
    const fresh=input.grant_type==='authorization_code';
    if(!fresh && input.grant_type!=='refresh_token') return fail('unsupported_grant_type');
    if((fresh || input.resource!==undefined) && input.resource!==resource) return fail('invalid_target');
    const invalid=()=>fail('invalid_grant');
    const value=fresh?input.code:input.refresh_token;
    if(!valid(value)) return invalid();
    const hash=digest(value);
    const row=db.prepare('SELECT * FROM mcp_grants WHERE client=? AND '+(fresh?'codeHash':'refreshHash')+'=?').get(client,hash);
    if(!fresh && !row) {
      // A replay of a rotated refresh token revokes this connection only.
      db.prepare(`DELETE FROM mcp_grants WHERE client=? AND id IN
        (SELECT connection FROM mcp_used_refresh WHERE digest=?)`).run(client,hash);
      return invalid();
    }
    const identity=account(row);
    if(!identity) return invalid();
    if(fresh) {
      if(row.redirect!==input.redirect_uri || !verifier(input.code_verifier) || !matches(input.code_verifier,row.challenge)) return invalid();
      if(row.accessHash) {
        db.prepare('DELETE FROM mcp_grants WHERE id=?').run(row.id);
        return invalid();
      }
    } else {
      if(input.scope!==undefined && input.scope!==scopes(identity.write)) return fail('invalid_scope');
      db.prepare('INSERT INTO mcp_used_refresh(digest,connection) VALUES(?,?)').run(hash,row.id);
    }
    const now=Date.now(),access=random(),refresh=random();
    const until=Math.min(now+15*minute,fresh?now+30*day:row.expires);
    db.prepare(`UPDATE mcp_grants SET accessHash=?,refreshHash=?,accessUntil=?,stamp=?,expires=? WHERE id=?`)
      .run(digest(access),digest(refresh),until,fresh?now:row.stamp,fresh?now+30*day:row.expires,row.id);
    db.prepare('UPDATE mcp_clients SET stamp=? WHERE client=?').run(now,client);
    return ok({access_token:access,refresh_token:refresh,token_type:'Bearer',scope:scopes(identity.write),
      resource,expires_in:Math.floor((until-now)/1000)});
  }

  function bearer(header) {
    const match=/^Bearer ([\w-]{43})$/i.exec(header || '');
    if(!match) return;
    const grant=db.prepare('SELECT * FROM mcp_grants WHERE accessHash=? AND accessUntil>?').get(digest(match[1]),Date.now());
    const identity=account(grant);
    if(identity) return {...identity,connection:grant.id,expires:grant.expires};
  }
  function revoke(me,input) {
    keys(input,['id']);
    check(Number.isSafeInteger(input.id) && db.prepare('DELETE FROM mcp_grants WHERE id=? AND account=?')
      .run(input.id,me.id).changes===1,'Conexiunea nu mai este disponibilă.',409);
    return {ok:true};
  }
  function connections(me) {
    return db.prepare(`SELECT g.id,g.redirect,g.writable,g.stamp,g.expires,c.writable AS approved
      FROM mcp_grants g LEFT JOIN mcp_content_access c ON c.connection=g.id
      WHERE g.account=? AND g.accessHash IS NOT NULL AND g.expires>? ORDER BY g.id DESC`).all(me.id,Date.now())
      .map(({writable,approved,...row})=>({...row,...access(me.permissions,writable,approved)}));
  }
  return {register,authorize,consent,revoke,connections,exchange,bearer,discovery,protectedResource,resource,
    challenge:'Bearer resource_metadata="'+metadata+'", scope="'+scopes(true)+'"'};
}
