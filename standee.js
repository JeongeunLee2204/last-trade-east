import * as THREE from 'three';
import { clock } from './clock.js';
export const STATES = ['idle', 'happy', 'angry', 'thinking', 'card', 'win', 'lose'];
const HT = 0.98; // 머리 높이 어림(m)
const TALL = 2.34;
const SIDE = { idle: 'side', card: 'side', thinking: 'thinking', happy: 'front', angry: 'front', win: 'front', lose: 'thinking', front: 'front', left: 'side<', right: 'side>' };
const SHEET = { san: {
  pose: { front: { src: 'assets/seonbi_front.png', cx: 430, top: 100, m: 0.00172, see: 0, sink: [900, 1105] }, side: { src: 'assets/seonbi_side.png', cx: 426, top: 70, m: 0.00205, see: 1, hand: [600, 520], over: [[300, 480], [470, 480], [520, 490], [575, 415], [675, 415], [650, 520], [600, 566], [531, 571], [531, 640], [520, 657], [501, 669], [478, 675], [450, 671], [420, 663], [300, 640]], hem: [[530, 638], [519, 656], [500, 668], [478, 674], [450, 670], [420, 662], [380, 654], [300, 639]], mend: [[380, 636], [447, 638], [454, 650], [454, 682], [380, 682]] }, thinking: { src: 'assets/seonbi_thinking.png', cx: 420, top: 91, m: 0.00205, see: 1, pull: 0.06 } },
  state: SIDE },
  chowon: {
    pose: { front: { src: 'assets/chowon_front.png', cx: 432, top: 105, m: 0.00172, see: 0, sink: [920, 1135] }, side: { src: 'assets/chowon_side.png', cx: 360, top: 115, m: 0.00205, see: 1, hand: [640, 640], over: [[240, 580], [480, 600], [590, 595], [645, 550], [735, 555], [690, 650], [655, 710], [525, 715], [460, 725], [390, 730], [240, 720]] }, thinking: { src: 'assets/chowon_thinking.png', cx: 400, top: 95, m: 0.00205, see: 1, pull: 0.06 } },
    state: SIDE } };
const MID = Object.fromEntries(Object.keys(SIDE).map((k) => [k, 'front'])); SHEET.san.mid = SHEET.chowon.mid = MID;
const ARM = [[284, 440], [324, 432], [384, 412], [422, 376], [422, 318], [544, 318], [529, 400], [500, 434]];
const SLEEVE = [[480, 446], [459, 454], [460, 484], [440, 493], [414, 492], [394, 486], [388, 540], [350, 660], [284, 625]];
const CUFF = { general: [[484, 446], [456, 470], [436, 486], [418, 484], [396, 470], [330, 500], [284, 490]], khan: [[492, 446], [472, 462], [446, 486], [430, 492], [408, 476], [330, 506], [284, 490]], shadow: [[484, 446], [456, 464], [430, 476], [404, 478], [330, 500], [284, 490]], ronin: [[486, 446], [466, 456], [440, 468], [412, 482], [392, 490], [330, 500], [284, 490]] };
const five = (n) => { const P = (k, cx, top, see, o) => ({ src: `assets/${n}_${k}.png`, cx, top, m: 0.0025, see, ...o }), mood = { happy: 'win', angry: 'angry', win: 'win', lose: 'angry' }; return {
  pose: { front: P('front', 247, 55, 0), thinking: P('thinking', 286, 73, -1), win: P('win', 258, 72, 1), angry: P('angry', 273, 76, -1),
    side: P('side', 284, 71, 1, { hand: [516, 400], z: 2, over: [...ARM, ...(CUFF[n] ?? SLEEVE)], hem: CUFF[n] ? null : [[459, 483], [440, 492], [414, 491], [393, 485]] }) },
  state: { ...SIDE, ...mood }, mid: MID }; };
