// Chappy's Euchre – settings and lifetime record, saved on this device only.
// Keys are the same ones the single-file version used, so nobody loses their settings or record.

function get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
function set(key, val) { try { localStorage.setItem(key, String(val)); } catch (e) { /* storage blocked: keep going */ } }

export const SIZES = [['', 'Normal'], ['size-l', 'Large'], ['size-xl', 'Murphy size']];

/** Current settings. Change them with setSetting so they're saved. */
export const prefs = {
  speed: parseFloat(get('euchre-speed')) || 1,
  soundOn: get('euchre-sound') !== '0',
  hintsOn: get('euchre-hints2') === '1',
  stickDealer: get('euchre-stick') !== '0',
  blindJack: get('euchre-blindjack') === '1',
  cardSize: Math.min(2, parseInt(get('euchre-size'), 10) || 0),
};

const KEYS = {
  speed: 'euchre-speed', soundOn: 'euchre-sound', hintsOn: 'euchre-hints2',
  stickDealer: 'euchre-stick', blindJack: 'euchre-blindjack', cardSize: 'euchre-size',
};

export function setSetting(name, value) {
  prefs[name] = value;
  set(KEYS[name], typeof value === 'boolean' ? (value ? '1' : '0') : value);
}

/* ---------- lifetime record ---------- */
const LT_KEY = 'euchre-lifetime';
const EMPTY = () => ({ games: 0, wins: 0, streak: 0, bestStreak: 0, hands: 0, tricks: 0, euchredThem: 0, gotEuchred: 0, youCalled: 0, youMade: 0, reneges: 0, mistakes: 0, grades: {} });

/** The saved record, or null if this browser blocks storage. */
export function loadLifetime() {
  try { return Object.assign(EMPTY(), JSON.parse(localStorage.getItem(LT_KEY) || '{}')); } catch (e) { return null; }
}

/** Add one finished game. stats: the game's G.stats; mistakes: number of mistakes; gradeLetter: 'A+'…'F'. */
export function recordLifetime({ won, stats, mistakes, gradeLetter }) {
  const L = loadLifetime(); if (!L) return;
  L.games++;
  if (won) { L.wins++; L.streak++; L.bestStreak = Math.max(L.bestStreak, L.streak); } else L.streak = 0;
  for (const k of ['hands', 'tricks', 'euchredThem', 'gotEuchred', 'youCalled', 'youMade', 'reneges']) L[k] += stats[k] || 0;
  L.mistakes += mistakes;
  L.grades[gradeLetter] = (L.grades[gradeLetter] || 0) + 1;
  set(LT_KEY, JSON.stringify(L));
}

export function resetLifetime() { try { localStorage.removeItem(LT_KEY); } catch (e) { /* ignore */ } }
