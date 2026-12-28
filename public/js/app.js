// The user interface: draws the table, takes the decision, shows the grade.
import { rankOf, suitOf, RANKS } from './cards.js';
import { POSITIONS, BLIND } from './assumptions.js';
import { dealSpot } from './spots.js';
import { analyze } from './analyze.js';
import { explain, story, optionLabel, bb, pct, TYPE_NAME } from './explain.js';
import * as P from './progress.js';

const $ = (id) => document.getElementById(id);
const el = (tag, className, ...children) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== ''));
  return node;
};

const SUIT = [['♣', 'clubs'], ['♦', 'diamonds'], ['♥', 'hearts'], ['♠', 'spades']];
const RANK_NAME = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king', 'ace'];
const SEAT_LABEL = { UTG: 'First', HJ: 'Middle', CO: 'Cutoff', BTN: 'Button', SB: 'Small blind', BB: 'Big blind' };
const GRADE_LABEL = { optimal: 'Optimal', good: 'Good', mistake: 'Mistake', blunder: 'Blunder' };
const KEYS = { fold: 'F', check: 'C', call: 'C', raise: 'R', raiseBig: 'T' };

let storage = null;
try { storage = window.localStorage; } catch { /* blocked: play on without saving */ }

let records = storage ? P.load(storage) : [];
let spot = null;
let analysis = null;
let answered = false;
let shownAt = 0;

function cardView(card) {
  const [symbol, suit] = SUIT[suitOf(card)];
  const rank = RANKS[rankOf(card)] === 'T' ? '10' : RANKS[rankOf(card)];
  const view = el('div', `card ${suit === 'hearts' || suit === 'diamonds' ? 'red' : 'black'}`, el('span', 'rank', rank), el('span', 'suit', `${symbol}\uFE0E`));
  view.setAttribute('role', 'img');
  view.setAttribute('aria-label', `${RANK_NAME[rankOf(card)]} of ${suit}`);
  return view;
}

/** Who is still in, and the chips in front of each seat. */
function seatState(pos) {
  const isHero = pos === spot.hero;
  const isVillain = pos === spot.villain;
  const before = POSITIONS.indexOf(pos) < POSITIONS.indexOf(spot.hero);
  let folded = !isHero && !isVillain;
  let chips = 0;
  if (spot.street === 'flop') chips = isVillain ? spot.villainIn : 0;
  else {
    chips = BLIND[pos] || 0;
    if (isHero) chips = spot.heroIn;
    if (isVillain) chips = spot.villainIn;
    if (spot.type === 'open') folded = before;
  }
  return { isHero, isVillain, folded, chips };
}

function drawTable() {
  const table = $('table');
  const heroIndex = POSITIONS.indexOf(spot.hero);
  const seats = POSITIONS.map((_, i) => {
    const pos = POSITIONS[(heroIndex + i) % POSITIONS.length];
    const { isHero, isVillain, folded, chips } = seatState(pos);
    const state = folded ? 'folded' : isVillain ? 'villain' : isHero ? 'hero' : '';
    const seat = el('div', `seat seat-${i} ${state}`,
      el('span', 'name', isHero ? 'You' : SEAT_LABEL[pos]),
      el('span', 'sub', isHero ? SEAT_LABEL[pos] : folded ? 'folded' : isVillain ? 'opponent' : 'to act'));
    if (pos === 'BTN') {
      const dealer = el('span', 'dealer', 'D');
      dealer.title = 'Dealer button';
      seat.append(dealer);
    }
    const bet = chips ? el('span', `chips chips-${i}`, bb(chips)) : null;
    return [seat, bet];
  }).flat().filter(Boolean);

  const middle = el('div', 'middle');
  if (spot.board.length) middle.append(el('div', 'board', ...spot.board.map(cardView)));
  middle.append(el('div', 'pot', `Pot ${bb(spot.pot)}`));
  table.className = `table ${spot.street}`;
  table.replaceChildren(el('div', 'felt'), ...seats, middle);
}

function drawChoices() {
  const buttons = spot.options.map((option) => {
    const button = el('button', `choice ${option.kind}`, el('span', '', optionLabel(option)), el('kbd', '', KEYS[option.id]));
    button.type = 'button';
    button.addEventListener('click', () => answer(option.id));
    return button;
  });
  $('panel').className = 'panel';
  $('panel').replaceChildren(el('h2', '', 'What do you do?'), el('div', `choices n${buttons.length}`, ...buttons));
}

function winBar({ win, need, real }) {
  const shown = real ?? win;
  const fill = el('div', `fill ${shown >= need ? 'enough' : 'short'}`);
  fill.style.width = pct(shown);
  const mark = el('div', 'mark');
  mark.style.left = pct(need);
  const track = el('div', 'track', fill, mark);
  track.setAttribute('aria-hidden', 'true');
  return el('div', 'winbar',
    el('p', 'winbar-row', el('span', '', real === null ? 'Your hand wins ' : 'In practice, worth ', el('strong', '', pct(shown))), el('span', '', 'You need ', el('strong', '', pct(need)))),
    track);
}

function valueTable(options) {
  const body = el('tbody');
  for (const o of options) {
    const tags = [o.isBest && 'best', o.isChoice && 'you'].filter(Boolean);
    body.append(el('tr', tags.join(' '),
      el('th', '', o.label, ...tags.map((t) => el('span', `tag ${t}`, t === 'best' ? 'Best' : 'Your pick'))),
      el('td', '', `${o.value} BB`)));
  }
  return el('table', 'values', el('caption', '', 'What each choice is worth on average, compared with giving up the hand'), body);
}

