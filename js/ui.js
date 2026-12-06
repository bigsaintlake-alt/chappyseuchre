// Chappy's Euchre – the screen: drawing the table, taps, and the overlay screens.
import { SUITS, SYM, SNAME, NAMES, isRed, effSuit, legal, cardName, who } from './engine.js';
import { G, settings, newGame } from './game.js';
import { analyzeBid, analyzeDiscard, analyzePlay, grade, MAJOR } from './coach.js';
import { prefs, setSetting, SIZES, loadLifetime, resetLifetime } from './storage.js';
import { IS_APP, testSound } from './audio.js';
import { wtf } from './chappy.js';
import { track } from './analytics.js';

const $ = s => document.querySelector(s);
const sym = s => `<span class="${isRed(s) ? 'red' : ''}">${SYM[s]}</span>`;
const SITE_URL = 'https://chappyseuchre.com';

/* ---------- your decisions ---------- */
let pending = null;
/** The game asks for your decision; a tap resolves it. */
export function ask() { return new Promise(r => { pending = r; }); }
function answer(v) { const r = pending; pending = null; if (r) r(v); }
/** Drop a decision that's waiting (used when starting a new game). */
export function cancelPending() { answer(null); }

/** Count a decision on the report card; a big mistake gets a reaction from Chappy. */
function judge(m) { G.stats.decisions++; if (!m) return; m.hand = G.handNo; G.log.push(m); if (m.sev >= MAJOR) wtf(); }

/* ---------- drawing ---------- */
function cardHTML(c, cls = '') {
  const pip = c.r === 'J' ? `<div class="pip jk">J<small>${SYM[c.s]}</small></div>` : `<div class="pip">${SYM[c.s]}</div>`;
  return `<div class="card ${isRed(c.s) ? 'red' : ''} ${cls}" data-id="${c.id}"><div class="ix">${c.r}<small>${SYM[c.s]}</small></div>${pip}</div>`;
}
function seatHTML(s) {
  const T = G.trump, b = [];
  if (G.dealer === s) b.push('<b class="bd" title="Dealer">D</b>');
  if (T && G.maker === s) b.push(`<b class="bd mk">${sym(T)}${G.alone ? ' alone' : ''}</b>`);
  const out = G.sitOut === s;
  const name = `<div class="nm ${G.turn === s ? 'turn' : ''} ${out ? 'out' : ''}">${s === 0 ? 'You' : NAMES[s]}${b.join('')}</div>`;
  const bub = G.bubbles[s] ? `<div class="bubble">${G.bubbles[s]}</div>` : '';
  if (s === 0) return name + bub;
  return name + `<div class="minis ${out ? 'out' : ''}">${G.hands[s].map(() => '<i class="mini"></i>').join('')}</div>` + bub;
}

