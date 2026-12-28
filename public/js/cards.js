// Cards are integers 0..51: rank = card >> 2 (0 = deuce … 12 = ace), suit = card & 3.
export const RANKS = '23456789TJQKA';
export const SUITS = 'cdhs';

export const rankOf = (card) => card >> 2;
export const suitOf = (card) => card & 3;
export const makeCard = (rank, suit) => (rank << 2) | suit;

export function parseCard(text) {
  const rank = RANKS.indexOf(text[0]);
  const suit = SUITS.indexOf(text[1]);
  if (text.length !== 2 || rank < 0 || suit < 0) throw new Error(`Bad card: ${text}`);
  return makeCard(rank, suit);
}

export const parseCards = (text) => text.trim().split(/\s+/).map(parseCard);
export const cardText = (card) => RANKS[rankOf(card)] + SUITS[suitOf(card)];

/** Small seedable random generator, so any spot can be graded the same way twice. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Draw `count` random cards that are not in `dead`. */
export function drawCards(count, dead, rng) {
  const used = new Set(dead);
  const out = [];
  while (out.length < count) {
    const card = Math.floor(rng() * 52);
    if (!used.has(card)) {
      used.add(card);
      out.push(card);
    }
  }
  return out;
}
