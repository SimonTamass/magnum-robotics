import test from 'node:test';
import assert from 'node:assert/strict';
import {Problem} from '../server/admin/accounts.mjs';
import {mcpRpc} from '../server/admin/mcp-tools.mjs';

const version = '2025-11-25';
const headers = {'mcp-protocol-version':version};
const clientInfo = {name:'Example',version:'1'};
const me = {id:25,name:'Editor',email:'private',token:'secret',permissions:['site']};
const site = {intro:'Text public',version:18};
const draft = {intro:'Text nou',version:18};
const proposal = {id:72,reviewUrl:'/admin/#review/72',expires:1234567890};
const context = {headers,me,write:false,read:()=>({...site,private:'secret'})};
const rpc = (method,params) => ({jsonrpc:'2.0',id:0,method,params});
const send = (input,overrides) => mcpRpc(input,{...context,...overrides});
const call = (name,args,overrides) => send(rpc('tools/call',{name,arguments:args}),overrides);

test('legacy initialization negotiates each version, ping preserves IDs and notifications have no body', () => {
  for (const protocolVersion of [version,'2025-06-18','2025-03-26','2099-12-31']) {
    const {body,status} = send(rpc('initialize',{protocolVersion,capabilities:{},clientInfo}),{headers:{}});
    assert.equal(status,200);
    assert.deepEqual(body.result.capabilities,{tools:{}});
    assert.equal(body.result.protocolVersion,protocolVersion.startsWith('2099') ? version : protocolVersion);
    assert.ok(body.result.serverInfo.name);
  }
  assert.equal(send(rpc('initialize',{protocolVersion:version})).body.error.code,-32602);
  assert.deepEqual(send({jsonrpc:'2.0',method:'notifications/initialized'}),{status:202,body:null});
  assert.deepEqual(send({jsonrpc:'2.0',method:'notifications/cancelled',params:{requestId:2}}),
    {status:202,body:null});
  for (const id of [0,'app-1']) assert.deepEqual(send({...rpc('ping'),id}),
    {status:200,body:{jsonrpc:'2.0',id,result:{}}});
});

test('rejects invalid envelopes, IDs, unsupported versions and unknown methods', () => {
  const request = rpc('ping');
  for (const input of [null,1,[request],{}, {...request,jsonrpc:'1.0'}, {...request,method:null},
    {...request,result:{}}, ...[null,1.5,Number.MAX_SAFE_INTEGER+1,{},true].map(id=>({...request,id}))]) {
    const {body,status} = send(input);
    assert.equal(status,400);
    assert.equal(body.error.code,-32600);
  }
  assert.equal(send(rpc('users/list')).body.error.code,-32601);
  assert.equal(send(rpc('tools/list',{cursor:'invalid'})).body.error.code,-32602);
  const mismatch = send(request,{headers:{'mcp-protocol-version':'2099-01-01'}});
  assert.equal(mismatch.status,400);
  assert.equal(mismatch.body.error.code,-32022);
  assert.ok(mismatch.body.error.data.supported.includes(version));
});

test('tool listings and calls enforce the exact effective scope without exposing privileges', () => {
  let proposals = 0;
  for (const write of [false,null,1,'true',true]) {
    const options = {write,propose(){ proposals++; return proposal; }};
    const {tools} = send(rpc('tools/list'),options).body.result;
    assert.deepEqual(tools.map(t=>t.name),['magnum_whoami','magnum_get_intro',
      ...(write === true ? ['magnum_propose_intro'] : [])]);
    for (const tool of tools) {
      assert.equal(tool.inputSchema.additionalProperties,false);
      assert.equal(tool.annotations.readOnlyHint,tool.name !== 'magnum_propose_intro');
    }
    const names = ['magnum_deploy','magnum_approve','magnum_set_role','constructor','__proto__'];
    if (write !== true) names.push('magnum_propose_intro');
    for (const name of names) assert.equal(call(name,draft,options).body.error.code,-32602);
  }
  assert.equal(proposals,0);
});

test('reports only authenticated ID and display name or public text and revision', () => {
  for (const [name,data] of [['magnum_whoami',{id:me.id,name:me.name}],['magnum_get_intro',site]]) {
    for (const versionHeader of [version,'2025-06-18','2025-03-26',undefined]) {
      const options = {headers:versionHeader ? {'mcp-protocol-version':versionHeader} : {}};
      const {body} = send(rpc('tools/call',{name,_meta:{actorId:7,token:'secret'}}),options);
      assert.deepEqual(JSON.parse(body.result.content[0].text),data);
      assert.deepEqual(body.result.structuredContent,versionHeader && versionHeader !== '2025-03-26' ? data : undefined);
      assert.doesNotMatch(JSON.stringify(body),/private|secret|permissions/);
      assert.equal(call(name,{actorId:7},options).body.result.isError,true);
    }
  }
});

