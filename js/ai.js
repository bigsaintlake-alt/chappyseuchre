// Chappy's Euchre – computer players (Chappy, Lefty, Righty).
// Decisions only: every function takes the game state G and returns a choice. No screen code.
import { SUITS, RANKS, ALL, effSuit, power, legal, winningOf, isRight, isLeft } from './engine.js';

/** Rough value of one card if `T` is trump. */
export function cardVal(c, T) {
  if (effSuit(c, T) === T) {
    if (isRight(c, T)) return 3.2;
    if (isLeft(c, T)) return 2.6;
    return { A: 2, K: 1.7, Q: 1.5, '10': 1.3, '9': 1.2 }[c.r];
  }
  return c.r === 'A' ? 1 : c.r === 'K' ? 0.35 : 0;
}

/** Rough strength of a hand if `T` is trump (about 7 is worth calling, 11.5+ can go alone). */
export function strength(hand, T) {
  let s = 0, nT = 0; const off = new Set();
  for (const c of hand) { s += cardVal(c, T); if (effSuit(c, T) === T) nT++; else off.add(c.s); }
  if (nT >= 2) s += (3 - off.size) * 0.6; // being short in a suit lets you trump in
  return s;
}

/** Is `hand` good enough to go alone with `T` as trump? 'good' | 'risky' | 'bad'.
 *  Good: both bowers + another trump, 4+ trump with a bower, or the right bower + 2 trump + an off-suit Ace. */
export function lonerShape(hand, T) {
  const tr = hand.filter(c => effSuit(c, T) === T), nT = tr.length;
  const R = tr.some(c => isRight(c, T)), L = tr.some(c => isLeft(c, T));
  const off = hand.filter(c => effSuit(c, T) !== T), offAces = off.filter(c => c.r === 'A').length;
  const st = strength(hand, T);
  if (st >= 9 || (R && L && nT >= 3) || (nT >= 4 && (R || L)) || (R && nT >= 3 && offAces >= 1 && off.length - offAces <= 1)) return 'good';
  if ((nT >= 3 && (R || L)) || st >= 7.5) return 'risky';
  return 'bad';
}

/** The hand you'd actually play: the dealer's after picking up the turn-up and discarding. */
export function handAfterPickup(G, seat) {
  const h = G.hands[seat];
  if (seat !== G.dealer || !G.up) return h;
  const hh = [...h, G.up], d = pickDiscard(hh, G.up.s);
  return hh.filter(c => c !== d);
}

/** Dealer's discard after picking up: lowest off-suit card, ideally leaving a void. */
export function pickDiscard(hand, T) {
  const non = hand.filter(c => effSuit(c, T) !== T);
  if (!non.length) return hand.reduce((a, b) => (power(a, T, T) <= power(b, T, T) ? a : b));
  const cnt = {}; non.forEach(c => (cnt[c.s] = (cnt[c.s] || 0) + 1));
  const sc = c => RANKS.indexOf(c.r) + (c.r === 'A' ? 10 : 0) - (cnt[c.s] === 1 && c.r !== 'A' ? 2 : 0);
  return non.reduce((a, b) => (sc(a) <= sc(b) ? a : b));
}

export function strongestSuit(hand, except) {
  let best = null, bs = -1;
  for (const su of SUITS) { if (su === except) continue; const v = strength(hand, su); if (v > bs) { bs = v; best = su; } }
  return { best, bs };
}

/** Strength of the turned-up suit for `seat` in round 1 (counts who gets the turned-up card). */
export function bid1Strength(G, seat) {
  const T = G.up.s, h = G.hands[seat];
  if (seat === G.dealer) {
    const hh = [...h, G.up]; const d = pickDiscard(hh, T);
    const base = strength(hh.filter(c => c !== d), T);
    return { s: base, base };
  }
  const base = strength(h, T), v = cardVal(G.up, T);
  return { s: base + (seat === (G.dealer + 2) % 4 ? v * 0.7 : -v * 0.6), base };
}

export function aiBid1(G, seat) {
  const { s, base } = bid1Strength(G, seat);
  if (s >= 6.8) return { order: true, alone: base >= 11.5 };
  return { order: false };
}

