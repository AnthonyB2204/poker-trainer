// Hand evaluator for 5, 6 or 7 cards. A higher score is a better hand; equal scores split.
// Score = category * 2^20 + tie-breaking ranks packed four bits each.

export const CATEGORY = {
  HIGH_CARD: 0, PAIR: 1, TWO_PAIR: 2, TRIPS: 3, STRAIGHT: 4,
  FLUSH: 5, FULL_HOUSE: 6, QUADS: 7, STRAIGHT_FLUSH: 8,
};

// For every 13-bit set of ranks: the high card of its best straight (or -1).
const STRAIGHT_HIGH = new Int8Array(8192).fill(-1);
// For every 13-bit set of ranks: its top five ranks, packed.
const TOP_FIVE = new Int32Array(8192);
for (let mask = 0; mask < 8192; mask++) {
  for (let high = 12; high >= 3; high--) {
    const need = high === 3 ? 0b1000000001111 : 0b11111 << (high - 4);
    if ((mask & need) === need) {
      STRAIGHT_HIGH[mask] = high;
      break;
    }
  }
  let packed = 0;
  let taken = 0;
  for (let r = 12; r >= 0 && taken < 5; r--) {
    if (mask & (1 << r)) {
      packed = (packed << 4) | r;
      taken++;
    }
  }
  TOP_FIVE[mask] = packed << (4 * (5 - taken));
}

export const straightHigh = (rankMask) => STRAIGHT_HIGH[rankMask];

const counts = new Uint8Array(13);
const suitMasks = new Int32Array(4);
const suitCounts = new Uint8Array(4);

export function evaluate(cards, length = cards.length) {
  counts.fill(0);
  suitMasks[0] = suitMasks[1] = suitMasks[2] = suitMasks[3] = 0;
  suitCounts[0] = suitCounts[1] = suitCounts[2] = suitCounts[3] = 0;
  let mask = 0;
  for (let i = 0; i < length; i++) {
    const rank = cards[i] >> 2;
    const suit = cards[i] & 3;
    counts[rank]++;
    mask |= 1 << rank;
    suitMasks[suit] |= 1 << rank;
    suitCounts[suit]++;
  }

  let flushMask = 0;
  for (let s = 0; s < 4; s++) if (suitCounts[s] >= 5) flushMask = suitMasks[s];
  if (flushMask) {
    const high = STRAIGHT_HIGH[flushMask];
    if (high >= 0) return (8 << 20) | high;
  }

  let quad = -1, trip = -1, pair1 = -1, pair2 = -1;
  for (let r = 12; r >= 0; r--) {
    const n = counts[r];
    if (n < 2) continue;
    if (n === 4) quad = r;
    else if (n === 3 && trip < 0) trip = r;
    else if (pair1 < 0) pair1 = r; // a second set of trips also fills a full house
    else if (pair2 < 0) pair2 = r;
  }

  if (quad >= 0) return (7 << 20) | (quad << 4) | (TOP_FIVE[mask & ~(1 << quad)] >> 16);
  if (trip >= 0 && pair1 >= 0) return (6 << 20) | (trip << 4) | pair1;
  if (flushMask) return (5 << 20) | TOP_FIVE[flushMask];
  if (STRAIGHT_HIGH[mask] >= 0) return (4 << 20) | STRAIGHT_HIGH[mask];
  if (trip >= 0) return (3 << 20) | (trip << 8) | (TOP_FIVE[mask & ~(1 << trip)] >> 12);
  if (pair2 >= 0) {
    const kicker = TOP_FIVE[mask & ~(1 << pair1) & ~(1 << pair2)] >> 16;
    return (2 << 20) | (pair1 << 8) | (pair2 << 4) | kicker;
  }
  if (pair1 >= 0) return (1 << 20) | (pair1 << 12) | (TOP_FIVE[mask & ~(1 << pair1)] >> 8);
  return TOP_FIVE[mask];
}

export const categoryOf = (score) => score >> 20;
