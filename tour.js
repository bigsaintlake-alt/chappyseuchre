// Chappy's Euchre – first-game walkthrough: Chappy explains the basics during your first real hand.
// Shows once per device (remembered in localStorage). Nothing is sent anywhere.
import { G } from './game.js';
import { SYM, SNAME, isRed, isRight, isLeft } from './engine.js';
import { setClean } from './chappy.js';
import { track } from './analytics.js';

const KEY = 'euchre-tour';
const $ = s => document.querySelector(s);
const sym = s => `<span class="${isRed(s) ? 'red' : ''}">${SYM[s]}</span>`;

let active = false;
let seen = {};          // which tips have already shown this tour
let plays = 0;          // your card plays during the tour
let tipFor = null;      // the decision the current tip is about (hidden once you make it)
let target = null;      // element the tip points at
let handWatch = null;   // keeps your bowers glowing while the hand redraws

function storage(v) {
  try { if (v === undefined) return localStorage.getItem(KEY); localStorage.setItem(KEY, v); } catch (e) { return null; }
}

/** First visit on this device? Anyone with saved settings or a lifetime record has played before. */
export function shouldTour() {
  try {
    const v = storage();
    if (v === 'done') return false;
    if (v === 'again') return true;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('euchre-') && k !== KEY) return false;
    }
    return true;
  } catch (e) { return false; }
}

/* ---------- the tip bubble ---------- */
function el() {
  let t = $('#tour');
  if (!t) {
    t = document.createElement('div'); t.id = 'tour'; t.setAttribute('role', 'dialog'); t.setAttribute('aria-live', 'polite');
    document.body.appendChild(t);
    t.addEventListener('click', e => {
      const b = e.target.closest('[data-tour]'); if (!b) return;
      if (b.dataset.tour === 'skip') finish('skipped');
      else if (b.dataset.tour === 'done') finish('completed');
      else hide();
    });
    window.addEventListener('resize', place);
  }
  return t;
}

function show(html, targetSel, opts = {}) {
  const t = el();
  unglow();
  target = targetSel ? $(targetSel) : null;
  if (target) target.classList.add('tour-glow');
  (opts.glow || []).forEach(sel => { const g = $(sel); if (g) g.classList.add('tour-glow'); });
  const btns = opts.last
    ? '<button class="b primary" data-tour="done">Let\'s play</button>'
    : '<button class="tskip" data-tour="skip">Skip tour</button><button class="b primary" data-tour="ok">Got it</button>';
  t.innerHTML = `<div class="twho">Chappy</div><div class="ttext">${html}</div><div class="tbtns">${btns}</div><i class="tarrow"></i>`;
  t.className = 'show';
  place();
}

function place() {
  const t = $('#tour'); if (!t || !t.classList.contains('show')) return;
  const vw = innerWidth, vh = innerHeight, w = Math.min(320, vw - 24);
  t.style.width = w + 'px';
  const h = t.offsetHeight, arrow = t.querySelector('.tarrow');
  if (!target) { // centered, no arrow
    t.style.left = (vw - w) / 2 + 'px'; t.style.top = Math.max(12, (vh - h) / 2) + 'px'; arrow.style.display = 'none'; return;
  }
  const r = target.getBoundingClientRect(), cx = r.left + r.width / 2;
  const below = r.top + r.height / 2 < vh / 2; // target in the top half: put the tip under it
  // pointing down at your hand: sit above the message panel too, so its text stays readable
  const panel = $('#panel').getBoundingClientRect();
  const bottomEdge = target.id === 'hand' && panel.height ? Math.min(r.top, panel.top) : r.top;
  let top = below ? r.bottom + 14 : bottomEdge - h - 14;
  top = Math.max(8, Math.min(vh - h - 8, top));
  const left = Math.max(12, Math.min(vw - w - 12, cx - w / 2));
  t.style.left = left + 'px'; t.style.top = top + 'px';
  arrow.style.display = '';
  arrow.className = 'tarrow ' + (below ? 'up' : 'down');
  arrow.style.left = Math.max(16, Math.min(w - 16, cx - left)) + 'px';
}

function unglow() {
  document.querySelectorAll('.tour-glow').forEach(e => e.classList.remove('tour-glow'));
  if (handWatch) { handWatch.disconnect(); handWatch = null; }
  document.querySelectorAll('#hand .bower').forEach(e => e.classList.remove('bower'));
}

function hide() {
  const t = $('#tour'); if (t) t.className = '';
  unglow(); tipFor = null; target = null;
}