export function render() {
  const T = G.trump;
  $('#sUs').textContent = G.scores[0] + (G.scores[0] === 9 ? ' 🐄' : '');
  $('#sThem').textContent = G.scores[1] + (G.scores[1] === 9 ? ' 🐄' : '');
  $('#info').innerHTML = T
    ? `<div class="tr">Trump ${sym(T)} ${SNAME[T]}</div>Tricks: us ${G.tricks[0]} · them ${G.tricks[1]}`
    : `<div class="tr">Chappy's Euchre</div>Dealer: ${who(G.dealer)}`;
  for (let s = 0; s < 4; s++) $('#seat' + s).innerHTML = seatHTML(s);

  // middle of the table
  let c = '';
  if (T) c += `<div class="wm ${isRed(T) ? 'red' : ''}">${SYM[T]}</div>`;
  if (G.phase === 'bid' && G.up && !T) {
    c += G.upGone
      ? `<div class="slot mid"><div class="card back" style="--cw:var(--tw)"></div><div>${sym(G.up.s)} turned down</div></div>`
      : `<div class="slot mid">${cardHTML(G.up)}<div>Turn-up</div></div>`;
  }
  for (const t of G.trick) {
    const cls = (t.card.id === G.animId ? `enter e${t.seat}` : '') + (G.winSeat === t.seat ? ' win' : '') + (G.reveal ? ' flip' : '');
    c += `<div class="slot p${t.seat}">${cardHTML(t.card, cls)}</div>`;
  }
  G.animId = null;
  $('#center').innerHTML = c;

  // message and buttons
  let msg = '', btns = '';
  const W = G.waiting;
  if (W === 'bid1') {
    const me = G.dealer === 0;
    msg = `Turn-up: <b>${sym(G.up.s)} ${cardName(G.up)}</b><br>${me ? 'Pick it up and make it trump?' : `Order it up to ${NAMES[G.dealer]}?`}`;
    btns = `<button class="b ghost" data-act="pass">Pass</button><button class="b primary" data-act="order">${me ? 'Pick up' : 'Order up'}</button><button class="b" data-act="alone">Go alone</button>`;
  } else if (W === 'bid2') {
    const stuck = G.dealer === 0 && settings.stickDealer;
    msg = stuck ? "You're the dealer — you must name trump." : 'Name a trump suit, or pass.';
    btns = SUITS.filter(s => s !== G.up.s).map(s => `<button class="b suit" data-act="suit" data-s="${s}">${sym(s)}</button>`).join('')
      + `<button class="b ${G.aloneToggle ? 'on' : 'ghost'}" data-act="toggleAlone">${G.aloneToggle ? '✓ ' : ''}Alone</button>`
      + (stuck ? '' : '<button class="b ghost" data-act="pass">Pass</button>');
  } else if (W === 'discard') {
    msg = `You picked up the <b>${cardName(G.up)}</b>.<br>Tap a card to discard.`;
  } else if (W === 'play') {
    const led = G.trick.length ? effSuit(G.trick[0].card, T) : null;
    msg = led ? (prefs.hintsOn ? `Your turn — follow ${sym(led)} if you can.` : `Your turn — ${sym(led)} was led.`) : 'Your lead — tap a card.';
  } else if (W === 'handOver') {
    msg = G.result; btns = '<button class="b" data-act="review">Review hand</button><button class="b primary" data-act="next">Next hand</button>';
  } else if (W === 'gameOver') {
    msg = G.result; btns = '<button class="b" data-act="review">Review hand</button><button class="b" data-act="report">Report card</button><button class="b primary" data-act="next">Play again</button>';
  } else msg = G.status;
  $('#panel').innerHTML = `<div class="msg">${msg}</div>${btns ? `<div class="btns">${btns}</div>` : ''}`;

  // your hand
  const h = G.hands[0];
  let okSet = null;
  if (W === 'play' && prefs.hintsOn) { const led = G.trick.length ? effSuit(G.trick[0].card, T) : null; okSet = new Set(legal(h, led, T).map(x => x.id)); }
  $('#hand').className = 'hand' + (h.length > 5 ? ' six' : '');
  $('#hand').innerHTML = h.map(x => {
    let cls = '';
    if (okSet) cls = okSet.has(x.id) ? 'ok' : 'no';
    else if (W === 'discard') cls = 'ok';
    else if (G.sitOut === 0) cls = 'no';
    return cardHTML(x, cls);
  }).join('');
}

/* ---------- the Barn ---------- */
let barnTimer = null;
export function showBarn(team) {
  $('#barnSub').textContent = team === 0 ? 'You & Chappy are in the Barn!' : 'Lefty & Righty are in the Barn!';
  $('#barn').classList.add('show');
  clearTimeout(barnTimer); barnTimer = setTimeout(() => $('#barn').classList.remove('show'), 5000);
}

