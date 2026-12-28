// Works out the value, in big blinds, of every choice in a spot. Pure functions, no UI.
//
// Folding is always worth 0: chips already in the pot are no longer yours. Every other number
// is "how much better or worse than folding, on average".
import { rankOf, suitOf, makeRng } from './cards.js';
import * as A from './assumptions.js';
import { ANY_TWO, withoutCards, subtract, intersect, totalWeight, tighten } from './ranges.js';
import { equityVsRange, flopEquityByCombo } from './equity.js';
import { describeFlop } from './flop.js';
import { openSpot } from './spots.js';

const TRIALS = 12000;
const SLOPE = 0.9; // how much strong hands gain, and weak hands lose, beyond their raw chances
const CHECK_BONUS = 0.08; // checking keeps the pot small and leaves room to bet later
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** Share of its raw winning chance a starting hand can expect to collect after the flop. */
export function preflopShare(hole, equity, last) {
  const [r1, r2] = hole.map(rankOf);
  const high = Math.max(r1, r2);
  const low = Math.min(r1, r2);
  const gap = high - low - 1;
  let share = last ? 0.96 : 0.79;
  if (high === low) share += 0.06;
  else {
    const suited = suitOf(hole[0]) === suitOf(hole[1]);
    share += suited ? 0.1 : -0.02;
    // Ace with a poor offsuit side card: when an ace comes, a better ace often has you beat.
    if (high === 12 && gap >= 2 && !suited) share -= gap >= 4 ? 0.1 : 0.05;
    if (gap <= 1) share += 0.05;
    else if (gap >= 4 && high < 12) share -= 0.06;
    if (low < 4 && high < 11) share -= 0.05;
  }
  return clamp(share + (equity - 0.5) * SLOPE, 0.3, 1.25);
}

/**
 * Value of a bet or raise that costs `cost` more chips.
 *   pot         everything in the middle before we act
 *   theirCall   what the opponent must add to call
 *   again       if they re-raise: { cost, theirs } = total each side puts in if we continue
 */
function raiseValue({ pot, cost, theirCall, fold, call, reraise, again }) {
  const whenCalled = call.share * call.equity * (pot + cost + theirCall) - cost;
  let whenReraised = -cost;
  if (again && reraise.p > 0) {
    whenReraised = Math.max(-cost, reraise.share * reraise.equity * (pot + again.cost + again.theirs) - again.cost);
  }
  return fold * pot + call.p * whenCalled + reraise.p * whenReraised;
}

const callValue = (pot, toCall, equity, share) => share * equity * (pot + toCall) - toCall;

/** Split a range into fold / call / re-raise, allowing for the cards we can see. */
function respond(range, plan, dead, callFraction = 1) {
  const live = withoutCards(range, dead);
  const reraise = intersect(live, plan.reraise);
  const call = tighten(subtract(intersect(live, plan.call), reraise), callFraction);
  const total = totalWeight(live);
  const pRe = totalWeight(reraise) / total;
  const pCall = totalWeight(call) / total;
  return { reraise, call, pRe, pCall, pFold: Math.max(0, 1 - pRe - pCall) };
}

const seedOf = (spot) => [...spot.hole, ...spot.board, spot.pot * 2].reduce((h, c) => Math.imul(h ^ c, 16777619), 2166136261);

// ---- Preflop ------------------------------------------------------------------------------

function analyzeOpen(spot, eq) {
  const { hole, hero } = spot;
  const behind = A.POSITIONS.slice(A.POSITIONS.indexOf(hero) + 1);
  const mine = A.BLIND[hero] || 0;
  const last = hero !== 'SB';
  const bb = A.bigBlindDefence(hero);
  const others = A.behindPlan(hero);
  const info = {};

  const values = spot.options.map((option) => {
    if (option.kind === 'fold') return 0;

    if (option.kind === 'call') {
      // Just calling the blind: someone often raises, and nobody has been made to fold.
      const pRaise = 1 - Math.pow(0.86, behind.length);
      const cost = 1 - mine;
      const anyEq = eq(ANY_TWO);
      const crowd = Math.pow(0.92, behind.length); // cheap pots attract extra players
      const share = preflopShare(hole, anyEq, last) * crowd;
      const seeFlop = share * anyEq * (spot.pot + cost) - cost;
      const raisedEq = eq(A.openRange('CO'));
      const raised = Math.max(-cost, preflopShare(hole, raisedEq, false) * crowd * raisedEq * 9 - (4 - mine));
      info.limpRaised = pRaise;
      return (1 - pRaise) * seeFlop + pRaise * raised;
    }

    const big = option.to > A.openSize(hero);
    const callFraction = big ? 0.8 : 1;
    let nobodyRaises = 1;
    let everyoneFolds = 1;
    let blindCalls = 0;
    let otherCalls = 0;
    let blindRange;
    let otherRange;
    for (const seat of behind) {
      const r = respond(ANY_TWO, seat === 'BB' ? bb : others, hole, callFraction);
      nobodyRaises *= 1 - r.pRe;
      everyoneFolds *= r.pFold;
      if (seat === 'BB') [blindCalls, blindRange] = [r.pCall, r.call];
      else [otherCalls, otherRange] = [otherCalls + r.pCall, r.call];
    }
    const called = nobodyRaises - everyoneFolds;
    const pBlind = called * (blindCalls / (blindCalls + otherCalls));
    const cost = option.to - mine;
    const branch = (range, inPosition) => {
      const equity = eq(range);
      return { equity, share: preflopShare(hole, equity, inPosition) };
    };
    const vsBlind = branch(blindRange, last);
    const reraised = branch(A.reraiseRange(hero), hero === 'BTN');
    const to = option.to * 3.4;
    let value = everyoneFolds * spot.pot;
    value += pBlind * (vsBlind.share * vsBlind.equity * (2 * option.to + (hero === 'SB' ? 0 : 0.5)) - cost);
    if (otherRange) {
      const vsOther = branch(otherRange, false);
      value += (called - pBlind) * (vsOther.share * vsOther.equity * (2 * option.to + 1.5) - cost);
    }
    value += (1 - nobodyRaises) * Math.max(-cost, reraised.share * reraised.equity * (2 * to + 1) - (to - mine));
    option.foldChance = everyoneFolds;
    option.equityWhenCalled = vsBlind.equity;
    return value;
  });

  info.equity = eq(ANY_TWO);
  return { values, info };
}

