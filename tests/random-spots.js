// Shared by the random-*.test.js files, which run side by side.
import assert from 'node:assert/strict';
import { makeRng } from '../public/js/cards.js';
import { analyze } from '../public/js/analyze.js';
import { dealSpot } from '../public/js/spots.js';
import { explain, story, stacks, optionLabel } from '../public/js/explain.js';

export const checkRandomSpots = (seed, count) => test(`${count} random spots (seed ${seed}): chips add up, numbers are sane, words are complete`, () => {
  const rng = makeRng(seed);
  const seen = new Set();
  for (let i = 0; i < count; i++) {
    const spot = dealSpot(rng, i % 2 ? 'preflop' : 'flop');
    seen.add(spot.type);
    const cards = [...spot.hole, ...spot.board];
    assert.equal(new Set(cards).size, spot.street === 'flop' ? 5 : 2, 'no duplicate cards');
    if (spot.type !== 'betOrCheck' && spot.type !== 'open') {
      assert.ok(Math.abs(spot.toCall - (spot.villainIn - spot.heroIn)) < 1e-9, `call amount: ${JSON.stringify(spot)}`);
    }
    if (spot.street === 'preflop' && spot.villain) {
      const blinds = (spot.hero === 'SB' || spot.villain === 'SB' ? 0 : 0.5) + (spot.hero === 'BB' || spot.villain === 'BB' ? 0 : 1);
      assert.ok(Math.abs(spot.pot - (spot.heroIn + spot.villainIn + blinds)) < 1e-9, `pot: ${JSON.stringify(spot)}`);
    }
    const a = analyze(spot);
    const where = `${spot.type} ${spot.hero} ${spot.hole} / ${spot.board}`;
    assert.ok(a.equity > 0 && a.equity < 1.0001, where);
    assert.equal(a.options.filter((o) => o.loss === 0).length >= 1, true);
    for (const o of a.options) {
      assert.ok(Number.isFinite(o.value) && Math.abs(o.value) < 101, `${where} ${o.id} ${o.value}`);
      if (o.foldChance != null) assert.ok(o.foldChance >= 0 && o.foldChance <= 1);
      const e = explain(spot, a, o.id);
      const words = [e.headline, e.why, e.cost, e.handNow, e.assumption, ...e.notes, ...story(spot), stacks(spot), optionLabel(o), ...e.facts.flat(), e.bar ? e.bar.text : ''].join(' ');
      assert.ok(!/undefined|NaN|null|\[object/.test(words), `${where}: ${words}`);
      assert.ok(e.bar || e.facts.length, 'always shows some probabilities');
      assert.equal(e.why.match(/[.!?](\s|$)/g).length, 1, `why is one sentence: ${e.why}`);
      if (o.grade === 'mistake' || o.grade === 'blunder') assert.ok(e.headline.includes(optionLabel(a.best)), 'names the best play');
      // The picture must agree with the verdict: never "enough to call" next to "fold".
      if (e.bar && a.best.kind === 'fold') assert.ok((e.bar.real ?? e.bar.win) <= e.bar.need + 0.001, `${where}: bar contradicts fold`);
      if (/usually ahead/.test(e.why)) assert.ok(['monster', 'strong', 'medium'].includes(a.mine.bucket), where);
    }
  }
  assert.equal(seen.size, 5, [...seen].join());
});
