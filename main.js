import * as E from './engine.js';
import * as AI from './ai.js';
import { createScene } from './scene.js';
import { clock } from './clock.js';
import { showTitle } from './title.js';
import { runTutorial } from './tutorial.js';
import { createUI, NAMES } from './ui.js';
import * as audio from './audio.js';
const { sfx } = audio;
const $ = (s) => document.querySelector(s);
const Q = new URLSearchParams(location.search);

const scene = createScene($('#stage'));
let ui, g, t0 = 0, level = 1;
const wait = (ms) => scene.wait(ms);

const none = () => [0, 0, 0, 0], one = (r, k = 1) => E.RES.map((_, i) => (i === r ? k : 0)), flip = (a) => a.map((n) => -n);
const anyOf = (a) => a[Math.floor(Math.random() * a.length)];
function moved(p, arr, ms = 1300, from = -1) { const h = none(); h[p] = arr; if (from >= 0) h[from] = flip(arr); ui.haul(h, ms); }
const swing = (plus, minus) => plus.map((n, i) => n - minus[i]);
function mono(p, r) { const had = g.players.map((q) => q.res[r]), n = E.monopoly(g, p, r); return had.map((k, o) => one(r, o === p ? n : -k)); }
const told = {};
function milestones(p) {
  for (const [k, ok, name] of [['longest', g.longest === p, '최장 길'], ['army', g.army === p, '최다 무사']]) {
    if (ok && told[k] !== p) { told[k] = p; ui.note(p, `${name}, 2점`); return; }
    if (!ok && told[k] === p) told[k] = -1;
  }
  if (p && E.vp(g, p, false) >= 8 && !told['near' + p]) { told['near' + p] = true; ui.talk(p, 'near'); }
}

async function useRobber(p) {
  if (p === 0) {
    ui.must('약탈대 이동'); scene.setLean(true); scene.robberMode(true);
    const hex = await new Promise((r) => scene.showSpots('hex', g.hexes.filter((h) => h.id !== g.robber).map((h) => h.id), r));
    scene.clearSpots(); scene.robberMode(false); ui.must(''); g.robber = hex; await scene.moveRobber(hex); sfx.slam();
    const vs = E.victims(g, 0, hex);
    if (vs.length) {
      const o = vs.length > 1 ? await ui.choose('빼앗을 상대 선택', vs) : vs[0], r = E.steal(g, 0, o);
      sfx.card(); moved(0, one(r), 1600, o); ui.talk(o, 'robbed'); ui.render(); await wait(900);
    } else ui.note(0, '빼앗은 자원 없음');
  } else {
    const { hex, victim } = AI.robberPick(g, p);
    g.robber = hex; await scene.moveRobber(hex); sfx.slam();
    if (victim >= 0) {
      const r = E.steal(g, p, victim); sfx.card(); ui.render();
      if (victim === 0) { moved(p, one(r), 1600, 0); ui.lose(one(r)); ui.talk(p, 'steal'); await wait(1500); }
      else { const h = none(); h[p] = 1; h[victim] = -1; ui.haul(h, 1300); await wait(900); } // 상대끼리 뺏은 것은 무엇인지 비밀이다
    }
  }
  ui.render();
}

async function rollPhase(p) {
  const d = E.rollDice(g), n = d[0] + d[1];
  await scene.roll(p, d, p === 0 ? 900 : 700, sfx.dice); ui.dice(d); ui.number(n); await wait(p ? 480 : 620);
  if (n === 7) {
    scene.scare(); scene.look((i) => ({ 1: -0.75, 2: 0.9, 3: 0.95 }[i])); sfx.bang(); ui.talk(anyOf([1, 2, 3]), 'roll7'); await wait(850);
    const cut = none(); for (const o of [1, 2, 3]) { const k = E.mustDiscard(g, o); if (k) { const c = AI.discardPick(g, o, k); E.discard(g, o, c); cut[o] = flip(c); } }
    if (cut.some(Array.isArray)) { ui.haul(cut, 1300); ui.render(); await wait(1300); }
    const mine = E.mustDiscard(g, 0);
    if (mine) { const c = await ui.discard(mine); E.discard(g, 0, c); ui.lose(c); }
    ui.render();
    await useRobber(p);
  } else {
    const got = E.produce(g, n);
    scene.glowTiles(n); ui.haul(got); if (E.sum(got[0])) sfx.card();
    ui.render(); await wait(got.some((a) => E.sum(a)) ? (p ? 1050 : 1350) : 550); ui.haul(null);
  }
}

