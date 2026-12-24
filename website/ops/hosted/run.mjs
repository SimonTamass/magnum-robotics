// Single-tenant preview on a shared Apache host. No public TCP listener.
import {existsSync, readFileSync, realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createInquiries} from '../../server/inquiries/index.mjs';
import {makeServer} from '../../server/site.mjs';

process.umask(0o077);
const root = fileURLToPath(new URL('../../', import.meta.url));
const release = JSON.parse(readFileSync(resolve(root,'dist/.release.json'),'utf8'));
if (release.mode !== 'preview' || !release.local || !release.origin.startsWith('https://')) {
  throw Error('A hosted preview build is required');
}
const {releaseHistory} = await import(pathToFileURL(resolve('guard/rollback.mjs')));
const env = {
  MCP_REDIRECT_URIS:existsSync('guard/mcp-redirects.json') ?
    JSON.parse(readFileSync('guard/mcp-redirects.json','utf8')) : [],
  RELEASE_HISTORY:releaseHistory,
  SITE_MODE:'preview', SITE_URL:release.origin, ADMIN_HOSTED:'1',
  INQUIRY_RELAY:'loopback', MAIL_FROM:process.env.MAIL_FROM,
  RELEASE_SHA:readFileSync(resolve(root,'REVISION'),'utf8').trim(),
  ADMIN_DATA_DIR:resolve('state'), ADMIN_SETUP_SHA256:readFileSync('state/setup.sha256','utf8').trim()
};
const inquiries = await createInquiries({root,env});
const server = await makeServer({root,env,inquiries});
server.listen('app.sock');
let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  const timer = setTimeout(()=>process.exit(1),20000).unref();
  await new Promise(done=>server.close(done));
  await inquiries.close();
  clearTimeout(timer);
}
process.on('SIGINT',close);
process.on('SIGTERM',close);
// The deployment symlink is swapped atomically. The next request wakes
// the new release once the old listener has released the private socket.
const current = realpathSync(root);
const monitor = setInterval(()=>{
  if (realpathSync('current') !== current) {
    clearInterval(monitor);
    void close();
  }
},1000);
monitor.unref();
