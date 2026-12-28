// Describes what a hand has on the flop: made hand, draw, and a rough strength bucket.
import { rankOf, suitOf } from './cards.js';
import { evaluate, categoryOf, straightHigh, CATEGORY } from './evaluator.js';

const NAMES = ['twos', 'threes', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines', 'tens', 'jacks', 'queens', 'kings', 'aces'];
const ONE = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];

const maskOf = (cards) => cards.reduce((m, c) => m | (1 << rankOf(c)), 0);

function straightOutRanks(hole, board) {
  const all = maskOf([...hole, ...board]);
  const boardMask = maskOf(board);
  let ranks = 0;
  for (let r = 0; r < 13; r++) {
    const bit = 1 << r;
    if (all & bit) continue;
    // It must be our cards that make the straight, not a straight on the board.
    if (straightHigh(all | bit) >= 0 && straightHigh(all | bit) > straightHigh(boardMask | bit)) ranks++;
  }
  return ranks;
}

/**
 * bucket is one of:
 *   monster  two pair or better, using our own cards
 *   strong   overpair or top pair
 *   medium   any smaller pair
 *   draw     flush draw or open-ended straight draw (with or without a small pair)
 *   weak     inside straight draw, or two cards above the board
 *   air      nothing yet
 */
export function describeFlop(hole, board) {
  const [r1, r2] = hole.map(rankOf);
  const pocketPair = r1 === r2;
  const boardRanks = [...new Set(board.map(rankOf))].sort((x, y) => y - x);
  const boardPaired = boardRanks.length === 2;
  const boardTrips = boardRanks.length === 1;
  const category = categoryOf(evaluate([...hole, ...board]));

  let made = null;
  let bucket = null;
  if (category === CATEGORY.STRAIGHT_FLUSH) [made, bucket] = ['a straight flush', 'monster'];
  else if (category === CATEGORY.QUADS) {
    const usesHole = !boardTrips || boardRanks.includes(r1) || boardRanks.includes(r2);
    if (usesHole) [made, bucket] = ['four of a kind', 'monster'];
  } else if (category === CATEGORY.FULL_HOUSE) [made, bucket] = ['a full house', 'monster'];
  else if (category === CATEGORY.FLUSH) [made, bucket] = ['a flush', 'monster'];
  else if (category === CATEGORY.STRAIGHT) [made, bucket] = ['a straight', 'monster'];
  else if (category === CATEGORY.TRIPS && !boardTrips) {
    [made, bucket] = [`three ${NAMES[pocketPair ? r1 : boardRanks.includes(r1) ? r1 : r2]}`, 'monster'];
  } else if (category === CATEGORY.TWO_PAIR && !boardPaired) [made, bucket] = ['two pair', 'monster'];
  else if (pocketPair && !boardTrips) {
    if (r1 > boardRanks[0]) [made, bucket] = [`an overpair (${NAMES[r1]}, higher than every card on the board)`, 'strong'];
    else [made, bucket] = [`a pair of ${NAMES[r1]}, with higher cards on the board`, 'medium'];
  } else if (!boardTrips) {
    const paired = boardRanks.includes(r1) ? r1 : boardRanks.includes(r2) ? r2 : -1;
    if (paired >= 0) {
      const kicker = paired === r1 ? r2 : r1;
      const place = boardRanks.indexOf(paired);
      if (place === 0) {
        const quality = kicker >= 8 ? 'a good' : 'a weak';
        [made, bucket] = [`top pair (${NAMES[paired]}) with ${quality} side card`, 'strong'];
      } else {
        const name = place === boardRanks.length - 1 ? 'bottom pair' : 'middle pair';
        [made, bucket] = [`${name} (${NAMES[paired]})`, 'medium'];
      }
    }
  }

  let draw = null;
  if (bucket !== 'monster') {
    const suits = [0, 0, 0, 0];
    for (const c of [...hole, ...board]) suits[suitOf(c)]++;
    const flushDraw = hole.some((c) => suits[suitOf(c)] === 4);
    const outs = straightOutRanks(hole, board);
    if (flushDraw) draw = outs ? 'a flush draw and a straight draw' : 'a flush draw';
    else if (outs >= 2) draw = 'an open straight draw';
    else if (outs === 1) draw = 'an inside straight draw';
    if (flushDraw || outs >= 2) {
      if (bucket !== 'strong') bucket = 'draw';
    } else if (outs === 1 && !bucket) bucket = 'weak';
  }
  if (!bucket) {
    const overcards = Math.min(r1, r2) > boardRanks[0];
    bucket = overcards ? 'weak' : 'air';
    if (overcards) made = 'no pair, but two cards higher than the board';
  }

  const nothing = `no pair, just ${ONE[Math.max(r1, r2)] === 'ace' || ONE[Math.max(r1, r2)] === 'eight' ? 'an' : 'a'} ${ONE[Math.max(r1, r2)]} high`;
  let text = made || (draw ? '' : nothing);
  if (draw) text = text ? `${text}, plus ${draw}` : `${draw}, no pair yet`;
  return { bucket, draw, text };
}