/* ---------- steps ---------- */
/** Intro card before the first deal. Resolves when you tap "Let's play" (or skip). */
export function startTour() {
  active = true; seen = {}; plays = 0; setClean(true);
  track('tour_start');
  return new Promise(resolve => {
    show(`Hey, I'm <b>Chappy</b>, your partner. I sit across from you, at the top.<br><br>
      It's us against <b>Lefty</b> and <b>Righty</b>. First team to <b>10 points</b> wins. I'll walk you through the first hand.`, null, { last: true });
    const t = el();
    const go = e => {
      const b = e.target.closest('[data-tour]'); if (!b) return;
      t.removeEventListener('click', go, true);
      if (b.dataset.tour === 'done') { e.stopPropagation(); hide(); }
      resolve();
    };
    t.addEventListener('click', go, true);
    // add a skip link to the intro too
    t.querySelector('.tbtns').insertAdjacentHTML('afterbegin', '<button class="tskip" data-tour="skip">I know Euchre, skip</button>');
  });
}

/** The game is about to wait for your decision. */
export function tourAsk(kind) {
  if (!active) return;
  const T = G.trump;
  if (kind === 'bid1' && !seen.bid1) {
    seen.bid1 = 1; tipFor = kind;
    const s = G.up.s;
    show(`This card is up for grabs as <b>trump</b>. Got 2 or 3 ${sym(s)} ${SNAME[s]}, or a Jack of ${SNAME[s]}? Tap <b>Order up</b>.<br>Junk hand? <b>Pass</b>.`, '#center .slot');
  } else if (kind === 'bid2' && !seen.bid2) {
    seen.bid2 = 1; tipFor = kind;
    show(`Everybody passed, so that card got turned down. Now anyone can name a <b>different suit</b> as trump. Pick the suit you have the most of, or pass.`, '#panel');
  } else if (kind === 'discard' && !seen.discard) {
    seen.discard = 1; tipFor = kind;
    show(`You're the dealer, so that card is yours. Tap one card to <b>throw away</b>, usually your lowest card that isn't trump.`, '#hand');
  } else if (kind === 'play' && T) {
    plays++;
    if (plays === 1) {
      tipFor = kind;
      const mine = G.hands[0].filter(c => isRight(c, T) || isLeft(c, T)).length;
      const left = { S: 'C', C: 'S', H: 'D', D: 'H' }[T];
      show(`Trump is ${sym(T)} <b>${SNAME[T]}</b>. The best card is the <b>Jack of ${SNAME[T]}</b>. Next best is the <b>Jack of ${SNAME[left]}</b>, the other Jack of the same color, and it counts as trump.
        ${mine ? `<br>${mine === 2 ? 'Both of yours are' : 'Yours is'} glowing.` : '<br>You don\'t have either one this hand.'}`, '#hand');
      if (mine) glowBowers();
    } else if (plays === 2) {
      tipFor = kind;
      show(`If someone leads a suit, you have to <b>follow</b> it if you can. Can't? Play trump to win it, or throw your lowest card.<br>Our team needs <b>3 of the 5 tricks</b> to score.`, '#hand');
    }
  }
}

/** You made the decision the current tip was about. */
export function tourAnswered(kind) {
  if (!active) return;
  if (seen.end && (kind === 'handOver' || kind === 'gameOver')) { finish('completed'); return; } // tapped Next hand instead
  if (tipFor === kind) hide();
}

/** Something happened in the game (same events Chappy reacts to). */
export function tourEvent(name) {
  if (!active) return;
  if (name === 'handScored' && !seen.end) {
    seen.end = 1;
    setTimeout(() => {
      if (!active) return;
      show(`That's your first hand! Tap <b>📋</b> any time to see what everyone played, and <b>?</b> for settings and the full rules.<br><br>Now go win me some points.`, null, { last: true, glow: ['#reviewBtn', '#menuBtn'] });
    }, 1200);
  }
}

function glowBowers() {
  const T = G.trump;
  const mark = () => {
    const ids = new Set(G.hands[0].filter(c => isRight(c, T) || isLeft(c, T)).map(c => c.id));
    document.querySelectorAll('#hand .card').forEach(e => e.classList.toggle('bower', ids.has(e.dataset.id)));
  };
  mark();
  handWatch = new MutationObserver(() => { handWatch.disconnect(); mark(); handWatch.observe($('#hand'), { childList: true }); });
  handWatch.observe($('#hand'), { childList: true });
}

function finish(how) {
  if (!active) return;
  active = false; hide(); setClean(false); storage('done');
  track(how === 'skipped' ? 'tour_skip' : 'tour_complete');
}

/** "Show walkthrough again" in the menu: clears the flag so the next game starts with the tour. */
export function resetTour() { storage('again'); }
export function tourActive() { return active; }
