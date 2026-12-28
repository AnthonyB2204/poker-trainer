import assert from 'node:assert/strict';
import { tally, currentSession, streak, groupBy, biggestLeak, load, save } from '../public/js/progress.js';

const rec = (t, grade, did = 'call', best = 'fold', street = 'flop') => ({ t, grade, did, best, street, type: 'facingBet', loss: 0 });

await test('accuracy, streak and groups', () => {
  const list = [rec(1, 'blunder'), rec(2, 'good'), rec(3, 'optimal', 'fold', 'fold', 'preflop')];
  assert.deepEqual(tally(list), { hands: 3, good: 2, accuracy: 2 / 3 });
  assert.equal(tally([]).accuracy, null);
  assert.equal(streak(list), 2);
  assert.equal(groupBy(list, 'street').flop.hands, 2);
});

await test('an hour away starts a new session', () => {
  const hour = 3600000;
  const list = [rec(0, 'good'), rec(5 * hour, 'good'), rec(5.5 * hour, 'good')];
  assert.equal(currentSession(list, 5.6 * hour).length, 2);
  assert.equal(currentSession(list, 9 * hour).length, 0);
});

await test('a leak needs three examples', () => {
  const two = [rec(1, 'mistake'), rec(2, 'mistake')];
  assert.equal(biggestLeak(two), null);
  assert.equal(biggestLeak([...two, rec(3, 'blunder')]).text, 'Calling when folding is better');
});

await test('storage survives round trips, damage and being blocked', () => {
  const box = {};
  const storage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } };
  assert.deepEqual(load(storage), []);
  save(storage, [rec(1, 'good')]);
  assert.equal(load(storage).length, 1);
  assert.deepEqual(load({ getItem: () => '{broken' }), []);
  assert.deepEqual(load({ getItem: () => { throw new Error('blocked'); } }), []);
  assert.equal(save({ setItem: () => { throw new Error('full'); } }, []), false);
});
