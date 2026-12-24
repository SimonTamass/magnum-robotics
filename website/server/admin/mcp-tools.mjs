import {field, Problem} from './accounts.mjs';

const modern = '2026-07-28';
const legacy = ['2025-11-25','2025-06-18','2025-03-26'];
const supported = [modern,...legacy];
const serverInfo = {name:'magnum-admin',version:'1.0.0'};
const capabilities = {tools:{}};
const prefix = 'io.modelcontextprotocol/';
const privateList = {cacheScope:'private',ttlMs:0};
const inputSchema = properties => ({
  type:'object',properties,required:Object.keys(properties),additionalProperties:false
});
const noArgs = {type:'object',properties:{},additionalProperties:false};
const idSchema = {type:'string',minLength:1,maxLength:300};
const versionSchema = {type:'integer',minimum:1,maximum:Number.MAX_SAFE_INTEGER};
const readOnly = {readOnlyHint:true,openWorldHint:false};
const proposal = {readOnlyHint:false,destructiveHint:false,idempotentHint:false,openWorldHint:false};

const baseTools = [
  {
    name:'magnum_whoami',
    description:'Afișează identificatorul și numele contului conectat.',
    inputSchema:noArgs,annotations:readOnly
  },
  {
    name:'magnum_get_intro',
    description:'Citește introducerea publică de pe pagina principală și versiunea actuală a conținutului.',
    inputSchema:noArgs,annotations:readOnly
  }
];
const introTool = {
  name:'magnum_propose_intro',
  description:'Propune o nouă introducere în limba română. Folosește versiunea din magnum_get_intro. Textul rămâne nepublicat până îl aprobi manual în propriul cont de administrator, la adresa reviewUrl.',
  inputSchema:inputSchema({
    intro:{type:'string',minLength:1,maxLength:500,description:'Text simplu, pe un singur rând.'},
    version:versionSchema
  }),
  annotations:proposal
};
const browseTools = [
  {
    name:'magnum_list_pages',
    description:'Listează paginile și numărul de câmpuri editabile. Folosește identificatorul paginii în magnum_get_content.',
    inputSchema:noArgs,annotations:readOnly
  },
  {
    name:'magnum_list_catalog',
    description:'Listează elementele din catalog și numărul de câmpuri editabile. Folosește identificatorul elementului în magnum_get_content.',
    inputSchema:noArgs,annotations:readOnly
  },
  {
    name:'magnum_get_content',
    description:'Citește câmpurile editabile, paginile afectate și versiunea curentă. Folosește id-ul fiecărui câmp în magnum_propose_changes.',
    inputSchema:inputSchema({id:idSchema}),annotations:readOnly
  }
];
const changesTool = {
  name:'magnum_propose_changes',
  description:'Propune texte în limba română pentru cel mult 8 câmpuri distincte. Folosește versiunea și identificatorii câmpurilor din magnum_get_content. Modificările apar pe site doar după ce le aprobi manual în propriul cont din panoul de administrare, la adresa reviewUrl.',
  inputSchema:inputSchema({
    version:versionSchema,
    changes:{type:'array',minItems:1,maxItems:8,items:inputSchema({
      id:{...idSchema,description:'Identificatorul câmpului din fields[].id, primit de la magnum_get_content.'},
      value:{type:'string',minLength:1,maxLength:1500,description:'Text simplu, pe un singur rând.'}
    })}
  }),
  annotations:proposal
};

const object = value => value !== null && typeof value === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(value));
const only = (obj,keys) => Object.keys(obj).every(k => keys.includes(k));
const client = info => object(info) && typeof info.name === 'string' && typeof info.version === 'string';
const toolError = text => ({isError:true,content:[{type:'text',text}]});

const positive = value => Number.isSafeInteger(value) && value > 0;
const singleLine = value => typeof value === 'string' && value.isWellFormed() &&
  !/[\u0000-\u001f\u007f-\u009f\u2028\u2029\p{Bidi_Control}]/u.test(value);

