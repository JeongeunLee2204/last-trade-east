import * as E from './engine.js';
const { COST, pips, sum } = E;

export const TRAIT = {
  khan: [5, 4, 1, 3, 1],    // 하르간: 공격형 극단
  general: [4, 4, 3, 3, 2], // 태건: 공격형 균형
  san: [1, 1, 5, 2, 3],     // 운학: 성장형 극단
  scholar: [2, 3, 4, 3, 3], // 백하: 성장형 균형
  fan: [1, 3, 2, 2, 5],     // 소윤: 교역형 극단
  lady: [2, 3, 3, 3, 4],    // 연화: 교역형 균형
  shadow: [3, 1, 2, 5, 2],  // 묵영: 책략형 극단
  ronin: [3, 3, 2, 4, 3],   // 쿠로: 책략형 균형
  chowon: [5, 3, 2, 2, 2],  // 타르구: 초원 공격형
};
const at = (n, list) => list[n - 1];
const make = ([a, x, c, d, t]) => {
  const land = 1 + (x - 3) * 0.12, war = Math.max(0, a - 3) * 0.13, ore = 1 + (c - 3) * 0.13 + (d - 3) * 0.07 + war; // 견제가 강하면 무사를 살 자원도 챙긴다
  return { road: at(x, [0.6, 0.8, 1, 1.25, 1.5]), sett: at(x, [0.82, 0.91, 1, 1.08, 1.16]), city: at(c, [0.76, 0.88, 1, 1.18, 1.4]), dev: at(d, [0.45, 0.7, 1, 1.25, 1.5]) + at(a, [-0.15, -0.08, 0, 0.5, 0.7]),
    w: [land, land, 1 + (d - 3) * 0.1 + war, ore, ore], deal: at(t, [1.8, 1.35, 1.05, 0.95, 0.85]), ask: at(t, [1, 1, 2, 3, 4]), hold: at(t, [6, 6, 7, 8, 9]),
    knight: at(a, [0, 0.15, 0.35, 0.65, 1]), foe: at(a, [0, 0.5, 1, 1.7, 2.6]), cut: at(a, [0.85, 0.95, 1, 1.2, 1.4]) };
};
const PLAIN = make([3, 3, 3, 3, 3]), STYLE = Object.fromEntries(Object.entries(TRAIT).map(([k, v]) => [k, make(v)]));
const style = (g, p) => STYLE[g.who?.[p]] ?? PLAIN; // 나와 튜토리얼 상대는 성향이 없다
export const LEVELS = [
  { name: '쉬움', noise: 5, idle: 0.35, human: 0.35, deal: 0.82, cut: 9, race: false },
  { name: '보통', noise: 1.6, idle: 0.08, human: 1, deal: 0.9, cut: 9, race: true },
  { name: '어려움', noise: 0.2, idle: 0, human: 1.25, deal: 1.12, cut: 7, race: true, sharp: true },
];
const lv = (g) => LEVELS[g.level ?? 1];

export function production(g, p) {
  const out = [0, 0, 0, 0, 0];
  for (const v of g.verts) if (v.owner === p)
    for (const h of v.hexes) {
      const H = g.hexes[h];
      if (H.res >= 0) out[H.res] += pips(H.num) * (v.city ? 2 : 1);
    }
  return out;
}
export function spotValue(g, p, v) {
  const W = style(g, p).w, mine = production(g, p), seen = new Set();
  let s = 0;
  for (const h of g.verts[v].hexes) {
    const H = g.hexes[h];
    if (H.res < 0) continue;
    s += pips(H.num) * W[H.res];
    if (!mine[H.res] && !seen.has(H.res)) s += 1.6;
    seen.add(H.res);
  }
  const port = g.verts[v].port;
  if (port === 5) s += 1;
  else if (port >= 0) s += 0.4 + mine[port] * 0.15;
  return s;
}
const best = (list, f) => {
  let b = null, bs = -Infinity;
  for (const x of list) { const s = f(x); if (s > bs) { bs = s; b = x; } }
  return b;
};

export const setupSett = (g, p) => best(E.settSpots(g, p, true), (v) => spotValue(g, p, v) + g.rng() * lv(g).noise);
export function setupRoad(g, p, from) {
  return best(E.roadSpots(g, p, from), (e) => {
    const far = g.edges[e].a === from ? g.edges[e].b : g.edges[e].a;
    return Math.max(0, ...g.verts[far].adj.filter((v) => v !== from && E.canSettle(g, p, v, true)).map((v) => spotValue(g, p, v)));
  });
}

