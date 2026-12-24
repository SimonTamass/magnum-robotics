// Installed by the operator in guard/. Reuse the activation process so a
// disconnect or failed health check cannot leave an unconfirmed release live.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {describe} from './ledger.mjs';

export const releaseHistory = {
  describe,
  async rollback({id,version,actor,currentSha}) {
    const child = spawn(process.execPath,['guard/activate.mjs','--rollback'],{
      stdio:['pipe','pipe','inherit'],timeout:17500,windowsHide:true
    });
    let result = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => { result += chunk; });
    child.stdin.on('error', () => {});
    const closed = once(child,'close');
    child.stdin.end(JSON.stringify({id,version,actorId:actor.id,currentSha}));
    const [exit] = await closed;
    assert(exit === 0 && /^[a-f0-9]{40}\n$/.test(result),'Rollback not confirmed');
    return result.trim();
  }
};

export async function probeRollback(origin,sha,fetcher = fetch) {
  const signal = AbortSignal.timeout(3500);
  const get = async (path,location) => {
    const res = await fetcher(origin+path,{signal,headers:{'cache-control':'no-cache'},
      redirect:location ? 'manual' : 'error'});
    if (location) {
      assert(res.status === 302 && new URL(res.headers.get('location'),origin).href === origin+location);
    } else assert.equal(res.status,200,path);
    return res;
  };
  const health = await (await get('/healthz')).json();
  assert(health.ok === true && health.revision === sha);
  const [page,challenge,admin,state,js,css,icon] = await Promise.all([
    get('/ro/'),get('/api/challenge'),get('/admin/'),get('/admin/api/state'),
    get('/admin/app.js'),get('/admin/style.css'),get('/favicon.svg'),
    get('/login','/admin/#autentificare'),get('/register','/admin/#inregistrare')
  ]);
  assert(/\bnoindex\b/i.test(page.headers.get('x-robots-tag')) && /<html\b[^>]*lang=["']ro["']/i.test(await page.text()));
  assert(/\bno-store\b/i.test(challenge.headers.get('cache-control')) && (await challenge.json()).mode === 'preview');
  assert((await admin.text()).includes('/admin/app.js'));
  const data = await state.json();
  assert(data.environment === 'hosted' && data.setupRequiresToken === true && data.setup === false && !Object.hasOwn(data,'me'));
  for (const [res,type] of [[js,/^(text|application)\/javascript\b/i],[css,/^text\/css\b/i],[icon,/^image\/svg\+xml\b/i]]) {
    assert(type.test(res.headers.get('content-type')) && (await res.arrayBuffer()).byteLength > 0);
  }
}

export async function verifyRollback(origin,sha) {
  // Give the old Unix listener a full poll period to relinquish its socket.
  await delay(1250);
  for (let attempt=0;attempt<3;attempt++) {
    try { return await probeRollback(origin,sha); }
    catch {
      if (attempt === 2) throw Error('Restored release failed verification');
      await delay(350);
    }
  }
}