async function humanTurn() {
  const st = ui.state;
  st.phase = 'locked'; st.mode = ''; ui.render(); scene.setLean(false);
  scene.look((i) => gazeTo(i, 0));
  if (AI.knightFirst(g, 0)) {
    st.phase = 'roll'; ui.render(); let ev; do ev = await ui.next(); while (ev.k !== 'roll' && !(ev.k === 'play' && ev.t === 'knight'));
    st.phase = 'locked'; if (ev.k === 'play') { E.useDev(g, 0, 'knight'); await useRobber(0); milestones(0); if (E.checkWin(g)) return; } ui.render();
  } else await wait(600);
  await rollPhase(0);
  let mode = '', free = 0;
  const spots = { road: E.roadSpots, sett: E.settSpots, city: E.citySpots }, open = () => Object.keys(spots).filter((k) => E.has(g.players[0], E.COST[k])).map((kind) => ({ kind, ids: spots[kind](g, 0) }));
  for (;;) {
    if (E.checkWin(g)) return;
    st.phase = free ? 'locked' : 'main'; st.mode = mode; ui.render();
    scene.setLean(true); scene.showSets(mode ? [{ kind: mode, ids: spots[mode](g, 0) }] : open(), (id, kind) => ui.emit({ k: 'spot', id, kind }), !mode);
    const ev = await ui.next();
    if (ev.k === 'spot') {
      const m = ev.kind; mode = ''; st.phase = 'locked'; st.mode = ''; scene.clearSpots();
      if (m === 'road') { E.placeRoad(g, 0, ev.id, free > 0); ui.render(); await scene.addRoad(0, ev.id); }
      if (m === 'sett') { E.placeSett(g, 0, ev.id); ui.render(); await scene.addSett(0, ev.id); }
      if (m === 'city') { E.placeCity(g, 0, ev.id); ui.render(); await scene.addCity(0, ev.id); }
      sfx.place(); milestones(0);
      if (free && --free && E.roadSpots(g, 0).length) { mode = 'road'; ui.must('길 1칸 더'); } else { if (m === 'road') ui.must(''); free = 0; }
    } else if (ev.k === 'cancel') { if (!free) mode = ''; }
    else if (free) continue;
    else if (spots[ev.k]) mode = mode === ev.k ? '' : ev.k;
    else if (ev.k === 'dev') {
      mode = ''; const t = E.buyDev(g, 0); sfx.card(); ui.note(0, `${E.DEV_NAME[t]}${t === 'vp' ? ', 1점' : ''}`, 2000);
    } else if (ev.k === 'trade') {
      mode = ''; st.mode = 'trade'; st.phase = 'locked'; ui.render(); scene.clearSpots(); scene.setLean(false); [1, 2, 3].forEach((i) => setTimeout(() => scene.act(i, 'think'), i * 130)); scene.look((i) => gazeTo(i, 0));
      const t = await ui.trade((p, give, get) => AI.accepts(g, p, 0, give, get));
      if (!t || t.to < 0) [1, 2, 3].forEach((i) => scene.act(i, 'idle')); else { [1, 2, 3].forEach((i) => i !== t.to && scene.act(i, 'idle')); scene.face(t.to); if (t.to !== 2) await scene.wait(520); await scene.act(t.to, 'decide', (how) => (how === 'slam' ? sfx.slam() : sfx.card())); setTimeout(() => { scene.act(t.to, 'idle'); scene.face(0); }, 1100 / clock.speed); }
      if (t) { if (t.to < 0) E.bankTrade(g, 0, t.give, t.get); else E.swap(g, 0, t.to, t.give, t.get); moved(0, swing(t.get, t.give), 1500, t.to); sfx.card(); }
    } else if (ev.k === 'play') {
      mode = ''; st.phase = 'locked'; E.useDev(g, 0, ev.t); ui.render();
      if (ev.t === 'knight') { await useRobber(0); milestones(0); }
      if (ev.t === 'plenty') { const a = await ui.pickRes('받을 자원 선택', 2); a.forEach((n, r) => { while (n-- > 0) E.takeBank(g, 0, r); }); moved(0, a); }
      if (ev.t === 'mono') { const r = (await ui.pickRes('징발할 자원 선택', 1)).findIndex((n) => n), h = mono(0, r); if (h[0][r]) ui.haul(h, 1700); else ui.note(0, `${E.RES[r]} 없음`); }
      if (ev.t === 'roads') { free = Math.min(2, E.LIMIT.road - g.players[0].road); if (free && E.roadSpots(g, 0).length) { mode = 'road'; ui.must('길 2칸 선택'); } else free = 0; }
    } else if (ev.k === 'end') break;
  }
  st.phase = 'wait'; st.mode = ''; scene.clearSpots(); scene.setLean(false); ui.render();
}

