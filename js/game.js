// Chappy's Euchre – game flow (deal, bidding, tricks, scoring). No screen code.
// The screen plugs in with attachUI({ render, ask, emit }):
//   render()          redraw from G
//   ask(kind)         Promise with your decision: bid1 | bid2 | discard | play | handOver | gameOver
//   emit(name, data)  something happened (Chappy, sounds, overlays and analytics react to these)
import {
  SNAME, SYM, NAMES, isRed, effSuit, legal, winningOf, cardName, removeCard, newDeck, sortHand,
  scoreHand, createState, freshStats, who,
} from './engine.js';
import { aiBid1, aiBid2, aiPlay, pickDiscard } from './ai.js';
import { renegeMistake } from './coach.js';

export const G = createState();
/** House rules and pace. main.js fills these in from saved settings. */
export const settings = { speed: 1, stickDealer: true, blindJack: false };

const ABORT = { abort: true };
const noop = () => {};
let ui = { render: noop, ask: async () => null, emit: noop };
let auto = false; // tests: the computer plays your seat too, with no waiting

export function attachUI(u) { ui = { ...ui, ...u }; }
export function setAuto(on) { auto = on; }

const symHtml = s => `<span class="${isRed(s) ? 'red' : ''}">${SYM[s]}</span>`;

async function sleep(ms) {
  const g = G.gen;
  if (!auto) await new Promise(r => setTimeout(r, ms * settings.speed));
  else await Promise.resolve();
  if (g !== G.gen) throw ABORT;
}
async function ask(kind) {
  const g = G.gen;
  G.waiting = kind; ui.render();
  const v = await ui.ask(kind);
  if (g !== G.gen) throw ABORT;
  G.waiting = null;
  return v;
}
function say(seat, txt) { G.bubbles[seat] = txt; ui.render(); }
function setMaker(seat, suit, alone) {
  G.trump = suit; G.maker = seat; G.alone = !!alone; G.sitOut = alone ? (seat + 2) % 4 : -1;
  sortHand(G.hands[0], G.trump);
}
const human = seat => seat === 0 && !auto;

export function resetStats() { G.log = []; G.handNo = 0; G.stats = freshStats(); }

