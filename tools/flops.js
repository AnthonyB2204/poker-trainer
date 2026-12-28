// Sanity-checks flop advice over many random spots.
//   node tools/flops.js              summary: best play by hand strength and bet size
//   node tools/flops.js list [n]     n individual spots with all the numbers
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { makeRng, cardText } from '../public/js/cards.js';
import { dealSpot } from '../public/js/spots.js';
import { analyze } from '../public/js/analyze.js';

function line(s, a) {
  const cards = (list) => list.map(cardText).join(' ');
  const pct = (x) => `${Math.round(x * 100)}%`;
  const facing = s.type === 'facingBet' ? `bet ${s.toCall} into ${s.potBefore}` : `pot ${s.pot}`;
  const opts = a.options.map((o) => `${o === a.best ? '>>' : ''}${o.kind}${o.to ? ` ${o.to}` : ''} ${o.value.toFixed(2)}${o.foldChance != null ? ` (folds ${pct(o.foldChance)}, ${pct(o.equityWhenCalled)} if called)` : ''} ${o.grade}`);
  return `${s.hero}${s.heroLast ? '*' : ''} v ${s.villain} ${facing} | ${cards(s.hole)} | ${cards(s.board)} | ${a.mine.bucket}: ${a.mine.text}\n    win ${pct(a.equity)}${a.needed ? ` need ${pct(a.needed)}` : ''}  ${opts.join(' | ')}`;
}

if (isMainThread) {
  const list = process.argv[2] === 'list';
  const count = list ? Number(process.argv[3] || 30) : 900;
  const n = Math.max(1, Math.min(6, cpus().length - 2));
  const parts = await Promise.all(Array.from({ length: n }, (_, i) => new Promise((resolve, reject) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { seed: 100 + i, count: Math.ceil(count / n) } });
    w.on('message', resolve);
    w.on('error', reject);
  })));
  const rows = parts.flat();
  if (list) console.log(rows.map((r) => r.text).join('\n'));
  else {
    const groups = {};
    for (const r of rows) (groups[r.key] ??= []).push(r);
    console.log('situation / hand            n   fold/check  call  raise/bet   avg value: passive  call  small  big');
    const order = ['monster', 'strong', 'medium', 'draw', 'weak', 'air'];
    for (const key of Object.keys(groups).sort((x, y) => x.split(' ')[0].localeCompare(y.split(' ')[0]) || order.indexOf(x.split(' ')[1]) - order.indexOf(y.split(' ')[1]))) {
      const g = groups[key];
      const share = (...ids) => `${Math.round((100 * g.filter((r) => ids.includes(r.best)).length) / g.length)}%`.padStart(6);
      const avg = (id) => (id in g[0].values ? (g.reduce((s, r) => s + r.values[id], 0) / g.length).toFixed(1) : '-').padStart(6);
      console.log(`${key.padEnd(24)}${String(g.length).padStart(5)}  ${share('fold', 'check')}  ${share('call')}  ${share('raise', 'raiseBig')}      ${avg('fold' in g[0].values ? 'fold' : 'check')}${avg('call')}${avg('raise')}${avg('raiseBig')}`);
    }
  }
} else {
  const rng = makeRng(workerData.seed);
  parentPort.postMessage(Array.from({ length: workerData.count }, () => {
    const s = dealSpot(rng, 'flop');
    const a = analyze(s);
    return {
      key: `${s.betSize ? `facing-${s.betSize}` : 'bet-or-check'} ${a.mine.bucket}`,
      best: a.best.id, values: Object.fromEntries(a.options.map((o) => [o.id, o.value])), text: line(s, a),
    };
  }));
}
