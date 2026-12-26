import * as E from './engine.js';
import * as AI from './ai.js';
import { sfx } from './audio.js';
export async function runTutorial({ scene, ui, play }) {
  const $ = (s) => document.querySelector(s), box = $('#tut'), st = ui.state;
  const g = E.newGame(63); g.level = 0; window.__game = { g, scene, E, ui };
  ui.setGame(g); st.phase = 'wait'; st.mode = ''; st.setup = false; document.body.classList.add('tutoring'); ui.unfold(true); scene.setBoard(g); $('#hud').hidden = false; g.turnNo = 1;
  let no = 0; const ALL = 9, touch = document.body.classList.contains('touch');
  const tell = (title, text, next) => { box.hidden = false; box.innerHTML = `<small>${++no} / ${ALL}</small><h3>${title}</h3><p>${text}</p>${next ? `<button class="btn main" data-next data-key="Space">${next}</button>` : ''}`; scene.refit(); };
  const click = () => new Promise((r) => { box.onclick = (ev) => { if (ev.target.closest('[data-next]')) { box.onclick = null; sfx.click(); r(); } }; });
  const lock = (only) => { st.only = only; st.phase = only ? 'main' : 'wait'; ui.render(); };
  async function build(kind, ids) {
    let mode = ''; lock(kind);
    for (;;) {
      st.mode = mode; ui.render(); scene.showSets([{ kind, ids }], (id) => ui.emit({ k: 'spot', id }), !mode);
      const ev = await ui.next();
      if (ev.k === kind) { mode = mode ? '' : kind; continue; }
      if (ev.k === 'cancel') { mode = ''; continue; }
      if (ev.k !== 'spot') continue;
      scene.clearSpots(); st.mode = ''; lock('');
      if (kind === 'road') { E.placeRoad(g, 0, ev.id); ui.render(); await scene.addRoad(0, ev.id); }
      if (kind === 'sett') { E.placeSett(g, 0, ev.id); ui.render(); await scene.addSett(0, ev.id); }
      if (kind === 'city') { E.placeCity(g, 0, ev.id); ui.render(); await scene.addCity(0, ev.id); }
      sfx.place(); return ev.id;
    }
  }
  const score = (v) => g.verts[v].hexes.reduce((s, h) => s + E.pips(g.hexes[h].num), 0);
  const home = E.settSpots(g, 0, true).filter((v) => g.verts[v].hexes.length === 3 && g.verts[v].hexes.every((h) => g.hexes[h].res >= 0)).sort((a, b) => score(b) - score(a))[0];
  E.placeSett(g, 0, home, true); scene.addSett(0, home, true);
  const e1 = g.verts[home].edges.find((e) => { const o = other(e, home); return g.verts[o].adj.length === 3; }); E.placeRoad(g, 0, e1, true); scene.addRoad(0, e1, true);
  const tip = other(e1, home), next = g.verts[tip].edges.filter((e) => e !== e1 && E.canSettle(g, 0, other(e, tip), true));
  const keep = new Set(next.flatMap((e) => { const v = other(e, tip); return [v, ...g.verts[v].adj]; }));
  for (const p of [1, 2, 3]) { const v = E.settSpots(g, p, true).filter((q) => !keep.has(q)).sort((a, b) => score(b) - score(a))[0]; E.placeSett(g, p, v, true); scene.addSett(p, v, true); const e = E.roadSpots(g, p, v)[0]; E.placeRoad(g, p, e, true); scene.addRoad(p, e, true); g.players[p].res = [1, 1, 1, 1, 1]; }
  function other(e, v) { return g.edges[e].a === v ? g.edges[e].b : g.edges[e].a; }
  ui.turn(0); ui.render(); scene.setLean(true);

  tell('목표', '먼저 <b>10점</b>을 모으면 이긴다.<br>마을 1점, 성채 2점.<br>가장 긴 길과 가장 많은 무사는 각각 2점.<br>' + (document.body.classList.contains('tall') ? '왼쪽 위' : '왼쪽 아래') + ' 내 점수를 누르면 내역이 나온다.', '다음'); await click();

  scene.setLean(true);
  tell('주사위', '내 차례가 되면 주사위가 저절로 굴러간다. 나온 숫자의 칸에서 자원이 나오고, 그 칸에 닿은 마을은 1장, 성채는 2장을 받는다.<br><b>' + (touch ? '이번만 주사위 버튼을 누른다.' : '이번만 주사위 버튼이나 스페이스를 누른다.') + '</b>');
  st.only = ''; st.phase = 'roll'; ui.render(); while ((await ui.next()).k !== 'roll'); st.phase = 'wait'; ui.render();
  const n = g.verts[home].hexes.map((h) => g.hexes[h].num).sort((a, b) => E.pips(b) - E.pips(a))[0], d = [Math.max(1, n - 6), 0]; d[1] = n - d[0];
  document.body.classList.add('rolling'); await scene.roll(0, d, 900, sfx.dice); ui.dice(d); ui.number(n); await scene.wait(700); const got = E.produce(g, n); scene.glowTiles(n); ui.haul(got); sfx.card(); ui.render(); await scene.wait(1900); ui.haul(null); document.body.classList.remove('rolling');

  g.players[0].res = [1, 1, 0, 0, 0];
  tell('길', '목재와 황토로 길을 놓는다. 길은 내 길이나 마을에 이어져야 한다.<br><b>판에서 붉게 표시된 자리를 누른다.</b>');
  await build('road', next);

  g.players[0].res = [1, 1, 1, 1, 0];
  tell('마을', '네 가지 자원으로 마을을 세운다. 내 길 끝이어야 하고, 다른 마을과는 두 칸 이상 떨어져야 한다.<br><b>붉은 점을 누른다.</b>');
  await build('sett', E.settSpots(g, 0));

  g.players[0].res = [0, 0, 0, 2, 3];
  tell('성채', '곡식 2장과 철 3장이면 마을을 성채로 바꾼다. 자원을 두 배로 받는다.<br><b>내 마을을 하나 고른다.</b>');
  await build('city', E.citySpots(g, 0));

  g.players[0].res = [4, 1, 0, 0, 0];
  tell('약탈대', '7이 나오면 자원이 8장 이상인 사람은 절반을 버리고, 굴린 사람이 약탈대를 옮긴다. 약탈대가 선 칸에서는 자원이 안 나온다.<br><b>상대 옆 칸으로 보내 자원을 빼앗는다.</b>');
  ui.render(); const hexes = g.hexes.filter((h) => h.id !== g.robber && h.v.some((v) => g.verts[v].owner > 0) && !h.v.some((v) => g.verts[v].owner === 0)).map((h) => h.id);
  scene.robberMode(true); const hex = await new Promise((r) => scene.showSpots('hex', hexes, r)); scene.clearSpots(); scene.robberMode(false); g.robber = hex; await scene.moveRobber(hex); sfx.place();
  const vic = E.victims(g, 0, hex)[0]; if (vic) { const r = E.steal(g, 0, vic); const got = E.RES.map((_, i) => +(i === r)), h = [0, 0, 0, 0]; h[0] = got; h[vic] = got.map((k) => -k); ui.haul(h, 1600); sfx.card(); } ui.render(); await scene.wait(900);

  g.players[0].res = [4, 0, 0, 1, 0];
  tell('교환', '교환을 누르고 내놓을 카드를 고르면, 받을 수 있는 자원만 켜진다. 자원 아래 색점이 받아 줄 상대, 흰 점은 암시장이다. 암시장은 4:1이고, 테두리의 3:1, 2:1 자리에 마을이 닿으면 더 싸진다.<br><b>목재를 네 번 누르고, 받을 자원을 골라 암시장에서 바꾼다.</b>' + (touch ? '' : ' 우클릭은 한 장 빼기.'));
  for (let done = false; !done;) { lock('trade'); if ((await ui.next()).k !== 'trade') continue; lock(''); const t = await ui.trade((p, a, b) => AI.accepts(g, p, 0, a, b)); if (t) { if (t.to < 0) E.bankTrade(g, 0, t.give, t.get); else E.swap(g, 0, t.to, t.give, t.get); ui.haul([t.get.map((n, i) => n - t.give[i]), 0, 0, 0], 1500); sfx.card(); done = true; } ui.render(); }
  lock('');

  tell('카드', '비단, 곡식, 철 한 장씩으로 카드를 산다. 산 다음 차례부터 한 번에 한 장 쓸 수 있다.<br><b>호위 무사</b> 약탈대를 옮긴다<br><b>길 닦기</b> 길 두 칸 공짜<br><b>풍년</b> 원하는 자원 두 장<br><b>징발</b> 한 자원을 모두에게서<br><b>민심</b> 가지고만 있어도 1점', '다음'); await click();
  if (touch) tell('화면 보는 법', '버튼 아래 그림은 필요한 자원이고, 빈 칸은 아직 모자란 것이다.<br>오른쪽 위 <b>일반</b>을 누를 때마다 2배속, 4배속으로 바뀐다.<br>상대 이름을 누르면 가진 카드 수가 나온다.', '끝내기');
  else tell('단축키', '스페이스로 차례 종료, 1~5로 행동, 방향키와 엔터로 자리를 고른다. F를 누를 때마다 2배속, 4배속으로 바뀐다.<br>언제든 <b>H</b>를 누르면 전체 목록이 나온다.<br>상대 이름을 누르면 가진 카드 수가 나온다.', '끝내기'); await click();
  box.innerHTML = '<h3>준비됐다</h3><p>처음이라면 쉬움을 권한다.</p><button class="btn main" data-next data-key="Space">쉬움으로 시작</button> <button class="btn" data-home data-key="Esc">타이틀로</button>';
  await new Promise((r) => { box.onclick = (ev) => { if (ev.target.closest('[data-home]')) location.reload(); if (ev.target.closest('[data-next]')) r(); }; });
  box.onclick = null; box.hidden = true; scene.refit(); document.body.classList.remove('tutoring'); ui.unfold(false); st.only = null; play(0);
}
