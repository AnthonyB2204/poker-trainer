// Turns a spot and its analysis into plain English. No UI code here, so it can be tested.
import { rankOf } from './cards.js';
import * as A from './assumptions.js';
import { describeFlop } from './flop.js';

export const bb = (n) => `${Number(n.toFixed(1))}\u00A0BB`; // never split across lines
export const pct = (x) => `${Math.round(x * 100)}%`;
const upper = (s) => s[0].toUpperCase() + s.slice(1);
const signed = (n) => (Math.abs(n) < 0.05 ? '0' : `${n > 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}`);
const WHERE = { HJ: 'in middle position', CO: 'in the cutoff', BTN: 'on the Button', SB: 'in the small blind' };
const seat = (pos) => A.POSITION_NAME[pos];
const opponentLower = (pos) => (pos === 'HJ' ? 'the player in middle position' : seat(pos));
const opponent = (pos) => (pos === 'UTG' ? 'The first player' : pos === 'HJ' ? 'The player in middle position' : upper(seat(pos)));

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
      return [`${them} raises to ${bb(spot.villainIn)}. Everyone else folds.`, `It costs you ${bb(spot.toCall)} to call.`];
    case 'vsReraise':
      return [`You raised to ${bb(spot.heroIn)}. ${them} re-raises to ${bb(spot.villainIn)}, and everyone else folds.`, `It costs you ${bb(spot.toCall)} more to call.`];
    case 'facingBet':
      return [
        `${them} raised before the flop and you called.`,
        `${spot.heroLast ? 'Now they bet' : 'You check, and they bet'} ${bb(spot.toCall)} into a pot of ${bb(spot.potBefore)}.`,
      ];
    default:
      return [
        'You raised before the flop and the big blind called.',
        spot.heroLast ? `They check to you. The pot is ${bb(spot.pot)}.` : `You act first. The pot is ${bb(spot.pot)}.`,
      ];
  }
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

function whyFacing(spot, a) {
  const need = pct(a.needed);
  const win = pct(a.equity);
  const odds = `You need to win about ${need} of the time to call profitably; your hand wins about ${win}.`;
  const { best } = a;
  if (best.kind === 'fold') {
    if (a.equity < a.needed - 0.005) return `${odds} That is not enough.`;
    const reason = spot.heroLast
      ? 'this hand often has to give up when more betting comes'
      : 'you act first on every later street, and this hand often has to give up when more betting comes';
    return `${odds} That looks like enough, but ${reason}, so in practice it is worth only about ${pct(a.equity * a.share)}.`;
  }
  if (best.kind === 'call') {
    const raise = a.options.find((o) => o.kind === 'raise');
    const enough = a.equity >= a.needed
      ? 'So calling makes money.'
      : 'That is a little short, but you win extra chips when you hit your hand, which makes up the difference.';
    const noRaise = raise.equityWhenCalled < 0.5
      ? `Raising is worse because mostly better hands would call: you would win only about ${pct(raise.equityWhenCalled)} of those.`
      : 'Raising is not as good because it chases away the weaker hands you want to keep in.';
    return `${odds} ${enough} ${noRaise}`;
  }
  if (best.equityWhenCalled >= 0.5) {
    return `Your hand is strong enough to raise for value: even when they call, you win about ${pct(best.equityWhenCalled)} of the time, so you want more money in the pot now.`;
  }
  return `A raise can win in two ways: they fold about ${pct(best.foldChance)} of the time, and when they call you still win about ${pct(best.equityWhenCalled)}.`;
}

function whyOpen(spot, a) {
  const raise = a.options.find((o) => o.id === 'raise');
  const { best } = a;
  const called = pct(raise.equityWhenCalled);
  const folds = pct(raise.foldChance);
  const behind = A.POSITIONS.length - 1 - A.POSITIONS.indexOf(spot.hero);
  if (best.kind === 'fold') {
    return `With ${behind} player${behind > 1 ? 's' : ''} still to act, a raise gets through only about ${folds} of the time. When the big blind calls, this hand wins just ${called}, and it is hard to play well after the flop.`;
  }
  if (best.kind === 'call') {
    return 'You already have half a blind in, so seeing a flop is cheap. The hand is worth that price but not quite strong enough to raise.';
  }
  return `Raising gives you two ways to win: everyone folds about ${pct(best.foldChance)} of the time, and when the big blind calls you still win about ${pct(best.equityWhenCalled)}.`;
}