function identifier(value) {
  if (!singleLine(value) || !value.trim() || value !== value.trim() || value.length > idSchema.maxLength)
    throw new Problem(422,'Folosește identificatorul exact al elementului sau al câmpului.');
  return value;
}

function changes(input) {
  if (!Array.isArray(input) || !input.length || input.length > 8)
    throw new Problem(422,'Propune între 1 și 8 modificări.');
  const result = [], seen = new Set();
  for (const change of input) {
    if (!object(change) || !only(change,['id','value']))
      throw new Problem(422,'Fiecare modificare trebuie să conțină doar id și value.');
    const id = identifier(change.id);
    if (seen.has(id)) throw new Problem(422,'Propune o singură modificare pentru fiecare câmp.');
    seen.add(id);
    const value = field(change.value,1500,'Text');
    if (!singleLine(change.value) || /<[/!a-z?][^>]*>/i.test(value))
      throw new Problem(422,'Folosește text simplu pe un singur rând, fără marcaje HTML.');
    result.push({id,value});
  }
  return result;
}

// Never serialize database rows directly. A malformed callback result is an internal error.
function expectOutput(ok) {
  if (!ok) throw new Error('Invalid MCP callback result');
}

function itemSummary({id,group,path,kind}) {
  expectOutput([id,group,path,kind].every(singleLine) && id.length > 0 && id.length <= idSchema.maxLength);
  return {id,group,path,kind};
}

function publicField({id,label,value,paths}) {
  expectOutput(singleLine(id) && id.length > 0 && id.length <= idSchema.maxLength &&
    typeof label === 'string' && typeof value === 'string' && Array.isArray(paths) && paths.every(singleLine));
  return {id,label,value,paths:[...paths]};
}

function receipt({id,reviewUrl,expires}) {
  expectOutput(positive(id) && singleLine(reviewUrl) && reviewUrl.length > 0 && positive(expires));
  return {id,reviewUrl,expires};
}

// Client metadata never supplies an account, permission, review URL or proposal ID.
function execute(name,args,{me,read,propose,list,getItem,proposeContent}) {
  if (name === 'magnum_whoami') return {id:me.id,name:me.name};
  if (name === 'magnum_get_intro') {
    const {intro,version} = read();
    return {intro,version};
  }
  if (name === 'magnum_list_pages' || name === 'magnum_list_catalog') {
    const {version,items} = list({kind:name === 'magnum_list_pages' ? 'pages' : 'catalog'});
    expectOutput(positive(version) && Array.isArray(items));
    return {version,items:items.map(item => {
      expectOutput(Number.isSafeInteger(item.fields) && item.fields >= 0);
      return {...itemSummary(item),fields:item.fields};
    })};
  }
  if (name === 'magnum_get_content') {
    const id = identifier(args.id);
    const item = getItem({id});
    expectOutput(item.id === id && positive(item.version) && Array.isArray(item.fields));
    return {version:item.version,...itemSummary(item),fields:item.fields.map(publicField)};
  }
  if (name === 'magnum_propose_intro') {
    const intro = field(args.intro,500,'Introducere');
    if (!singleLine(args.intro)) throw new Problem(422,'Introdu un text valid pe un singur rând.');
    return receipt(propose({intro,version:args.version}));
  }
  if (name === 'magnum_propose_changes') {
    if (!positive(args.version)) throw new Problem(422,'Folosește versiunea curentă din magnum_get_content.');
    return receipt(proposeContent({version:args.version,changes:changes(args.changes)}));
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
  const {headers={},write,browse,content} = context;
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

  const available = [...baseTools];
  if (write === true) available.push(introTool);
  if (browse === true) available.push(...browseTools);
  if (content === true) available.push(changesTool);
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
  if (name === 'magnum_propose_intro' && !positive(args.version))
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
