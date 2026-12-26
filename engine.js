export const RES = ['목재', '황토', '비단', '곡식', '철'];
export const COST = {
  road: [1, 1, 0, 0, 0],
  sett: [1, 1, 1, 1, 0],
  city: [0, 0, 0, 2, 3],
  dev: [0, 0, 1, 1, 1],
};
export const LIMIT = { road: 15, sett: 5, city: 4 };
export const WIN_VP = 10;
export const DEV_NAME = { knight: '호위 무사', vp: '민심', roads: '길 닦기', plenty: '풍년', mono: '징발' };

export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const pips = (n) => (n ? 6 - Math.abs(7 - n) : 0);
export const sum = (a) => a.reduce((x, y) => x + y, 0);

export function makeBoard(rng) {
  const hexes = [], verts = [], edges = [];
  const vkey = new Map(), ekey = new Map();
  const S3 = Math.sqrt(3);
  for (let r = -2; r <= 2; r++)
    for (let q = -2; q <= 2; q++) {
      if (Math.abs(q + r) > 2) continue;
      const h = { id: hexes.length, q, r, x: S3 * (q + r / 2), z: 1.5 * r, v: [], res: -1, num: 0 };
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 180) * (60 * i - 30);
        const x = h.x + Math.cos(a), z = h.z + Math.sin(a);
        const k = Math.round(x * 100) + ',' + Math.round(z * 100);
        if (!vkey.has(k)) {
          vkey.set(k, verts.length);
          verts.push({ id: verts.length, x, z, hexes: [], edges: [], adj: [], port: -1, owner: -1, city: false });
        }
        const v = vkey.get(k);
        h.v.push(v);
        verts[v].hexes.push(h.id);
      }
      for (let i = 0; i < 6; i++) {
        const a = h.v[i], b = h.v[(i + 1) % 6];
        const k = Math.min(a, b) + '-' + Math.max(a, b);
        if (!ekey.has(k)) {
          const e = { id: edges.length, a, b, hexes: [], owner: -1 };
          ekey.set(k, e.id);
          edges.push(e);
          verts[a].edges.push(e.id); verts[b].edges.push(e.id);
          verts[a].adj.push(b); verts[b].adj.push(a);
        }
        edges[ekey.get(k)].hexes.push(h.id);
      }
      hexes.push(h);
    }

  const adjHex = (a, b) => {
    const dq = a.q - b.q, dr = a.r - b.r;
    return a !== b && Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr)) === 1;
  };
  for (;;) {
    const types = shuffle([0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, -1], rng);
    const nums = shuffle([2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12], rng);
    hexes.forEach((h, i) => { h.res = types[i]; h.num = types[i] < 0 ? 0 : nums.pop(); });
    const hot = hexes.filter((h) => h.num === 6 || h.num === 8);
    if (!hot.some((a) => hot.some((b) => adjHex(a, b)))) break;
  }

  const mid = (e) => ({ x: (verts[e.a].x + verts[e.b].x) / 2, z: (verts[e.a].z + verts[e.b].z) / 2 });
  const coast = edges.filter((e) => e.hexes.length === 1)
    .sort((p, q) => Math.atan2(mid(p).z, mid(p).x) - Math.atan2(mid(q).z, mid(q).x));
  const kinds = shuffle([5, 5, 5, 5, 0, 1, 2, 3, 4], rng); // 5 = 아무거나 3:1
  const ports = [0, 3, 7, 10, 13, 17, 20, 23, 27].map((i, n) => {
    const e = coast[i];
    verts[e.a].port = verts[e.b].port = kinds[n];
    return { edge: e.id, kind: kinds[n] };
  });
  return { hexes, verts, edges, ports };
}

export function newGame(seed = (Math.random() * 1e9) | 0) {
  const rng = makeRng(seed);
  const b = makeBoard(rng);
  const deck = shuffle([
    ...Array(14).fill('knight'), ...Array(5).fill('vp'), 'roads', 'roads', 'plenty', 'plenty', 'mono', 'mono',
  ], rng);
  return {
    seed, rng, ...b, deck,
    bank: [19, 19, 19, 19, 19],
    robber: b.hexes.find((h) => h.res < 0).id,
    players: [0, 1, 2, 3].map((id) => ({ id, res: [0, 0, 0, 0, 0], dev: [], knights: 0, road: 0, sett: 0, city: 0, len: 0 })),
    longest: -1, army: -1, turn: 0, turnNo: 0, devPlayed: false, winner: -1, mem: {},
  };
}