function analyzeVsOpen(spot, eq) {
  const { hole, pot, toCall, heroIn, villainIn, heroLast } = spot;
  const range = A.openRange(spot.villain);
  const equity = eq(range);
  // Calling with players still behind sometimes gets you raised off your hand.
  const crowd = spot.hero === 'BB' ? 0 : spot.hero === 'SB' ? 0.05 : 0.09;
  const share = preflopShare(hole, equity, heroLast) - crowd;
  const values = spot.options.map((option) => {
    if (option.kind === 'fold') return 0;
    if (option.kind === 'call') return callValue(pot, toCall, equity, share);
    const big = option.size === 'big';
    const r = respond(range, A.openerVsReraise(spot.villain), hole, big ? 0.7 : 1);
    // …and a player behind can wake up with a monster after we re-raise.
    const surprise = { BB: 0, SB: 0.04, BTN: 0.07, CO: 0.1, HJ: 0.13 }[spot.hero];
    return (1 - surprise) * raiseVs(spot, eq, option, r, heroIn, villainIn) - surprise * (option.to - heroIn);
  });
  return { values, info: { equity, share } };
}

function analyzeVsReraise(spot, eq) {
  const { hole, pot, toCall, heroIn, villainIn, heroLast } = spot;
  const range = A.reraiseRange(spot.hero);
  const equity = eq(range);
  const share = preflopShare(hole, equity, heroLast);
  const values = spot.options.map((option) => {
    if (option.kind === 'fold') return 0;
    if (option.kind === 'call') return callValue(pot, toCall, equity, share);
    if (option.to >= A.STACK) {
      const r = respond(range, { reraise: [], call: A.reraiserContinues(spot.hero).allIn }, hole);
      const eqCalled = eq(r.call);
      option.foldChance = r.pFold;
      option.equityWhenCalled = eqCalled;
      return raiseValue({
        pot, cost: option.to - heroIn, theirCall: option.to - villainIn, fold: r.pFold,
        call: { p: r.pCall, equity: eqCalled, share: 1 }, reraise: { p: 0 },
      });
    }
    return raiseVs(spot, eq, option, respond(range, A.reraiserContinues(spot.hero), hole), heroIn, villainIn);
  });
  return { values, info: { equity, share } };
}

function raiseVs(spot, eq, option, r, heroIn, villainIn) {
  const eqCalled = r.call.length ? eq(r.call) : 0.5;
  const eqAgain = r.reraise.length ? eq(r.reraise) : 0.5;
  const to = Math.min(A.STACK, option.to * 2.4);
  option.foldChance = r.pFold;
  option.equityWhenCalled = eqCalled;
  return raiseValue({
    pot: spot.pot,
    cost: option.to - heroIn,
    theirCall: option.to - villainIn,
    fold: r.pFold,
    call: { p: r.pCall, equity: eqCalled, share: preflopShare(spot.hole, eqCalled, spot.heroLast) },
    reraise: { p: r.pRe, equity: eqAgain, share: to >= A.STACK ? 1 : Math.min(1.05, preflopShare(spot.hole, eqAgain, spot.heroLast)) },
    again: { cost: to - heroIn, theirs: to - villainIn },
  });
}

// ---- Flop ---------------------------------------------------------------------------------

/** The hands the opponent can have when the flop comes down. */
export function flopStartingRange(spot) {
  if (spot.type === 'facingBet') return A.openRange(spot.villain); // they raised before the flop
  return A.bigBlindDefence(spot.hero).call; // they called our raise from the big blind
}