async function playHand() {
  const d = newDeck(); G.handNo++;
  Object.assign(G, {
    hands: [[], [], [], []], trump: null, maker: -1, alone: false, sitOut: -1, trick: [], tricks: [0, 0],
    played: new Set(), bubbles: {}, upGone: false, phase: 'bid', turn: -1, winSeat: -1, aloneToggle: false, reveal: false, renege: null,
  });
  for (let i = 0; i < 4; i++) G.hands[i] = d.splice(0, 5);
  G.up = d.shift(); sortHand(G.hands[0], null);
  G.cur = { no: G.handNo, dealer: G.dealer, up: G.up, dealt: G.hands.map(h => h.slice()), bids1: [], bids2: [], tricks: [], pickup: null, discard: null, reveal: null, result: null };
  G.status = G.dealer === 0 ? 'You dealt.' : `${NAMES[G.dealer]} dealt.`;
  ui.render(); ui.emit('dealt', {});
  await sleep(600);

  // House rule: Chappy deals and turns up a Jack -> he picks it up and goes alone, blind, before anyone bids
  if (settings.blindJack && G.dealer === 2 && G.up.r === 'J') {
    G.turn = 2; say(2, 'Jack up! Going alone — blind! 🙈'); ui.emit('blindJack', {});
    G.cur.bids1.push({ seat: 2, text: 'Jack up: alone, blind' });
    setMaker(2, G.up.s, true); G.turn = -1;
    G.status = `Chappy turned up the ${cardName(G.up)} and is going alone blind. You sit this one out.`; ui.render(); await sleep(2200);
    G.hands[2].push(G.up); G.upGone = true; G.cur.pickup = G.up;
    const dc = pickDiscard(G.hands[2], G.trump); removeCard(G.hands[2], dc); G.cur.discard = dc; ui.render();
  }

  // Round 1: order up the turned card
  for (let i = 1; i <= 4 && !G.trump; i++) {
    const seat = (G.dealer + i) % 4; G.turn = seat; G.status = seat === 0 ? '' : `${NAMES[seat]} is deciding…`; ui.render();
    let dec; if (human(seat)) dec = await ask('bid1'); else { await sleep(750); dec = aiBid1(G, seat); }
    ui.emit('bid', { seat, round: 1, dec });
    if (dec && dec.order) {
      say(seat, dec.alone ? 'Going alone!' : seat === G.dealer ? 'Picking it up' : 'Order up!');
      G.cur.bids1.push({ seat, text: seat === G.dealer ? (dec.alone ? 'Picked up, alone' : 'Picked up') : (dec.alone ? 'Ordered up, alone' : 'Ordered up') });
      setMaker(seat, G.up.s, dec.alone); G.turn = -1;
      G.status = `${SNAME[G.trump]} are trump.`; ui.render(); await sleep(900);
      if (G.sitOut !== G.dealer) {
        G.hands[G.dealer].push(G.up); G.upGone = true; sortHand(G.hands[0], G.trump);
        G.cur.pickup = G.up;
        if (human(G.dealer)) { const c = await ask('discard'); removeCard(G.hands[0], c); sortHand(G.hands[0], G.trump); G.cur.discard = c; }
        else {
          G.status = `${NAMES[G.dealer]} picks up the ${cardName(G.up)}.`; ui.render(); await sleep(700);
          const dc = pickDiscard(G.hands[G.dealer], G.trump); removeCard(G.hands[G.dealer], dc); G.cur.discard = dc;
        }
      } else G.upGone = true;
    } else { say(seat, 'Pass'); G.cur.bids1.push({ seat, text: 'Pass' }); }
  }

  // Round 2: name another suit (dealer must pick if that house rule is on)
  if (!G.trump) {
    G.upGone = true; await sleep(500); G.bubbles = {};
    for (let i = 1; i <= 4 && !G.trump; i++) {
      const seat = (G.dealer + i) % 4, stuck = seat === G.dealer && settings.stickDealer;
      G.turn = seat; G.status = seat === 0 ? '' : `${NAMES[seat]} is deciding…`; ui.render();
      let dec; if (human(seat)) dec = await ask('bid2'); else { await sleep(750); dec = aiBid2(G, seat, stuck); }
      ui.emit('bid', { seat, round: 2, dec });
      if (dec && dec.suit) {
        say(seat, `${symHtml(dec.suit)} ${SNAME[dec.suit]}${dec.alone ? ' — alone!' : ''}`);
        G.cur.bids2.push({ seat, text: `${SYM[dec.suit]} ${SNAME[dec.suit]}${dec.alone ? ', alone' : ''}`, suit: dec.suit });
        setMaker(seat, dec.suit, dec.alone); G.turn = -1; G.status = `${SNAME[G.trump]} are trump.`; ui.render(); await sleep(900);
      } else { say(seat, 'Pass'); G.cur.bids2.push({ seat, text: 'Pass' }); }
    }
  }

  // Everyone passed twice (only possible with "dealer must pick" off): cards thrown in, deal moves on
  if (!G.trump) {
    G.turn = -1; G.bubbles = {};
    G.result = `Everyone passed. The cards are thrown in — no points. ${who((G.dealer + 1) % 4)} deals next.`;
    G.status = G.result;
    Object.assign(G.cur, { trump: null, maker: -1, alone: false, sitOut: -1, score: [0, 0], result: G.result, thrownIn: true });
    G.lastHand = G.cur; G.phase = 'over'; ui.render(); ui.emit('thrownIn', {});
    return;
  }

  // Play the tricks
  await sleep(300); G.bubbles = {}; G.phase = 'play';
  if (G.sitOut >= 0) G.bubbles[G.sitOut] = 'Sitting out';
  const n = G.sitOut >= 0 ? 3 : 4;
  let leader = (G.dealer + 1) % 4; if (leader === G.sitOut) leader = (leader + 1) % 4;
  tricksLoop: for (let t = 0; t < 5; t++) {
    G.trick = []; ui.emit('trickStart', { t });
    let seat = leader;
    for (let k = 0; k < n; k++) {
      if (seat === G.sitOut) seat = (seat + 1) % 4;
      G.turn = seat; G.status = G.sitOut === 0 ? 'Chappy is going alone — sit back and watch.' : `${NAMES[seat]}'s turn`; ui.render();
      let c; if (human(seat)) c = await ask('play'); else { await sleep(650); c = aiPlay(G, seat); }
      const ledNow = G.trick.length ? effSuit(G.trick[0].card, G.trump) : null;
      const heldLed = ledNow ? G.hands[seat].filter(x => effSuit(x, G.trump) === ledNow) : [];
      const reneged = ledNow && effSuit(c, G.trump) !== ledNow && heldLed.length > 0;
      removeCard(G.hands[seat], c); G.trick.push({ seat, card: c }); G.played.add(c.id); G.animId = c.id; ui.render();
      if (reneged) {
        G.renege = { seat, card: c, led: ledNow, held: heldLed };
        G.cur.tricks.push({ plays: G.trick.slice(), winner: -1, renege: G.renege });
        const caller = [1, 3].find(x => x !== G.sitOut);
        G.turn = -1; G.bubbles[caller] = 'Renege! 🚨';
        G.status = `Renege! ${seat === 0 ? 'You' : NAMES[seat]} played the ${cardName(c)} while holding ${SNAME[ledNow]}.`;
        if (seat === 0) { G.stats.decisions++; G.log.push({ hand: G.handNo, ...renegeMistake(c, heldLed) }); }
        ui.render(); ui.emit('renege', { seat, card: c, held: heldLed, caller });
        await sleep(2600);
        break tricksLoop;
      }
      seat = (seat + 1) % 4;
    }
    const w = winningOf(G.trick, G.trump);
    G.cur.tricks.push({ plays: G.trick.slice(), winner: w.seat });
    G.turn = -1; G.winSeat = w.seat; G.status = w.seat === 0 ? 'You take the trick.' : `${NAMES[w.seat]} takes the trick.`; ui.render();
    ui.emit('trickWon', { seat: w.seat, t });
    await sleep(1100);
    G.tricks[w.seat % 2]++; if (w.seat === 0) G.stats.tricks++;
    G.trick = []; G.winSeat = -1; leader = w.seat; ui.render(); await sleep(200);
    // 3–1 after four tricks: the last trick can't change the score, so just flip everyone's last card
    if (t === 3 && Math.max(G.tricks[0], G.tricks[1]) === 3) {
      G.trick = [];
      for (let s2 = 0; s2 < 4; s2++) { if (s2 === G.sitOut) continue; const lc = G.hands[s2][0]; if (lc) { G.trick.push({ seat: s2, card: lc }); G.hands[s2] = []; } }
      G.reveal = true; G.turn = -1; G.cur.reveal = G.trick.slice();
      G.status = "It's 3–1, so the last trick doesn't matter. Here's what everyone had."; ui.render();
      await sleep(2800); G.trick = []; G.reveal = false; ui.render();
      break;
    }
  }

  // Score the hand
  const mt = G.maker % 2, made = G.tricks[mt], mn = who(G.maker);
  const res = scoreHand({ makerTeam: mt, alone: G.alone, tricks: G.tricks, renegeSeat: G.renege ? G.renege.seat : -1 });
  G.stats.hands++;
  let txt;
  if (res.kind === 'renege') {
    txt = `Renege! ${who(G.renege.seat)} played the ${cardName(G.renege.card)} while holding ${SNAME[G.renege.led]}. Hand over.`;
    if (G.renege.seat === 0) G.stats.reneges++;
  } else {
    if (mt === 0) {
      G.stats.teamCalled++; if (made >= 3) G.stats.teamMade++; else G.stats.gotEuchred++;
      if (G.maker === 0) { G.stats.youCalled++; if (made >= 3) G.stats.youMade++; }
    } else if (made < 3) G.stats.euchredThem++;
    txt = res.kind === 'euchred' ? `Euchred! ${mn} called ${SNAME[G.trump]} but took only ${made}.`
      : made === 5 ? (G.alone ? `${mn} went alone and took all 5!` : 'March — all 5 tricks!')
      : `${mn} called ${SNAME[G.trump]} and took ${made}.`;
  }
  const before = G.scores[res.team]; G.scores[res.team] += res.pts;
  G.result = `${txt}<br><b>${res.team === 0 ? 'You & Chappy' : 'Opponents'} +${res.pts}</b>`;
  G.trick = []; ui.render();
  Object.assign(G.cur, { trump: G.trump, maker: G.maker, alone: G.alone, sitOut: G.sitOut, score: G.tricks.slice(), result: G.result });
  G.lastHand = G.cur; G.phase = 'over'; ui.render();
  await sleep(150);
  ui.emit('handScored', { ...res, made, maker: G.maker, alone: G.alone, before, handNo: G.handNo });
  if (before < 9 && G.scores[res.team] === 9) { await sleep(1700); ui.emit('barn', { team: res.team }); }
}

async function gameLoop() {
  while (true) {
    await playHand();
    if (G.scores[0] >= 10 || G.scores[1] >= 10) {
      const won = G.scores[0] >= 10;
      G.result += won ? `<br><b style="font-size:18px">🎉 You win, ${G.scores[0]}–${G.scores[1]}!</b>`
        : `<br><b style="font-size:18px">They win, ${G.scores[1]}–${G.scores[0]}.</b>`;
      ui.emit('gameOver', { won, scores: G.scores.slice() });
      if (auto) return G.scores.slice();
      await ask('gameOver');
      G.scores = [0, 0]; resetStats(); ui.emit('gameStart', {});
    } else if (!auto) await ask('handOver');
    G.dealer = (G.dealer + 1) % 4;
  }
}

/** Start a new game (cancels one in progress). Resolves with the final score in auto mode. */
export function newGame() {
  resetStats(); G.cur = null; G.lastHand = null;
  G.gen++; G.scores = [0, 0]; G.dealer = (Math.random() * 4) | 0; G.waiting = null;
  ui.emit('gameStart', {});
  return gameLoop().catch(e => { if (e !== ABORT) { console.error(e); throw e; } });
}
