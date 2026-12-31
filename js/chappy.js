// Chappy's Euchre – Chappy's personality: what he says (and yells) when things happen.
import { G } from './game.js';
import { MAJOR } from './coach.js';
import { speak, buzz, moo } from './audio.js';

const ROUGH = /shit|fuck|hell|crap|damn|gummies/i;
let clean = false; // during the first-game walkthrough Chappy keeps it friendly
/** Turn Chappy's language down (true) or back to normal (false). */
export function setClean(on) { clean = !!on; }
const pick = a => { const ok = clean ? a.filter(l => !ROUGH.test(l)) : a; const list = ok.length ? ok : a; return list[(Math.random() * list.length) | 0]; };

const WTF = 'What the fuck?!';
const TRICK_LINES = ['Nice!', 'Good one, partner!', 'Atta boy!', 'Love it!', 'Big play!', "That's my partner!"];
const WIN_LINES = ['Nice hand, partner!', "That's what I'm talking about!", "Now we're cooking!", 'Atta boy!', "You're a natural!", 'Look at you go!', 'Hell yeah, partner!'];
const EUCHRE_LINES = ["Euchred 'em! Hell yeah, partner!", "That's how you set 'em!", 'Get euchred, boys!', 'Sit down, boys, you got euchred!'];
const SWEEP_LINES = ["All five! You're a legend!", "March! Now that's euchre!", 'Clean sweep, baby!'];
const MY_BAD_LINES = ["My bad, partner. That one's on me.", "Ah hell, I shouldn't have called that.", "Okay, that one's on me.", "Don't look at me like that.", "Maybe I'm the one on gummies.", 'Yeah yeah, I screwed that up.'];
const BAD_CARDS_LINES = ['Horrible cards.', 'Nothing you could do with those cards.', 'We got dealt garbage.', 'Who shuffled this crap?', "Can't win with cards like that.", 'Not your fault, those cards were horrible.'];
const MILD_LINES = ['Coulda played that a little better.', "Eh, we'll get 'em next hand.", 'Tighten it up, partner.', 'Close. Watch your cards, though.'];
const LOSS_LINES = ["You're a dumb shit!", 'Nice going, dumb shit.', "Jesus Christ, you're a dumb shit.", 'Who taught you this game, dumb shit?', "Unbelievable. You're a dumb shit.", 'Are you on gummies?', 'Seriously, are you on gummies?'];

let render = () => {};
let lineId = 0;
let badThisTrick = false;

export function initChappy(opts) { render = opts.render; }

/** Chappy says something: speech bubble plus voice. ms = how long the bubble stays (0 = until the next hand). */
export function chappySay(text, ms = 0, spoken = null, mode = 'queue') {
  const id = ++lineId; G.bubbles[2] = text; render(); speak(spoken || text, mode);
  if (ms) setTimeout(() => { if (lineId === id && G.bubbles[2] === text) { delete G.bubbles[2]; render(); } }, ms);
}

/** You just made a big mistake. */
export function wtf() {
  badThisTrick = true; buzz('bad');
  if (clean) chappySay('Whoa, careful there!', 2200, null, 'cut'); else chappySay(WTF, 2200, 'What the fuck?', 'cut');
}

/** You lost a hand: only blame you if you actually messed up this hand. */
function lostHand() {
  const mine = G.log.filter(m => m.hand === G.handNo), big = mine.some(m => m.sev >= MAJOR);
  if (big) chappySay(pick(clean ? MILD_LINES : LOSS_LINES));
  else if (G.maker === 2) chappySay(pick(MY_BAD_LINES));
  else if (mine.length) chappySay(pick(MILD_LINES));
  else chappySay(pick(BAD_CARDS_LINES));
}

/** React to game events (wired up in main.js). */
export function chappyReacts(name, d) {
  switch (name) {
    case 'trickStart': badThisTrick = false; break;
    case 'trickWon':
      if (d.seat === 0 && !badThisTrick && G.sitOut !== 2 && d.t < 4 && Math.random() < 0.35) chappySay(pick(TRICK_LINES), 1600, null, 'quiet');
      break;
    case 'blindJack': speak("Jack up! I'm going alone, blind!", 'cut'); break;
    case 'renege': if (d.seat === 0) { buzz('bad'); chappySay('You reneged?! 🤦', 0, clean ? 'You reneged!' : 'You reneged? What the fuck!', 'cut'); } break;
    case 'handScored':
      if (d.kind === 'renege') break; // he already let you have it
      if (d.team === 1) lostHand();
      else chappySay(pick(d.kind === 'euchred' ? EUCHRE_LINES : d.kind === 'march' || d.kind === 'alone_sweep' ? SWEEP_LINES : WIN_LINES));
      break;
    case 'barn':
      buzz('moo'); moo();
      setTimeout(() => speak(d.team === 0 ? 'Moo! Get ready to milk the cow!' : 'Moo. They are in the barn. Get ready to milk the cow!', 'queue'), 1500);
      break;
    case 'gameOver': if (d.won) { chappySay('We won! Best partner ever!'); buzz('good'); } break;
  }
}
