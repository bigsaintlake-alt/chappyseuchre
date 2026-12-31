// Chappy's Euchre – the coach: spots your mistakes and grades the game.
// Pure functions of the game state (they return text with a little HTML for the card symbols).
import { RANKS, SYM, effSuit, power, legal, winningOf, isRight, isLeft, isRed } from './engine.js';
import { strength, strongestSuit, bid1Strength, isSecondHand, needOneTrick, isBoss, lonerShape, handAfterPickup } from './ai.js';

export const MAJOR = 2, MINOR = 1;
/** Going alone: null if it's a fair loner, a small note if it's risky, a big mistake if the cards aren't there. */
function judgeAlone(hand, T) {
  const shape = lonerShape(hand, T);
  if (shape === 'good') return null;
  if (shape === 'risky') return { sev: MINOR, text: `Risky loner in ${sym(T)}`, tip: TIP.riskyAlone };
  return { sev: MAJOR, text: `Went alone in ${sym(T)} without the cards for it`, tip: TIP.weakAlone };
}
const sym = s => `<span class="${isRed(s) ? 'red' : ''}">${SYM[s]}</span>`;
export const cs = c => `<b class="${isRed(c.s) ? 'red' : ''}">${c.r}${SYM[c.s]}</b>`;

export const TIP = {
  weakCall: 'To call trump you usually want 3 trump, or 2 big trump plus an off-suit Ace.',
  weakAlone: 'Go alone with both bowers plus another trump, 4 trump including a bower, or the right bower, 2 more trump and an off-suit Ace. Lead your bowers first to pull their trump.',
  riskyAlone: 'Borderline loner. You still get 1 point for 3 or 4 tricks, so the real risk is getting euchred. Best when you need the points or 4 wins the game.',
  passBig: 'With that many strong trump, call it — maybe even alone.',
  wrongSuit: 'Stuck as dealer? Name the suit where you hold the most and biggest trump.',
  missedAlone: 'A hand that strong can usually take all 5 by itself — go alone for 4 points.',
  discardTrump: 'Never discard a trump. Throw your lowest off-suit card, ideally one that leaves you void in a suit.',
  discardAce: 'Keep off-suit Aces. Discard a low off-suit card instead.',
  trumpPartner: 'When Chappy is already winning, play your lowest card and save your trump.',
  overPartner: 'Chappy already had it won. Throw your lowest card.',
  wasteOnPartner: 'When your partner has the trick, toss your lowest card — keep Aces and trump for later.',
  couldWin: 'Playing last, always take the trick if you can.',
  wasteLosing: "If you can't win the trick, throw your lowest card and save the good ones.",
  overkill: 'Playing last, win with the smallest card that does the job.',
  secondLow: 'Second hand low: when an opponent leads, play your lowest card of that suit. Chappy plays last and can cover it. Play high only with the boss card, a King-Queen pair, or when you need just one trick.',
  secondTrump: "Second hand, don't trump in early. Throw a low card and let Chappy, who plays last, decide.",
  leadTrumpVsMakers: 'Leading trump helps the team that called it. Lead an off-suit Ace or a low off-suit card instead.',
  renege: 'You have to follow the suit that was led if you can. Remember the left bower counts as trump, not its printed suit.',
};

/** round: 1 (order up / pass) or 2 (name a suit). dec: {order, alone} or {suit, alone}. */
export function analyzeBid(G, round, dec) {
  const h = G.hands[0];
  if (round === 1) {
    const { s, base } = bid1Strength(G, 0), up = cs(G.up);
    if (dec.order) {
      if (dec.alone) { const m = judgeAlone(handAfterPickup(G, 0), G.up.s); if (m) return m; }
      if (s < 4.5) return { sev: MAJOR, text: `Ordered up the ${up} with a weak hand`, tip: TIP.weakCall };
      if (!dec.alone && base >= 12.5) return { sev: MINOR, text: `Didn't go alone with a monster ${sym(G.up.s)} hand`, tip: TIP.missedAlone };
      return null;
    }
    if (s >= 10.5) return { sev: MAJOR, text: `Passed on the ${up} with a monster hand`, tip: TIP.passBig };
    return null;
  }
  const { best, bs } = strongestSuit(h, G.up.s);
  if (!dec.suit) return bs >= 10.5 ? { sev: MAJOR, text: `Passed with a monster ${sym(best)} hand`, tip: TIP.passBig } : null;
  const st = strength(h, dec.suit);
  if (dec.alone) { const m = judgeAlone(h, dec.suit); if (m) return m; }
  if (G.dealer === 0 && bs - st >= 3) return { sev: MINOR, text: `Named ${sym(dec.suit)} when ${sym(best)} was your best suit`, tip: TIP.wrongSuit };
  if (G.dealer !== 0 && st < 4) return { sev: MAJOR, text: `Called ${sym(dec.suit)} with a weak hand`, tip: TIP.weakCall };
  if (!dec.alone && st >= 12.5) return { sev: MINOR, text: `Didn't go alone with a monster ${sym(dec.suit)} hand`, tip: TIP.missedAlone };
  return null;
}

