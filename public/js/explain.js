// Turns a spot and its analysis into plain English. No UI code here, so it can be tested.
import * as A from './assumptions.js';
import { describeFlop } from './flop.js';

export const bb = (n) => `${Number(n.toFixed(1))}\u00A0BB`; // never split across lines
export const pct = (x) => `${Math.round(x * 100)}%`;
const upper = (s) => s[0].toUpperCase() + s.slice(1);
const signed = (n) => (Math.abs(n) < 0.05 ? '0' : `${n > 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}`);
const WHERE = { HJ: 'in middle position', CO: 'in the cutoff (just before the Button)', BTN: 'on the Button', SB: 'in the small blind' };
const seat = (pos) => A.POSITION_NAME[pos];
const opponentLower = (pos) => (pos === 'HJ' ? 'the player in middle position' : seat(pos));
const opponent = (pos) => (pos === 'UTG' ? 'The first player' : pos === 'HJ' ? 'The player in middle position' : pos === 'CO' ? 'The cutoff (just before the Button)' : upper(seat(pos)));

export const TYPE_NAME = {
  open: 'Opening the betting',
  vsOpen: 'Facing a raise',
  vsReraise: 'Facing a re-raise',
  facingBet: 'Facing a bet',
  betOrCheck: 'Bet or check',
};

export function optionLabel(option) {
  if (option.kind === 'fold') return 'Fold';
  if (option.kind === 'check') return 'Check';
  if (option.kind === 'call') return `Call ${bb(option.cost)}`;
  if (option.to >= A.STACK) return `All-in ${bb(A.STACK)}`;
  return option.kind === 'bet' ? `Bet ${bb(option.to)}` : `Raise to ${bb(option.to)}`;
}

const VERB = { fold: 'folding', check: 'checking', call: 'calling' };
const doing = (option) => {
  if (VERB[option.kind]) return VERB[option.kind];
  if (option.to >= A.STACK) return 'going all-in';
  return `${option.kind === 'bet' ? 'betting' : 'raising to'} ${bb(option.to)}`;
};

/** What has happened so far, one sentence per line. */
export function story(spot) {
  const them = spot.villain && opponent(spot.villain);
  switch (spot.type) {
    case 'open':
      return [
        spot.hero === 'UTG' ? 'You are first to act before the flop.' : `Everyone folds to you ${WHERE[spot.hero]}.`,
        'Nobody has raised yet.',
      ];
    case 'vsOpen':
      return [`${them} raises to ${bb(spot.villainIn)}. Everyone else folds.`];
    case 'vsReraise':
      return [`You raised to ${bb(spot.heroIn)}.`, `${them} re-raises to ${bb(spot.villainIn)}.`];
    case 'facingBet':
      return [
        `${them} raised before the flop and you called.`,
        `${spot.heroLast ? 'Now they bet' : 'You check, and they bet'} ${bb(spot.toCall)} into ${bb(spot.potBefore)}.`,
      ];
    default:
      return [
        'You raised before the flop and the big blind called.',
        spot.heroLast ? 'They check to you.' : 'You act first.',
      ];
  }
}

/** Chips each player still has behind. */
export function stacks(spot) {
  if (spot.type === 'open') return `Stacks: everyone started with ${bb(A.STACK)}.`;
  const theirs = spot.street === 'flop' ? spot.stack - spot.villainIn : A.STACK - spot.villainIn;
  return spot.stack === theirs ? `Stacks: ${bb(theirs)} left each.` : `Stacks: you have ${bb(spot.stack)} left, they have ${bb(theirs)}.`;
}

function assumption(spot) {
  switch (spot.type) {
    case 'open':
      return `the players behind you re-raise with ${A.reraiseWords(spot.hero)}, and the big blind calls with a fair number of decent hands`;
    case 'vsOpen':
      return `${spot.villain === 'UTG' ? 'the first player' : opponentLower(spot.villain)} raises with ${A.OPEN_WORDS[spot.villain]}`;
    case 'vsReraise':
      return `they re-raise with ${A.reraiseWords(spot.hero)}`;
    case 'facingBet':
      return `that with this bet size they are betting ${A.FLOP_BET_WORDS[spot.betSize]}`;
    default:
      return A.FLOP_RESPONSE_WORDS;
  }
}

// Each "why" is exactly one sentence. The numbers behind it are shown next to it.
function whyFacing(spot, a) {
  const { best } = a;
  if (best.kind === 'fold') {
    if (a.equity < a.needed - 0.005) return 'Calling costs more than your chance of winning is worth.';
    const first = spot.heroLast ? '' : 'you act first on every later street and ';
    return `On paper you win often enough, but ${first}this hand often has to give up to more betting, so in practice it is worth only about ${pct(a.equity * a.share)}.`;
  }
  if (best.kind === 'call') {
    if (a.equity < a.needed) return 'You are a little short on paper, but you win extra chips when you hit your hand, which makes calling worth it.';
    const raise = a.options.find((o) => o.kind === 'raise');
    return raise.equityWhenCalled < 0.5
      ? `The price is good enough to call, but a raise would mostly get called by better hands, and you would win only about ${pct(raise.equityWhenCalled)} of those.`
      : 'The price is good enough to call, and a raise would chase away the weaker hands you want to keep in.';
  }
  return best.equityWhenCalled >= 0.5
    ? 'You win more than half the time even when they call, so you want more money in the pot now.'
    : 'A raise can win right away when they fold, and you still have a chance when they call.';
}

