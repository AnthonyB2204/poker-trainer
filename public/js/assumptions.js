// Every guess about how the opponent plays lives in this file, next to the plain-English
// sentence the player sees. If a grade looks wrong, this is the first place to look.
import { parseRange } from './ranges.js';

export const STACK = 100; // big blinds
export const POSITIONS = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']; // preflop acting order, six-handed
export const BLIND = { SB: 0.5, BB: 1 };

export const POSITION_NAME = {
  UTG: 'first to act', HJ: 'middle position', CO: 'the cutoff',
  BTN: 'the Button', SB: 'the small blind', BB: 'the big blind',
};
export const POSITION_NOTE = {
  UTG: 'First to act: five players still have to act after you, so you need a stronger hand.',
  HJ: 'Middle position: four players still have to act after you.',
  CO: 'The cutoff is one seat before the Button. Only three players are left behind you.',
  BTN: 'The Button is the best seat: you act last on every street after this one.',
  SB: 'Small blind: you already have half a blind in, but you act first after the flop.',
  BB: 'Big blind: you already have one blind in, so calling costs you less.',
};

/** Who acts later after the flop has "position", which is an advantage. */
const POSTFLOP_ORDER = ['SB', 'BB', 'UTG', 'HJ', 'CO', 'BTN'];
export const actsLast = (me, them) => POSTFLOP_ORDER.indexOf(me) > POSTFLOP_ORDER.indexOf(them);

const lazy = (table) => {
  const cache = {};
  return (key) => (cache[key] ??= parseRange(table[key]));
};

// ---- Opening raises, when everyone before has folded ------------------------------------
export const openRange = lazy({
  UTG: '55+, A2s+, KTs+, QTs+, JTs, T9s, ATo+, KJo+',
  HJ: '44+, A2s+, K9s+, Q9s+, J9s+, T9s, 98s, ATo+, KJo+, QJo',
  CO: '22+, A2s+, K7s+, Q9s+, J9s+, T8s+, 97s+, 87s, 76s, A8o+, KTo+, QTo+, JTo',
  BTN: '22+, A2s+, K2s+, Q5s+, J7s+, T7s+, 96s+, 86s+, 75s+, 65s, 54s, A2o+, K9o+, Q9o+, J9o+, T9o',
  SB: '22+, A2s+, K4s+, Q6s+, J7s+, T7s+, 96s+, 86s+, 75s+, 65s, 54s, A3o+, K9o+, Q9o+, J9o+, T9o',
});
export const OPEN_WORDS = {
  UTG: 'a tight range: pairs of fives and up, suited aces, and big cards like A-10 or K-J',
  HJ: 'fairly solid hands: pairs of fours and up, suited aces, and big cards like A-10 or K-J',
  CO: 'a medium range: any pair, any suited ace, most big cards, and some suited connected cards',
  BTN: 'a wide range: any pair, any ace, most kings, and lots of suited or connected cards',
  SB: 'a wide range: any pair, almost any ace, most kings, and lots of suited or connected cards',
};
export const openSize = (pos) => (pos === 'SB' ? 3 : 2.5);

// ---- How players still to act respond to YOUR opening raise -------------------------------
const BEHIND = {
  early: {
    reraise: parseRange('TT+, AJs+, AQo+, KQs, A5s-A4s'),
    call: parseRange('22-99, ATs, KTs-KJs, QTs+, JTs, T9s'),
  },
  middle: {
    reraise: parseRange('99+, ATs+, AQo+, KJs+, A5s-A3s'),
    call: parseRange('22-88, A8s-A9s, KTs, QTs+, JTs, T9s, 98s, AJo, KQo'),
  },
  late: {
    reraise: parseRange('99+, ATs+, AJo+, KJs+, KQo, QJs, A5s-A2s, 76s, 65s, 54s'),
    call: parseRange('22-88, A9s-A6s, KTs, QTs, JTs, T9s, 98s'),
  },
};
const isEarly = (opener) => opener === 'UTG' || opener === 'HJ';
/** Anyone behind the opener except the big blind. */
export const behindPlan = (opener) => BEHIND[{ UTG: 'early', HJ: 'middle' }[opener] || 'late'];

const DEFENCE = {
  early: {
    reraise: parseRange('JJ+, AQs+, AKo, KQs, A5s-A4s'),
    call: parseRange('22-TT, A2s-AJs, K7s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, ATo-AQo, KTo+, QTo+, JTo'),
  },
  cutoff: {
    reraise: parseRange('TT+, AJs+, AQo+, KQs, A5s-A3s, 76s, 65s'),
    call: parseRange('22-99, A2s-ATs, K2s-KJs, Q6s+, J7s+, T7s+, 96s+, 85s+, 74s+, 64s+, 53s+, A8o-AJo, KTo+, QTo+, JTo'),
  },
  button: {
    reraise: BEHIND.late.reraise,
    call: parseRange('22-88, A6s-A9s, K2s-KTs, Q2s-QTs, J5s+, T6s+, 95s+, 85s+, 74s+, 63s+, 53s+, 43s, A2o-ATo, K8o-KJo, Q9o+, J9o+, T8o+, 98o'),
  },
  smallBlind: {
    reraise: BEHIND.late.reraise,
    call: parseRange('22-88, A6s-A9s, K2s-KTs, Q2s-QTs, J3s+, T5s+, 95s+, 84s+, 74s+, 63s+, 52s+, 42s+, A2o-ATo, K5o-KJo, Q8o+, J8o+, T8o+, 97o+, 87o, 76o'),
  },
};
/** How the big blind responds to an opening raise from `opener`. */
export const bigBlindDefence = (opener) =>
  DEFENCE[{ HJ: 'cutoff', CO: 'cutoff', BTN: 'button', SB: 'smallBlind' }[opener] || 'early'];