function whyBetOrCheck(spot, a) {
  const { best } = a;
  if (best.kind === 'check') {
    const bet = a.options.find((o) => o.id === 'raise');
    const ending = spot.heroLast ? 'Checking lets you see the next card for free.' : 'Checking keeps the pot small.';
    return bet.equityWhenCalled < 0.5
      ? `If you bet, mostly better hands call: you would win only about ${pct(bet.equityWhenCalled)} of those. ${ending}`
      : `Your hand is decent but not strong enough to want a big pot, and a bet mainly chases away hands you already beat. ${ending}`;
  }
  if (best.equityWhenCalled >= 0.55 && ['draw', 'weak', 'air'].includes(a.mine.bucket)) {
    return `You win about ${pct(best.equityWhenCalled)} of the time even when they call, because so many cards can still help you, and they fold about ${pct(best.foldChance)}. Betting builds a pot you will often win.`;
  }
  if (best.equityWhenCalled >= 0.55) {
    return `You are usually ahead: even when they call, you win about ${pct(best.equityWhenCalled)} of the time. Betting gets paid by weaker hands and makes draws pay to continue.`;
  }
  const breakEven = best.to / (spot.pot + best.to);
  if (best.foldChance > breakEven) {
    return `Betting ${bb(best.to)} to win ${bb(spot.pot)} only has to work ${pct(breakEven)} of the time, and they fold about ${pct(best.foldChance)}.`;
  }
  return `They fold about ${pct(best.foldChance)} of the time, and when they call you still win about ${pct(best.equityWhenCalled)}. Together that beats checking.`;
}

function headline(a, choice) {
  const { best } = a;
  if (choice === best) return `${upper(doing(best))} is the best play.`;
  if (choice.grade === 'optimal') return `${upper(doing(choice))} is as good as anything here.`;
  const sameIdea = choice.kind === best.kind;
  if (sameIdea) return `Right idea, but ${doing(best)} is better.`;
  if (choice.grade === 'good') return `Fine, though ${doing(best)} is slightly better.`;
  return `${upper(doing(best))} is better here.`;
}

function costLine(a, choice) {
  if (choice === a.best) return '';
  if (choice.grade === 'optimal') return `It is about even with ${doing(a.best)}, so either is fine.`;
  return `On average, ${doing(choice)} costs you about ${Math.max(0.1, choice.loss).toFixed(1)} BB compared with ${doing(a.best)}.`;
}

function notes(spot, a, choice) {
  const out = [];
  if (spot.type === 'open' && choice.kind === 'call' && a.best.kind !== 'call') {
    out.push('Just calling gives you no chance to win the pot right away, and lets other players in cheaply.');
  }
  if (spot.type === 'open' || spot.type === 'vsOpen') out.push(A.POSITION_NOTE[spot.hero]);
  if (spot.type !== 'open') {
    out.push(spot.heroLast
      ? 'Position helps you: you act after them on every street, so you see what they do first.'
      : 'Position hurts you: you act before them on every street, so you decide with less information.');
  }
  const [r1, r2] = spot.hole.map(rankOf);
  if (spot.street === 'preflop' && spot.type !== 'open' && r1 === r2 && r1 <= 7 && a.best.kind === 'call') {
    out.push('You both have 100 BB, which is deep. If you flop three of a kind (about 1 time in 8), you can win a big pot.');
  }
  if (choice.to >= A.STACK && a.best !== choice) {
    out.push(`Going all-in risks 100 BB to win a pot of ${bb(spot.pot)}. Mostly the very best hands will call you.`);
  }
  return out;
}

/** The two or three headline numbers for this decision. */
function facts(spot, a) {
  if (a.needed !== null && spot.type !== 'open') return null; // shown as the win/need bar instead
  const raise = a.best.foldChance != null ? a.best : a.options.find((o) => o.id === 'raise');
  const list = [];
  if (spot.type === 'betOrCheck') list.push(['Your hand wins', pct(a.equity)]);
  list.push([`${spot.type === 'open' ? 'Everyone folds' : 'They fold'} to ${bb(raise.to)}`, pct(raise.foldChance)]);
  list.push(['You win when called', pct(raise.equityWhenCalled)]);
  return list;
}

/** `real` appears only when the raw chance looks good enough but folding is still right. */
function winBar(a) {
  const misleading = a.best.kind === 'fold' && a.equity >= a.needed - 0.005;
  return { win: a.equity, need: a.needed, real: misleading ? a.equity * a.share : null };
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
    bar: facts(spot, analysis) ? null : winBar(analysis),
    facts: facts(spot, analysis),
    options: analysis.options.map((o) => ({
      label: optionLabel(o), value: signed(o.value), isBest: o === analysis.best, isChoice: o === choice,
    })),
    assumption: `Assuming ${assumption(spot)}.`,
    notes: notes(spot, analysis, choice),
  };
}