const GAZE = { 1: { 0: 0.42, 2: -0.5, 3: -0.06 }, 2: { 0: 0, 1: -0.6, 3: 0.6 }, 3: { 0: -0.42, 1: 0.06, 2: 0.5 } };
const gazeTo = (i, k) => GAZE[i]?.[k] ?? 0;
async function aiTurn(p, human = 0) {
  if (p) { ui.state.phase = 'wait'; ui.render(); scene.act(p, 'think'); scene.look((i) => (i === p ? 0 : gazeTo(i, p))); }
  const T0 = performance.now(); let played = false;
  const knight = async () => { E.useDev(g, p, 'knight'); ui.note(p, '호위 무사', 900); await wait(700); await useRobberAuto(p); milestones(p); };
  if (AI.knightFirst(g, p)) { await knight(); if (E.checkWin(g)) return; }
  await rollPhase(p);
  for (let i = 0; i < 40; i++) {
    if (E.checkWin(g)) return;
    const x = AI.next(g, p, human);
    if (x.type === 'end') break;
    if (p && !played && ['road', 'sett', 'city', 'dev', 'bank', 'swap'].includes(x.type)) { // 한 차례에 한 번, 카드를 내려놓는다
      played = true; await wait(Math.max(0, 900 - (performance.now() - T0)));
      await scene.act(p, 'decide', (how) => (how === 'slam' ? sfx.slam() : sfx.card()));
    }
    if (x.type === 'road') { E.placeRoad(g, p, x.id); await scene.addRoad(p, x.id); sfx.place(); milestones(p); }
    if (x.type === 'sett') { E.placeSett(g, p, x.id); await scene.addSett(p, x.id); sfx.place(); await wait(450); milestones(p); }
    if (x.type === 'city') { E.placeCity(g, p, x.id); ui.talk(p, 'city'); await scene.addCity(p, x.id); sfx.place(); await wait(450); milestones(p); }
    if (x.type === 'dev') { E.buyDev(g, p); sfx.card(); await wait(300); }
    if (x.type === 'knight') await knight();
    if (x.type === 'plenty') { E.useDev(g, p, 'plenty'); const a = none().concat(0); x.pick.forEach((r) => { if (E.takeBank(g, p, r)) a[r]++; }); moved(p, a); await wait(900); }
    if (x.type === 'mono') { E.useDev(g, p, 'mono'); const h = mono(p, x.r); ui.haul(h, 1700); if (h[0][x.r] < 0) { ui.render(); ui.lose(one(x.r)); } await wait(1300); }
    if (x.type === 'roads') { E.useDev(g, p, 'roads'); for (let k = 0; k < 2; k++) { const e = AI.freeRoad(g, p); if (e !== null) { E.placeRoad(g, p, e, true); await scene.addRoad(p, e); sfx.place(); } } milestones(p); }
    if (x.type === 'bank') { E.bankTrade(g, p, x.give, x.get); sfx.card(); }
    if (x.type === 'swap') { E.swap(g, p, x.to, x.give, x.get); sfx.card(); moved(p, swing(x.get, x.give), 1200, x.to); await wait(900); }
    if (x.type === 'ask') {
      scene.act(p, 'offer'); scene.look((i) => gazeTo(i, 0));
      scene.face(p); const yes = await ui.offer(p, x.give, x.get); setTimeout(() => scene.face(0), 500 / clock.speed);
      if (yes) { E.swap(g, p, 0, x.give, x.get); moved(0, swing(x.give, x.get), 1300, p); sfx.card(); }
      scene.actors[p].drop(); scene.act(p, 'think');
    }
    ui.render(); await wait(110);
  }
}
async function useRobberAuto(p) {
  if (p) return useRobber(p);
  const { hex, victim } = AI.robberPick(g, 0); g.robber = hex; await scene.moveRobber(hex); if (victim >= 0) E.steal(g, 0, victim);
}

