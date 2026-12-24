import {field, Problem} from './accounts.mjs';

const modern = '2026-07-28';
const legacy = ['2025-11-25','2025-06-18','2025-03-26'];
const supported = [modern,...legacy];
const serverInfo = {name:'magnum-admin',version:'1.0.0'};
const capabilities = {tools:{}};
const prefix = 'io.modelcontextprotocol/';
const privateList = {cacheScope:'private',ttlMs:0};
const noArgs = {type:'object',properties:{},additionalProperties:false};

const tools = [
  {
    name:'magnum_whoami',
    description:'Afișează identificatorul și numele contului conectat.',
    inputSchema:noArgs,
    annotations:{readOnlyHint:true,openWorldHint:false}
  },
  {
    name:'magnum_get_intro',
    description:'Citește introducerea publică de pe pagina principală și versiunea actuală a conținutului.',
    inputSchema:noArgs,
    annotations:{readOnlyHint:true,openWorldHint:false}
  },
  {
    name:'magnum_propose_intro',
    description:'Propune o nouă introducere în limba română. Folosește versiunea din magnum_get_intro. Textul rămâne nepublicat până îl aprobi manual în propriul cont de administrator, la adresa reviewUrl.',
    inputSchema:{
      type:'object',additionalProperties:false,required:['intro','version'],
      properties:{
        intro:{type:'string',minLength:1,maxLength:500,description:'Text simplu, pe un singur rând.'},
        version:{type:'integer',minimum:1,maximum:Number.MAX_SAFE_INTEGER}
      }
    },
    annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false,openWorldHint:false}
  }
];

const object = value => value !== null && typeof value === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(value));
const only = (obj,keys) => Object.keys(obj).every(k => keys.includes(k));
const client = info => object(info) && typeof info.name === 'string' && typeof info.version === 'string';
const toolError = text => ({isError:true,content:[{type:'text',text}]});

// Client metadata never supplies an account, permission, review URL or proposal ID.
function execute(name,args,{me,read,propose}) {
  if (name === 'magnum_whoami') return {id:me.id,name:me.name};
  if (name === 'magnum_get_intro') {
    const {intro,version} = read();
    return {intro,version};
  }
  if (name === 'magnum_propose_intro') {
    const intro = field(args.intro,500,'Introducere');
    if (!intro.isWellFormed() || /[\u007f-\u009f\u2028\u2029]/.test(intro))
      throw new Problem(422,'Introdu un text valid pe un singur rând.');
    const {id,reviewUrl,expires} = propose({intro,version:args.version});
    return {id,reviewUrl,expires};
  }
  throw new Error('Unimplemented tool');
}

// All supported tool names are ASCII. Compare canonical Base64 as well as plain names.
function matchesName(header,name) {
  return typeof name === 'string' &&
    (header === name || header === '=?base64?' + Buffer.from(name).toString('base64') + '?=');
}

// Authentication, Origin checks, HTTP content negotiation and body limits live in the gateway.
export function mcpRpc(input,context) {
  const {headers={},write} = context;
  const {jsonrpc,id,method,params={}} = object(input) ? input : {};
  const request = typeof id === 'string' || Number.isSafeInteger(id);
  const version = headers['mcp-protocol-version'] ?? '2025-03-26';
  const current = version === modern;
  function error(code,message,status=200,data) {
    const body = {jsonrpc:'2.0',error:{code,message}};
    if (request) body.id = id;
    if (data) body.error.data = data;
    return {status,body};
  }
  function success(result) {
    if (current) result = {...result,resultType:'complete',_meta:{[prefix+'serverInfo']:serverInfo}};
    return {status:200,body:{jsonrpc:'2.0',id,result}};
  }
  const invalid = () => error(-32602,'Parametri nevalizi.',current || !request ? 400 : 200);
  if (jsonrpc !== '2.0' || typeof method !== 'string' || !method ||
      (!request && (id !== undefined || !method.startsWith('notifications/'))) ||
      !only(input,['jsonrpc','id','method','params'])) return error(-32600,'Cerere nevalidă.',400);
  if (!supported.includes(version)) {
    const requested = typeof version === 'string' && /^\d{4}-\d\d-\d\d$/.test(version) ? version : '';
    return error(-32022,'Versiune MCP incompatibilă.',400,{supported,requested});
  }
  if (!object(params) || (params._meta !== undefined && !object(params._meta))) return invalid();
  const meta = params._meta ?? {};
  const declared = meta[prefix+'protocolVersion'];
  const headerMethod = headers['mcp-method'];
  const headerName = headers['mcp-name'];
  const named = ['tools/call','prompts/get','resources/read'].includes(method);
  const name = method === 'resources/read' ? params.uri : params.name;
  if ((declared !== undefined && (declared !== version || !headers['mcp-protocol-version'])) ||
      ((current || headerMethod !== undefined) && headerMethod !== method) ||
      ((current && named || headerName !== undefined) && (!named || !matchesName(headerName,name))))
    return error(-32020,'Antetele MCP lipsesc sau nu corespund cererii.',400);
  if (!request) return {status:202,body:null};
  if (current && (!declared || !object(meta[prefix+'clientCapabilities']) ||
      (meta[prefix+'clientInfo'] !== undefined && !client(meta[prefix+'clientInfo'])))) return invalid();

  if (!current && method === 'initialize') {
    const {protocolVersion,clientInfo,capabilities:offered} = params;
    if (typeof protocolVersion !== 'string' || !protocolVersion || !client(clientInfo) || !object(offered))
      return invalid();
    return success({protocolVersion:legacy.includes(protocolVersion) ? protocolVersion : legacy[0],
      capabilities,serverInfo});
  }
  if (current && method === 'server/discover')
    return success({supportedVersions:supported,capabilities,...privateList});
  if (method === 'ping') return success({});

  const available = write === true ? tools : tools.filter(tool => tool.annotations.readOnlyHint);
  if (method === 'tools/list') {
    if (!only(params,['_meta'])) return invalid();
    return success({tools:available,...(current ? privateList : {})});
  }
  if (method !== 'tools/call') return error(-32601,'Metodă necunoscută.',current ? 404 : 200);
  const {arguments:args={}} = params;
  if (!only(params,['name','arguments','_meta']) || !object(args)) return invalid();
  const tool = available.find(item => item.name === name);
  if (!tool) return error(-32602,'Instrument indisponibil.');
  if (!only(args,Object.keys(tool.inputSchema.properties)))
    return success(toolError('Elimină argumentele suplimentare.'));
  if (name === 'magnum_propose_intro' && (!Number.isSafeInteger(args.version) || args.version < 1))
    return success(toolError('Folosește versiunea curentă din magnum_get_intro.'));
  try {
    const data = execute(name,args,context);
    const result = {content:[{type:'text',text:JSON.stringify(data)}]};
    if (version !== '2025-03-26') result.structuredContent = data;
    return success(result);
  } catch (e) {
    if (e instanceof Problem) return success(toolError(e.message));
    return error(-32603,'Eroare internă.',500);
  }
}
