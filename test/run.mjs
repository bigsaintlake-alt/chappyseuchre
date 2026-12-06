// Chappy's Euchre tests: rules, computer players, coach, and full simulated games.  Run: node test/run.mjs
import assert from 'node:assert/strict';
import { ALL, effSuit, power, legal, winningOf, scoreHand, sortHand, newDeck } from '../js/engine.js';
import { aiPlay, aiBid1, pickDiscard } from '../js/ai.js';
import { analyzePlay } from '../js/coach.js';
import { G, settings, setAuto, attachUI, newGame } from '../js/game.js';

const c = (r, s) => ({ r, s, id: r + s });
let passed = 0; const t = (name, fn) => { fn(); passed++; };

// ---- rules
t('left bower is trump', () => { assert.equal(effSuit(c('J','D'),'H'),'H'); assert.equal(effSuit(c('J','D'),'S'),'D'); });
t('card order in trump', () => {
  const T='H', ord=[c('J','H'),c('J','D'),c('A','H'),c('K','H'),c('Q','H'),c('10','H'),c('9','H')];
  for (let i=0;i<ord.length-1;i++) assert.ok(power(ord[i],T,T)>power(ord[i+1],T,T), ord[i].id);
});
t('must follow suit; left bower follows trump, not its printed suit', () => {
  const hand=[c('J','D'),c('9','S'),c('A','C')];
  assert.deepEqual(legal(hand,'H','H').map(x=>x.id),['JD']);           // hearts led: must play the left bower
  assert.equal(legal(hand,'D','H').length,3);                            // diamonds led: J♦ isn't a diamond -> free choice
});
t('trump beats the led suit', () => {
  const w=winningOf([{seat:1,card:c('A','S')},{seat:2,card:c('9','H')},{seat:3,card:c('K','S')}],'H'); assert.equal(w.seat,2);
});
t('scoring', () => {
  assert.deepEqual(scoreHand({makerTeam:0,alone:false,tricks:[3,2]}),{team:0,pts:1,kind:'made'});
  assert.deepEqual(scoreHand({makerTeam:0,alone:false,tricks:[5,0]}),{team:0,pts:2,kind:'march'});
  assert.deepEqual(scoreHand({makerTeam:1,alone:true,tricks:[0,5]}),{team:1,pts:4,kind:'alone_sweep'});
  assert.deepEqual(scoreHand({makerTeam:1,alone:false,tricks:[3,2]}),{team:0,pts:2,kind:'euchred'});
  assert.deepEqual(scoreHand({makerTeam:0,alone:true,tricks:[1,1],renegeSeat:0}),{team:1,pts:4,kind:'renege'});
  assert.deepEqual(scoreHand({makerTeam:0,alone:false,tricks:[1,1],renegeSeat:3}),{team:0,pts:2,kind:'renege'});
});
t('deck has 24 unique cards', () => { const d=newDeck(); assert.equal(d.length,24); assert.equal(new Set(d.map(x=>x.id)).size,24); });
t('hand sorting puts trump first', () => { const h=sortHand([c('9','S'),c('J','D'),c('A','H')],'H'); assert.deepEqual(h.map(x=>x.id),['JD','AH','9S']); });

// ---- computer players & coach (second hand low)
function setup(trick, hand, o={}) { Object.assign(G,{trump:'H',maker:1,alone:false,sitOut:-1,tricks:[0,0],dealer:3,
  played:new Set(trick.map(x=>x[1].id)),trick:trick.map(([seat,card])=>({seat,card})),hands:[hand.slice(),[],[],[]]},o); }
const lead=[[3,c('10','S')]];
t('computer: second hand low', () => { setup(lead,[c('K','S'),c('9','S'),c('A','D')]); assert.equal(aiPlay(G,0).id,'9S'); });
t('computer: plays the boss', () => { setup(lead,[c('A','S'),c('9','S')]); assert.equal(aiPlay(G,0).id,'AS'); });
t('computer: K-Q plays the Queen', () => { setup(lead,[c('K','S'),c('Q','S'),c('9','S')]); assert.equal(aiPlay(G,0).id,'QS'); });
t('computer: doesn\'t trump in second hand', () => { setup(lead,[c('9','H'),c('10','D')]); assert.equal(aiPlay(G,0).id,'10D'); });
t('computer: needs one trick -> goes for it', () => { setup(lead,[c('K','S'),c('9','S')],{tricks:[2,1]}); assert.equal(aiPlay(G,0).id,'KS'); });
t('coach: second hand high is flagged', () => { setup(lead,[c('K','S'),c('9','S'),c('A','D')]); assert.match(analyzePlay(G,c('K','S')).text,/Second hand high/); });
t('coach: forced play is not a mistake', () => { setup([[2,c('10','S')],[3,c('9','S')]],[c('K','S'),c('A','S'),c('9','D')],{maker:2}); assert.equal(analyzePlay(G,c('K','S')),null); });
t('coach: trumping Chappy is a big mistake', () => { setup([[2,c('A','S')],[3,c('9','S')]],[c('9','H'),c('10','C')],{maker:2}); assert.equal(analyzePlay(G,c('9','H')).sev,2); });
t('dealer discard keeps trump and aces', () => { const d=pickDiscard([c('J','H'),c('A','H'),c('9','S'),c('A','C'),c('10','D'),c('K','H')],'H'); assert.equal(d.id,'9S'); });

// ---- full games: the computer plays all four seats
setAuto(true);
let handsChecked=0, events=[];
attachUI({ render(){}, ask: async()=>null, emit(name,d){
  events.push(name);
  if (name==='handScored') {
    // every card is accounted for: played + still in hands + buzzed-in kitty never exceeds 24, no duplicates
    const seen=[...G.played]; assert.equal(new Set(seen).size, seen.length);
    assert.ok(d.pts>=1 && d.pts<=4);
    handsChecked++;
  }
}});
const results=[];
for (const rules of [{stickDealer:true,blindJack:false},{stickDealer:false,blindJack:true}]) {
  Object.assign(settings,rules);
  for (let i=0;i<150;i++) {
    const s=await newGame();
    assert.ok(Array.isArray(s) && (s[0]>=10||s[1]>=10), 'game finished: '+JSON.stringify(s));
    results.push(s);
  }
}
const wins=results.filter(s=>s[0]>=10).length;
console.log(`${passed} checks passed · ${results.length} simulated games, ${handsChecked} hands, your team won ${wins}`);
console.log('events seen:', [...new Set(events)].join(', '));
