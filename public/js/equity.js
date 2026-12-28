// How often does this hand win? (A split pot counts as half a win.)
import { evaluate } from './evaluator.js';
import { withoutCards } from './ranges.js';

/** Monte Carlo equity against a weighted range. Works from any street. */
export function equityVsRange(hole, board, range, rng, trials = 4000) {
  const live = withoutCards(range, [...hole, ...board]);
  if (!live.length) return 0.5;
  const cumulative = new Float64Array(live.length);
  let sum = 0;
  live.forEach((combo, i) => { cumulative[i] = sum += combo[2]; });

  const hero = new Uint8Array(7);
  const villain = new Uint8Array(7);
  hero[0] = hole[0];
  hero[1] = hole[1];
  board.forEach((card, i) => { hero[2 + i] = villain[2 + i] = card; });
  const used = new Uint8Array(52);
  for (const card of [...hole, ...board]) used[card] = 1;

  let won = 0;
  for (let t = 0; t < trials; t++) {
    const target = rng() * sum;
    let lo = 0;
    let hi = live.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid] > target) hi = mid;
      else lo = mid + 1;
    }
    const combo = live[lo];
    villain[0] = combo[0];
    villain[1] = combo[1];
    used[combo[0]] = used[combo[1]] = 1;
    for (let i = 2 + board.length; i < 7; i++) {
      let card;
      do card = (rng() * 52) | 0; while (used[card]);
      used[card] = 1;
      hero[i] = villain[i] = card;
    }
    const h = evaluate(hero);
    const v = evaluate(villain);
    if (h > v) won += 1;
    else if (h === v) won += 0.5;
    for (let i = 2 + board.length; i < 7; i++) used[hero[i]] = 0;
    used[combo[0]] = used[combo[1]] = 0;
  }
  return won / trials;
}

/**
 * Exact flop equity against each opponent combo separately, over every turn and river.
 * One pass then answers "how do I do against the hands that bet / call / raise?"
 */
export function flopEquityByCombo(hole, board, range) {
  const live = withoutCards(range, [...hole, ...board]);
  const won = new Float64Array(live.length);
  const seen = new Uint16Array(live.length);
  const dead = new Set([...hole, ...board]);
  const deck = [];
  for (let c = 0; c < 52; c++) if (!dead.has(c)) deck.push(c);

  const hero = Uint8Array.from([...hole, ...board, 0, 0]);
  const villain = Uint8Array.from([0, 0, ...board, 0, 0]);
  for (let i = 0; i < deck.length; i++) {
    for (let j = i + 1; j < deck.length; j++) {
      const turn = deck[i];
      const river = deck[j];
      hero[5] = villain[5] = turn;
      hero[6] = villain[6] = river;
      const h = evaluate(hero);
      for (let k = 0; k < live.length; k++) {
        const a = live[k][0];
        const b = live[k][1];
        if (a === turn || a === river || b === turn || b === river) continue;
        villain[0] = a;
        villain[1] = b;
        const v = evaluate(villain);
        seen[k]++;
        if (h > v) won[k] += 1;
        else if (h === v) won[k] += 0.5;
      }
    }
  }
  return live.map((combo, k) => ({ combo, equity: won[k] / seen[k] }));
}
