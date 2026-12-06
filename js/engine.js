// Chappy's Euchre – rules engine.
// Pure game rules: no screen, sound or storage code, so it can be unit-tested and reused (app, multiplayer).

export const SUITS = ['S', 'H', 'C', 'D'];
export const RANKS = ['9', '10', 'J', 'Q', 'K', 'A'];
export const SYM = { S: '♠︎', H: '♥︎', D: '♦︎', C: '♣︎' };
export const SNAME = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' };
export const SAME = { S: 'C', C: 'S', H: 'D', D: 'H' }; // same-color suit (for the left bower)
export const NAMES = ['You', 'Lefty', 'Chappy', 'Righty'];   // seats: 0 you (south), 1 west, 2 Chappy (north), 3 east
export const ALL = [];
for (const s of SUITS) for (const r of RANKS) ALL.push({ r, s, id: r + s });

export const isRed = s => s === 'H' || s === 'D';
export const isRight = (c, T) => c.r === 'J' && c.s === T;
export const isLeft = (c, T) => c.r === 'J' && c.s === SAME[T];
/** The suit a card belongs to once trump is set (the left bower counts as trump). */
export const effSuit = (c, T) => (T && isLeft(c, T) ? T : c.s);
export const who = s => (s === 0 ? 'You' : NAMES[s]);

/** How strong a card is in the current trick: higher wins. */
export function power(c, T, led) {
  if (T) {
    if (isRight(c, T)) return 100;
    if (isLeft(c, T)) return 99;
    if (c.s === T) return 80 + RANKS.indexOf(c.r);
  }
  if (c.s === led) return 60 + RANKS.indexOf(c.r);
  return RANKS.indexOf(c.r);
}

/** Cards a player may play: must follow the led suit if they can. */
export function legal(hand, led, T) {
  if (!led) return hand.slice();
  const f = hand.filter(c => effSuit(c, T) === led);
  return f.length ? f : hand.slice();
}

/** The play currently winning a trick: [{seat, card}, ...] */
export function winningOf(trick, T) {
  const led = effSuit(trick[0].card, T);
  let best = trick[0];
  for (const t of trick) if (power(t.card, T, led) > power(best.card, T, led)) best = t;
  return best;
}

export function cardName(c) {
  const r = { J: 'Jack', A: 'Ace', K: 'King', Q: 'Queen' }[c.r] || c.r;
  return `${r} of ${SNAME[c.s]}`;
}

export function removeCard(hand, c) {
  const i = hand.findIndex(x => x.id === c.id);
  if (i >= 0) hand.splice(i, 1);
}

export function newDeck(rng = Math.random) {
  const d = ALL.map(c => ({ ...c }));
  for (let i = d.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}

/** Sort a hand for display: trump first, alternating colors, high to low. */
export function sortHand(hand, T) {
  let order = ['S', 'H', 'C', 'D'];
  if (T) { const opp = SUITS.filter(s => isRed(s) !== isRed(T)); order = [T, opp[0], SAME[T], opp[1]]; }
  hand.sort((a, b) => {
    const sa = order.indexOf(effSuit(a, T)), sb = order.indexOf(effSuit(b, T));
    if (sa !== sb) return sa - sb;
    return power(b, T, effSuit(b, T)) - power(a, T, effSuit(a, T));
  });
  return hand;
}

/**
 * Points for a finished hand.
 * makerTeam: 0 (you & Chappy) or 1 (Lefty & Righty); tricks: [us, them]; renegeSeat: seat that reneged or -1.
 * Returns {team, pts, kind} where kind is made | march | alone_sweep | euchred | renege.
 */
export function scoreHand({ makerTeam, alone, tricks, renegeSeat = -1 }) {
  if (renegeSeat >= 0) return { team: 1 - (renegeSeat % 2), pts: alone ? 4 : 2, kind: 'renege' };
  const made = tricks[makerTeam];
  if (made === 5) return { team: makerTeam, pts: alone ? 4 : 2, kind: alone ? 'alone_sweep' : 'march' };
  if (made >= 3) return { team: makerTeam, pts: 1, kind: 'made' };
  return { team: 1 - makerTeam, pts: 2, kind: 'euchred' };
}

/** A fresh game state. Plain data only. */
export function createState() {
  return {
    gen: 0, scores: [0, 0], dealer: 0, handNo: 0,
    hands: [[], [], [], []], up: null, upGone: false,
    trump: null, maker: -1, alone: false, sitOut: -1,
    trick: [], tricks: [0, 0], played: new Set(),
    phase: '', turn: -1, winSeat: -1, reveal: false, renege: null,
    bubbles: {}, status: '', result: '', waiting: null, aloneToggle: false, animId: null,
    cur: null, lastHand: null,
    log: [], stats: null,
  };
}

export function freshStats() {
  return { decisions: 0, tricks: 0, hands: 0, teamCalled: 0, teamMade: 0, youCalled: 0, youMade: 0, euchredThem: 0, gotEuchred: 0, reneges: 0 };
}
