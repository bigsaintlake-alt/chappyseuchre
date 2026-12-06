// Chappy's Euchre – sound: Chappy's voice, the moo, and phone vibration.
import { prefs } from './storage.js';

export const IS_APP = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const plugin = name => (IS_APP && window.Capacitor.Plugins && window.Capacitor.Plugins[name]) || null;

/* ---------- Chappy's voice ---------- */
// mode: 'cut' = stop whatever is playing and say this now; 'queue' = say it after; 'quiet' = only if nothing is playing.
// In the iPhone app Chappy uses the phone's native speech engine, which plays even with the silent switch on.
let nativeTalking = 0;
export function speak(text, mode = 'queue') {
  if (!prefs.soundOn) return;
  const TTS = plugin('TextToSpeech');
  if (TTS) {
    if (mode === 'quiet' && nativeTalking > 0) return;
    nativeTalking++;
    TTS.speak({ text, lang: 'en-US', rate: 1.0, pitch: 0.8, volume: 1.0, category: 'playback', queueStrategy: mode === 'cut' ? 0 : 1 })
      .catch(() => {}).finally(() => { nativeTalking = Math.max(0, nativeTalking - 1); });
    if (mode === 'cut') nativeTalking = 1;
    return;
  }
  try {
    const ss = window.speechSynthesis; if (!ss) return;
    const busy = ss.speaking || ss.pending;
    if (mode === 'quiet' && busy) return;
    const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 1.05; u.pitch = 0.8; u.volume = 1;
    ss.resume();
    if (mode === 'cut' && busy) { ss.cancel(); setTimeout(() => { try { ss.resume(); ss.speak(u); } catch (e) { /* ignore */ } }, 120); } // Safari drops a line spoken right after cancel
    else ss.speak(u);
  } catch (e) { /* no speech on this device */ }
}

/* ---------- the moo (made from scratch with Web Audio) ---------- */
let actx = null;
function getCtx() {
  try {
    if (!actx) { const C = window.AudioContext || window.webkitAudioContext; if (C) actx = new C(); }
    if (actx && actx.state !== 'running') actx.resume();
  } catch (e) { /* ignore */ }
  return actx;
}
export function moo() {
  if (!prefs.soundOn) return; const ctx = getCtx(); if (!ctx) return;
  try {
    const t = ctx.currentTime + 0.05, dur = 1.5;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(140, t); o.frequency.linearRampToValueAtTime(170, t + 0.3); o.frequency.linearRampToValueAtTime(110, t + dur);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.5; const lg = ctx.createGain(); lg.gain.value = 3; lfo.connect(lg); lg.connect(o.frequency);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 5;
    f.frequency.setValueAtTime(350, t); f.frequency.linearRampToValueAtTime(1000, t + 0.35); f.frequency.linearRampToValueAtTime(380, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6, t + 0.18);
    g.gain.setValueAtTime(0.6, t + dur - 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(ctx.destination);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
  } catch (e) { /* ignore */ }
}

/* ---------- vibration ---------- */
export function buzz(kind) {
  try {
    const H = plugin('Haptics');
    if (H) { if (kind === 'bad') H.notification({ type: 'ERROR' }); else if (kind === 'good') H.notification({ type: 'SUCCESS' }); else H.impact({ style: 'HEAVY' }); return; }
    if (navigator.vibrate) navigator.vibrate(kind === 'bad' ? [60, 40, 60] : 40);
  } catch (e) { /* ignore */ }
}

/* ---------- unlocking sound on phones ---------- */
// iPhone only lets a page make sound after a tap, so wake the voice and audio on touches.
let voiceUnlocked = false;
function unlock() {
  getCtx(); try { speechSynthesis.resume(); } catch (e) { /* ignore */ }
  if (voiceUnlocked) return; voiceUnlocked = true;
  try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* ignore */ }
}
export function initAudio() {
  document.addEventListener('pointerdown', unlock);
  // after the phone locks or you switch apps, Safari can leave the voice stuck: reset it when you come back
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { try { speechSynthesis.cancel(); speechSynthesis.resume(); } catch (e) { /* ignore */ } getCtx(); }
  });
  if (IS_APP) { try { plugin('StatusBar').setStyle({ style: 'DARK' }); } catch (e) { /* ignore */ } }
}

export function testSound() { getCtx(); speak('Chappy here. Can you hear me?', 'cut'); setTimeout(moo, 1900); }
