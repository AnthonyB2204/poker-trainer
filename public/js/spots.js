// Builds the situations the player is asked about.
import { drawCards } from './cards.js';
import * as A from './assumptions.js';
import { withoutCards, subtract } from './ranges.js';

const half = (x) => Math.round(x * 2) / 2;
const pick = (list, rng) => list[Math.floor(rng() * list.length)];

function pickWeighted(table, rng) {
  let x = rng() * Object.values(table).reduce((a, b) => a + b, 0);
  for (const [key, weight] of Object.entries(table)) if ((x -= weight) < 0) return key;
  return Object.keys(table)[0];
}

const dealFrom = (range, dead, rng) => {
  const combo = pick(withoutCards(range, dead), rng);
  return rng() < 0.5 ? [combo[0], combo[1]] : [combo[1], combo[0]];
};

const fold = () => ({ id: 'fold', kind: 'fold' });

export function openSpot(hero, hole) {
  const mine = A.BLIND[hero] || 0;
  const size = A.openSize(hero);
  return {
    street: 'preflop', type: 'open', hero, villain: null, heroLast: hero === 'BTN',
    hole, board: [], pot: 1.5, toCall: 1 - mine, heroIn: mine, villainIn: 0, stack: A.STACK - mine,
    options: [
      fold(),
      { id: 'call', kind: 'call', cost: 1 - mine },
      { id: 'raise', kind: 'raise', to: size, size: 'normal' },
      { id: 'raiseBig', kind: 'raise', to: size + 2, size: 'big' },
    ],
  };
}

export function vsOpenSpot(hero, villain, hole) {
  const mine = A.BLIND[hero] || 0;
  const open = A.openSize(villain);
  const heroLast = A.actsLast(hero, villain);
  const blinds = 1.5 - (A.BLIND[villain] || 0);
  const to = heroLast ? open * 3 : open * 4;
  return {
    street: 'preflop', type: 'vsOpen', hero, villain, heroLast,
    hole, board: [], pot: open + blinds, toCall: open - mine, heroIn: mine, villainIn: open, stack: A.STACK - mine,
    options: [
      fold(),
      { id: 'call', kind: 'call', cost: open - mine },
      { id: 'raise', kind: 'raise', to: Math.round(to), size: 'normal' },
      { id: 'raiseBig', kind: 'raise', to: Math.round(to * 1.45), size: 'big' },
    ],
  };
}

export function vsReraiseSpot(hero, villain, hole) {
  const mine = A.openSize(hero);
  const heroLast = A.actsLast(hero, villain);
  const to = Math.round(mine * (heroLast ? 4 : 3.2));
  const dead = 1.5 - (A.BLIND[hero] || 0) - (A.BLIND[villain] || 0);
  return {
    street: 'preflop', type: 'vsReraise', hero, villain, heroLast,
    hole, board: [], pot: mine + to + dead, toCall: to - mine, heroIn: mine, villainIn: to, stack: A.STACK - mine,
    options: [
      fold(),
      { id: 'call', kind: 'call', cost: to - mine },
      { id: 'raise', kind: 'raise', to: Math.round(to * 2.3), size: 'normal' },
      { id: 'raiseBig', kind: 'raise', to: A.STACK, size: 'allin' },
    ],
  };
}

/** The opponent raised before the flop, we called, and now they bet. */
export function facingBetSpot(hero, villain, hole, board, betSize) {
  const open = A.openSize(villain);
  const pot = open * 2 + 1.5 - (A.BLIND[hero] || 0) - (A.BLIND[villain] || 0);
  const bet = half(pot * { small: 0.33, medium: 0.66, large: 1 }[betSize]);
  return {
    street: 'flop', type: 'facingBet', hero, villain, heroLast: A.actsLast(hero, villain), betSize,
    hole, board, potBefore: pot, pot: pot + bet, toCall: bet, heroIn: 0, villainIn: bet, stack: A.STACK - open,
    options: [
      fold(),
      { id: 'call', kind: 'call', cost: bet },
      { id: 'raise', kind: 'raise', to: half(bet * 3), size: 'normal', response: 'raise' },
      { id: 'raiseBig', kind: 'raise', to: half(bet * 4.5), size: 'big', response: 'bigRaise' },
    ],
  };
}

/** We raised before the flop, the big blind called and has now checked to us (or acts after us). */
export function betOrCheckSpot(hero, hole, board) {
  const open = A.openSize(hero);
  const pot = open * 2 + (hero === 'SB' ? 0 : 0.5);
  return {
    street: 'flop', type: 'betOrCheck', hero, villain: 'BB', heroLast: hero !== 'SB',
    hole, board, potBefore: pot, pot, toCall: 0, heroIn: 0, villainIn: 0, stack: A.STACK - open,
    options: [
      { id: 'check', kind: 'check' },
      { id: 'raise', kind: 'bet', to: half(pot * 0.33), size: 'small', response: 'smallBet' },
      { id: 'raiseBig', kind: 'bet', to: half(pot * 0.75), size: 'big', response: 'bigBet' },
    ],
  };
}

// Purely random hands are mostly easy folds. Two times out of three, deal something near the
// line instead, from a range a little wider than the hands worth playing.
const nearTheLine = (rng) => rng() < 0.67;

export function dealSpot(rng = Math.random, only = null) {
  const street = only || (rng() < 0.5 ? 'preflop' : 'flop');
  if (street === 'preflop') {
    const type = pickWeighted({ open: 35, vsOpen: 45, vsReraise: 20 }, rng);
    if (type === 'open') {
      const hero = pick(['UTG', 'HJ', 'CO', 'BTN', 'SB'], rng);
      return openSpot(hero, nearTheLine(rng) ? dealFrom(A.openRange('BTN'), [], rng) : drawCards(2, [], rng));
    }
    if (type === 'vsOpen') {
      const hero = pickWeighted({ BB: 60, SB: 12, BTN: 20, CO: 8 }, rng);
      const villain = pick(A.POSITIONS.slice(0, A.POSITIONS.indexOf(hero)), rng);
      return vsOpenSpot(hero, villain, nearTheLine(rng) ? dealFrom(A.openRange('BTN'), [], rng) : drawCards(2, [], rng));
    }
    const hero = pick(['UTG', 'HJ', 'CO', 'BTN', 'SB'], rng);
    const villain = pick(A.POSITIONS.slice(A.POSITIONS.indexOf(hero) + 1), rng);
    return vsReraiseSpot(hero, villain, dealFrom(A.openRange(hero), [], rng));
  }

  const board = drawCards(3, [], rng);
  if (rng() < 0.6) {
    const hero = pickWeighted({ BB: 65, BTN: 35 }, rng);
    const villain = pick(A.POSITIONS.slice(0, A.POSITIONS.indexOf(hero)), rng);
    const range = hero === 'BB' ? A.bigBlindDefence(villain).call : A.behindPlan(villain).call;
    return facingBetSpot(hero, villain, dealFrom(range, board, rng), board, pickWeighted({ small: 30, medium: 45, large: 25 }, rng));
  }
  const hero = pick(['UTG', 'HJ', 'CO', 'BTN', 'SB'], rng);
  return betOrCheckSpot(hero, dealFrom(A.openRange(hero), board, rng), board);
}