export function analyzeDiscard(G, c) {
  const T = G.trump, non = G.hands[0].filter(x => effSuit(x, T) !== T);
  if (effSuit(c, T) === T && non.length) return { sev: MAJOR, text: `Discarded a trump (${cs(c)})`, tip: TIP.discardTrump };
  if (c.r === 'A' && effSuit(c, T) !== T && non.some(x => x.r !== 'A')) return { sev: MINOR, text: `Discarded the ${cs(c)}`, tip: TIP.discardAce };
  return null;
}

/** Judge a legal card you're about to play (reneges are handled by the game itself). */
export function analyzePlay(G, c) {
  const T = G.trump, h = G.hands[0], led = G.trick.length ? effSuit(G.trick[0].card, T) : null;
  const leg = legal(h, led, T); if (leg.length < 2) return null;
  const isT = x => effSuit(x, T) === T;
  const lowVal = x => (isT(x) ? power(x, T, T) : RANKS.indexOf(x.r));
  const valuable = x => isT(x) || x.r === 'A' || x.r === 'K';
  if (!led) {
    if (G.maker % 2 === 1 && isT(c) && leg.some(x => !isT(x)) && !isBoss(G, c, 0))
      return { sev: MINOR, text: `Led trump (${cs(c)}) when the other team called it`, tip: TIP.leadTrumpVsMakers };
    return null;
  }
  const pw = x => power(x, T, led);
  const cur = winningOf(G.trick, T), curP = pw(cur.card), p = pw(c);
  const last = G.trick.length === (G.sitOut >= 0 ? 3 : 4) - 1;
  const cheaper = leg.filter(x => lowVal(x) < lowVal(c));
  const couldDuck = leg.some(x => pw(x) <= curP); // had a card that wouldn't beat the current winner

  if (isSecondHand(G, 0) && !needOneTrick(G, 0)) {
    const follow = leg.filter(x => effSuit(x, T) === led);
    const high = x => isRight(x, T) || isLeft(x, T) || ['Q', 'K', 'A'].includes(x.r);
    if (follow.length > 1 && effSuit(c, T) === led && high(c) && !isBoss(G, c, 0)) {
      const lowF = follow.reduce((a, b) => (lowVal(a) <= lowVal(b) ? a : b));
      const kq = led !== T && (c.r === 'K' || c.r === 'Q') && follow.some(x => x.r === 'K') && follow.some(x => x.r === 'Q');
      if (lowF.id !== c.id && !kq) return { sev: MINOR, text: `Second hand high: played the ${cs(c)} instead of the ${cs(lowF)}`, tip: TIP.secondLow };
    }
    if (!follow.length && led !== T && isT(c) && leg.some(x => !isT(x)))
      return { sev: MINOR, text: `Trumped in second hand with the ${cs(c)}`, tip: TIP.secondTrump };
  }
  if (cur.seat === 2) {
    if (!couldDuck) return null; // every card you could play beats Chappy: no choice, no mistake
    if (p > curP && isT(c) && led !== T) return { sev: MAJOR, text: `Trumped Chappy's winning ${cs(cur.card)} with the ${cs(c)}`, tip: TIP.trumpPartner };
    if (p > curP && last) return { sev: MAJOR, text: `Beat Chappy's ${cs(cur.card)} when he already had the trick`, tip: TIP.overPartner };
    if (valuable(c) && cheaper.some(x => !valuable(x))) return { sev: MINOR, text: `Threw the ${cs(c)} on a trick Chappy already had`, tip: TIP.wasteOnPartner };
    return null;
  }
  const winners = leg.filter(x => pw(x) > curP);
  if (last && winners.length && p <= curP) {
    const w = winners.reduce((a, b) => (pw(a) <= pw(b) ? a : b));
    return { sev: MAJOR, text: `Played the ${cs(c)} when the ${cs(w)} would have won the trick`, tip: TIP.couldWin };
  }
  if (p <= curP && valuable(c) && leg.some(x => pw(x) <= curP && lowVal(x) < lowVal(c) && !valuable(x)))
    return { sev: MINOR, text: `Wasted the ${cs(c)} on a trick you couldn't win`, tip: TIP.wasteLosing };
  if (last && p > curP) {
    const w = winners.reduce((a, b) => (pw(a) <= pw(b) ? a : b));
    if (pw(w) < p && valuable(c)) return { sev: MINOR, text: `Used the ${cs(c)} when the ${cs(w)} would have won`, tip: TIP.overkill };
  }
  return null;
}

export function renegeMistake(c, held) {
  return { sev: MAJOR, text: `Reneged: played the ${cs(c)} while holding ${held.map(cs).join(' ')}`, tip: TIP.renege };
}

/** Grade for the game so far: big mistakes count double, per hand played. */
export function grade(G) {
  const pts = G.log.reduce((a, m) => a + m.sev, 0), hands = Math.max(1, G.stats.hands), r = pts / hands;
  if (pts === 0) return { g: 'A+', t: 'Euchre Legend', c: '#2e9d5b' };
  if (r <= 0.25) return { g: 'A', t: 'Barn Boss', c: '#2e9d5b' };
  if (r <= 0.5) return { g: 'B', t: 'Solid Partner', c: '#4a8fd6' };
  if (r <= 1) return { g: 'C', t: "Chappy's Getting Nervous", c: '#d6a23a' };
  if (r <= 1.6) return { g: 'D', t: 'Are You On Gummies?', c: '#e07a2f' };
  return { g: 'F', t: 'Certified Dumb Shit', c: '#c8102e' };
}