function analyzeFlop(spot, eq) {
  const { hole, board, pot, toCall, heroIn, villainIn, heroLast } = spot;
  const mine = describeFlop(hole, board);
  const shareTable = A.FLOP_SHARE[heroLast ? 'last' : 'first'];
  // As before the flop: being ahead earns extra later on, being behind costs extra.
  const shareAt = (equity) => clamp(shareTable[mine.bucket] + (equity - 0.5) * 0.4, 0.3, 1.25);
  const betting = toCall > 0 ? A.FLOP_BET[spot.betSize] : null;

  const hands = eq.flop(flopStartingRange(spot)).map(({ combo, equity }) => {
    const { bucket } = describeFlop([combo[0], combo[1]], board);
    return { equity, bucket, weight: combo[2] * (betting ? betting[bucket] : 1) };
  });
  const average = (weightOf) => {
    let w = 0;
    let e = 0;
    for (const h of hands) {
      const x = h.weight * weightOf(h);
      w += x;
      e += x * h.equity;
    }
    return { weight: w, equity: w ? e / w : 0.5 };
  };
  const all = average(() => 1);
  const share = shareAt(all.equity);

  const values = spot.options.map((option) => {
    if (option.kind === 'fold') return 0;
    if (option.kind === 'check') return Math.min(1.25, share + CHECK_BONUS) * all.equity * pot;
    if (option.kind === 'call') return callValue(pot, toCall, all.equity, share);
    const plan = A.FLOP_RESPONSE[option.response];
    const part = [0, 1, 2].map((i) => average((h) => plan[h.bucket][i]));
    const [fold, call, reraise] = part.map((p) => p.weight / all.weight);
    const to = Math.min(spot.stack + heroIn, option.to * 2.7);
    option.foldChance = fold;
    option.equityWhenCalled = part[1].equity;
    return raiseValue({
      pot,
      cost: option.to - heroIn,
      theirCall: option.to - villainIn,
      fold,
      call: { p: call, equity: part[1].equity, share: shareAt(part[1].equity) },
      reraise: { p: reraise, equity: part[2].equity, share: Math.min(1.05, shareAt(part[2].equity)) },
      again: { cost: to - heroIn, theirs: to - villainIn },
    });
  });
  return { values, info: { equity: all.equity, share, mine } };
}

// ---- Grading ------------------------------------------------------------------------------

export const GRADES = ['optimal', 'good', 'mistake', 'blunder'];

/** Losses are judged against the size of the pot, so a 1 BB slip matters more in a small pot. */
export function gradeFor(loss, pot) {
  const scale = Math.max(pot, 3);
  if (loss <= 0.02 * scale) return 'optimal';
  if (loss <= 0.07 * scale) return 'good';
  if (loss <= 0.22 * scale) return 'mistake';
  return 'blunder';
}

function solve(spot, eq) {
  const work = { open: analyzeOpen, vsOpen: analyzeVsOpen, vsReraise: analyzeVsReraise }[spot.type] || analyzeFlop;
  const local = { ...spot, options: spot.options.map((o) => ({ ...o })) };
  const { values, info } = work(local, eq);
  const bestValue = Math.max(...values);
  const options = local.options.map((o, i) => ({
    ...o, value: values[i], loss: bestValue - values[i], grade: gradeFor(bestValue - values[i], spot.pot),
  }));
  return {
    ...info,
    options,
    best: options.find((o) => o.loss === 0),
    needed: spot.toCall > 0 ? spot.toCall / (spot.pot + spot.toCall) : null,
  };
}

/** The same hand from the opposite position, or null if there is no useful comparison. */
function otherPosition(spot, best) {
  if (spot.type !== 'open') return { ...spot, heroLast: !spot.heroLast };
  const hero = best.kind === 'raise' ? 'UTG' : 'BTN';
  return spot.hero === hero || spot.hero === 'SB' ? null : openSpot(hero, spot.hole);
}

/** If position decides the answer, what would be right from the other position? Otherwise null. */
function positionChange(spot, result, eq) {
  const other = otherPosition(spot, result.best);
  if (!other) return null;
  const there = solve(other, eq);
  const { kind } = there.best;
  if (kind === result.best.kind) return null;
  // Ignore near-ties: both answers must be clearly right in their own position.
  const near = (options, k) => options.some((o) => o.kind === k && o.grade === 'optimal');
  if (near(result.options, kind) || near(there.options, result.best.kind)) return null;
  return { kind, seat: spot.type === 'open' ? other.hero : null };
}

export function analyze(spot, trials = TRIALS) {
  const rng = makeRng(seedOf(spot));
  const cache = new Map();
  const eq = (range) => {
    if (!cache.has(range)) cache.set(range, equityVsRange(spot.hole, spot.board, range, rng, trials));
    return cache.get(range);
  };
  let combos = null;
  eq.flop = (range) => (combos ??= flopEquityByCombo(spot.hole, spot.board, range));
  const result = solve(spot, eq);
  return { ...result, positionChange: positionChange(spot, result, eq) };
}