function whyOpen(spot, a) {
  const { best } = a;
  const behind = A.POSITIONS.length - 1 - A.POSITIONS.indexOf(spot.hero);
  if (best.kind === 'fold') {
    return `With ${behind} player${behind > 1 ? 's' : ''} still to act, a raise gets called or re-raised too often for a hand this weak.`;
  }
  if (best.kind === 'call') return 'You already have half a blind in, so seeing the flop is cheap, but the hand is not quite strong enough to raise.';
  return 'Raising can win the blinds right away, and your hand does well enough when someone calls.';
}

function whyBetOrCheck(spot, a) {
  const { best } = a;
  if (best.kind === 'check') {
    const bet = a.options.find((o) => o.id === 'raise');
    const instead = spot.heroLast ? 'checking lets you see the next card for free' : 'checking keeps the pot small';
    return bet.equityWhenCalled < 0.5
      ? `A bet would mostly get called by better hands, while ${instead}.`
      : `A bet mainly chases away hands you already beat, while ${instead}.`;
  }
  const noPair = ['draw', 'weak', 'air'].includes(a.mine.bucket);
  if (best.equityWhenCalled >= 0.55) {
    return noPair
      ? 'So many cards can help you that you win more than half the time even when they call, so build the pot now.'
      : 'You are usually ahead even when they call, so weaker hands pay you and draws have to pay to continue.';
  }
  const breakEven = best.to / (spot.pot + best.to);
  return best.foldChance > breakEven
    ? `Betting ${bb(best.to)} to win ${bb(spot.pot)} only has to work ${pct(breakEven)} of the time, and they fold more often than that.`
    : 'Sometimes they fold, sometimes you win after they call, and together that beats checking.';
}

function headline(a, choice) {
  if (choice === a.best) return `${upper(doing(choice))} is the best play.`;
  if (choice.grade === 'optimal') return `Just as good as ${doing(a.best)}.`;
  return `Best play: ${optionLabel(a.best)}`;
}

function costLine(a, choice) {
  if (choice.grade === 'optimal') return '';
  return `On average, ${doing(choice)} costs you about ${bb(Math.max(0.1, choice.loss))} compared with ${doing(a.best)}.`;
}

const ACTING = { fold: 'folding', check: 'checking', call: 'calling', bet: 'betting', raise: 'raising' };

/** Extra remarks, only when position or stack size really decides the answer. */
function notes(spot, a, choice) {
  const out = [];
  const change = a.positionChange;
  if (change && spot.type === 'open') {
    out.push(change.seat === 'BTN'
      ? `Your seat decides this one: on the Button, with only two players behind you, ${ACTING[change.kind]} would be right.`
      : `Your seat decides this one: first to act, with five players behind you, ${ACTING[change.kind]} would be right.`);
  } else if (change) {
    out.push(`Position decides this one: you act ${spot.heroLast ? 'after' : 'before'} them on every later street. If it were the other way around, ${ACTING[change.kind]} would be right.`);
  }
  if (choice.to >= A.STACK && choice.grade !== 'optimal') {
    out.push(`Stack size matters here: all-in risks ${bb(spot.stack)} more to win a pot of ${bb(spot.pot)}, and mostly the very best hands will call.`);
  }
  return out;
}

/** The probabilities behind the best choice, besides the win/need bar. */
function facts(spot, a) {
  const facingBet = spot.toCall > 0 && spot.type !== 'open';
  if (facingBet && a.best.kind !== 'raise') return [];
  const raise = a.best.foldChance != null ? a.best : a.options.find((o) => o.id === 'raise');
  const list = [];
  if (spot.type === 'betOrCheck') list.push(['Your hand wins', pct(a.equity)]);
  const who = spot.type === 'open' ? 'Everyone folds' : 'They fold';
  list.push([raise.to >= A.STACK ? `${who} to an all-in` : `${who} to ${bb(raise.to)}`, pct(raise.foldChance)]);
  list.push(['You win when called', pct(raise.equityWhenCalled)]);
  return list;
}

/** `real` appears only when the raw chance looks good enough but folding is still right. */
function winBar(spot, a) {
  if (spot.type === 'open' || !(spot.toCall > 0)) return null;
  const misleading = a.best.kind === 'fold' && a.equity >= a.needed - 0.005;
  return {
    text: `You need to win about ${pct(a.needed)} of the time to call profitably; your hand wins about ${pct(a.equity)}.`,
    win: a.equity, need: a.needed, real: misleading ? a.equity * a.share : null,
  };
}

export function explain(spot, analysis, choiceId) {
  const choice = analysis.options.find((o) => o.id === choiceId);
  const why = { open: whyOpen, betOrCheck: whyBetOrCheck }[spot.type] || whyFacing;
  return {
    grade: choice.grade,
    headline: headline(analysis, choice),
    why: why(spot, analysis),
    cost: costLine(analysis, choice),
    handNow: spot.street === 'flop' ? `You have ${describeFlop(spot.hole, spot.board).text}.` : '',
    bar: winBar(spot, analysis),
    facts: facts(spot, analysis),
    options: analysis.options.map((o) => ({
      label: optionLabel(o), value: signed(o.value), isBest: o === analysis.best, isChoice: o === choice,
    })),
    assumption: `Assuming ${assumption(spot)}.`,
    notes: notes(spot, analysis, choice),
  };
}