async function setup(first) {
  const order = [0, 1, 2, 3].map((i) => (i + first) % 4);
  ui.state.setup = true;
  for (const [i, p] of [...order, ...order.slice().reverse()].entries()) {
    g.turn = p; ui.turn(p); ui.render();
    let v;
    if (p === 0) {
      scene.setLean(true);
      ui.must(i < 4 ? '첫 마을 위치' : '둘째 마을 위치');
      v = await new Promise((r) => scene.showSpots('sett', E.settSpots(g, 0, true), r));
    } else { await wait(260); v = AI.setupSett(g, p); }
    scene.clearSpots(); E.placeSett(g, p, v, true); await scene.addSett(p, v); sfx.place();
    if (i >= 4) moved(p, E.setupGain(g, p, v), 1100);
    let e;
    if (p === 0) { ui.must('길 위치'); e = await new Promise((r) => scene.showSpots('road', E.roadSpots(g, 0, v), r)); ui.must(''); } else e = AI.setupRoad(g, p, v);
    scene.clearSpots(); E.placeRoad(g, p, e, true); await scene.addRoad(p, e); sfx.place(); ui.render();
  }
  ui.state.setup = false; scene.setLean(false);
}

async function play(lv = level) {
  level = lv; g = E.newGame(Q.has('seed') ? +Q.get('seed') : undefined); g.level = lv; g.who = scene.who.slice(); for (const k in told) delete told[k]; window.__game = { g, scene, E, ui };
  ui.setGame(g); ui.state.phase = 'wait'; ui.state.mode = ''; scene.setBoard(g);
  $('#hud').hidden = false; ui.render(); t0 = Date.now();
  const first = Math.floor(Math.random() * 4);
  await setup(first);
  g.turn = first; g.turnNo = 1;
  while (g.winner < 0) {
    scene.setTurn(g.turn); ui.turn(g.turn); ui.render();
    if (g.turn === 0) await humanTurn(); else await aiTurn(g.turn);
    if (g.turn) scene.act(g.turn, 'idle');
    if (g.winner < 0) E.nextTurn(g);
  }
  finish();
}
async function finish() {
  scene.setTurn(-1); scene.clearSpots(); scene.setLean(false); ui.state.phase = 'wait'; ui.say('', 0); ui.haul(null); ui.render(); sfx.end(); [1, 2, 3].forEach((i) => scene.pose(i, i === g.winner ? 'win' : 'lose')); ui.talk(g.winner || anyOf([1, 2, 3]), g.winner ? 'win' : 'lose'); document.body.classList.remove('myturn', 'theirs');
  const s = Math.round((Date.now() - t0) / 1000), w = g.winner, el = $('#end');
  const rows = g.players.slice().sort((a, b) => E.vp(g, b.id) - E.vp(g, a.id)).map((p) => `<tr><td>${NAMES[p.id]}</td><td>${E.vp(g, p.id)}점</td></tr>`).join('');
  el.innerHTML = `<div class="sheet"><h1>${w === 0 ? '승리' : `${NAMES[w]} 승리`}</h1><p>${AI.LEVELS[g.level].name}, ${Math.floor(s / 60)}분 ${s % 60}초</p><table>${rows}</table><button class="btn main" data-key="Space">한 판 더</button> <button class="btn" data-key="Esc">타이틀로</button></div>`;
  el.hidden = false;
  const [again, home] = el.querySelectorAll('button'); again.onclick = async () => { el.hidden = true; await scene.recast(); ui.meet(); play(); }; home.onclick = () => location.reload();
}

Promise.all([document.fonts.load('800 40px "Pretendard Variable"', '0123456789:'), document.fonts.load('600 16px "Pretendard Variable"', '차례')]).catch(() => {}).then(() => {
  let again = null; try { again = JSON.parse(sessionStorage.getItem('again')); sessionStorage.removeItem('again'); } catch {} // 메뉴의 다시하기로 돌아온 경우
  if (again) { clock.speed = again.speed; if (again.mute) audio.toggle(); }
  ui = createUI(scene);
  scene.setBoard(E.newGame(7));
  if (again) { for (const k of ['pointerdown', 'keydown']) addEventListener(k, audio.start, { once: true }); $('#title').hidden = true; play(again.lv); return; } // 소리는 브라우저 규칙상 첫 터치부터 난다
  showTitle({ onStart: (lv) => { audio.start(); play(lv); }, onTutorial: () => { audio.start(); runTutorial({ scene, ui, play }); } });
});