/* ---------- hand review ---------- */
let reviewWhich = 'last';
function chip(c, seat, cls = '') { return `<span class="chip ${cls}"><small>${seat == null ? '' : who(seat)}</small><b class="${isRed(c.s) ? 'red' : ''}">${c.r}${SYM[c.s]}</b></span>`; }
function showReview() {
  const inProgress = G.cur && G.cur !== G.lastHand && G.phase !== 'over';
  if (reviewWhich === 'now' && !inProgress) reviewWhich = 'last';
  if (reviewWhich === 'last' && !G.lastHand && inProgress) reviewWhich = 'now';
  const H = reviewWhich === 'now' ? G.cur : G.lastHand;
  let tabs = '';
  if (inProgress && G.lastHand) tabs = `<div class="seg"><button class="${reviewWhich === 'last' ? 'on' : ''}" data-rv="last">Last hand</button><button class="${reviewWhich === 'now' ? 'on' : ''}" data-rv="now">This hand so far</button></div>`;
  let body = '';
  if (!H) body = '<p>No hands played yet.</p>';
  else {
    const now = reviewWhich === 'now';
    const T = now ? G.trump : H.trump, maker = now ? G.maker : H.maker, alone = now ? G.alone : H.alone;
    const lines = [`Dealer: <b>${who(H.dealer)}</b> · Turn-up: ${chip(H.up, null, 'inl')}`];
    if (T) lines.push(`Trump: <b>${sym(T)} ${SNAME[T]}</b>, called by <b>${who(maker)}</b>${alone ? ' (alone)' : ''}`);
    const colorSuits = t => t.replace(/[♠♥♦♣]︎/g, m => `<span class="${'♥♦'.includes(m[0]) ? 'red' : ''}">${m}</span>`);
    const bids = arr => arr.map(b => `<span class="bid">${who(b.seat)}: <b>${colorSuits(b.text)}</b></span>`).join('');
    let bidHtml = `<div class="rl"><span class="lb">Round 1</span>${bids(H.bids1)}</div>`;
    if (H.bids2.length) bidHtml += `<div class="rl"><span class="lb">Round 2</span>${bids(H.bids2)}</div>`;
    const dealt = [0, 1, 2, 3].map(s => {
      let extra = '';
      if (s === H.dealer && H.pickup) extra = `<div class="note">+ picked up ${chip(H.pickup, null, 'inl')}${H.discard ? ` · discarded ${chip(H.discard, null, 'inl')}` : ''}</div>`;
      else if (s === H.dealer && !H.pickup && H.bids1.length === 4) extra = '<div class="note">turn-up was turned down</div>';
      return `<div class="dl"><span class="lb">${who(s)}</span><span class="cards">${H.dealt[s].map(c => chip(c, null)).join('')}</span>${extra}</div>`;
    }).join('');
    const tricks = H.tricks.map((t, i) => {
      const led = t.plays[0];
      if (t.renege) return `<div class="tk rn"><div class="tkh">Trick ${i + 1} · ${who(led.seat)} led · <b>🚨 Renege by ${who(t.renege.seat)}</b> — still had ${t.renege.held.map(c => chip(c, null, 'inl')).join(' ')}</div><div class="cards">${t.plays.map(p => chip(p.card, p.seat, p.card.id === t.renege.card.id ? 'bad' : '')).join('')}</div></div>`;
      return `<div class="tk"><div class="tkh">Trick ${i + 1} · ${who(led.seat)} led · <b>${who(t.winner)}</b> won</div><div class="cards">${t.plays.map(p => chip(p.card, p.seat, p.seat === t.winner ? 'win' : '')).join('')}</div></div>`;
    }).join('');
    const rev = H.reveal ? `<div class="tk"><div class="tkh">Trick 5 · not played (3–1)</div><div class="cards">${H.reveal.map(p => chip(p.card, p.seat)).join('')}</div></div>` : '';
    const live = now && G.trick.length ? `<div class="tk"><div class="tkh">Trick ${H.tricks.length + 1} · in progress</div><div class="cards">${G.trick.map(p => chip(p.card, p.seat)).join('')}</div></div>` : '';
    body = `<div class="meta">${lines.join('<br>')}</div>
      <h3>Bidding</h3>${bidHtml}
      <h3>Cards as dealt</h3>${dealt}
      <h3>Tricks</h3>${tricks || live ? tricks + live : `<p class="note">${H.thrownIn ? 'None — everyone passed and the cards were thrown in.' : 'No tricks yet.'}</p>`}${rev}
      ${H.result && !now ? `<h3>Result</h3><p class="res">${H.result}</p>` : ''}`;
  }
  $('#reviewTitle').textContent = H ? `Hand ${H.no} review` : 'Hand review';
  $('#reviewBody').innerHTML = tabs + body;
  $('#review').classList.add('show'); $('#review .sheet').scrollTop = 0;
}