export const has = (pl, c) => c.every((n, i) => pl.res[i] >= n);
function pay(g, p, c) { c.forEach((n, i) => { g.players[p].res[i] -= n; g.bank[i] += n; }); }

export function canSettle(g, p, v, setup = false) {
  const V = g.verts[v];
  if (V.owner >= 0 || V.adj.some((a) => g.verts[a].owner >= 0)) return false;
  return setup || V.edges.some((e) => g.edges[e].owner === p);
}
export function canRoad(g, p, e, from = -1) {
  const E = g.edges[e];
  if (E.owner >= 0) return false;
  if (from >= 0) return E.a === from || E.b === from;
  return [E.a, E.b].some((v) => {
    const V = g.verts[v];
    if (V.owner === p) return true;
    if (V.owner >= 0) return false;
    return V.edges.some((x) => g.edges[x].owner === p);
  });
}
export const settSpots = (g, p, setup) =>
  g.players[p].sett >= LIMIT.sett ? [] : g.verts.filter((v) => canSettle(g, p, v.id, setup)).map((v) => v.id);
export const roadSpots = (g, p, from = -1) =>
  g.players[p].road >= LIMIT.road ? [] : g.edges.filter((e) => canRoad(g, p, e.id, from)).map((e) => e.id);
export const citySpots = (g, p) =>
  g.players[p].city >= LIMIT.city ? [] : g.verts.filter((v) => v.owner === p && !v.city).map((v) => v.id);

export function roadLength(g, p) {
  const used = new Set();
  const walk = (v) => {
    let best = 0;
    for (const e of g.verts[v].edges) {
      if (g.edges[e].owner !== p || used.has(e)) continue;
      used.add(e);
      const n = g.edges[e].a === v ? g.edges[e].b : g.edges[e].a;
      const blocked = g.verts[n].owner >= 0 && g.verts[n].owner !== p;
      best = Math.max(best, 1 + (blocked ? 0 : walk(n)));
      used.delete(e);
    }
    return best;
  };
  let best = 0;
  for (const E of g.edges) if (E.owner === p) best = Math.max(best, walk(E.a), walk(E.b));
  return best;
}
function updateLongest(g) {
  g.players.forEach((pl) => { pl.len = roadLength(g, pl.id); });
  const max = Math.max(...g.players.map((p) => p.len));
  if (max < 5) { g.longest = -1; return; }
  if (g.longest >= 0 && g.players[g.longest].len === max) return;
  const top = g.players.filter((p) => p.len === max);
  g.longest = top.length === 1 ? top[0].id : -1;
}

export function vp(g, p, hidden = true) {
  const pl = g.players[p];
  return pl.sett + pl.city * 2 + (g.longest === p ? 2 : 0) + (g.army === p ? 2 : 0) +
    (hidden ? pl.dev.filter((d) => d.t === 'vp').length : 0);
}
export function checkWin(g) {
  if (g.winner < 0 && vp(g, g.turn) >= WIN_VP) g.winner = g.turn;
  return g.winner >= 0;
}

export function placeSett(g, p, v, free = false) {
  if (!free) pay(g, p, COST.sett);
  g.verts[v].owner = p; g.players[p].sett++;
  updateLongest(g); // 남의 길을 끊을 수 있다
}
export function placeRoad(g, p, e, free = false) {
  if (!free) pay(g, p, COST.road);
  g.edges[e].owner = p; g.players[p].road++;
  updateLongest(g);
}
export function placeCity(g, p, v) {
  pay(g, p, COST.city);
  g.verts[v].city = true; g.players[p].sett--; g.players[p].city++;
}
export function setupGain(g, p, v) {
  const got = [0, 0, 0, 0, 0];
  for (const h of g.verts[v].hexes) {
    const r = g.hexes[h].res;
    if (r >= 0) { got[r]++; g.bank[r]--; g.players[p].res[r]++; }
  }
  return got;
}
export function buyDev(g, p) {
  pay(g, p, COST.dev);
  const t = g.deck.pop();
  g.players[p].dev.push({ t, turn: g.turnNo });
  return t;
}