// ---- How an opener responds to YOUR re-raise ----------------------------------------------
const VS_RERAISE = {
  tight: {
    reraise: parseRange('QQ+, AKs, AKo'),
    call: parseRange('77-JJ, ATs-AQs, KJs+, QJs, JTs, AQo'),
  },
  wide: {
    reraise: parseRange('QQ+, AKs, AKo, A5s-A4s'),
    call: parseRange('55-JJ, A8s-AQs, KTs+, QTs+, JTs, T9s, 98s, AJo-AQo, KQo'),
  },
  widest: {
    reraise: parseRange('JJ+, AQs+, AKo, A5s-A3s'),
    call: parseRange('22-TT, A6s-AJs, K8s+, Q9s+, J8s+, T8s+, 97s+, 87s, 76s, 65s, A9o-AQo, KTo+, QTo+, JTo'),
  },
};
export const openerVsReraise = (opener) =>
  VS_RERAISE[isEarly(opener) ? 'tight' : opener === 'CO' ? 'wide' : 'widest'];

// ---- Hands an opponent re-raises with after YOU open --------------------------------------
export const reraiseRange = (opener) => behindPlan(opener).reraise;
const RERAISE_WORDS = {
  early: 'pairs of nines or tens and up, A-K, A-Q, a few other big suited hands, and an occasional bluff',
  late: 'pairs of nines and up, strong aces, big suited cards, and some bluffs such as A-4 or 7-6 suited',
};
export const reraiseWords = (opener) => RERAISE_WORDS[isEarly(opener) ? 'early' : 'late'];
// What a re-raiser carries on with if you raise yet again, or move all-in.
const CONTINUES = {
  early: {
    reraise: parseRange('KK+, AKs'), call: parseRange('TT-QQ, AQs, AJs, AKo, KQs'),
    allIn: parseRange('QQ+, AKs, AKo'),
  },
  late: {
    reraise: parseRange('QQ+, AKs, AKo'), call: parseRange('99-JJ, AJs-AQs, KQs, KJs, AQo'),
    allIn: parseRange('TT+, AQs+, AKo'),
  },
};
export const reraiserContinues = (opener) => CONTINUES[isEarly(opener) ? 'early' : 'late'];

// ---- The flop -----------------------------------------------------------------------------
// How often each kind of hand bets, by bet size. Buckets are explained in flop.js.
export const FLOP_BET = {
  small: { monster: 0.75, strong: 0.85, medium: 0.6, draw: 0.75, weak: 0.5, air: 0.33 },
  medium: { monster: 0.9, strong: 0.85, medium: 0.4, draw: 0.7, weak: 0.4, air: 0.3 },
  large: { monster: 0.9, strong: 0.75, medium: 0.12, draw: 0.55, weak: 0.2, air: 0.12 },
};
export const FLOP_BET_WORDS = {
  small: 'most good hands and draws, over half the smaller pairs, and about a third of the misses',
  medium: 'most good hands and draws, some smaller pairs, and about one miss in three as a bluff',
  large: 'mainly top pair or better and strong draws, with only a few bluffs',
};

// How each kind of hand responds to YOUR bet or raise: [folds, calls, raises].
export const FLOP_RESPONSE = {
  smallBet: {
    monster: [0, 0.5, 0.5], strong: [0, 0.85, 0.15], medium: [0.05, 0.9, 0.05],
    draw: [0, 0.75, 0.25], weak: [0.25, 0.65, 0.1], air: [0.7, 0.23, 0.07],
  },
  bigBet: {
    monster: [0, 0.5, 0.5], strong: [0, 0.9, 0.1], medium: [0.25, 0.73, 0.02],
    draw: [0, 0.78, 0.22], weak: [0.55, 0.4, 0.05], air: [0.92, 0.05, 0.03],
  },
  raise: {
    monster: [0, 0.5, 0.5], strong: [0.02, 0.88, 0.1], medium: [0.35, 0.62, 0.03],
    draw: [0.03, 0.75, 0.22], weak: [0.55, 0.42, 0.03], air: [0.88, 0.1, 0.02],
  },
  bigRaise: {
    monster: [0, 0.45, 0.55], strong: [0.1, 0.8, 0.1], medium: [0.55, 0.44, 0.01],
    draw: [0.12, 0.65, 0.23], weak: [0.75, 0.24, 0.01], air: [0.95, 0.04, 0.01],
  },
};
export const FLOP_RESPONSE_WORDS =
  'they call with pairs and draws, raise with some of their best hands, and usually fold when they missed';

// ---- Realistic share ----------------------------------------------------------------------
// Raw winning chance assumes both players always see all five cards. In real play weak hands get
// bet off the pot and strong hands win extra. This factor adjusts for that.
export const FLOP_SHARE = {
  last: { monster: 1.2, strong: 1.05, medium: 0.9, draw: 1.05, weak: 0.85, air: 0.65 },
  first: { monster: 1.12, strong: 0.97, medium: 0.77, draw: 0.92, weak: 0.68, air: 0.48 },
};
