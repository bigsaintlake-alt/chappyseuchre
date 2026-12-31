// Chappy's Euchre – start-up: connects the game to the screen, Chappy, sound, saving and analytics.
import { G, settings, attachUI, newGame } from './game.js';
import { render, ask, initUI, showBarn, showReport, closeReport, cancelPending } from './ui.js';
import { shouldTour, startTour, tourAsk, tourAnswered, tourEvent, resetTour } from './tour.js';
import { initChappy, chappyReacts } from './chappy.js';
import { initAudio, IS_APP } from './audio.js';
import { prefs, recordLifetime } from './storage.js';
import { grade } from './coach.js';
import { track } from './analytics.js';

// house rules and pace from saved settings
settings.speed = prefs.speed;
settings.stickDealer = prefs.stickDealer;
settings.blindJack = prefs.blindJack;

const CALLER = ['you', 'lefty', 'chappy', 'righty'];

function onGameEvent(name, d) {
  chappyReacts(name, d);
  tourEvent(name, d);
  switch (name) {
    case 'gameStart':
      closeReport(); track('game_start');
      break;
    case 'renege':
      track('renege');
      break;
    case 'handScored':
      track('hand_end', {
        hand_result: d.kind, called_by: d.kind === 'renege' ? '' : CALLER[d.maker], went_alone: !!d.alone,
        points_to: d.team === 0 ? 'us' : 'them', points: d.pts, hand_number: d.handNo,
      });
      break;
    case 'barn':
      showBarn(d.team); track('in_the_barn', { team: d.team === 0 ? 'us' : 'them' });
      break;
    case 'gameOver': {
      const gr = grade(G);
      recordLifetime({ won: d.won, stats: G.stats, mistakes: G.log.length, gradeLetter: gr.g });
      track('game_end', { game_result: d.won ? 'won' : 'lost', score_us: G.scores[0], score_them: G.scores[1], hands: G.stats.hands, mistakes: G.log.length, grade: gr.g });
      showReport(true);
      break;
    }
  }
}

initChappy({ render });
// every decision the game waits for also passes by the walkthrough, which may show a tip about it
const askWithTour = kind => { tourAsk(kind); return ask(kind).then(v => { tourAnswered(kind); return v; }); };
attachUI({ render, ask: askWithTour, emit: onGameEvent });
initUI();
initAudio();

/** Start a game, with the walkthrough first if this is someone's first visit. */
async function begin() {
  if (shouldTour()) { G.gen++; render(); await startTour(); } // G.gen++ stops any game already running
  newGame();
}
begin();

// menu: "Show the walkthrough again" starts a new game with the tour
document.getElementById('tourBtn').onclick = () => {
  document.getElementById('modal').classList.remove('show');
  resetTour(); cancelPending(); begin();
};

// Offline play and "install" on the website. Not in the iPhone app, which already has everything built in.
if (!IS_APP && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