test('only validated proposal data reaches the authenticated callback, including on modern requests', () => {
  const seen = [];
  const options = {write:true,propose(arg){ seen.push(arg); return {...proposal,secret:'secret'}; }};
  const params = {name:'magnum_propose_intro',arguments:{...draft,intro:'  Text nou  '},_meta:{actorId:100}};
  const {result} = send(rpc('tools/call',params),options).body;
  assert.deepEqual(result.structuredContent,proposal);
  assert.deepEqual(JSON.parse(result.content[0].text),proposal);
  assert.deepEqual(seen,[draft]);
  assert.equal(send(rpc('tools/call',{...params,actorId:100}),options).body.error.code,-32602);
  assert.equal(send({jsonrpc:'2.0',method:'tools/call',params},options).status,400);
  assert.equal(send({jsonrpc:'2.0',method:'notifications/initialized',params},options).status,202);
  assert.deepEqual(seen,[draft]);
  const current = '2026-07-28';
  const modern = rpc('tools/call',{...params,_meta:{'io.modelcontextprotocol/protocolVersion':current,
    'io.modelcontextprotocol/clientCapabilities':{},actorId:123}});
  const mirrored = {'mcp-protocol-version':current,'mcp-method':'tools/call','mcp-name':params.name};
  const invalid = send(modern,{...options,headers:{...mirrored,'mcp-name':'magnum_get_intro'}});
  assert.equal(invalid.body.error.code,-32020);
  assert.deepEqual(seen,[draft]);
  assert.deepEqual(send(modern,{...options,headers:mirrored}).body.result.structuredContent,proposal);
  assert.deepEqual(seen,[draft,draft]);
});

test('rejects malformed, oversized, ambiguous or identity-bearing arguments without proposing', () => {
  let count = 0;
  const propose = args => call('magnum_propose_intro',args,{write:true,propose(){ count++; return proposal; }}).body;
  for (const value of [null,[],false,'abc',123]) assert.equal(propose(value).error.code,-32602);
  for (const args of [
    {},{intro:'x'},{version:7},{...draft,actorId:1},{...draft,sha:'a'.repeat(40)},
    JSON.parse('{"intro":"Text","version":4,"__proto__":{}}'),
    ...[null,123,{},[],true,'',' ','a'.repeat(501),'\0','a\nb','a\u2028b','\ud800'].map(intro=>({...draft,intro})),
    ...[0,-1,'1',NaN,null,true,1.5,2**53].map(version=>({...draft,version}))
  ]) assert.equal(propose(args).result.isError,true);
  assert.equal(count,0);
  assert.deepEqual(propose({...draft,intro:'ș'.repeat(500)}).result.structuredContent,proposal);
  assert.equal(count,1);
});

test('reports safe business errors and masks other failures', () => {
  const failure = new Problem(409,'Versiunea s-a modificat.');
  const stale = call('magnum_propose_intro',draft,{write:true,propose(){ throw failure; }});
  assert.equal(stale.status,200);
  assert.equal(stale.body.result.isError,true);
  assert.equal(stale.body.result.content[0].text,failure.message);
  const internal = call('magnum_get_intro',{},{read(){ throw new Error('secret'); }});
  assert.equal(internal.body.error.code,-32603);
  assert.doesNotMatch(JSON.stringify(internal),/secret|stack|Error:/);
});

test('modern discovery, private tool lists, header validation and stateless calls', () => {
  const current = '2026-07-28';
  const meta = {'io.modelcontextprotocol/protocolVersion':current,'io.modelcontextprotocol/clientCapabilities':{}};
  const request = (method,params={},extra={}) => send(rpc(method,{_meta:meta,...params}),{
    headers:{'mcp-protocol-version':current,'mcp-method':method,...extra}
  });
  const result = request('server/discover').body.result;
  assert.equal(result.resultType,'complete');
  assert.ok(result._meta['io.modelcontextprotocol/serverInfo'].name);
  assert.deepEqual(result.supportedVersions,[current,version,'2025-06-18','2025-03-26']);
  const list = request('tools/list').body.result;
  assert.equal(list.cacheScope,'private');
  assert.equal(list.ttlMs,0);
  assert.equal(list.tools.length,2);
  assert.equal(request('unknown').status,404);
  assert.equal(request('tools/list',{_meta:{}}).body.error.code,-32602);
  const name = 'magnum_get_intro';
  for (const encoded of [name,'=?base64?'+Buffer.from(name).toString('base64')+'?=']) {
    const body = request('tools/call',{name},{'mcp-name':encoded}).body;
    assert.deepEqual(body.result.structuredContent,site);
  }
  for (const bad of [{},{'mcp-name':'magnum_whoami'},{'mcp-name':name,'mcp-method':'ping'},
    {'mcp-name':name,'mcp-protocol-version':version},{'mcp-name':name,'mcp-protocol-version':undefined}]) {
    const response = request('tools/call',{name},bad);
    assert.equal(response.status,400);
    assert.equal(response.body.error.code,-32020);
  }
});
