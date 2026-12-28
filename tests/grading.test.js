import assert from 'node:assert/strict';
import { parseCards } from '../public/js/cards.js';
import { analyze, gradeFor, GRADES } from '../public/js/analyze.js';
import { openSpot, vsOpenSpot, vsReraiseSpot, facingBetSpot, betOrCheckSpot } from '../public/js/spots.js';

const c = parseCards;
const best = (spot) => analyze(spot).best.kind;
const grade = (spot, id) => analyze(spot).options.find((o) => o.id === id).grade;

await test('clear preflop decisions', () => {
  for (const pos of ['UTG', 'HJ', 'CO', 'BTN', 'SB']) {
    assert.equal(best(openSpot(pos, c('As Ah'))), 'raise', `AA ${pos}`);
    if (pos !== 'SB') assert.equal(best(openSpot(pos, c('7s 2h'))), 'fold', `72o ${pos}`);
  }
  assert.equal(best(openSpot('UTG', c('Ks 8h'))), 'fold', 'too weak early');
  assert.equal(best(openSpot('BTN', c('Ks 9h'))), 'raise', 'fine on the Button');
  assert.equal(best(vsOpenSpot('BB', 'BTN', c('8s 7s'))), 'call');
  assert.equal(best(vsOpenSpot('BB', 'UTG', c('Ks Kh'))), 'raise');
  assert.equal(best(vsOpenSpot('BB', 'UTG', c('9s 4h'))), 'fold');
  assert.equal(best(vsReraiseSpot('UTG', 'BTN', c('Ks Th'))), 'fold');
  assert.equal(grade(vsReraiseSpot('UTG', 'BTN', c('As Ah')), 'fold'), 'blunder');
  assert.equal(grade(vsReraiseSpot('UTG', 'BTN', c('Ts 9s')), 'raiseBig'), 'blunder', 'shoving a weak hand');
});

await test('clear flop decisions', () => {
  const face = (h, b, size) => facingBetSpot('BB', 'BTN', c(h), c(b), size);
  assert.equal(best(face('7s 7h', 'Kd 7c 2s', 'medium')), 'raise', 'flopped a set');
  assert.equal(best(face('9s 8s', 'Kd Qd 4c', 'large')), 'fold', 'nothing against a big bet');
  assert.equal(best(face('Ks Th', 'Kd 7c 2s', 'large')), 'call', 'top pair against a big bet');
  assert.equal(grade(face('9s 8s', 'Kd Qd 4c', 'large'), 'raiseBig'), 'blunder');
  assert.equal(grade(face('Ks Th', 'Kd 7c 2s', 'medium'), 'fold'), 'blunder');
  assert.equal(best(betOrCheckSpot('BTN', c('As Ks'), c('Ad 7c 2s'))), 'bet');
});

await test('grades worsen as the loss grows', () => {
  let last = 0;
  for (let loss = 0; loss < 5; loss += 0.05) {
    const g = GRADES.indexOf(gradeFor(loss, 6));
    assert.ok(g >= last);
    last = g;
  }
  assert.equal(last, 3);
});

await test('the same spot always gets the same grade', () => {
  const spot = vsOpenSpot('BB', 'CO', c('Qs 8s'));
  assert.deepEqual(analyze(spot), analyze(spot));
});

await test('position is mentioned only when it changes the answer', () => {
  const change = (spot) => analyze(spot).positionChange;
  assert.deepEqual(change(openSpot('UTG', c('Ks 8h'))), { kind: 'raise', seat: 'BTN' });
  assert.equal(change(openSpot('UTG', c('As Ah'))), null);
  assert.equal(change(openSpot('UTG', c('7s 2h'))), null);
  assert.equal(change(facingBetSpot('BB', 'BTN', c('9s 8s'), c('Kd Qd 4c'), 'large')), null);
});