export function aiBid2(G, seat, stuck) {
  const { best, bs } = strongestSuit(G.hands[seat], G.up.s);
  if (bs >= 6.5 || stuck) return { suit: best, alone: bs >= 11.5 };
  return { suit: null };
}

/** Second hand = an opponent led and `seat` plays right after them, with its partner playing last. */
export function isSecondHand(G, seat) {
  return G.trick.length === 1 && G.trick[0].seat % 2 !== seat % 2 && G.sitOut !== (seat + 2) % 4;
}

/** When to break "second hand low": the team needs just one trick. */
export function needOneTrick(G, seat) {
  const mine = seat % 2, opp = 1 - mine;
  if (G.alone && G.maker % 2 === opp) return true;                                   // defending a lone hand
  if (G.tricks[mine] === 2) return true;                                             // one more secures the hand / the euchre
  if (G.maker % 2 === opp && G.tricks[opp] >= 3 && G.tricks[mine] === 0) return true; // stop a march
  return false;
}

/** Is `c` the highest card left in its suit, from `seat`'s point of view (played cards + own hand)? */
export function isBoss(G, c, seat) {
  const T = G.trump, s = effSuit(c, T), p = power(c, T, s), h = G.hands[seat];
  return ALL.every(x => effSuit(x, T) !== s || power(x, T, s) <= p || G.played.has(x.id) || h.some(y => y.id === x.id));
}

export function aiPlay(G, seat) {
  const T = G.trump, hand = G.hands[seat];
  const led = G.trick.length ? effSuit(G.trick[0].card, T) : null;
  const leg = legal(hand, led, T);
  if (leg.length === 1) return leg[0];
  const isT = c => effSuit(c, T) === T;
  const lowVal = c => (isT(c) ? power(c, T, T) : RANKS.indexOf(c.r));
  const lowest = a => a.reduce((x, y) => (lowVal(x) <= lowVal(y) ? x : y));
  const highest = a => a.reduce((x, y) => (lowVal(x) >= lowVal(y) ? x : y));

  if (!led) {
    const ourCall = seat % 2 === G.maker % 2;
    const trumps = leg.filter(isT);
    if (ourCall && trumps.length) {
      const top = highest(trumps);
      if (isBoss(G, top, seat)) return top;
      if (seat === G.maker && trumps.length >= 2) return top;
    }
    const off = leg.filter(c => !isT(c));
    const bossOff = off.filter(c => isBoss(G, c, seat));
    if (bossOff.length) return highest(bossOff);
    if (seat === (G.maker + 2) % 4 && trumps.length && !G.alone) return highest(trumps); // lead trump to partner who called
    if (off.length) return lowest(off);
    return lowest(trumps);
  }

  const cur = winningOf(G.trick, T), pw = c => power(c, T, led), curP = pw(cur.card);
  const n = G.sitOut >= 0 ? 3 : 4, last = G.trick.length === n - 1;
  if (cur.seat % 2 === seat % 2) return lowest(leg); // partner is winning: throw low

  if (isSecondHand(G, seat) && !needOneTrick(G, seat)) {
    const follow = leg.filter(c => effSuit(c, T) === led);
    if (follow.length) {
      const boss = follow.filter(c => pw(c) > curP && isBoss(G, c, seat)); if (boss.length) return boss[0]; // holding the boss: take it
      if (led !== T) { const K = follow.find(c => c.r === 'K'), Q = follow.find(c => c.r === 'Q'); if (K && Q && pw(Q) > curP) return Q; } // K-Q: push out the Ace
      return lowest(follow); // second hand low
    }
    const off = leg.filter(c => !isT(c)); if (off.length) return lowest(off); // don't trump in early
  }

  const winners = leg.filter(c => pw(c) > curP);
  if (winners.length) {
    if (!last) { const boss = winners.filter(c => !isT(c) && isBoss(G, c, seat)); if (boss.length) return boss[0]; }
    return winners.reduce((x, y) => (pw(x) <= pw(y) ? x : y));
  }
  return lowest(leg);
}
