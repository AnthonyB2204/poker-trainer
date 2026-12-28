// A "range" is a list of weighted hole-card combos: [cardA, cardB, weight].
import { RANKS, makeCard, rankOf, suitOf } from './cards.js';

const comboKey = (a, b) => (a < b ? a * 52 + b : b * 52 + a);

function combosFor(high, low, kind) {
  const out = [];
  for (let s1 = 0; s1 < 4; s1++) {
    for (let s2 = 0; s2 < 4; s2++) {
      if (high === low ? s1 >= s2 : (kind === 's') !== (s1 === s2)) continue;
      out.push([makeCard(high, s1), makeCard(low, s2), 1]);
    }
  }
  return out;
}

function readHand(text) {
  const x = RANKS.indexOf(text[0]);
  const y = RANKS.indexOf(text[1]);
  const kind = text[2] || '';
  const valid = x >= 0 && y >= 0 && text.length <= 3 && (x === y ? kind === '' : kind === 's' || kind === 'o');
  if (!valid) throw new Error(`Bad hand in range: "${text}"`);
  return { high: Math.max(x, y), low: Math.min(x, y), kind };
}

/** Parse notation such as "77+, A2s+, KTo+, JTs, A5s-A2s, 99-66". */
export function parseRange(text) {
  const found = new Map();
  const add = (high, low, kind) => {
    for (const combo of combosFor(high, low, kind)) found.set(comboKey(combo[0], combo[1]), combo);
  };
  for (const token of text.split(',').map((t) => t.trim()).filter(Boolean)) {
    if (token.includes('-')) {
      const [p, q] = token.split('-').map(readHand);
      const isPair = p.high === p.low;
      if (p.kind !== q.kind || isPair !== (q.high === q.low) || (!isPair && p.high !== q.high)) {
        throw new Error(`Bad span in range: "${token}"`);
      }
      for (let r = Math.min(p.low, q.low); r <= Math.max(p.low, q.low); r++) {
        add(isPair ? r : p.high, r, p.kind);
      }
    } else if (token.endsWith('+')) {
      const h = readHand(token.slice(0, -1));
      if (h.high === h.low) for (let r = h.high; r <= 12; r++) add(r, r, '');
      else for (let r = h.low; r < h.high; r++) add(h.high, r, h.kind);
    } else {
      const h = readHand(token);
      add(h.high, h.low, h.kind);
    }
  }
  return [...found.values()];
}

export const ANY_TWO = (() => {
  const all = [];
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) all.push([a, b, 1]);
  return all;
})();

export const totalWeight = (range) => range.reduce((sum, c) => sum + c[2], 0);

/** Drop combos that use a card we can already see. */
export function withoutCards(range, dead) {
  return range.filter(([a, b]) => !dead.includes(a) && !dead.includes(b));
}

/** Everything in `range` that is not in `other`. */
export function subtract(range, other) {
  const gone = new Set(other.map(([a, b]) => comboKey(a, b)));
  return range.filter(([a, b]) => !gone.has(comboKey(a, b)));
}

export function intersect(range, other) {
  const keep = new Set(other.map(([a, b]) => comboKey(a, b)));
  return range.filter(([a, b]) => keep.has(comboKey(a, b)));
}

/** Bill Chen's quick starting-hand score. Used only to order hands from strong to weak. */
export function chenScore(a, b) {
  const high = Math.max(rankOf(a), rankOf(b));
  const low = Math.min(rankOf(a), rankOf(b));
  const base = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 10][high];
  if (high === low) return Math.max(5, base * 2);
  const gap = high - low - 1;
  let score = base + (suitOf(a) === suitOf(b) ? 2 : 0) - [0, 1, 2, 4, 5][Math.min(gap, 4)];
  if (gap <= 1 && high < 10) score += 1;
  return score;
}

/** Keep the strongest `fraction` of a range. */
export function tighten(range, fraction) {
  const sorted = [...range].sort((x, y) => chenScore(y[0], y[1]) - chenScore(x[0], x[1]));
  return sorted.slice(0, Math.max(1, Math.round(sorted.length * fraction)));
}

/** "AKs", "T9o", "77" */
export function handName(a, b) {
  const [hi, lo] = rankOf(a) >= rankOf(b) ? [a, b] : [b, a];
  const name = RANKS[rankOf(hi)] + RANKS[rankOf(lo)];
  if (rankOf(hi) === rankOf(lo)) return name;
  return name + (suitOf(hi) === suitOf(lo) ? 's' : 'o');
}
