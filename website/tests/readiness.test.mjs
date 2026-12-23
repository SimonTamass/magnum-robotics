import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {launchReview} from '../scripts/readiness.mjs';
import {loadSite} from '../scripts/check-site.mjs';
import catalog from '../src/data/catalog.json' with {type:'json'};

test('initial review lists missing material together, without accepting demo flags or printing credentials',async()=>{
  const config=await loadSite();
  config.media.hero.concept=true;
  config.content.demo=true;
  config.content.contact.phone='';
  config.content.legal.cookie.approved=false;
  const result=launchReview(config,{...catalog,demo:true},{SITE_URL:'https://user:DO-NOT-PRINT@localhost/'});
  assert.equal(result.readyForInitialContentReview,false);
  for (const id of ['A06','B07','C01','F04','I01']) assert(result.items.some(x=>x.id===id&&!x.ok),id);
  assert(!JSON.stringify(result).includes('DO-NOT-PRINT'));
});
