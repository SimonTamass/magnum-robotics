import {test} from 'node:test';
import assert from 'node:assert/strict';
import {traceSummary,pairedMedians} from '../scripts/mobile-metrics.mjs';

test('mobile analysis separates renderer CPU and elapsed time and ignores work before navigation',()=>{
  const events=[
    {name:'thread_name',pid:7,tid:2,args:{name:'CrRendererMain'}},
    {name:'thread_name',pid:8,tid:2,args:{name:'CrRendererMain'}},
    {name:'navigationStart',ts:100,pid:7,tid:2,args:{data:{isOutermostMainFrame:true}}},
    {name:'RunTask',ts:20,pid:7,tid:2,dur:500000},
    {name:'RunTask',ts:5100,pid:8,tid:2,dur:800000},
    {name:'RunTask',ts:5100,pid:7,tid:2,dur:105000,tdur:150},
    {name:'Layout',ts:5101,pid:7,tid:2,dur:3000,args:{beginData:{stackTrace:[{}]}}},
    {name:'Layout',ts:8101,pid:7,tid:2,dur:1000}
  ];
  assert.deepEqual(traceSummary(events,100),{layoutMs:4,layoutWithScriptStackMs:3,
    longestTask:{startMs:5,wallMs:105,threadCpuMs:0.2}});
  assert.equal(traceSummary([],100),null);
  assert.equal(traceSummary(events,undefined),null);
  assert.equal(traceSummary(events,99),null);
});

test('mobile medians retain distinct first and repeat measurements and reject incomplete pairs',()=>{
  const row=(phase,round,score)=>({phase,round,score,fcpMs:100,lcpMs:250,cls:0,tbtMs:10,
    transferBytes:10000,requests:12,cssRequests:2});
  const pages=[1,2,3].flatMap(n=>[row('first',n,80+n),row('repeat',n,90+n)]);
  assert.equal(pairedMedians(pages).first.score,82);
  assert.equal(pairedMedians(pages).repeat.score,92);
  assert.throws(()=>pairedMedians(pages.slice(1)));
  assert.throws(()=>pairedMedians([...pages.slice(0,5),pages[1]]));
  assert.throws(()=>pairedMedians([{...pages[0],tbtMs:NaN},pages[1]]));
});