function roadTarget(g, p) {
  const dist = new Map(), q = [];
  for (const e of E.roadSpots(g, p)) {
    const { a, b } = g.edges[e];
    for (const [from, to] of [[a, b], [b, a]]) {
      const F = g.verts[from];
      if (!(F.owner === p || (F.owner < 0 && F.edges.some((x) => g.edges[x].owner === p)))) continue;
      if (g.verts[to].owner >= 0 || dist.has(to)) continue;
      dist.set(to, { d: 1, first: e }); q.push(to);
    }
  }
  let bestT = null, bs = 0;
  while (q.length) {
    const v = q.shift(), { d, first } = dist.get(v);
    if (E.canSettle(g, p, v, true)) {
      let s = spotValue(g, p, v) / (d + 0.6);
      if (lv(g).sharp && g.verts[v].edges.some((e) => g.edges[e].owner >= 0 && g.edges[e].owner !== p)) s *= d === 1 ? 1.3 : 0.75; // 남과 겹치는 자리: 먼저 닿으면 서두르고, 늦었으면 포기한다
      if (d === 1 && g.verts[v].edges.some((e) => g.edges[e].owner >= 0 && g.edges[e].owner !== p)) s *= style(g, p).cut;
      if (s > bs) { bs = s; bestT = { edge: first, d, v }; }
    }
    if (d >= 3) continue;
    for (const e of g.verts[v].edges) {
      if (g.edges[e].owner >= 0) continue;
      const n = g.edges[e].a === v ? g.edges[e].b : g.edges[e].a;
      if (dist.has(n) || g.verts[n].owner >= 0) continue;
      dist.set(n, { d: d + 1, first }); q.push(n);
    }
  }
  return bestT;
}
function lengthEdge(g, p) {
  const pl = g.players[p];
  if (g.longest === p || (p && !lv(g).race)) return null;
  const need = g.longest >= 0 ? g.players[g.longest].len + 1 : 5;
  if (need - pl.len > 2 || pl.road + need - pl.len > E.LIMIT.road) return null;
  let b = null, bl = pl.len;
  for (const e of E.roadSpots(g, p)) {
    g.edges[e].owner = p;
    const l = E.roadLength(g, p);
    g.edges[e].owner = -1;
    if (l > bl) { bl = l; b = e; }
  }
  return b;
}

function goals(g, p) {
  const pl = g.players[p], st = style(g, p), out = [];
  const add = (type, id, value) => {
    const miss = sum(COST[type].map((n, i) => Math.max(0, n - pl.res[i])));
    out.push({ type, id, miss, cost: COST[type], score: value - miss * 2.1 });
  };
  const c = E.citySpots(g, p);
  if (c.length) {
    const v = best(c, (x) => sum(g.verts[x].hexes.map((h) => pips(g.hexes[h].num))));
    add('city', v, 10.5 * st.city);
  }
  const s = E.settSpots(g, p);
  if (s.length) add('sett', best(s, (v) => spotValue(g, p, v)), 11 * st.sett);
  if (pl.road < E.LIMIT.road) {
    const t = pl.sett < E.LIMIT.sett ? roadTarget(g, p) : null;
    if (t && s.length < 2) add('road', t.edge, (s.length ? 4 : 7.5 - t.d * 0.4) * st.road);
    const l = lengthEdge(g, p);
    if (l !== null) add('road', l, (E.vp(g, p) >= 7 ? 9 : 6) * st.road);
  }
  if (g.deck.length) add('dev', 0, 5 * st.dev);
  return out.sort((a, b) => b.score - a.score);
}
const missing = (pl, cost) => cost.map((n, i) => Math.max(0, n - pl.res[i]));

function worth(g, p, r) {
  const pl = g.players[p], goal = goals(g, p)[0];
  let w = 1 + 3 / (production(g, p)[r] + 2);
  if (goal) {
    if (pl.res[r] < goal.cost[r]) w += 1.8;
    else if (pl.res[r] === goal.cost[r] && goal.cost[r]) w += 1.4;
    else if (pl.res[r] - goal.cost[r] >= 2) w -= 0.7;
  }
  return w;
}
export function accepts(g, p, from, give, get) {
  const pl = g.players[p];
  if (!E.has(pl, get)) return false;
  const lead = E.vp(g, from, false);
  const me = from === 0 && p > 0, L = lv(g), st = style(g, p);
  if (lead >= (me ? L.cut : 8)) return false;
  const gain = sum(give.map((n, r) => n * worth(g, p, r)));
  const loss = sum(get.map((n, r) => n * worth(g, p, r)));
  return gain > loss * (lead >= 6 && lead > E.vp(g, p) ? 1.32 : 1) * st.deal * (me ? L.deal : 1);
}