/* ---------- lifetime record ---------- */
function showLifetime() {
  const L = loadLifetime();
  const stat = (n, l) => `<div class="st"><b>${n}</b><span>${l}</span></div>`;
  let body;
  if (!L) body = '<p>Lifetime stats need storage, which this browser has turned off.</p>';
  else if (!L.games) body = '<p>No finished games yet. Finish a game and your record shows up here.</p>';
  else {
    const pct = Math.round((100 * L.wins) / L.games);
    const grades = ['A+', 'A', 'B', 'C', 'D', 'F'].filter(g => L.grades[g]).map(g => `<span class="bid">${g}: <b>${L.grades[g]}</b></span>`).join('');
    body = `<div class="stats">${stat(`${L.wins}–${L.games - L.wins}`, 'won–lost')}${stat(pct + '%', 'win rate')}${stat(L.streak, 'current win streak')}
      ${stat(L.bestStreak, 'best win streak')}${stat(L.hands, 'hands played')}${stat(L.tricks, 'tricks you took')}
      ${stat(`${L.youMade}/${L.youCalled}`, 'your calls made')}${stat(L.euchredThem, 'times you euchred them')}${stat(L.gotEuchred, 'times you got euchred')}
      ${stat(L.mistakes, 'mistakes')}${stat(L.reneges, 'reneges')}${stat((L.mistakes / Math.max(1, L.hands)).toFixed(2), 'mistakes per hand')}</div>
      <h3>Report card grades</h3><div>${grades}</div>`;
  }
  $('#lifetimeBody').innerHTML = body; $('#lifetime').classList.add('show');
}

/* ---------- report card ---------- */
let reportFinal = false;
export function showReport(final) {
  reportFinal = final;
  const st = G.stats, gr = grade(G), majors = G.log.filter(m => m.sev >= MAJOR).length, minors = G.log.length - majors;
  const stat = (n, l) => `<div class="st"><b>${n}</b><span>${l}</span></div>`;
  const list = G.log.length
    ? G.log.map(m => `<li class="${m.sev >= MAJOR ? 'maj' : 'min'}"><div><span class="hn">Hand ${m.hand}</span>${m.sev >= MAJOR ? '<span class="tag">Big</span>' : '<span class="tag sm">Small</span>'} ${m.text}</div><div class="tip">${m.tip}</div></li>`).join('')
    : '<li class="none">No mistakes. Chappy is proud of you.</li>';
  $('#reportBody').innerHTML = `
    <div class="rc-top"><div class="gr" style="background:${gr.c}">${gr.g}</div>
      <div><div class="gt">${gr.t}</div><div class="gs">${final ? (G.scores[0] >= 10 ? 'You won' : 'You lost') + ` ${G.scores[0]}–${G.scores[1]} · ` : 'So far · '}${majors} big, ${minors} small mistake${minors === 1 ? '' : 's'}</div></div></div>
    <div class="stats">${stat(st.hands, 'hands')}${stat(st.tricks, 'tricks you took')}${stat(`${st.youMade}/${st.youCalled}`, 'your calls made')}${stat(st.euchredThem, 'times you euchred them')}${stat(st.gotEuchred, 'times you got euchred')}${stat(st.reneges || 0, 'reneges')}</div>
    <h3>Mistakes</h3><ul class="mist">${list}</ul>
    <div class="sharebar">
      ${final ? '<button class="b primary" data-rc="share">📤 Share my result</button>' : ''}
      ${final ? '<button class="b ghost" data-rc="lifetime">See lifetime record</button>' : ''}
    </div>`;
  $('#reportPlay').style.display = final ? '' : 'none';
  $('#report').classList.add('show');
}

