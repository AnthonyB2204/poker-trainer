// Score keeping. Each answer is one small record; every statistic is worked out from the list.
const KEY = 'poker-trainer:v1';
const KEEP = 5000;
const SESSION_GAP = 60 * 60 * 1000; // an hour away starts a new session

export const makeRecord = (spot, analysis, choiceId, now = Date.now()) => {
  const choice = analysis.options.find((o) => o.id === choiceId);
  return {
    t: now, street: spot.street, type: spot.type, grade: choice.grade,
    did: choice.kind, best: analysis.best.kind, loss: Math.round(choice.loss * 100) / 100,
  };
};

const isGood = (r) => r.grade === 'optimal' || r.grade === 'good';

export function tally(records) {
  const good = records.filter(isGood).length;
  return { hands: records.length, good, accuracy: records.length ? good / records.length : null };
}

export function currentSession(records, now = Date.now()) {
  let start = records.length;
  let last = now;
  while (start > 0 && last - records[start - 1].t < SESSION_GAP) last = records[--start].t;
  return records.slice(start);
}

export function streak(records) {
  let n = 0;
  while (n < records.length && isGood(records[records.length - 1 - n])) n++;
  return n;
}

export function groupBy(records, field) {
  const out = {};
  for (const r of records) (out[r[field]] ??= []).push(r);
  return Object.fromEntries(Object.entries(out).map(([k, list]) => [k, tally(list)]));
}

const LEAKS = {
  'call>fold': 'Calling when folding is better',
  'raise>fold': 'Raising when folding is better',
  'fold>call': 'Folding when calling is better',
  'fold>raise': 'Folding when raising is better',
  'call>raise': 'Just calling when raising is better',
  'raise>call': 'Raising when calling is better',
  'check>bet': 'Checking when betting is better',
  'bet>check': 'Betting when checking is better',
  size: 'Choosing the wrong bet size',
};

/** The most common kind of mistake, once there are enough of them to mean something. */
export function biggestLeak(records) {
  const counts = {};
  for (const r of records) {
    if (isGood(r)) continue;
    const key = r.did === r.best ? 'size' : `${r.did}>${r.best}`;
    counts[key] = (counts[key] || 0) + 1;
  }
  const [key, times] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] || [];
  return times >= 3 ? { text: LEAKS[key], times } : null;
}

// Storage can be unavailable (private browsing) or damaged; the trainer still works without it.
export function load(storage) {
  try {
    const data = JSON.parse(storage.getItem(KEY));
    return Array.isArray(data) ? data.filter((r) => r && typeof r.t === 'number' && r.grade) : [];
  } catch {
    return [];
  }
}

export function save(storage, records) {
  try {
    storage.setItem(KEY, JSON.stringify(records.slice(-KEEP)));
    return true;
  } catch {
    return false;
  }
}
