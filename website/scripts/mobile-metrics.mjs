// Distinguish Lighthouse's simulated costs from the actual renderer thread time.
// Trace fields are optional across browser versions. Do not assign unattributed
// work to site JavaScript or assume that wall time equals CPU time.
export function traceSummary(events, start) {
  if (!Array.isArray(events) || !Number.isFinite(start)) return null;
  const navigation = events.find(e => e.name === 'navigationStart' && e.ts === start &&
    e.args?.data?.isOutermostMainFrame !== false);
  if (!navigation) return null;
  const ms = n => Number.isFinite(n) ? Math.round(n / 100) / 10 : null;
  let longest = null;
  let layout = 0, forced = 0;
  for (const e of events) {
    if (e.ts < start || !(e.dur > 0) || e.pid !== navigation.pid || e.tid !== navigation.tid) continue;
    if (e.name === 'RunTask' && e.dur > (longest?.dur ?? 0)) longest = e;
    if (e.name === 'Layout') {
      layout += e.dur;
      if (e.args?.beginData?.stackTrace?.length) forced += e.dur;
    }
  }
  return {
    layoutMs: ms(layout), layoutWithScriptStackMs: ms(forced),
    longestTask: longest && {startMs: ms(longest.ts - start), wallMs: ms(longest.dur), threadCpuMs: ms(longest.tdur)}
  };
}

export function pairedMedians(pages) {
  const keys = ['score','fcpMs','lcpMs','cls','tbtMs','transferBytes','requests','cssRequests'];
  const result = {};
  for (const phase of ['first', 'repeat']) {
    const samples = pages.filter(p => p.phase === phase);
    if (!samples.length || samples.length % 2 !== 1 || samples.length * 2 !== pages.length) {
      throw Error('Expected an odd number of paired mobile measurements');
    }
    const ids = new Set(samples.map(p => p.round));
    if (ids.size !== samples.length || pages.some(p => !ids.has(p.round))) throw Error('Unpaired mobile run');
    const entry = {};
    for (const key of keys) {
      const values = samples.map(p=>p[key]).sort((a,b)=>a-b);
      if (!values.every(Number.isFinite)) throw Error('Missing mobile metric ' + key);
      entry[key] = values[Math.floor(values.length / 2)];
    }
    result[phase] = entry;
  }
  return result;
}