function drawFeedback(e) {
  const heading = el('h2', 'verdict', el('span', `badge ${e.grade}`, GRADE_LABEL[e.grade]), el('span', '', e.headline));
  heading.tabIndex = -1;
  const next = el('button', 'primary next', el('span', '', 'Next hand'), el('kbd', '', 'Enter'));
  next.type = 'button';
  next.addEventListener('click', deal);

  const details = el('div', 'details', valueTable(e.options),
    el('p', 'assume', e.assumption),
    ...e.notes.map((n) => el('p', 'note', n)),
    el('p', 'luck', 'You are graded on the decision, not on how the cards fall.'));
  const facts = e.facts && el('dl', 'facts', ...e.facts.map(([k, v]) => el('div', '', el('dt', '', k), el('dd', '', v))));

  $('panel').className = `panel answered ${e.grade}`;
  $('panel').replaceChildren(heading,
    el('div', 'main-why', el('p', 'why', e.handNow ? `${e.handNow} ` : '', e.why), e.cost ? el('p', 'cost', e.cost) : null, e.bar ? winBar(e.bar) : facts),
    details, el('div', 'next-row', next));
  heading.focus({ preventScroll: true });
  if ($('panel').getBoundingClientRect().top > window.innerHeight * 0.45) {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('panel').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }
}

function drawScore() {
  const session = P.currentSession(records);
  const { hands, good } = P.tally(session);
  const run = P.streak(session);
  $('score').textContent = hands ? `${good} of ${hands} good this session${run >= 3 ? `, ${run} in a row` : ''}` : 'New session';
}

function deal() {
  if (answered && performance.now() - shownAt < 350) return; // ignore an accidental double tap
  spot = dealSpot();
  analysis = null;
  answered = false;
  drawTable();
  $('hole').replaceChildren(...[...spot.hole].sort((a, b) => b - a).map(cardView));
  $('story').replaceChildren(...story(spot).map((line) => el('p', '', line)));
  drawChoices();
  window.scrollTo(0, 0);
  // Work out the answer while the player is thinking, so the grade appears instantly.
  const current = spot;
  setTimeout(() => { if (spot === current && !analysis) analysis = analyze(current); }, 60);
}

function answer(id) {
  if (answered || !spot.options.some((o) => o.id === id)) return;
  answered = true;
  shownAt = performance.now();
  analysis = analysis || analyze(spot);
  records.push(P.makeRecord(spot, analysis, id));
  if (storage) P.save(storage, records);
  drawFeedback(explain(spot, analysis, id));
  drawScore();
}

function statTable(title, groups, names) {
  const body = el('tbody');
  for (const [key, name] of Object.entries(names)) {
    const t = groups[key];
    if (!t) continue;
    const fill = el('div', 'fill');
    fill.style.width = pct(t.accuracy);
    body.append(el('tr', '', el('th', '', name), el('td', 'meter', el('div', 'track', fill)), el('td', 'num', pct(t.accuracy)), el('td', 'num dim', `${t.hands} hand${t.hands === 1 ? '' : 's'}`)));
  }
  return el('table', 'stats', el('caption', '', title), body);
}

function drawProgress() {
  const body = $('progress-body');
  if (!records.length) {
    body.replaceChildren(el('p', '', 'Play a few hands and your results will show up here.'));
    return;
  }
  const all = P.tally(records);
  const session = P.tally(P.currentSession(records));
  const leak = P.biggestLeak(records.slice(-200));
  const summary = `All time: ${pct(all.accuracy)} good or optimal over ${all.hands} hand${all.hands === 1 ? '' : 's'}.`
    + (session.hands ? ` This session: ${pct(session.accuracy)} over ${session.hands}.` : '');
  const reset = el('button', 'quiet danger', 'Erase my progress');
  reset.type = 'button';
  let armed = false;
  reset.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      reset.textContent = 'Tap again to erase everything';
      return;
    }
    records = [];
    if (storage) P.save(storage, records);
    drawScore();
    drawProgress();
  });
  body.replaceChildren(...[
    el('p', '', summary),
    leak && el('p', 'leak', el('strong', '', 'Work on this: '), `${leak.text} (${leak.times} times in your last ${Math.min(200, records.length)} hands).`),
    statTable('By street', P.groupBy(records, 'street'), { preflop: 'Before the flop', flop: 'On the flop' }),
    statTable('By type of decision', P.groupBy(records, 'type'), TYPE_NAME),
    reset,
  ].filter(Boolean));
}

document.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || document.querySelector('dialog[open]')) return;
  const key = event.key.toLowerCase();
  if (answered) {
    // Enter on a focused button already clicks it.
    if (key === 'n' || ((key === 'enter' || key === ' ') && !event.target.closest('button'))) {
      event.preventDefault();
      deal();
    }
    return;
  }
  const option = spot.options.find((o) => KEYS[o.id].toLowerCase() === key);
  if (option) {
    event.preventDefault();
    answer(option.id);
  }
});

// Focus the title, not the button at the bottom, so the window opens at the top.
function openDialog(id) {
  $(id).showModal();
  $(`${id}-title`).focus();
  $(id).scrollTop = 0;
}

$('open-help').addEventListener('click', () => openDialog('help'));
$('open-progress').addEventListener('click', () => { drawProgress(); openDialog('progress'); });

drawScore();
deal();
if (!records.length) openDialog('help');