export function discardPick(g, p, n) {
  const pl = g.players[p], left = pl.res.slice(), out = [0, 0, 0, 0, 0];
  const goal = goals(g, p)[0]?.cost ?? [0, 0, 0, 0, 0];
  while (n-- > 0) {
    const r = best([0, 1, 2, 3, 4].filter((i) => left[i] > 0), (i) => left[i] - goal[i] * 1.5);
    left[r]--; out[r]++;
  }
  return out;
}
export function robberPick(g, p) {
  const L = lv(g), st = style(g, p);
  const hex = best(g.hexes.filter((h) => h.id !== g.robber && h.res >= 0), (h) => {
    let s = g.rng() * 0.5;
    for (const v of h.v) {
      const V = g.verts[v];
      if (V.owner < 0) continue;
      const k = pips(h.num) * (V.city ? 2 : 1);
      if (V.owner === p) { s -= k * 3; continue; }
      const lead = E.vp(g, V.owner, false), who = V.owner === 0 && p ? L.human : 1;
      s += (k * (L.sharp ? 0.3 + (lead / 6.5) ** 1.6 * st.foe : 0.5 + lead / 8 * st.foe) + (sum(g.players[V.owner].res) ? 1 : 0)) * who;
    }
    return s;
  }).id;
  const vs = E.victims(g, p, hex);
  return { hex, victim: vs.length ? best(vs, (o) => (E.vp(g, o, false) * 2 * st.foe + sum(g.players[o].res) * 0.3) * (o === 0 && p ? L.human : 1)) : -1 };
}
const robbed = (g, p) => g.hexes[g.robber].v.some((v) => g.verts[v].owner === p);
export const knightFirst = (g, p) => E.canPlay(g, p, 'knight') && robbed(g, p);

export function next(g, p, human = -1) {
  const pl = g.players[p], mem = g.mem, st = style(g, p), L = lv(g);
  if (p) { mem.idle ??= g.rng() < L.idle; mem.n = (mem.n ?? 0) + 1; if (mem.idle && mem.n > 1) return { type: 'end' }; }
  if (E.canPlay(g, p, 'knight') && (robbed(g, p) || (L.race && g.army !== p && pl.knights >= 2) || g.rng() < st.knight * 0.5))
    return { type: 'knight' };
  const list = goals(g, p);
  const top = list[0];
  if (!top) return { type: 'end' };
  const miss = missing(pl, top.cost);

  if (E.canPlay(g, p, 'plenty') && top.miss > 0 && top.miss <= 2) {
    const pick = miss.flatMap((n, r) => Array(n).fill(r));
    while (pick.length < 2) pick.push(top.type === 'city' ? 3 : 4);
    if (pick.every((r) => g.bank[r] >= 2)) return { type: 'plenty', pick };
  }
  if (E.canPlay(g, p, 'mono')) {
    const others = [0, 1, 2, 3, 4].map((r) => sum(g.players.map((o) => (o.id === p ? 0 : o.res[r]))));
    const r = best([0, 1, 2, 3, 4], (i) => others[i] + miss[i]);
    if (others[r] >= 4) return { type: 'mono', r };
  }
  if (E.canPlay(g, p, 'roads') && pl.road <= 13 && (roadTarget(g, p) || lengthEdge(g, p) !== null)) return { type: 'roads' };

  if (top.miss === 0) return { type: top.type, id: top.id };

  const rt = E.rates(g, p), spare = pl.res.map((n, r) => n - top.cost[r]);
  const credit = sum(spare.map((n, r) => Math.max(0, Math.floor(n / rt[r]))));
  if (credit >= top.miss) {
    const want = miss.findIndex((n, r) => n > 0 && g.bank[r] > 0);
    const from = best([0, 1, 2, 3, 4].filter((r) => spare[r] >= rt[r]), (r) => spare[r] - rt[r]);
    if (want >= 0) return { type: 'bank', give: E.RES.map((_, i) => (i === from ? rt[from] : 0)), get: E.RES.map((_, i) => (i === want ? 1 : 0)) };
  }
  mem.trades ??= 0;
  if (mem.trades < st.ask && top.miss <= 2) {
    const one = (r) => E.RES.map((_, i) => (i === r ? 1 : 0));
    for (const want of [0, 1, 2, 3, 4].filter((r) => miss[r] > 0))
      for (const give of [0, 1, 2, 3, 4].filter((r) => spare[r] > 0).sort((a, b) => spare[b] - spare[a])) {
        const a = one(give), b = one(want);
        for (const o of g.players) {
          if (o.id === p || o.id === human) continue;
          if (accepts(g, o.id, p, a, b)) { mem.trades++; return { type: 'swap', to: o.id, give: a, get: b }; }
        }
        if (human >= 0 && !mem.asked && E.vp(g, human, false) < L.cut && accepts(g, human, p, a, b)) {
          mem.asked = true;
          return { type: 'ask', to: human, give: a, get: b };
        }
      }
  }
  const total = sum(pl.res);
  for (const x of list.slice(1)) {
    if (x.miss) continue;
    const hurts = x.cost.some((n, r) => n && top.cost[r] && pl.res[r] - n < top.cost[r]);
    if (!hurts || total > st.hold || top.miss >= 3) return { type: x.type, id: x.id };
  }
  return { type: 'end' };
}
export function freeRoad(g, p) {
  return roadTarget(g, p)?.edge ?? lengthEdge(g, p) ?? E.roadSpots(g, p)[0] ?? null;
}