for (const n of ['scholar', 'general', 'fan', 'lady', 'ronin', 'shadow', 'khan']) SHEET[n] = five(n);
export const WHO = { san: '운학', scholar: '백하', general: '태건', fan: '소윤', lady: '연화', ronin: '쿠로', shadow: '묵영', khan: '하르간', chowon: '타르구' };
export function cast() {
  const want = (new URLSearchParams(location.search).get('who') ?? '').split(','), rest = Object.keys(WHO).filter((n) => !want.includes(n));
  return [null, 0, 1, 2].map((i) => i === null ? null : WHO[want[i]] ? want[i] : rest.splice(Math.floor(Math.random() * rest.length), 1)[0]);
}
const HOP = 300, HOP_H = 0.05, MOOD = 1900; // 바뀌는 순간 튀는 시간(ms)과 높이(m), 순간 감정이 남는 시간(ms)
const bounce = (k) => (k <= 0 || k >= 1 ? 0 : k < 0.64 ? 1 - ((k - 0.32) / 0.32) ** 2 : 0.2 * (1 - ((k - 0.82) / 0.18) ** 2)); // 한 번 튀었다 착지하고, 아주 작게 한 번 더

function plain(img, { cx, top, m, z = 1, sink, pull = 0, hand = [cx, top], lift = 1 }, flip) { const c = document.createElement('canvas'), w = c.width = img.width, h = c.height = img.height, g = c.getContext('2d'); if (flip) { g.translate(w, 0); g.scale(-1, 1); } g.drawImage(img, 0, 0); if (sink) { g.setTransform(1, 0, 0, 1, 0, 0); const q = g.createLinearGradient(0, sink[0], 0, sink[1]); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, '#000'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = q; g.fillRect(0, sink[0], img.width, img.height); } /* 원화가 무릎 아래에서 끝나는 그림은 끝선을 어둠에 묻는다 */ const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { t, lift, hand: [(hand[0] - cx) * m * (flip ? -1 : 1), TALL - (hand[1] - top) * m], pull: flip ? -pull : pull, w: w / z * m, h: h / z * m, ax: flip ? 1 - cx * z / w : cx * z / w, y0: TALL - (h / z - top) * m }; } // z: 그림이 좌표보다 몇 배 큰가
function armOver(img, { over, hem, mend, z = 1 }, flip) {
  const w = img.width, h = img.height, mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }, [a, g] = mk(), [b, q] = mk();
  const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...p)); };
  g.scale(z, z); path(over); g.fill(); g.globalCompositeOperation = 'source-in'; g.drawImage(img, 0, 0, w / z, h / z); g.globalCompositeOperation = 'source-atop'; // 알파는 원본 그대로(불투명)
  if (mend) { g.save(); path(mend); g.clip(); g.drawImage(img, -56, -6); const s = g.createLinearGradient(400, 0, 456, 0); s.addColorStop(0, 'rgba(40,36,32,.55)'); s.addColorStop(1, 'rgba(40,36,32,0)'); g.fillStyle = s; g.fillRect(300, 600, 200, 120); g.restore(); }
  if (hem) { g.globalCompositeOperation = 'source-over'; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#0d0b0a'; for (const [k, dy] of [[6.5, 0], [4, 1.6]]) { g.lineWidth = k; g.save(); g.translate(0, dy); g.beginPath(); g.moveTo(...hem[0]); for (let i = 1; i < hem.length - 1; i++) g.quadraticCurveTo(...hem[i], (hem[i][0] + hem[i + 1][0]) / 2, (hem[i][1] + hem[i + 1][1]) / 2); g.lineTo(...hem.at(-1)); g.stroke(); g.restore(); } }
  if (flip) { q.translate(w, 0); q.scale(-1, 1); } q.shadowColor = 'rgba(8,6,5,.6)'; q.shadowBlur = 20 * z; q.shadowOffsetY = 13 * z; q.drawImage(a, 0, 0); // 탁자에 닿는 옅은 그림자
  const t = new THREE.CanvasTexture(b); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const cache = {}, picture = (src) => (cache[src] ??= new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { console.warn('등신대 그림 없음:', src); ok(null); }; i.src = src; }));
