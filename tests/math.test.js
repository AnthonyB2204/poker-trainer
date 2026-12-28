import assert from 'node:assert/strict';
import { parseCards, makeRng, drawCards } from '../public/js/cards.js';
import { evaluate, categoryOf } from '../public/js/evaluator.js';
import { parseRange, ANY_TWO, handName, tighten, subtract, intersect } from '../public/js/ranges.js';
import { equityVsRange, flopEquityByCombo } from '../public/js/equity.js';
import { describeFlop } from '../public/js/flop.js';

const score = (t) => evaluate(parseCards(t));
const near = (got, want, tol, what = '') => assert.ok(Math.abs(got - want) <= tol, `${what} got ${got}, want ${want} ±${tol}`);

await test('counts every 5-card hand category exactly', () => {
  const n = new Array(9).fill(0);
  const h = new Uint8Array(5);
  for (let a = 0; a < 48; a++) for (let b = a + 1; b < 49; b++) for (let c = b + 1; c < 50; c++)
    for (let d = c + 1; d < 51; d++) for (let e = d + 1; e < 52; e++) {
      h[0] = a; h[1] = b; h[2] = c; h[3] = d; h[4] = e;
      n[categoryOf(evaluate(h))]++;
    }
  assert.deepEqual(n, [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]);
});

await test('7-card score equals the best of its 21 five-card hands', () => {
  const rng = makeRng(1);
  for (let i = 0; i < 20000; i++) {
    const cards = drawCards(7, [], rng);
    let best = 0;
    for (let x = 0; x < 7; x++) for (let y = x + 1; y < 7; y++) {
      best = Math.max(best, evaluate(cards.filter((_, k) => k !== x && k !== y)));
    }
    assert.equal(evaluate(cards), best, cards.join());
  }
});

await test('kickers and ties', () => {
  assert.ok(score('As Ah Kd 7c 2s') > score('Ad Ac Qd Jc Ts'));
  assert.ok(score('6s 5h 4d 3c 2s') > score('5s 4h 3d 2c As'));
  assert.ok(score('Ks Kh 2d 2c As') > score('Kd Kc 2s 2h Qs'));
  assert.equal(score('As Kh Qd Jc 9s'), score('Ad Kc Qh Js 9d'));
});

await test('range notation', () => {
  const size = (t) => parseRange(t).length;
  assert.equal(size('AA'), 6);
  assert.equal(size('AKs'), 4);
  assert.equal(size('AKo'), 12);
  assert.equal(size('77+'), 48);
  assert.equal(size('A2s+'), 48);
  assert.equal(size('99-66'), 24);
  assert.equal(size('A5s-A2s'), 16);
  assert.equal(size('AA, AA, QQ+'), 18);
  assert.equal(ANY_TWO.length, 1326);
  assert.throws(() => parseRange('AK'));
  assert.throws(() => parseRange('AXs'));
  assert.equal(handName(...parseCards('9s Ts')), 'T9s');
  const r = parseRange('22+');
  assert.equal(subtract(r, parseRange('AA')).length + intersect(r, parseRange('AA')).length, r.length);
  assert.deepEqual([...new Set(tighten(r, 1 / 13).map((c) => handName(...c)))], ['AA']);
});

await test('known preflop equities', () => {
  const eq = (h, r) => equityVsRange(parseCards(h), [], r, makeRng(7), 60000);
  near(eq('As Ah', ANY_TWO), 0.852, 0.008, 'AA v any');
  near(eq('7s 2h', ANY_TWO), 0.346, 0.008, '72o v any');
  near(eq('As Ah', parseRange('KK')), 0.82, 0.008, 'AA v KK');
  near(eq('As Kh', parseRange('QQ')), 0.432, 0.01, 'AKo v QQ');
  near(eq('2s 2h', parseRange('AKs')), 0.50, 0.012, '22 v AKs');
});

await test('flop equity by combo matches known odds and Monte Carlo', () => {
  const hole = parseCards('As 5s');
  const board = parseCards('Ks 8s 2d');
  const one = flopEquityByCombo(hole, board, [[...parseCards('Kh Qc'), 1]]);
  near(one[0].equity, 0.46, 0.02, 'nut flush draw + ace v top pair');
  const range = parseRange('77+, ATs+, KTs+, KQo');
  const each = flopEquityByCombo(hole, board, range);
  const exact = each.reduce((s, x) => s + x.equity, 0) / each.length;
  near(equityVsRange(hole, board, range, makeRng(3), 60000), exact, 0.008);
});

await test('flop hand descriptions', () => {
  const b = (h, f) => describeFlop(parseCards(h), parseCards(f)).bucket;
  assert.equal(b('As Ah', 'Kd 7c 2s'), 'strong');
  assert.equal(b('As Ks', 'Kd 7c 2s'), 'strong');
  assert.equal(b('7s 6s', 'Kd 7c 2h'), 'medium');
  assert.equal(b('7s 7h', 'Kd 7c 2h'), 'monster');
  assert.equal(b('Ks 7h', 'Kd 7c 2h'), 'monster');
  assert.equal(b('As 5s', 'Ks 8s 2d'), 'draw');
  assert.equal(b('9s 8h', '7d 6c 2h'), 'draw');
  assert.equal(b('9s 8h', '7d 5c 2h'), 'weak');
  assert.equal(b('As Kh', '7d 5c 2h'), 'weak');
  assert.equal(b('Qs 3h', 'Kd 8c 7h'), 'air');
  assert.equal(b('As 4h', 'Kd Kc 7h'), 'air', 'a pair on the board is not our pair');
  assert.equal(b('As 7d', 'Kd Kc 7h'), 'medium');
  assert.equal(b('As Kh', '7d 7c 7h'), 'weak');
  assert.equal(b('As Ah', '7d 7c 7h'), 'monster');
  assert.equal(b('As 2h', '9d 8d 7d'), 'air');
  assert.equal(b('Ah 2h', '9d Td Jd'), 'air');
});
