import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { makeServer } from '../server/site.mjs';
import { createInquiries } from '../server/inquiries/index.mjs';
import { chromium, firefox, webkit } from 'playwright';
import { existsSync } from 'node:fs';

export const root = fileURLToPath(new URL('../',import.meta.url));
const port = Number(process.env.BROWSER_TEST_PORT || 4588);
if(!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid BROWSER_TEST_PORT');
export const origin = 'http://127.0.0.1:'+port;
export const chrome = process.env.CHROME_PATH || [chromium.executablePath(),
  'C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>existsSync(p));
export const engine=process.env.PLAYWRIGHT_ENGINE || 'chromium';
const engines={chromium,firefox,webkit};
if (!Object.hasOwn(engines,engine)) throw Error('Unsupported PLAYWRIGHT_ENGINE');
export async function testApp(run) {
  const temp=await mkdtemp(join(tmpdir(),'magnum-webtest-'));
  let server, api, browser;
  try {
    const release = JSON.parse(await readFile(join(root,'dist/.release.json'),'utf8'));
    if(!['local','preview'].includes(release.mode)) throw Error('Run tests against local or preview builds only');
    const env={SITE_MODE:release.mode, SITE_URL:origin, INQUIRY_DATA_DIR:temp, RELEASE_SHA:'test'};
    api = await createInquiries({root,env});
    server = await makeServer({root,env,inquiries:api});
    server.listen(port,'127.0.0.1');
    await once(server,'listening');
    const launch=async()=>browser ||= await engines[engine].launch({executablePath:engine==='chromium'?chrome:process.env.TEST_ENGINE_PATH,headless:true});
    await run({launch,release});
  } finally {
    await browser?.close();
    if(server?.listening) await new Promise(resolve=>server.close(resolve));
    await api?.close();
    await rm(temp,{recursive:true,force:true});
  }
}