/* ---------- sharing ---------- */
function toast(text) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = text; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2600);
}
export async function share({ title, text, url = SITE_URL }) {
  const S = IS_APP && window.Capacitor.Plugins && window.Capacitor.Plugins.Share;
  try {
    if (S) { await S.share({ title, text, url, dialogTitle: 'Share Chappy\'s Euchre' }); track('share', { method: 'app' }); return; }
    if (navigator.share) { await navigator.share({ title, text, url }); track('share', { method: 'share_sheet' }); return; }
  } catch (e) { if (e && (e.name === 'AbortError' || /cancel/i.test(e.message || ''))) return; }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast('Copied! Paste it in a text.'); track('share', { method: 'clipboard' }); }
  catch (e) { toast(`Send your friends ${url}`); }
}
function shareResult() {
  const won = G.scores[0] >= 10, gr = grade(G);
  const text = won
    ? `Chappy and I just beat Lefty & Righty ${G.scores[0]}–${G.scores[1]} in Chappy's Euchre. My report card: ${gr.g} ("${gr.t}"). Think you can play with Chappy?`
    : `Lefty & Righty beat Chappy and me ${G.scores[1]}–${G.scores[0]} in Chappy's Euchre. Chappy gave me a ${gr.g} ("${gr.t}"). Think you can do better?`;
  share({ title: "Chappy's Euchre", text });
}

