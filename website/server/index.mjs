import { fileURLToPath } from 'node:url';
import { makeServer } from './site.mjs';
import { createInquiries } from './inquiries/index.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const port=Number(process.env.PORT || 4321);
const mode=process.env.SITE_MODE || 'local';
const host=process.env.HOST || '127.0.0.1';
if(!Number.isInteger(port) || port<1 || port>65535) throw new Error('Invalid PORT');
if(mode==='local' && !['127.0.0.1','::1','localhost'].includes(host)) throw new Error('Local mode binds to loopback only');
const env={...process.env,SITE_MODE:mode,SITE_URL:process.env.SITE_URL || 'http://127.0.0.1:'+port};
const inquiries=await createInquiries({root,env});
const server=await makeServer({root,env,inquiries});
server.listen(port,host,()=>console.log(JSON.stringify({event:'listening',mode,host,port})));
let closing=false;
async function shutdown(){
  if(closing) return;
  closing=true;
  const deadline=setTimeout(()=>process.exit(1),20000).unref();
  await new Promise(resolve=>server.close(resolve));
  await inquiries.close();
  clearTimeout(deadline);
}
process.on('SIGINT',shutdown);
process.on('SIGTERM',shutdown);
