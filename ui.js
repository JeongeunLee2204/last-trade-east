import * as E from './engine.js';
import { RES_COLOR, ICON_SRC } from './tex.js';
import { COLORS } from './scene.js';
import * as audio from './audio.js';
import { pickLine } from './lines.js';
import { WHO } from './standee.js';
import { clock, SPEEDS } from './clock.js';
const { sfx } = audio;

const $ = (s) => document.querySelector(s);
export const NAMES = ['나', '', '', '']; // 상대 이름은 앉은 사람을 따라 meet()가 채운다
export const ICON = ICON_SRC.map((u) => `<svg viewBox="0 0 24 24" class="ic"><image href="${u}" width="24" height="24"/></svg>`);

export function createUI(scene) {
  let G = null, resolver = null; const queue = [];
  const emit = (ev) => { if (resolver) { const r = resolver; resolver = null; r(ev); } };
  const next = () => new Promise((r) => { resolver = r; });
  const state = { mode: '', phase: 'wait' };
  let subT = 0;

  const plates = [1, 2, 3].map((p) => {
    const d = document.createElement('div'); d.className = 'plate'; d.style.setProperty('--c', COLORS[p]);
    $('#plates').append(d); d.innerHTML = `<div class="id"><div class="n"><b></b><span class="v"></span></div><div class="r"></div><div class="x"></div></div>`; return d;
  });
  const meet = () => plates.forEach((d, i) => { d.querySelector('.n b').textContent = NAMES[i + 1] = WHO[scene.who[i + 1]]; }); meet();
  const syncHandY = () => {
    const hand = $('#hand');
    if (!document.body.classList.contains('tall') || !hand.classList.contains('picking')) { hand.style.bottom = ''; return; }
    hand.style.bottom = ($('#dock').offsetHeight + 24) + 'px';
  };
  function layout() {
    const w = innerWidth, h = innerHeight, tall = w / h < 1.15;
    document.body.classList.toggle('tall', tall);
    document.documentElement.style.setProperty('--z', Math.max(0.6, Math.min(1.7, tall ? Math.min(w / 540, h / 940) : Math.min(w / 1200, h / 690))).toFixed(3));
    scene.refit(); syncHandY();
  }
  addEventListener('resize', layout); layout();

  $('#hand').innerHTML = E.RES.map((n, r) => `<div class="res" style="--rc:${RES_COLOR[r]}">${ICON[r]}<span class="t">${n}</span><span class="q">0</span></div>`).join('');
  const cards = [...document.querySelectorAll('#hand .res')];

  const ACT = [['road', '길', '1'], ['sett', '마을', '2'], ['city', '성채', '3'], ['dev', '책략', '4'], ['trade', '교환', '5']];
  let buildOpen = false;
  function render() {
    const me = G.players[0], on = state.phase === 'main', busy = state.phase === 'locked', free = (id) => state.only == null || state.only === id;
    plates.forEach((d, i) => {
      const p = i + 1, pl = G.players[p];
      d.classList.toggle('on', G.turn === p && !state.setup);
      d.querySelector('.v').textContent = E.vp(G, p, G.winner >= 0) + '점';
      const bits = [];
      if (pl.dev.length) bits.push(`카드 <b>${pl.dev.length}</b>`);
      if (pl.knights) bits.push(`무사 <b>${pl.knights}</b>${G.army === p ? ' 최다' : ''}`);
      if (G.longest === p) bits.push('최장 길');
      d.querySelector('.r').textContent = `자원 ${E.sum(pl.res)}`; d.querySelector('.x').innerHTML = bits.join('&ensp;');
    });
    cards.forEach((c, r) => { c.classList.toggle('zero', !me.res[r]); c.querySelector('.q').textContent = me.res[r]; });
    const extra = [`길 ${me.len}칸${G.longest === 0 ? ' 최장' : ''}`];
    if (me.knights) extra.push(`무사 ${me.knights}${G.army === 0 ? ' 최다' : ''}`);
    $('#score').innerHTML = `<div class="v">${E.vp(G, 0)}<small> / ${E.WIN_VP}</small></div><div class="k">${extra.join(' · ')}</div><div class="pips">${Array.from({ length: E.WIN_VP }, (_, i) => `<i class="${i < E.vp(G, 0) ? 'got' : ''}"></i>`).join('')}</div>`;
    const cnt = {}; me.dev.forEach((d) => { cnt[d.t] = (cnt[d.t] || 0) + 1; });
    const early = state.phase === 'roll';
    let nk = 0; $('#dev').innerHTML = Object.entries(cnt).map(([t, n]) => {
      const label = E.DEV_NAME[t] + (n > 1 ? ` ${n}` : '');
      if (t === 'vp') return `<span>${label} +${n}점</span>`;
      const ok = E.canPlay(G, 0, t) && (on || (early && t === 'knight'));
      return `<button data-play="${t}" ${ok ? `data-key="${'QWER'[nk++]}"` : ''} title="${{ knight: '약탈대를 옮기고 자원 하나를 빼앗는다', roads: '길 두 칸을 공짜로 놓는다', plenty: '원하는 자원 두 장을 얻는다', mono: '한 가지 자원을 모두에게서 빼앗는다' }[t]}" ${ok ? '' : 'disabled'}>${label}</button>`;
    }).join('');
    const can = { road: E.roadSpots(G, 0).length, sett: E.settSpots(G, 0).length, city: E.citySpots(G, 0).length, dev: G.deck.length, trade: E.sum(me.res) };
    if (!$('#why').hidden) why();
    let any = false;
    let html = ACT.map(([id, n, key]) => {
      const c = E.COST[id], left = me.res.slice(), rich = !c || E.has(me, c);
      const cost = c ? c.flatMap((k, r) => Array.from({ length: k }, () => `<i class="${left[r]-- > 0 ? '' : 'lack'}" style="--rc:${RES_COLOR[r]}">${ICON[r]}</i>`)).join('') : '';
      const ok = on && free(id) && can[id] && rich, why = rich && !can[id] && c; if (ok && c) any = true;
      return `<button class="act ${c ? '' : 'plain'} ${ok ? 'can' : ''} ${state.mode === id ? 'on' : ''}" data-act="${id}" ${ok ? `data-key="${key}"` : 'disabled'}><em style="background-image:url(assets/ui/${id}.png)"></em><span>${n}</span><span class="c">${why ? (id === 'dev' ? '남은 카드 없음' : '자리 없음') : cost}</span></button>`;
    }).join('');
    const endOk = on && !busy && state.only == null;
    const goHtml = state.must ? `<button class="act go must" data-act="must" data-key="Space">${state.must}</button>` : early ? '<button class="act go hot" data-act="roll" data-key="Space">주사위</button>'
      : `<button class="act go ${endOk && !any ? 'hot' : ''}" data-act="end" ${endOk ? 'data-key="Space"' : 'disabled'}>차례 종료</button>`;
    html += goHtml;
    if ($('#acts').dataset.h !== html) { $('#acts').dataset.h = html; $('#acts').innerHTML = html; }

    const lockBuild = ['road', 'sett', 'city', 'dev'].includes(state.only);
    if (!on && !early) buildOpen = false;
    const drawerOn = lockBuild || (buildOpen && on);
    document.body.classList.toggle('build-open', drawerOn);
    const tradeOk = on && free('trade') && can.trade;
    const b3 = `<button class="act b3-build ${any ? 'can' : ''} ${drawerOn ? 'on' : ''}" data-build-toggle ${on ? '' : 'disabled'}><span>건설</span>${any ? '<i class="dot"></i>' : ''}</button>`
      + `<button class="act b3-trade ${tradeOk ? 'can' : ''}" data-act="trade" ${tradeOk ? '' : 'disabled'}><span>교환</span></button>`
      + goHtml;
    if ($('#bar3').dataset.h !== b3) { $('#bar3').dataset.h = b3; $('#bar3').innerHTML = b3; }
  }
  function why() {
    const me = G.players[0], hid = me.dev.filter((d) => d.t === 'vp').length;
    const need = (k, now, min, own, unit) => (k === 0 ? own : (k > 0 ? `지금은 ${NAMES[k]}, ${now(G.players[k])}${unit}` : `${min}${unit}부터 받는다`));
    const row = (n, t, v) => `<tr class="${v ? '' : 'none'}"><td>${n}<small>${t}</small></td><td>${v}점</td></tr>`;
    $('#why').innerHTML = `<h2>내 점수 ${E.vp(G, 0)} / ${E.WIN_VP}</h2><table>${row('마을', `${me.sett}개, 하나에 1점`, me.sett)}${row('성채', `${me.city}개, 하나에 2점`, me.city * 2)}${row('최장 길', `내 길 ${me.len}칸. ${need(G.longest, (p) => p.len, 5, '내가 가장 길다', '칸')}`, G.longest === 0 ? 2 : 0)}${row('최다 무사', `내 무사 ${me.knights}명. ${need(G.army, (p) => p.knights, 3, '내가 가장 많다', '명')}`, G.army === 0 ? 2 : 0)}${row('민심', hid ? '카드 ' + hid + '장, 상대에게는 안 보인다' : '카드를 사면 가끔 나온다', hid)}</table>`;
  }
  const showWhy = (v) => { $('#why').hidden = !v; if (v) why(); };
  const touch = matchMedia('(pointer:coarse)').matches; document.body.classList.toggle('touch', touch);
  const open = { p: false, a: touch };
  function fold() {
    const c = document.body.classList; c.toggle('fold-p', !open.p); c.toggle('fold-a', !open.a);
    $('#fold').textContent = open.a ? '되는 것만 보기' : '버튼 모두 보기'; scene.refit();
  }
  $('#fold').onclick = () => { sfx.click(); open.a = !open.a; fold(); };
  $('#plates').addEventListener('click', (ev) => { if (ev.target.closest('.id')) { sfx.click(); open.p = !open.p; fold(); } });
  $('#score').onclick = () => { sfx.click(); showWhy($('#why').hidden); };
  addEventListener('pointerdown', (ev) => { if (!ev.target.closest('#why,#score')) showWhy(false); }, true);
  fold();
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b || b.disabled) return;
    if (b.hasAttribute('data-build-toggle')) { sfx.click(); buildOpen = !buildOpen; return render(); }
    if (b.dataset.act === 'must') return nudge();
    if (b.dataset.act) { buildOpen = false; sfx.click(); emit({ k: b.dataset.act }); }
    if (b.dataset.play) { buildOpen = false; sfx.click(); emit({ k: 'play', t: b.dataset.play }); }
  });
  const NAME = { Space: 'Space', Enter: 'Enter', NumpadEnter: 'Enter', Escape: 'Esc', Backspace: 'Back' };
  const ARROW = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  addEventListener('keydown', (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const key = NAME[ev.code] ?? /^(?:Digit|Numpad)(\d)$/.exec(ev.code)?.[1] ?? /^Key(\w)$/.exec(ev.code)?.[1];
    const scope = ['#help', '#menu', '#ask', '#panel', '#end', '#title', '#hud'].map($).find((e) => !e.hidden), game = scope.id === 'hud';
    if (ARROW[ev.code]) { if (game && scene.picking) { ev.preventDefault(); scene.moveSpot(...ARROW[ev.code]); } return; }
    if (ev.code === 'Tab') { ev.preventDefault(); if (game && !state.mode) scene.setLean(!scene.lean); return; }
    if (!key) return;
    if (key === 'Space' || key === 'Enter' || key === 'Back') { ev.preventDefault(); document.activeElement?.blur(); }
    if (ev.repeat) return;
    if (key === 'Enter' && game && scene.pickSpot()) { hush(); return; }
    const find = (k) => [...scope.querySelectorAll(`[data-key="${k}"]:not(:disabled)`), ...(scope.id === 'panel' ? document.querySelectorAll(`#hand .pickable[data-key="${k}"]`) : [])].find((e) => e.offsetParent);
    const b = find(key) ?? (key === 'Enter' ? find('Space') : key === 'Space' ? find('Enter') : null) ?? $('#corner').querySelector(`[data-key="${key}"]`) ?? $('#menu').querySelector(`[data-key="${key}"]`);
    if (b) { if (ev.shiftKey && scope.id === 'panel') b.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); else b.click(); return; }
    if (game && key === 'P') return showWhy($('#why').hidden);
    if (game && key === 'V') { open.p = open.a = !(open.p && open.a); return fold(); }
    if (key === 'Esc') { if (!$('#why').hidden) return showWhy(false); emit({ k: 'cancel' }); }
  });
  const pip = (n, ink) => `<svg viewBox="0 0 30 30"><rect x="1" y="1" width="28" height="28" rx="5" fill="#d9cba8"/>${{ 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }[n].map((k) => `<circle cx="${8 + k % 3 * 7}" cy="${8 + Math.floor(k / 3) * 7}" r="2.7" fill="${ink}"/>`).join('')}</svg>`;
  let turnOf = 0, rolled = null; 
  function drawTurn() {
    const t = $('#turn'); t.style.setProperty('--c', COLORS[turnOf]);
    t.innerHTML = `<b>${turnOf ? `${NAMES[turnOf]}의 차례` : '내 차례'}</b>${rolled ? `<span class="d">${pip(rolled[0], '#1b140e')}${pip(rolled[1], '#9c2417')}<em class="${rolled[0] + rolled[1] === 7 ? 'seven' : ''}">${rolled[0] + rolled[1]}</em></span>` : ''}`;
  }
  function turn(p) {
    turnOf = p; rolled = null; drawTurn(); document.body.classList.toggle('myturn', p === 0); document.body.classList.toggle('theirs', p > 0);
  }
  const replay = (el, c) => { el.className = ''; void el.offsetWidth; el.className = c; };
  function lose(arr) { if (E.sum(arr)) { replay($('#hurt'), 'go'); sfx.slam(); } }
  function must(text, go = '판에서 고르기') { state.must = text && go; say(text, 0); document.body.classList.toggle('must', !!text); render(); }
  function nudge() { replay($('#sub'), 'shake'); scene.nudge(); sfx.no(); }
  document.querySelector('#stage').addEventListener('pointerdown', (ev) => { if (!ev.button && state.must && scene.picking && !scene.hovering) nudge(); });
  const dice = (d) => { rolled = d; drawTurn(); };
  function number(n) { const e = $('#num'); e.textContent = n; e.style.animationDuration = 850 / clock.speed + 'ms'; replay(e, n === 7 ? 'go seven' : 'go'); }
  let haulT = 0;
  function haul(got, ms = 0) {
    const e = $('#haul'), sg = (k) => (k > 0 ? '+' : '−') + Math.abs(k); clearTimeout(haulT); e.hidden = !got; if (!got) return;
    const row = (a, p) => { const s = typeof a === 'number' ? (a ? `<i>자원 ${sg(a)}</i>` : '') : a.map((k, r) => (k ? `<i style="--rc:${RES_COLOR[r]}">${ICON[r]}${E.RES[r]} ${sg(k)}</i>` : '')).join(''); return s && `<div class="${p ? '' : 'me'}" style="--c:${COLORS[p]}"><b>${NAMES[p]}</b>${s}</div>`; };
    const [me, ...rest] = got.map(row), them = rest.join('');
    e.innerHTML = me || them ? me + (them && `<section>${them}</section>`) : '<em>아무도 받지 못했다</em>'; e.style.animation = 'none'; void e.offsetWidth; e.style.animation = '';
    if (ms) haulT = setTimeout(() => { e.hidden = true; }, ms / clock.speed);
  }
  function note(p, text, ms = 1500) { haul([0, 0, 0, 0]); const e = $('#haul'); e.innerHTML = `<div class="${p ? '' : 'me'}" style="--c:${COLORS[p]}"><b>${NAMES[p]}</b><i>${text}</i></div>`; haulT = setTimeout(() => { e.hidden = true; }, ms / clock.speed); }
  const corner = () => {
    $('#corner').innerHTML = `<button data-c="fast" data-key="F" title="진행 속도" class="${clock.speed > 1 ? 'on' : ''}">${clock.speed > 1 ? clock.speed + '배속' : '일반'}</button><button data-c="menu">메뉴</button>`;
    $('#menu').innerHTML = `<div class="sheet"><nav><button class="btn" data-c="again">다시하기</button><button class="btn" data-c="help" data-key="H">단축키</button><button class="btn" data-c="mute" data-key="M">${audio.isMuted() ? '소리 켜기' : '소리 끄기'}</button><button class="btn" data-c="quit">타이틀로</button><button class="btn main" data-c="close" data-key="Esc">닫기</button></nav></div>`;
  };
  corner();
  $('#corner').onclick = $('#menu').onclick = (ev) => {
    const c = ev.target.closest('button')?.dataset.c, m = $('#menu');
    if (c === 'fast') { clock.speed = SPEEDS[(SPEEDS.indexOf(clock.speed) + 1) % SPEEDS.length]; corner(); return; }
    if (c === 'again') { try { sessionStorage.setItem('again', JSON.stringify({ lv: G.level, speed: clock.speed, mute: audio.isMuted() })); } catch {} return location.reload(); } // 새로 불러온 뒤 main.js가 같은 난이도로 바로 시작한다
    if (c === 'menu') { m.hidden = false; return; }
    if (c === 'mute') { audio.toggle(); corner(); return; }
    if (c === 'quit') return location.reload();
    if (c || ev.target === m) m.hidden = true;
    if (c === 'help') help(true);
  };
  function help(v) {
    $('#help').hidden = !v; if (!v) return;
    const row = (k, t) => `<tr><td>${k.split(' ').map((x) => `<kbd>${x}</kbd>`).join('')}</td><td>${t}</td></tr>`;
    $('#help').innerHTML = `<div class="sheet wide"><h2>단축키</h2><table class="keys">${row('Space', '차례 종료')}${row('1 2 3', '길, 마을, 성채')}${row('4 5', '카드 사기, 교환')}${row('Q W E R', '가진 카드 쓰기')}${row('← ↑ ↓ → Enter', '판에서 자리 고르기')}${row('Esc', '취소, 닫기')}${row('Tab', '시점 바꾸기')}${row('V', '화면 정보 펼치기, 접기')}${row('P', '내 점수 내역')}${row('F', '일반, 2배속, 4배속')}${row('M', '소리')}</table>
      <h3>교환창</h3><table class="keys">${row('1 – 5', '줄 자원, 버릴 자원')}${row('Shift', '함께 누르면 한 장 빼기')}${row('Q W E R T', '받을 자원')}${row('Z X C B', '바꿀 상대, 암시장')}${row('Y N', '들어온 제안에 답하기')}</table><button class="btn main" data-key="Esc">닫기</button></div>`;
    $('#help').onclick = (e) => { if (e.target.closest('button') || e.target.id === 'help') help(false); };
  }
  addEventListener('contextmenu', (ev) => { ev.preventDefault(); emit({ k: 'cancel' }); });
  addEventListener('wheel', (ev) => scene.setLean(ev.deltaY < 0), { passive: true });

  function say(html, ms = 2400) {
    clearTimeout(subT); $('#sub').innerHTML = html && `<span>${html}</span>`;
    if (ms) subT = setTimeout(() => { $('#sub').innerHTML = ''; }, ms);
  }
  let sayT = 0;
  function talk(p, kind) {
    if (!p || document.body.classList.contains('tutoring')) return;
    const m = { city: 'happy', steal: 'happy', near: 'happy', robbed: 'angry' }[kind]; if (m) scene.mood(p, m);
    const s = pickLine(scene.who[p], kind), d = $('#talk'); if (!s) return;
    clearTimeout(sayT); d.dataset.n = NAMES[p]; d.style.setProperty('--c', COLORS[p]); d.textContent = s;
    plates.forEach((e, i) => e.classList.toggle('talk', i === p - 1)); sayT = setTimeout(hush, 1900 + s.length * 80);
  }
  function hush() { clearTimeout(sayT); $('#talk').textContent = ''; plates.forEach((e) => e.classList.remove('talk')); }

  const panel = $('#panel');
  let handOff = null;
  function pickHand(out, max, changed, rates) {
    const have = G.players[0].res;
    const draw = () => cards.forEach((c, r) => {
      const left = have[r] - out[r]; c.querySelector('.q').textContent = left; c.classList.toggle('zero', !left && !out[r]); c.classList.toggle('pickable', have[r] > 0); c.dataset.key = r + 1;
      let o = c.querySelector('.out'); if (!o) { o = document.createElement('span'); o.className = 'out'; c.append(o); } o.textContent = out[r] ? '−' + out[r] : '';
      let u = c.querySelector('.undo'); if (!u) { u = document.createElement('button'); u.className = 'undo'; u.textContent = '빼기'; c.append(u); } u.hidden = !out[r];
      let t = c.querySelector('.rate'); if (!t) { t = document.createElement('span'); t.className = 'rate'; c.append(t); } t.textContent = rates ? rates[r] + ':1' : '';
    });
    const move = (ev, d) => {
      const c = ev.target.closest('.res'); if (!c) return; ev.preventDefault(); ev.stopPropagation(); const r = cards.indexOf(c), n = out[r] + d;
      if (n < 0 || n > have[r] || (d > 0 && E.sum(out) >= max)) return; out[r] = n; sfx.card(); changed(r); draw();
    };
    const hand = $('#hand'); hand.classList.add('picking'); hand.onclick = (ev) => move(ev, ev.target.closest('.out,.undo') ? -1 : 1); hand.oncontextmenu = (ev) => move(ev, -1);
    handOff = () => { hand.classList.remove('picking'); hand.style.bottom = ''; hand.onclick = hand.oncontextmenu = null; cards.forEach((c, r) => { c.classList.remove('pickable'); delete c.dataset.key; c.querySelector('.out')?.remove(); c.querySelector('.undo')?.remove(); c.querySelector('.rate')?.remove(); c.querySelector('.q').textContent = have[r]; c.classList.toggle('zero', !have[r]); }); handOff = null; };
    draw(); syncHandY(); return draw;
  }
  const tiles = (vals, keys, dis) => `<div class="tiles">${vals.map((n, r) => `<button class="tile ${n ? 'got' : ''}" data-r="${r}" data-key="${keys[r]}" title="${E.RES[r]}" style="--rc:${RES_COLOR[r]}" ${dis?.(r) ? 'disabled' : ''}>${ICON[r]}${n ? `<b>+${n}</b>` : ''}</button>`).join('')}</div>`;

  function discard(n) {
    return new Promise((done) => {
      const out = [0, 0, 0, 0, 0];
      const draw = () => { const k = E.sum(out); panel.hidden = false; panel.innerHTML = `<div class="bar"><b>버릴 카드를 누른다</b><span class="cnt">${k} / ${n}</span></div><p class="tip">잘못 눌렀으면 빼기를 누른다</p><div class="btns"><button class="btn main" data-x="ok" data-key="Enter" ${k === n ? '' : 'disabled'}>버리기</button></div>`; syncHandY(); };
      panel.onclick = (ev) => { const b = ev.target.closest('[data-x=ok]'); if (!b || b.disabled) return; panel.hidden = true; handOff(); done(out); };
      draw(); pickHand(out, n, draw);
    });
  }
  function pickRes(title, count) {
    return new Promise((done) => {
      const out = [0, 0, 0, 0, 0]; panel.hidden = false;
      const draw = () => { panel.innerHTML = `<div class="bar"><b>${title}</b></div>${tiles(out, '12345', (r) => count > 1 && G.bank[r] <= out[r])}`; };
      panel.onclick = (ev) => { const b = ev.target.closest('[data-r]'); if (!b || b.disabled) return; out[+b.dataset.r]++; sfx.card(); if (E.sum(out) >= count) { panel.hidden = true; return done(out); } draw(); };
      draw();
    });
  }
  function choose(title, ids) {
    return new Promise((done) => {
      panel.hidden = false;
      panel.innerHTML = `<h2>${title}</h2><div class="btns">${ids.map((p, i) => `<button class="btn" data-key="${i + 1}" data-p="${p}" style="border-bottom:3px solid ${COLORS[p]}">${NAMES[p]} (자원 ${E.sum(G.players[p].res)})</button>`).join('')}</div>`;
      panel.onclick = (ev) => { const b = ev.target.closest('[data-p]'); if (b) { panel.hidden = true; done(+b.dataset.p); } };
    });
  }
  function trade(accept) {
    return new Promise((done) => {
      const give = [0, 0, 0, 0, 0], rt = E.rates(G, 0), one = (r, k) => E.RES.map((_, i) => (i === r ? k : 0)); let want = -1;
      const credit = () => give.reduce((a, n, r) => a + n / rt[r], 0);
      const deals = (w) => (!E.sum(give) || give[w] ? [] : [...[1, 2, 3].filter((p) => accept(p, give, one(w, 1))), ...(E.bankTradeOk(G, 0, give, one(w, credit())) ? [-1] : [])]);
      const draw = () => {
        const all = E.RES.map((_, w) => deals(w)), any = all.some((d) => d.length); if (want >= 0 && !all[want].length) want = -1;
        const tip = !E.sum(give) ? '위에서 내놓을 카드를 누른다' : !any ? '아무도 안 받는다. 한 장 더 얹거나 바꿔 본다' : want < 0 ? '받을 자원을 고른다' : '누구와 바꿀까';
        panel.hidden = false;
        panel.innerHTML = `<div class="bar"><b>${tip}</b></div>${E.sum(give) ? `<div class="tiles">${all.map((d, w) => `<button class="tile ${want === w ? 'got' : ''}" data-r="${w}" data-key="${'QWERT'[w]}" title="${E.RES[w]}" style="--rc:${RES_COLOR[w]}" ${d.length ? '' : 'disabled'}>${ICON[w]}<span class="dots">${d.map((p) => `<i style="background:${p < 0 ? '#fff' : COLORS[p]}"></i>`).join('')}</span></button>`).join('')}</div>` : ''}
        <div class="btns">${want < 0 ? '' : `<div class="deals">${all[want].map((p) => `<button class="btn deal" data-key="${p < 0 ? 'B' : 'ZXC'[p - 1]}" data-w="${p}" style="--c:${p < 0 ? '#ece3cd' : COLORS[p]}" ${p < 0 ? 'data-x="bank"' : ''}>${p < 0 ? '암시장' : NAMES[p]}</button>`).join('')}</div>`}<button class="btn" data-x="close" data-key="Esc">닫기</button></div>`;
        syncHandY();
      };
      const fin = (v) => { panel.hidden = true; handOff(); done(v); };
      panel.onclick = (ev) => {
        const b = ev.target.closest('button'); if (!b || b.disabled) return;
        if (b.dataset.r) { want = want === +b.dataset.r ? -1 : +b.dataset.r; sfx.card(); return draw(); }
        if (b.dataset.w) { const to = +b.dataset.w; return fin({ to, give, get: one(want, to < 0 ? credit() : 1) }); }
        fin(null);
      };
      draw(); pickHand(give, 99, draw, rt);
    });
  }
  function offer(p, give, get) {
    return new Promise((done) => {
      const a = $('#ask'); a.hidden = false; say('', 0);
      const it = (r, x) => `<b class="it" style="--rc:${RES_COLOR[r]}">${ICON[r]}${E.RES[r]} ${x}</b>`, items = (c) => c.map((x, r) => (x ? it(r, x) : '')).join('');
      a.innerHTML = `<h2>${NAMES[p]}의 제안</h2><div class="io"><span>내가 준다</span><div>${items(get)}</div><span>내가 받는다</span><div>${items(give)}</div></div><div class="btns"><button class="btn main" data-key="Y">받아들인다</button><button class="btn" data-key="N">거절</button></div>`;
      const [y, n] = a.querySelectorAll('button');
      const f = (v) => { a.hidden = true; sfx.click(); done(v); };
      y.onclick = () => f(true); n.onclick = () => f(false);
    });
  }
  return { meet, unfold: (v) => { open.p = v; open.a = v || touch; fold(); }, setGame: (g) => { G = g; hush(); }, state, render, next, emit, say, talk, hush, turn, dice, number, haul, note, lose, must, discard, pickRes, choose, trade, offer };
}