/* ---------- taps and buttons ---------- */
export function initUI() {
  $('#panel').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'report') { showReport(true); return; }
    if (a === 'review') { reviewWhich = 'last'; showReview(); return; }
    if (!pending) return;
    if (a === 'toggleAlone') { G.aloneToggle = !G.aloneToggle; render(); return; }
    if (a === 'next') { answer(true); return; }
    let dec = null;
    if (a === 'pass') dec = G.waiting === 'bid1' ? { order: false } : { suit: null };
    else if (a === 'order') dec = { order: true, alone: false };
    else if (a === 'alone') dec = { order: true, alone: true };
    else if (a === 'suit') dec = { suit: b.dataset.s, alone: G.aloneToggle };
    if (!dec) return;
    judge(analyzeBid(G, G.waiting === 'bid1' ? 1 : 2, dec));
    answer(dec);
  });
  $('#hand').addEventListener('click', e => {
    const el = e.target.closest('.card'); if (!el || !pending) return;
    const c = G.hands[0].find(x => x.id === el.dataset.id); if (!c) return;
    if (G.waiting === 'discard') { judge(analyzeDiscard(G, c)); answer(c); }
    else if (G.waiting === 'play') {
      const led = G.trick.length ? effSuit(G.trick[0].card, G.trump) : null;
      if (legal(G.hands[0], led, G.trump).some(x => x.id === c.id)) judge(analyzePlay(G, c)); // a renege is handled by the game itself
      answer(c);
    }
  });

  const modal = $('#modal');
  const close = id => $(id).classList.remove('show');
  const closeOnBackdrop = id => $(id).addEventListener('click', e => { if (e.target === $(id)) close(id); });
  ['#modal', '#review', '#lifetime', '#report'].forEach(closeOnBackdrop);
  $('#barn').addEventListener('click', () => close('#barn'));
  $('#menuBtn').onclick = () => modal.classList.add('show');
  $('#closeBtn').onclick = () => close('#modal');

  // settings buttons: label + what tapping does
  const toggles = [
    ['#speedBtn', () => (prefs.speed < 1 ? 'Speed: fast' : 'Speed: normal'), () => { setSetting('speed', prefs.speed < 1 ? 1 : 0.45); settings.speed = prefs.speed; }],
    ['#soundBtn', () => (prefs.soundOn ? 'Chappy: loud' : 'Chappy: muted'), () => setSetting('soundOn', !prefs.soundOn)],
    ['#hintsBtn', () => (prefs.hintsOn ? 'Card hints: on' : 'Card hints: off'), () => { setSetting('hintsOn', !prefs.hintsOn); render(); }],
    ['#stickBtn', () => (prefs.stickDealer ? 'Dealer must pick: on' : 'Dealer must pick: off'), () => { setSetting('stickDealer', !prefs.stickDealer); settings.stickDealer = prefs.stickDealer; render(); }],
    ['#blindBtn', () => (prefs.blindJack ? 'Chappy blind Jack: on' : 'Chappy blind Jack: off'), () => { setSetting('blindJack', !prefs.blindJack); settings.blindJack = prefs.blindJack; }],
    ['#sizeBtn', () => 'Card size: ' + SIZES[prefs.cardSize][1], () => { setSetting('cardSize', (prefs.cardSize + 1) % 3); applySize(); }],
  ];
  for (const [id, label, act] of toggles) {
    $(id).textContent = label();
    $(id).onclick = () => { act(); $(id).textContent = label(); };
  }
  $('#testBtn').onclick = () => { if (!prefs.soundOn) { setSetting('soundOn', true); $('#soundBtn').textContent = 'Chappy: loud'; } testSound(); };
  $('#reviewBtn').onclick = () => { reviewWhich = G.cur && G.cur !== G.lastHand && G.phase !== 'over' && G.cur.tricks.length ? 'now' : 'last'; showReview(); };
  $('#reviewBtn2').onclick = () => { close('#modal'); reviewWhich = 'last'; showReview(); };
  $('#reviewClose').onclick = () => close('#review');
  $('#review').addEventListener('click', e => { const t = e.target.closest('[data-rv]'); if (t) { reviewWhich = t.dataset.rv; showReview(); } });
  $('#lifetimeBtn').onclick = () => { close('#modal'); showLifetime(); };
  $('#lifetimeClose').onclick = () => close('#lifetime');
  let resetArmed = false;
  $('#lifetimeReset').onclick = () => {
    if (!resetArmed) { resetArmed = true; $('#lifetimeReset').textContent = 'Tap again to erase'; setTimeout(() => { resetArmed = false; $('#lifetimeReset').textContent = 'Reset'; }, 3000); return; }
    resetLifetime(); resetArmed = false; $('#lifetimeReset').textContent = 'Reset'; showLifetime();
  };
  $('#reportBtn').onclick = () => { close('#modal'); showReport(false); };
  $('#reportClose').onclick = () => close('#report');
  $('#reportPlay').onclick = () => { close('#report'); if (G.waiting === 'gameOver' && pending) answer(true); };
  $('#report').addEventListener('click', e => {
    const b = e.target.closest('[data-rc]'); if (!b) return;
    if (b.dataset.rc === 'share') shareResult();
    if (b.dataset.rc === 'lifetime') { close('#report'); showLifetime(); }
  });
  $('#newBtn').onclick = () => { close('#modal'); cancelPending(); newGame(); };
  $('#shareBtn').onclick = () => share({ title: "Chappy's Euchre", text: "Play Euchre with Chappy, the partner who tells you exactly what he thinks. Free, no download:" });
  applySize();
}

export function applySize() {
  const a = $('#app'); a.classList.remove('size-l', 'size-xl');
  if (SIZES[prefs.cardSize][0]) a.classList.add(SIZES[prefs.cardSize][0]);
}

export function closeReport() { $('#report').classList.remove('show'); }
