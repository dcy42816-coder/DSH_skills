// Logic check for the peak-meter calendar math. It slices the shipped
// client.js (no copies of the constants) and exercises the pure functions.
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
const start = src.indexOf('    const HOUR = 3600000;');
const artworkMarker = src.indexOf('2. Artwork');
const end = artworkMarker < 0 ? -1 : src.lastIndexOf('    /*', artworkMarker);
if (start < 0 || end < 0) throw new Error('slice markers not found');
const code = src.slice(start, end);

const body = code + `
  const tt = (key, params) => {
    if (key === 'time.tomorrow') return '明天';
    if (key.startsWith('weekday.')) return ['周日','周一','周二','周三','周四','周五','周六'][Number(key.slice(8))];
    if (!params) return key;
    if (key === 'time.day') return params.n + '天';
    if (key === 'time.hour') return params.n + '小时';
    if (key === 'time.minute') return params.n + '分';
    if (key === 'time.second') return params.n + '秒';
    return key;
  };
  return { computePeriod, span, momentLabel, tt };
`;

const api = new Function(body)();
const { computePeriod, span, momentLabel, tt } = api;

/** Parse a Beijing wall-clock string ("2026-11-21T21:30") into an instant. */
const bj = (s) => Date.parse(s + '+08:00');

/** Render an instant as Beijing wall-clock ("2026-11-23 09:00"). */
const fmt = (ms) => new Date(ms + 8 * 3600000).toISOString().replace('T', ' ').slice(0, 16);

const cases = [
  ['2026-11-21T21:30', 'off', '2026-11-23 09:00'], // Saturday night -> Monday 09:00
  ['2026-11-23T10:00', 'peak', '2026-11-23 12:00'], // Monday morning peak
  ['2026-11-23T12:30', 'off', '2026-11-23 14:00'], // lunch gap
  ['2026-11-23T17:59', 'peak', '2026-11-23 18:00'], // Monday afternoon peak
  ['2026-11-23T18:00', 'off', '2026-11-24 09:00'], // Monday evening
  ['2026-11-22T10:00', 'off', '2026-11-23 09:00'], // Sunday: weekend off-peak
  ['2026-10-01T10:00', 'off', '2026-10-08 09:00'], // National Day holiday (Thu) -> 8th 09:00
  ['2026-02-23T10:00', 'off', '2026-02-24 09:00'], // last Spring Festival holiday day
  ['2026-02-24T10:00', 'peak', '2026-02-24 12:00'], // back to work
  ['2026-11-25T19:00', 'off', '2026-11-26 09:00'], // Wednesday evening
  ['2026-11-26T01:00', 'off', '2026-11-26 09:00'], // late night
];

let failed = 0;
for (const [at, phase, until] of cases) {
  const st = computePeriod(bj(at));
  const gotPhase = st.phase === 'peak' ? 'peak' : 'off';
  const gotUntil = fmt(st.until);
  const ok = gotPhase === phase && gotUntil === until;
  if (!ok) failed++;
  console.log((ok ? 'ok   ' : 'FAIL ') + at + '  phase=' + gotPhase + ' until=' + gotUntil +
    (ok ? '' : '  (expected ' + phase + ' until ' + until + ')') +
    '  working=' + st.working + ' dow=' + st.bjDow + ' holiday=' + st.holiday);
}

const checks = [
  [span(bj('2026-11-23T09:00') - bj('2026-11-21T21:30'), tt, false), '1天 11小时 30分'],
  [span(3 * 3600000 + 22 * 60000, tt, true), '3小时 22分'],
  [span(45 * 1000, tt, false), '45秒'],
  [momentLabel(bj('2026-11-23T09:00'), bj('2026-11-21T21:30'), tt), '周一 09:00'],
  [momentLabel(bj('2026-11-22T09:00'), bj('2026-11-21T21:30'), tt), '明天 09:00'],
];
for (const [got, want] of checks) {
  const ok = got === want;
  if (!ok) failed++;
  console.log((ok ? 'ok   ' : 'FAIL ') + JSON.stringify(got) + ' (want ' + JSON.stringify(want) + ')');
}

console.log(failed === 0 ? 'ALL PASS' : failed + ' FAILURES');
process.exit(failed === 0 ? 0 : 1);
