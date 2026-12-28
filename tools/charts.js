// Prints what the model recommends for all 169 starting hands, to sanity-check the assumptions.
//   npm run charts               full charts        . fold   C call   R raise
//   npm run charts -- --short    totals only        , c r = same, but it is close
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { RANKS, makeCard } from '../public/js/cards.js';
import { openSpot, vsOpenSpot, vsReraiseSpot } from '../public/js/spots.js';
import { analyze } from '../public/js/analyze.js';
import { openRange } from '../public/js/assumptions.js';
import { handName } from '../public/js/ranges.js';

// [title, build spot, range the player holds (default: any hand), range to compare raises with]
const CHARTS = [
  ...['UTG', 'HJ', 'CO', 'BTN', 'SB'].map((p) => [`${p} open`, (h) => openSpot(p, h), null, p]),
  ...['UTG', 'CO', 'BTN', 'SB'].map((v) => [`BB vs ${v} open`, (h) => vsOpenSpot('BB', v, h)]),
  ['BTN vs UTG open', (h) => vsOpenSpot('BTN', 'UTG', h)],
  ['BTN vs CO open', (h) => vsOpenSpot('BTN', 'CO', h)],
  ['SB vs BTN open', (h) => vsOpenSpot('SB', 'BTN', h)],
  ['UTG open, BTN re-raises', (h) => vsReraiseSpot('UTG', 'BTN', h), 'UTG'],
  ['CO open, BTN re-raises', (h) => vsReraiseSpot('CO', 'BTN', h), 'CO'],
  ['BTN open, BB re-raises', (h) => vsReraiseSpot('BTN', 'BB', h), 'BTN'],
];

function chart([title, build, holds, compare], short) {
  const names = (pos) => new Set(openRange(pos).map((c) => handName(c[0], c[1])));
  const held = holds && names(holds);
  const expected = compare && names(compare);
  const total = { fold: 0, call: 0, raise: 0 };
  let big = 0;
  let grid = '';
  let all = 0;
  let extra = 0;
  let missing = 0;
  for (let i = 12; i >= 0; i--) {
    for (let j = 12; j >= 0; j--) {
      const suited = i > j;
      const hole = [makeCard(Math.max(i, j), 0), makeCard(Math.min(i, j), suited ? 0 : 1)];
      const name = handName(...hole);
      if (held && !held.has(name)) { grid += '  '; continue; }
      const combos = i === j ? 6 : suited ? 4 : 12;
      const a = analyze(build(hole), 4000);
      total[a.best.kind] += combos;
      all += combos;
      if (a.best.id === 'raiseBig') big += combos;
      if (expected && a.best.kind === 'raise' && !expected.has(name)) extra += combos;
      if (expected && a.best.kind !== 'raise' && expected.has(name)) missing += combos;
      const close = a.options.some((o) => o.kind !== a.best.kind && o.grade === 'optimal');
      grid += { fold: close ? ',' : '.', call: close ? 'c' : 'C', raise: close ? 'r' : 'R' }[a.best.kind] + ' ';
    }
    grid += ` ${RANKS[i]}\n`;
  }
  const pct = (n) => `${((n / all) * 100).toFixed(0)}%`;
  let out = `${title}: raise ${pct(total.raise)} (${pct(big)} bigger size), call ${pct(total.call)}, fold ${pct(total.fold)}`;
  if (compare) out += `   (standard range: +${pct(extra)} extra, -${pct(missing)} missing)`;
  return short ? out : `\n${out}\n${[...RANKS].reverse().join(' ')}\n${grid}`;
}

if (isMainThread) {
  const short = process.argv.includes('--short');
  const results = new Array(CHARTS.length);
  let next = 0;
  const runOne = () => new Promise((resolve, reject) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { short } });
    const feed = () => (next < CHARTS.length ? worker.postMessage(next++) : worker.terminate().then(resolve));
    worker.on('message', ({ index, text }) => { results[index] = text; feed(); });
    worker.on('error', reject);
    feed();
  });
  await Promise.all(Array.from({ length: Math.max(1, Math.min(6, cpus().length - 2)) }, runOne));
  console.log(results.join('\n'));
} else {
  parentPort.on('message', (index) => parentPort.postMessage({ index, text: chart(CHARTS[index], workerData.short) }));
}