async function* faces(faction, face, mid) {
  const S = SHEET[faction];
  const made = {};
  for (const [s, v] of Object.entries(mid && S.mid || S.state)) { const [, name, dir] = v.match(/^(\w+)([<>]?)$/), P = S.pose[name], want = dir === '<' ? 1 : dir === '>' ? -1 : face, flip = P.see !== 0 && P.see !== want, key = name + flip; if (!made[key]) { const img = await picture(P.src); if (!img) continue; made[key] = plain(img, P, flip); if (P.over) made[key].over = armOver(img, P, flip); } yield [s, made[key]]; }
}

export function makeStandee(faction, scene, { face: see, wide, tall }, warm) { // wide·tall: 가로·세로 화면의 자리. at 그림 아랫변, k 배율
  const mid = !wide.at[0]; // 가운데 자리
  const g = new THREE.Group(), paper = new THREE.Group(); scene.add(g);
  const T = {}, geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const cut = (o, back) => { const m = new THREE.MeshBasicMaterial({ alphaTest: 0.5, side: 2, fog: false, depthTest: false, depthWrite: false, ...o }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', back ? '#ifdef USE_MAP\ndiffuseColor.a*=texture2D(map,vMapUv).a;\n#endif' : '#include <map_fragment>\n#ifdef USE_MAP\n{vec2 q=vMapUv*vec2(260.,350.);float f=sin(q.x*.9+sin(q.y*.13)*4.)*sin(q.y*.31+sin(q.x*.07)*5.)+.6*sin(q.x*.21+q.y*.83);diffuseColor.rgb*=1.+.04*f;}\ndiffuseColor.rgb*=mix(vec3(1.),vec3(1.18,.98,.82),smoothstep(.4,.95,vMapUv.y)); // 위쪽일수록 등불의 호박색을 받는다\ndiffuseColor.rgb*=mix(1.12,.82,smoothstep(.45,1.,vMapUv.y))'+(mid?'':'*mix(.16,1.,smoothstep(.12,.46,vMapUv.y))')+';\n#endif'); if (back) s.fragmentShader = s.fragmentShader.replace(/}\s*$/, 'gl_FragColor.a=1.8;}'); /* 천장 어둠에 거의 잠기지 않는다는 표시. 앞면은 이 값을 건드리지 않는다 */ }; m.customProgramCacheKey = () => 'cut' + !!back + mid; return m; };
  const soft = { alphaTest: 0.01, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
  const face = cut(soft), board = cut({ color: '#2b241c' }, true); /* 뒤판: 두꺼운 한지의 어두운 단면 */ 
  const front = new THREE.Mesh(geo, face); paper.add(front); for (const d of [0.004, 0.008, 0.012]) { const b = new THREE.Mesh(geo, board); b.position.z = -d; paper.add(b); }
  paper.children.forEach((c, i) => { c.renderOrder = (mid ? -520 : -510) + (i ? 0 : 1); });
  const armMat = cut(soft), arm = new THREE.Mesh(geo, armMat); arm.renderOrder = -10; arm.visible = false; paper.add(arm); // 탁자(-20)보다 앞, 보드판(0)보다 아래
  paper.visible = false; g.add(paper);
  let glow = 0.85, slim = false, facing = false, cur = null, y0 = 0, base = 'idle', shown = '', moodT = 0, hopT = -1e9, hit = null, phase = 'idle';
  const now = () => performance.now(), dress = () => { const m = slim && cur?.over; arm.visible = !!m && face.opacity > 0; if (m && armMat.map !== m) { armMat.map = m; armMat.needsUpdate = true; } }; // 가로 화면에서는 쓰지 않는다
  const swap = (s) => { const t = (facing ? T.front : slim && !mid ? T.idle : T[s]) ?? T.idle; /* 세로 화면의 양옆 사람은 늘 원본 옆모습 전체 그림을 쓴다 */ if (!t || (shown === s && face.map === t.t)) return; const first = !shown; face.map = board.map = t.t; paper.scale.set(t.w, t.h, 1); cur = t; A.focus(glow); dress(); paper.position.x = slim ? t.pull ?? 0 : 0; paper.position.y = y0 = t.y0 ?? 0; paper.children.forEach((c, i) => { const e = -see * i * 0.0035; c.position.set(0.5 - t.ax + e / t.w, -Math.abs(e) * 0.5 / t.h, c.position.z); }); /* 단면은 책상 반대쪽으로 조금씩 어긋나 두께로 보인다 */ arm.position.copy(front.position); if (first) { face.needsUpdate = board.needsUpdate = true; paper.visible = true; } else hopT = now(); shown = s; }; // 그림은 튀어 오르는 순간 바뀐다. 겹쳐 흐려지지는 않는다
  const set = (s) => { base = s; moodT = 0; swap(s); };
  const A = {
    g, paper, state: () => phase, get shown() { return shown; }, set,
    mood(s, ms = MOOD) { moodT = now() + ms / Math.min(clock.speed, 4); swap(s); }, // 잠깐 바뀌었다가 원래 상태로 곧장 돌아온다
    rest() { phase = 'idle'; set('idle'); }, think() { phase = 'think'; set('thinking'); }, offer() { phase = 'offer'; set('card'); }, drop() {}, refuse() { phase = 'refuse'; set('idle'); A.mood('angry'); },
    decide(onHit) { phase = 'decide'; set('card'); return new Promise((done) => { hit = { t: now() + 480 / clock.speed, f: () => { onHit?.('card'); done('card'); } }; }); },
    get hand() { return T.idle?.hand; }, focus(v) { glow = v; face.color.set('#86705c').multiplyScalar((0.7 + 0.3 * v) * (slim ? cur?.lift ?? 1 : 1)); armMat.color.copy(face.color); /* lift: 세로에서만 밝힌다 */ }, // 1 차례인 상대, 그보다 낮으면 뒤로 물러난다. 역시 즉시 바뀐다
    turnTo(a, me) { if (a !== g.rotation.y) g.rotation.y = a; if (facing !== me) { facing = me; if (shown) swap(shown); } }, // 거래 시점: 종이가 카메라를 따라 돌아 늘어나지 않고, 거래 상대(me)는 정면 그림이 된다
    place(narrow) { slim = narrow; paper.position.x = narrow ? cur?.pull ?? 0 : 0; /* 세로에서만 옆모습을 가운데로 당긴다 */ const q = narrow ? tall : wide; g.position.set(...q.at); g.scale.setScalar(q.k ?? 1); g.rotation.set(q.tilt ?? 0, 0, q.turn ?? 0); if (shown) { swap(shown); A.focus(glow); } dress(); }, // 창 모양에 맞는 자리
    get alpha() { return face.opacity; }, fade(v) { if (v === face.opacity) return; face.opacity = v; front.visible = v > 0; for (const c of paper.children) if (c !== front && c !== arm) c.visible = v === 1; armMat.opacity = v; dress(); }, // 0 숨김, 1 보임. 흐려지는 동안에는 뒤판이 비치지 않게 먼저 감춘다
    leave() { scene.remove(g); geo.dispose(); for (const m of [face, board, armMat]) m.dispose(); for (const t of Object.values(T)) { t.t.dispose(); t.over?.dispose(); } }, // 자리를 비운다
    headTop: new THREE.Vector3(0, HT + 1.3, 0),
    update(t) { if (moodT && t > moodT) { moodT = 0; swap(base); } if (hit && t >= hit.t) { const f = hit.f; hit = null; f(); } const k = (t - hopT) / HOP; paper.position.y = y0 + bounce(k) * HOP_H; },
  };
  A.place(false); A.focus(0.85);
  A.ready = (async () => { for await (const [s, t] of faces(faction, see, mid)) { warm(t.t); if (t.over) warm(t.over); T[s] = t; if (s === base || (!shown && s === 'idle')) swap(base); } })();
  return A;
}