export const rollDice = (g) => [1 + Math.floor(g.rng() * 6), 1 + Math.floor(g.rng() * 6)];
export function produce(g, n) {
  const want = g.players.map(() => [0, 0, 0, 0, 0]);
  for (const h of g.hexes) {
    if (h.num !== n || h.id === g.robber) continue;
    for (const v of h.v) {
      const V = g.verts[v];
      if (V.owner >= 0) want[V.owner][h.res] += V.city ? 2 : 1;
    }
  }
  for (let r = 0; r < 5; r++) {
    const total = sum(want.map((w) => w[r]));
    if (total <= g.bank[r]) continue;
    const who = want.filter((w) => w[r] > 0);
    if (who.length === 1) who[0][r] = g.bank[r];
    else want.forEach((w) => { w[r] = 0; });
  }
  want.forEach((w, p) => w.forEach((k, r) => { g.players[p].res[r] += k; g.bank[r] -= k; }));
  return want;
}
export const mustDiscard = (g, p) => { const n = sum(g.players[p].res); return n > 7 ? Math.floor(n / 2) : 0; };
export const discard = (g, p, cards) => pay(g, p, cards);

export const victims = (g, p, hex) =>
  [...new Set(g.hexes[hex].v.map((v) => g.verts[v].owner))].filter((o) => o >= 0 && o !== p && sum(g.players[o].res) > 0);
export function steal(g, p, from) {
  const bag = g.players[from].res.flatMap((n, r) => Array(n).fill(r));
  if (!bag.length) return -1;
  const r = bag[Math.floor(g.rng() * bag.length)];
  g.players[from].res[r]--; g.players[p].res[r]++;
  return r;
}

export const canPlay = (g, p, t) => !g.devPlayed && t !== 'vp' && g.players[p].dev.some((d) => d.t === t && d.turn < g.turnNo);
export function useDev(g, p, t) {
  const d = g.players[p].dev;
  d.splice(d.findIndex((x) => x.t === t && x.turn < g.turnNo), 1);
  g.devPlayed = true;
  if (t === 'knight') {
    const k = ++g.players[p].knights;
    if (k >= 3 && (g.army < 0 || k > g.players[g.army].knights)) g.army = p;
  }
}
export function takeBank(g, p, r) {
  if (g.bank[r] <= 0) return false;
  g.bank[r]--; g.players[p].res[r]++;
  return true;
}
export function monopoly(g, p, r) {
  let n = 0;
  g.players.forEach((o) => { if (o.id !== p) { n += o.res[r]; o.res[r] = 0; } });
  g.players[p].res[r] += n;
  return n;
}

export function rates(g, p) {
  const out = [4, 4, 4, 4, 4];
  for (const v of g.verts) {
    if (v.owner !== p || v.port < 0) continue;
    if (v.port === 5) out.forEach((x, i) => { out[i] = Math.min(x, 3); });
    else out[v.port] = 2;
  }
  return out;
}
export function bankTradeOk(g, p, give, get) {
  const rt = rates(g, p);
  let credit = 0;
  for (let i = 0; i < 5; i++) {
    if (give[i] % rt[i] || give[i] > g.players[p].res[i] || get[i] > g.bank[i] || (give[i] && get[i])) return false;
    credit += give[i] / rt[i];
  }
  return credit > 0 && credit === sum(get);
}
export function bankTrade(g, p, give, get) {
  for (let i = 0; i < 5; i++) {
    g.players[p].res[i] += get[i] - give[i];
    g.bank[i] += give[i] - get[i];
  }
}
export function swap(g, a, b, give, get) {
  for (let i = 0; i < 5; i++) {
    g.players[a].res[i] += get[i] - give[i];
    g.players[b].res[i] += give[i] - get[i];
  }
}
export function nextTurn(g) {
  g.turn = (g.turn + 1) % 4; g.turnNo++; g.devPlayed = false; g.mem = {};
}
