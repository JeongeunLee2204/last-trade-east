import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as T from './tex.js';
import { makeStandee, cast } from './standee.js';
import { pips, RES } from './engine.js';
import { buildTerrain, makePieces, landReady, ROB, BLOT_MS } from './terrain.js';
import { clock } from './clock.js';
import { inked } from './ink.js';
import { makeBackdrop } from './backdrop.js';
import { makeRoads, BLEED_MS } from './bleed.js';
import { makeBandit, banditReady } from './bandit.js';

const LOW = 1.1, HIGH = 1.33;
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth;varying float vHigh;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogDepth=-mvPosition.z;vHigh=dot(viewMatrix[1].xyz,mvPosition.xyz-viewMatrix[3].xyz);\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor;varying float vFogDepth;varying float vHigh;uniform float fogNear;uniform float fogFar;\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG\ngl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,max(smoothstep(fogNear,fogFar,vFogDepth),smoothstep(${LOW.toFixed(2)},${HIGH.toFixed(2)},vHigh)*.985));\n#endif`;

const S = 0.153;            // 육각 타일 반지름(m)
const TY = 0.77;            // 테이블 윗면
const BY = TY + 0.032;      // 타일 윗면
const BZ = -0.02;
export const COLORS = ['#e2d3b0', '#4a7fb8', '#d09a2c', '#c0402c']; // 나, 왼쪽, 가운데, 오른쪽 자리
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true, ...o });
const wait = (ms) => new Promise((r) => setTimeout(r, ms / clock.speed));

export function createScene(host) {
  const phone = matchMedia('(pointer:coarse)').matches, SM = phone ? 1024 : 2048;
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050505');
  scene.fog = new THREE.Fog('#060605', 3, 8);
  const cam = new THREE.PerspectiveCamera(50, 1, 0.05, 20);

  const mesh = (geo, mat, x = 0, y = 0, z = 0, parent = scene, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m); return m;
  };
  const box = (w, h, d, mat, x, y, z, p) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, p);
  const cyl = (r1, r2, h, mat, x, y, z, p, n = 11) => mesh(new THREE.CylinderGeometry(r1, r2, h, n), mat, x, y, z, p);
  const limb = (a, b, r, mat, p) => {
    const d = b.clone().sub(a), m = mesh(new THREE.CapsuleGeometry(r, d.length(), 6, 14), mat, 0, 0, 0, p);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize());
    return m;
  };

  const bake = (root, skip = []) => {
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert(), by = new Map(), old = [];
    root.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material) || skip.some((k) => { for (let q = o; q; q = q.parent) if (q === k) return true; return false; })) return;
      const key = o.material.uuid + o.castShadow;
      if (!by.has(key)) by.set(key, { mat: o.material, cast: o.castShadow, geos: [] });
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
      by.get(key).geos.push(g.applyMatrix4(inv.clone().multiply(o.matrixWorld))); old.push(o);
    });
    old.forEach((o) => o.removeFromParent());
    for (const { mat, cast, geos } of by.values()) mesh(mergeGeometries(geos), mat, 0, 0, 0, root, cast);
  };

  scene.add(new THREE.HemisphereLight('#7d7b70', '#2a231c', 0.95));
  const lampPivot = new THREE.Group(); lampPivot.position.set(0, 2.75, 0); scene.add(lampPivot);
  const lamp = new THREE.SpotLight('#ffe3b4', 17, 5, 1.04, 0.32, 1.7);
  lamp.position.set(0, -0.78, 0); lamp.castShadow = true;
  lamp.shadow.mapSize.set(SM, SM); lamp.shadow.autoUpdate = !phone; lamp.shadow.bias = -0.0004; lamp.shadow.normalBias = 0.004;
  lamp.shadow.camera.near = 0.2; lamp.shadow.radius = 3;
  lampPivot.add(lamp, lamp.target); lamp.target.position.set(0, -2.4, 0);
  const cold = new THREE.PointLight('#b9b7a6', 9, 6, 1.5); cold.position.set(-0.6, 2.45, -1.75); scene.add(cold);
  const red = new THREE.PointLight('#ff3a22', 0, 3.6, 1.8); red.position.set(1.75, 2.12, -2.2); scene.add(red);

  const rust = inked('#3a2318', { fold: 30 }), dark = std({ color: '#120b08' }); // 방은 3D로 만들지 않는다. 배경은 backdrop.js의 그림 한 장
  const backdrop = makeBackdrop(scene);

  const MAP = { px: 400, at: [432, 532], size: [864, 996], tint: '#aab6bf', edge: 0.34 }; // px: 1m에 들어갈 그림의 픽셀, at: 보드판 한가운데에 올 그림의 점, edge: 가장자리에서 먹색으로 잠기는 폭(m), tint: 판보다 눈에 띄지 않게 낮추는 색
  const mapTex = new THREE.TextureLoader().load('assets/table_landscape.png', (t) => renderer.initTexture(t)); mapTex.colorSpace = THREE.SRGBColorSpace; mapTex.anisotropy = 8;
  const mapT = std({ map: mapTex, color: MAP.tint, roughness: 1, metalness: 0 }), rim = { value: new THREE.Vector4(0, 0, 1, 1) }; // rim: 상판의 가운데 x·z와 반너비
  mapT.onBeforeCompile = (s) => { // 탁자 크기가 바뀌어도 그림이 늘어나지 않게 실제 거리(m)로 입힌다
    s.uniforms.rim = rim;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vTop;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTop=(modelMatrix*vec4(position,1.)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTop;uniform vec4 rim;').replace('#include <map_fragment>', `
      vec2 q=(vTop-vec2(0.,${BZ.toFixed(3)}))*${MAP.px.toFixed(1)}+vec2(${MAP.at.map((n) => n.toFixed(1))});q/=vec2(${MAP.size.map((n) => n.toFixed(1))});
      diffuseColor.rgb*=texture2D(map,vec2(q.x,1.-q.y)).rgb;vec2 e=rim.zw-abs(vTop-rim.xy);
      diffuseColor.rgb*=mix(.06,1.,smoothstep(0.,${MAP.edge.toFixed(2)},e.x)*smoothstep(0.,${MAP.edge.toFixed(2)},e.y));`);
  };
  const TB = -0.875; let tall = false; // 세로 화면의 탁자는 원본 게임의 크기(2.0×1.75)와 자리. TB는 그 뒷모서리
  const BACK = -1.03, table = new THREE.Group(); scene.add(table);
  box(2.16, 0.06, 2.2, mapT, 0, TY - 0.03, BACK + 1.1, table);
  box(2.2, 0.09, 2.24, dark, 0, TY - 0.085, BACK + 1.1, table);
  for (const x of [-0.98, 0.98]) for (const z of [BACK + 0.12, BACK + 2.08]) box(0.08, TY, 0.08, rust, x, TY / 2 - 0.04, z, table);

  const SEAT = [null,
    { face: 1, wide: { at: [-1.83, -1.2, -0.85], k: 1.47 }, tall: { at: [-1.21, -0.7, -0.45], k: 1.4, tilt: 0, turn: 0, reach: [0.34, 0.09] } },
    { face: 1, wide: { at: [0, -0.46, -1.15], k: 1.2 }, tall: { at: [0, -0.46, -0.95], k: 1.0, tilt: -0.2 } },
    { face: -1, wide: { at: [1.83, -1.2, -0.85], k: 1.47 }, tall: { at: [1.21, -0.7, -0.45], k: 1.4, tilt: 0, turn: 0, reach: [0.44, 0.09] } }];
  for (const o of table.children) o.renderOrder = -20; // 탁자를 보드판(0)보다 먼저 그린다. 세로 화면의 팔(-10)이 그 사이에 들어간다
  const who = cast(), crowd = new THREE.Group(); scene.add(crowd); // crowd: 가로 화면에서 시점이 움직일 때 세 사람을 카메라와 함께 옮긴다. 종이가 비스듬히 찍혀 늘어나지 않는다
  const sit = (q, i) => q && makeStandee(who[i], crowd, q, (t) => renderer.initTexture(t)), actors = SEAT.map(sit);
  async function recast() { const old = actors.slice(1); who.splice(0, 4, ...cast()); const fresh = SEAT.map(sit); fresh.forEach((a) => { if (a) a.g.visible = false; }); await Promise.all(fresh.map((a) => a?.ready)); old.forEach((a) => a.leave()); fresh.forEach((a) => { if (a) a.g.visible = true; }); actors.splice(0, 4, ...fresh); resize(); } // 새 상대 셋으로 바꿔 앉힌다
  const shadeOf = (w, h, a) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 u;void main(){float e=smoothstep(0.,.16,u.x)*smoothstep(1.,.84,u.x),k=1.-u.y;gl_FragColor=vec4(.006,.005,.004,k*k*e*${a});}` })); table.add(m); return m; };
  const under = (m) => { m.material.transparent = false; m.renderOrder = -15; }; // 탁자(-20)와 양옆 팔(-10) 사이에 그린다. 그래야 그림자 끝선이 손 위에 비치지 않는다
  shadeOf(2.3, 0.4, '.6').position.set(0, 0.72 + 0.2, BACK - 0.012);
  { const m = shadeOf(2.16, 0.4, '.6'); m.rotation.set(Math.PI / 2, 0, 0); m.position.set(0, TY + 0.003, BACK + 0.2); m.material.side = 2; under(m); }
  for (const q of [-1, 1]) {
    const up = shadeOf(2.1, 0.34, '.95'); up.rotation.y = -q * Math.PI / 2; up.position.set(q * 1.085, TY - 0.01 + 0.17, BACK + 1.02); up.material.side = 2; under(up);
    const on = shadeOf(1.5, 0.2, '.5'); on.rotation.set(-Math.PI / 2, 0, q * Math.PI / 2, 'XYZ'); on.position.set(q * (1.08 - 0.1), TY + 0.003, BACK + 0.75); on.material.side = 2; under(on);
  }
  const board = new THREE.Group(); scene.add(board);
  const pieces = new THREE.Group(); scene.add(pieces);
  const marks = new THREE.Group(); scene.add(marks);
  let G = null, stalker = null, cityAt = {}, blot = null;
  const vpos = (v) => V3(G.verts[v].x * S, BY, G.verts[v].z * S + BZ);
  const hpos = (h) => V3(G.hexes[h].x * S, BY, G.hexes[h].z * S + BZ);
  const epos = (e) => vpos(G.edges[e].a).add(vpos(G.edges[e].b)).multiplyScalar(0.5);
  const eang = (e) => { const a = vpos(G.edges[e].a), b = vpos(G.edges[e].b); return -Math.atan2(b.z - a.z, b.x - a.x); };
  const models = {}, loadModel = (name) => new GLTFLoader().loadAsync(`assets/${name}.glb`).then(({ scene: m }) => { m.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.material.map.anisotropy = 8; o.material.emissive.set('#ffffff'); o.material.emissiveMap = o.material.map; o.material.emissiveIntensity = 0.1; } }); return m; }).catch((e) => { console.error(`${name} 모델을 못 불러왔다`, e); return new THREE.Group(); });
  const propsReady = Promise.all(['port'].map((n) => (models[n] = loadModel(n))));
  const put = (name, k, parent) => { const o = new THREE.Group(); o.scale.setScalar(k); parent.add(o); models[name].then((m) => o.add(m.clone())); return o; };
  function makeHorde() { // 약탈대: 종이로 세운 도적 하나
    const g = new THREE.Group(); g.pivot = makeBandit(); g.pivot.scale.setScalar(0.086); g.add(g.pivot);
    g.traverse((o) => { if (o.isMesh) o.renderOrder = 3; }); return g; // 시든 막보다 나중에 그려 색을 잃지 않는다
  }
  const robPos = (h) => hpos(h).add(G.hexes[h].res < 0 ? V3(0, 0.008, 0.01) : V3(ROB[0], 0.009, ROB[1]));
  const PH = TY + 0.012, PR = 0.825; // 받침판 윗면과 반지름
  function setBoard(g) {
    faceP = 0; G = g; pieces.clear(); marks.clear(); cityAt = {}; board.clear();
    const post = std({ color: '#2a1a12' }), rope = new THREE.MeshBasicMaterial({ color: '#5d4c31' });
    ({ signs, blot } = buildTerrain({ g, S, BY, TY, hpos, std, bake, add: (o) => board.add(o) })); blot.stay(g.robber); // 약탈대가 선 칸에는 붉은 먹 자국이 남는다
    const rg = new THREE.RingGeometry(S * 0.74, S * 0.87, 6, 1, Math.PI / 6), dg0 = new THREE.CircleGeometry(S * 0.88, 6, Math.PI / 6);
    for (const k of signs) { k.ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0, depthWrite: false, depthTest: false })); k.ring.renderOrder = 3; k.ring.rotation.x = -Math.PI / 2; k.ring.position.copy(hpos(k.hex)); k.ring.position.y += 0.013; k.ring.visible = false; board.add(k.ring); }
    veils = g.hexes.map((h) => { const m = new THREE.Mesh(dg0, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, depthTest: false })); m.renderOrder = 2; m.rotation.x = -Math.PI / 2; m.position.copy(hpos(h.id)); m.position.y += 0.013; m.visible = false; board.add(m); return m; });
    ports = g.ports.map((p) => {
      const m = epos(p.edge), ends = [g.edges[p.edge].a, g.edges[p.edge].b].map(vpos), any = p.kind === 5, W = 0.13, H = 0.05, K = 0.11; // K: 현판 모델의 배율
      const hc = g.hexes.map((h) => hpos(h.id)).sort((x, y) => x.distanceTo(m) - y.distanceTo(m))[0], dir = m.clone().sub(hc).setY(0).normalize(), c = m.clone();
      const foot = (v) => v.clone().add(c.clone().sub(v).setY(0).normalize().multiplyScalar(0.034));
      const hit = (q, r) => Math.hypot(Math.max(0, Math.abs(q.x - c.x) - W / 2), Math.max(0, Math.abs(q.z - c.z) - H / 2)) < r;
      for (let t = 0.05; t < 0.2; t += 0.004) { c.copy(m).addScaledVector(dir, t); if (!g.verts.some((v) => hit(vpos(v.id), 0.036)) && !ends.some((v) => hit(foot(v), 0.02)) && !g.edges.some((e, i) => hit(epos(i), 0.024))) break; }
      const mats = [0, 1].map((on) => { const t = T.portTag(p.kind, !!on); return std({ map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: on ? 0.45 : 0.14 }); });
      const leg = new THREE.MeshBasicMaterial({ color: any ? '#a3977c' : new THREE.Color(T.RES_COLOR[p.kind]).multiplyScalar(0.8) }); // 선과 끝점은 간판과 같은 색
      for (const v of ends) { const a = foot(v).setY(BY + 0.006), b = c.clone().lerp(v, Math.min(1, W / 2 / Math.abs(v.x - c.x || 1e-6), H / 2 / Math.abs(v.z - c.z || 1e-6))).setY(TY + 0.012), d = b.clone().sub(a), o = box(d.length(), 0.003, 0.0045, rope, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, board); cyl(0.0125, 0.0135, 0.007, post, a.x, BY + 0.005, a.z, board, 20); cyl(0.0085, 0.0085, 0.003, leg, a.x, BY + 0.0095, a.z, board, 20); o.quaternion.setFromUnitVectors(V3(1, 0, 0), d.normalize()); }
      const s = put('port', K, board); s.position.set(c.x, TY + 0.012, c.z); s.rotation.x = 0.3;
      const f = mesh(new THREE.PlaneGeometry(0.89, 0.312), mats[0], 0, 0.066, 0, s, false); f.rotation.x = -Math.PI / 2;
      if (!any) { const t = T.portIcon(p.kind), pic = mesh(new THREE.PlaneGeometry(0.52, 0.52), std({ map: t, color: '#f0f0f0', emissive: '#fff', emissiveMap: t, emissiveIntensity: 0.14, alphaTest: 0.4 }), 0.26, 0.12, 0, s, false); pic.rotation.x = -Math.PI / 2; } // 0.52: 현판보다 큰 원판
      return { p, f, mats };
    });
    stalker = makeHorde(); stalker.position.copy(robPos(g.robber)); board.add(stalker);
  }
  let signs = [], ports = [];
  const lightPorts = () => ports.forEach(({ p, f, mats }) => { const e = G.edges[p.edge]; f.material = mats[+[e.a, e.b].some((v) => G.verts[v].owner === 0)]; });
  const mini = makePieces({ S, std, bake, COLORS });

  const anims = new Set();
  const tween = (ms, f) => new Promise((res) => { const a = { t0: performance.now(), ms: ms / clock.speed, f, res }; anims.add(a); });
  const ease = (k) => 1 - (1 - k) ** 3;
  function drop(o, y) { return tween(260, (k) => { o.position.y = y + (1 - k * k) * 0.22; }); }
  function addMini(kind, p, pos, ry, fast) { const o = mini[kind](p); o.position.copy(pos); o.rotation.y = ry; pieces.add(o); return [o, fast ? null : drop(o, BY)]; }
  const strokes = makeRoads(S), layRoad = (p, e) => { const o = strokes(p, e + 1); o.position.copy(epos(e)); o.rotation.y = eang(e); pieces.add(o); return o; }, inkRoad = (p, e) => { const o = layRoad(p, e); o.bleed(0); return { set: o.bleed }; };
  function addRoad(p, e, fast) { if (fast) { layRoad(p, e); return null; } tween(BLEED_MS, inkRoad(p, e).set); return wait(260); }
  { const o = strokes(0); o.position.set(0, TY - 0.04, BZ); o.children[0].frustumCulled = false; scene.add(o); tween(400, () => {}).then(() => o.removeFromParent()); }
  function addSett(p, v, fast) { const [o, d] = addMini('sett', p, vpos(v), 0, fast); cityAt[v] = o; lightPorts(); return d; }
  function addCity(p, v, fast) { pieces.remove(cityAt[v]); return addMini('city', p, vpos(v), 0, fast)[1]; }
  let robbing = false;
  function robberFrame(now, dt) {
    if (!robbing || !stalker) return;
    const to = robPos(hover?.userData.kind === 'hex' ? hover.userData.id : G.robber); to.y += 0.045 + Math.sin(now / 170) * 0.012;
    stalker.position.lerp(to, 1 - Math.exp(-dt * 14));
  }
  async function moveRobber(h) {
    const a = stalker.position.clone(), b = robPos(h);
    const far = Math.hypot(a.x - b.x, a.z - b.z) > 0.03;
    await tween(far ? 560 : 200, (k) => { stalker.position.lerpVectors(a, b, far ? ease(k) : k * k); if (far) stalker.position.y += Math.sin(k * Math.PI) * 0.16; });
    jolt = 1; const ink = blot, dry = ink.pour(h); tween(BLOT_MS, dry); // 붉은 먹이 그 칸에만 물에 풀리듯 번지고, 떠난 칸의 자국은 옅어진다
  }

  const DIE = { size: 0.034, gap: 0.0245, hold: 560, glow: 0.5 }; // size: 한 변(m), gap: 가운데에서 떨어진 거리(m), hold: 멈춘 뒤 보여 주는 시간(ms), glow: 화면 앞에서 스스로 내는 밝기
  let dice = [], held = null; // held: 화면 앞에 떠 있는 눈. 시점이 움직여도 따라간다
  const UP = { 1: [0, 0, 0], 6: [Math.PI, 0, 0], 2: [-Math.PI / 2, 0, 0], 5: [Math.PI / 2, 0, 0], 3: [0, 0, Math.PI / 2], 4: [0, 0, -Math.PI / 2] }, turnTo = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
  const from = [V3(0.45, 1, 0.8), V3(-0.75, 1, -0.3), V3(0.1, 1, -0.75), V3(0.8, 1, -0.4)]; // 던지는 사람의 자리
  const near = (i) => { const d = tall ? 0.27 : 0.33; return cam.localToWorld(V3(i ? DIE.gap : -DIE.gap, (tall ? 0.57 : 0.6) * Math.tan(cam.fov * Math.PI / 360) * d, -d)); }; // 판을 가리지 않게 화면 위쪽에 띄운다
  const toward = (i, n) => cam.quaternion.clone().multiply(turnTo(Math.PI / 2 + 0.2, 0, i ? -0.2 : 0.16)).multiply(turnTo(...UP[n]));
  const diceReady = new GLTFLoader().loadAsync('assets/dice.glb').then(({ scene: src }) => {
    const L = ['black', 'red'].map((k) => { const o = src.getObjectByName(k), m = o.material; o.castShadow = false; o.scale.setScalar(DIE.size); o.frustumCulled = false; m.fog = false; m.emissive.set('#ffffff'); m.emissiveMap = m.map; m.emissiveIntensity = 0; m.map.anisotropy = 8;
      m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace(/}\s*$/, 'gl_FragColor.a = 2.;}'); }; // 알파 2는 주사위라는 표시. 마지막 단계의 천장 어둠이 덮지 않는다
      o.position.set(0, TY - 0.045, BZ); scene.add(o); return o; });
    return tween(300, () => {}).then(() => { for (const o of L) o.visible = false; dice = L; }); // 첫 굴림에서 멈칫하지 않도록 탁자 속에 숨겨 재질을 미리 준비한다
  }).catch((e) => console.error('주사위 모델을 못 불러왔다', e)); // 모델이 없어도 게임은 이어진다
  async function roll(p, vals, ms, onHit) {
    const hits = [0.02, 0.5, 0.97], L = dice; let hi = 0; held = null;
    const set = L.map((d, i) => ({ d, a: from[p].clone().add(V3(i * 0.06, 0, 0)), ax: V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), n: 13 + Math.random() * 5 }));
    await tween(ms, (k) => {
      while (hi < 3 && k >= hits[hi]) { onHit?.(hi); hi++; }
      const e = 1 - (1 - k) ** 2.4;
      set.forEach((s, i) => { s.d.visible = true; s.d.scale.setScalar(DIE.size); s.d.material.emissiveIntensity = DIE.glow * e; s.d.position.lerpVectors(s.a, near(i), e); s.d.position.y += Math.sin(Math.min(1, k * 1.1) * Math.PI) * 0.2 * (1 - k); s.d.quaternion.setFromAxisAngle(s.ax, s.n * (1 - k) ** 1.6).premultiply(toward(i, vals[i])); });
    });
    const mine = held = vals.slice(); // 다음 진행은 기다리지 않는다. 숫자가 떠 있는 동안 보이다가 작아지며 사라진다
    wait(DIE.hold).then(() => tween(140, (k) => { if (held === mine) for (const d of L) d.scale.setScalar(DIE.size * (1 - k) + 1e-5); })).then(() => { if (held === mine) { held = null; for (const d of L) d.visible = false; } });
  }
  let lit = 0, veils = [];
  const glowTiles = (n) => { lit = 1; const won = (h) => G.hexes[h].num === n && h !== G.robber; signs.forEach((k) => { k.pulse = won(k.hex) ? 1 : k.pulse > 0 ? 1e-6 : 0; });
    veils.forEach((m, h) => { m.won = won(h); m.material.color.set(m.won ? '#ff9d2e' : '#040303'); m.material.blending = m.won ? THREE.AdditiveBlending : THREE.NormalBlending; }); };

  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(9, 9);
  let hits = [], hover = null, onPick = null;
  const SPOT = '#d8341c', top_ = { transparent: true, depthTest: false, depthWrite: false };
  const markOn = new THREE.MeshBasicMaterial({ color: '#ffe9bd', ...top_ });
  const markOff = new THREE.MeshBasicMaterial({ color: SPOT, ...top_ });
  const markSoft = new THREE.MeshBasicMaterial({ color: SPOT, ...top_ }); // 버튼을 누르기 전에는 같은 색으로 작게만
  const markEdge = new THREE.MeshBasicMaterial({ color: '#f3e2b8', ...top_ });
  const ghostHit = new THREE.MeshBasicMaterial({ visible: false });
  const ghostM = new THREE.MeshStandardMaterial({ color: COLORS[0], transparent: true, opacity: 0.62, emissive: COLORS[0], emissiveIntensity: 0.25, flatShading: true });
  const ghost = {}; let ghostNow = null, idleMark = markOff, byKey = false;
  function setHover(h) { // 올려 두면 지어질 모습을 미리 보여 준다
    if (h === hover) return;
    if (hover) hover.userData.vis.material = idleMark;
    if (ghostNow) { ghostNow.removeFromParent(); ghostNow = null; }
    hover = h; if (!h) return;
    const { vis, kind, id } = h.userData; vis.material = markOn;
    if (!mini[kind]) return;
    if (!ghost[kind]) { ghost[kind] = kind === 'road' ? strokes(0, 3, 0.6) : mini[kind](0); if (kind !== 'road') ghost[kind].traverse((o) => { if (o.isMesh) { o.material = ghostM; o.castShadow = false; } }); }
    ghostNow = ghost[kind]; ghostNow.position.copy(kind === 'road' ? epos(id) : vpos(id)); ghostNow.position.y += 0.002; ghostNow.rotation.y = kind === 'road' ? eang(id) : 0; scene.add(ghostNow);
  }
  function showSpots(kind, ids, cb) { showSets(kind ? [{ kind, ids }] : [], cb); }
  function showSets(sets, cb, soft = false) {
    setHover(null); byKey = false; marks.clear(); hits = []; onPick = cb; idleMark = soft ? markSoft : markOff;
    for (const { kind, ids } of sets) for (const id of ids) {
      const flat = (geo, m, o) => { geo.rotateX(-Math.PI / 2); const q = new THREE.Mesh(geo, m); q.renderOrder = o; return q; };
      let vis, edge, hit, at;
      if (kind === 'road') {
        const l = S * (soft ? 0.26 : 0.56), w = soft ? 0.012 : 0.02, e = soft ? 0.007 : 0.01; at = epos(id);
        edge = flat(new THREE.PlaneGeometry(l + e, w + e), markEdge, 5); vis = flat(new THREE.PlaneGeometry(l, w), idleMark, 6); edge.rotation.y = vis.rotation.y = eang(id);
        hit = new THREE.Mesh(new THREE.BoxGeometry(S * 0.66, 0.03, 0.055), ghostHit); hit.rotation.y = eang(id);
      } else if (kind === 'hex') {
        at = hpos(id); edge = flat(new THREE.RingGeometry(S * 0.72, S * 0.88, 6, 1, Math.PI / 6), markEdge, 5); vis = flat(new THREE.RingGeometry(S * 0.75, S * 0.85, 6, 1, Math.PI / 6), idleMark, 6);
        hit = new THREE.Mesh(new THREE.CylinderGeometry(S * 0.84, S * 0.84, 0.03, 6), ghostHit);
      } else {
        const r = kind === 'city' ? 0.066 : soft ? 0.01 : 0.021, q = kind === 'city' ? 0.056 : 0; at = vpos(id);
        edge = flat(new THREE.RingGeometry(Math.max(0, q - 0.004), r + 0.005, 28), markEdge, 5); vis = flat(new THREE.RingGeometry(q, r, 28), idleMark, 6);
        hit = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), ghostHit);
      }
      for (const m of [edge, vis, hit]) { m.position.copy(at); m.position.y = BY + 0.012; } marks.add(edge);
      hit.userData = { id, vis, kind }; marks.add(vis, hit); hits.push(hit);
    }
  }
  const clearSpots = () => showSets([], null);
  const toXY = (o) => { const v = o.position.clone().project(cam); return [v.x * cam.aspect, v.y]; };
  function moveSpot(dx, dy) {
    if (!hits.length) return false;
    byKey = true;
    if (!hover) { setHover(hits.map((h) => [Math.hypot(...toXY(h)), h]).sort((a, b) => a[0] - b[0])[0][1]); return true; }
    const [x, y] = toXY(hover); let b = null, bs = Infinity;
    for (const h of hits) { if (h === hover) continue; const [u, v] = toXY(h), ax = (u - x) * dx + (v - y) * dy, off = Math.abs((u - x) * dy) + Math.abs((v - y) * dx); if (ax < 0.01) continue; const c = ax + off * 2; if (c < bs) { bs = c; b = h; } }
    if (b) setHover(b); return true;
  }
  function pickSpot() { if (!byKey || !hover || !onPick) return false; onPick(hover.userData.id, hover.userData.kind); return true; }
  function aim(ev) {
    mouse.set((ev.clientX / innerWidth) * 2 - 1, 1 - (ev.clientY / innerHeight) * 2);
    ray.setFromCamera(mouse, cam);
    const h = hits.length ? ray.intersectObjects(hits, false)[0]?.object ?? null : null;
    if (h || !byKey) { byKey = false; setHover(h); }
    renderer.domElement.style.cursor = h ? 'pointer' : 'default';
  }
  addEventListener('pointermove', aim);
  renderer.domElement.addEventListener('pointerdown', (ev) => { if (ev.button) return; aim(ev); if (hover && onPick && !byKey) onPick(hover.userData.id, hover.userData.kind); });

  const POSE = { sit: { p: V3(0, 1.77, 1.95), t: V3(0, 1.377, 0), fov: 65.4 }, lean: { p: V3(0, 2.3, 0.72), t: V3(0, 0.77, 0.045), fov: 53 } };
  const side2 = (() => { const k = new THREE.SpotLight('#c3d2e4', 6.5, 5, 0.42, 0.7, 1.6); k.position.set(-1.75, 2.25, 0.75); k.target.position.set(0, TY, 0); k.castShadow = true; k.shadow.mapSize.set(SM, SM); k.shadow.bias = -0.0004; k.shadow.normalBias = 0.002; k.shadow.camera.near = 0.8; k.shadow.autoUpdate = false; scene.add(k, k.target); return k; })(); let tick = 0;
  const eye = new THREE.PerspectiveCamera(), seatInv = new THREE.Matrix4(); crowd.matrixAutoUpdate = false; // seatInv: 앉은 시점의 카메라 자리를 되돌리는 행렬
  let lean = false; const cp = POSE.sit.p.clone(), ct = POSE.sit.t.clone();
  let scare = 0, turnP = -1, jolt = 0, nudged = 0;
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const post = new THREE.ShaderMaterial({ depthTest: false, uniforms: { m: { value: rt.texture }, s: { value: new THREE.Vector2() }, w: { value: new THREE.Vector2() }, t: { value: 0 }, dusk: { value: 1 }, soft: { value: new THREE.Vector3(1, 1.22, 0.3) }, /* 판 밖이 어두워지는 안쪽·바깥쪽 거리와 남는 밝기 */ chin: { value: new THREE.Vector2() }, foc: { value: new THREE.Vector4(0.5, 0.5, 1, 1) } },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u;uniform sampler2D m;uniform vec2 s,w;uniform float t,dusk;uniform vec2 chin;uniform vec4 foc;uniform vec3 soft;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vec2 px=floor(gl_FragCoord.xy);vec2 c=u,d=c-.5;vec2 o=d*dot(d,d)*.0004;
    vec2 e=.25*w;vec3 k=vec3(0.);float die=0.,dry=0.;for(int i=0;i<4;i++){vec2 q=c+e*vec2(i<2?-1.:1.,i==0||i==2?-1.:1.);vec4 g=texture2D(m,q);die+=.25*clamp(g.a-1.,0.,1.);dry+=.25*clamp(1.-g.a,0.,1.);vec3 z=vec3(texture2D(m,q+o).r,g.g,texture2D(m,q-o).b);k+=min(z,vec3(4.));}k*=.25*1.3;
    k=(k*(2.51*k+.03))/(k*(2.43*k+.59)+.14);k=pow(clamp(k,0.,1.),vec3(1./2.2));
    float l=dot(k,vec3(.3,.59,.11));k=mix(vec3(l),k,.84);k=mix(k,vec3(l)*vec3(.86,.78,.66)*.72,dry*.9);k=k*vec3(1.,.985,.93)+vec3(.012,.013,.008)*(1.-l);
    k*=1.-smoothstep(.36,.95,length(d*vec2(1.,1.)))*.6;
    k*=mix(mix(soft.z,1.,1.-smoothstep(soft.x,soft.y,length((c-foc.xy)/foc.zw))),1.,dusk);
    float up=1.-c.y,lo=chin.x+chin.y*d.x*d.x;k=mix(k,vec3(.012,.011,.009),(1.-die)*dusk*(1.-smoothstep(lo-.085,lo+.035,up)));
    float gr=h(px+fract(t)*91.)-.5;k+=gr*.014;gl_FragColor=vec4(k,1.);}` });
  const pScene = new THREE.Scene(), pCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post); quad.frustumCulled = false; pScene.add(quad);
  const load = { q: 1, min: 0.72, sum: 0, n: 0, calm: 0, tries: 0 };
  function balance(ms) {
    if (ms > 200) return; load.sum += ms; if (++load.n < 90) return;
    const a = load.sum / load.n; load.sum = load.n = 0;
    if (a > 30 && load.q > load.min) { load.q = Math.max(load.min, load.q - 0.17); load.calm = 0; resize(); }
    else if (a < 18 && load.q < 1 && load.tries < 2 && ++load.calm > 6) { load.q = 1; load.calm = 0; load.tries++; resize(); }
  }
  let faceP = 0, yaw = 0; const TURN = Math.PI / 4;
  function turned(P, T, a) {
    const k = Math.abs(a) / TURN, side = Math.sign(a), o = tall ? -0.15 : -0.2, D = 1 - (tall ? 0.12 : 0.34) * k, x = P.x * D, z = (P.z - o) * D, c = Math.cos(a), s = Math.sin(a);
    return [V3(x * c + z * s, P.y - (tall ? 0 : 0.06) * k, o - x * s + z * c), T.clone().lerp(tall ? V3(-side * 0.95, 1.08, -0.42) : V3(-side * 1.1, 1.28, -0.66), k)];
  }
  function fitLean() {
    const W = innerWidth, H = innerHeight, at = (q) => { const e = document.querySelector(q), r = e && !e.hidden && e.getBoundingClientRect(); return r && r.height ? r : null; }, z = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--z')) || 1;
    const tall = document.body.classList.contains('tall'), hand = at('#hand'), bot = H - (hand ? hand.top : H - 104 * z) + 12 * z;
    const top = tall ? (at('#tut')?.bottom ?? (at('#plates')?.bottom ?? 96 * z) + 58 * z) + 4 : 58 * z, side = tall ? 0 : 40 * z;
    const tv = Math.tan(POSE.lean.fov * Math.PI / 360), th = tv * cam.aspect, el = 1.3;
    const d = Math.max(0.8 / (th * (1 - 2 * side / W)), 0.71 / (tv * (1 - (top + bot) / H))) + 0.06, shift = (bot - top) / H * tv * d;
    POSE.lean.t.set(0, 0.79, BZ + 0.012 + shift); POSE.lean.p.set(0, 0.79 + Math.sin(el) * d, POSE.lean.t.z + Math.cos(el) * d);
  }
  function reach(i, c) {
    const A = actors[i], q = SEAT[i].tall, side = Math.sign(q.at[0]); if (!A?.hand) return;
    const y = V3(0, TY, TB).project(c).y, d = V3(side, y, 0.5).unproject(c).sub(c.position), p = c.position.clone().addScaledVector(d, (q.at[2] - c.position.z) / d.z);
    A.g.updateMatrixWorld(); const h = A.g.localToWorld(V3(...A.hand, 0)); A.g.position.x += p.x - side * (who[i] === 'san' ? SEAT[1].tall.reach[0] : q.reach[0]) - h.x /* 처음 선비는 소매가 길어 오른쪽에서도 왼쪽만큼만 나온다 */; A.g.position.y += p.y + q.reach[1] - h.y;
  }
  function resize() { const dpr = phone ? Math.min(2, devicePixelRatio) : devicePixelRatio, H = innerHeight * dpr, k = 1 / Math.min(2, ((phone ? 1.3e6 : 7e6) / (H * dpr * innerWidth)) ** 0.5); load.min = phone ? 0.66 : Math.min(1, 0.9 * Math.max(k, 0.5)); const sm = k < 0.7 ? 2 : 4; if (rt.samples !== sm) { rt.samples = sm; rt.dispose(); } post.uniforms.w.value.set(1 / (innerWidth * dpr), 1 / H); renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight); rt.setSize(Math.ceil(innerWidth * dpr / k * load.q), Math.ceil(H / k * load.q)); post.uniforms.s.value.set(rt.width, rt.height); cam.aspect = innerWidth / innerHeight; POSE.lean.fov = cam.aspect < 1.5 ? 53 * Math.min(1.5, 1.5 / cam.aspect) : 53;
    const narrow = cam.aspect < 1.15; tall = narrow; table.scale.set(narrow ? 2 / 2.16 : 1, 1, narrow ? 1.75 / 2.2 : 1); table.position.z = narrow ? TB - BACK * 1.75 / 2.2 : 0; post.uniforms.soft.value.set(...(narrow ? [1.08, 2.35, 0.24] : [1, 1.22, 0.3])); rim.value.set(0, narrow ? 0 : BACK + 1.1, narrow ? 1 : 1.08, narrow ? 0.875 : 1.1); for (const a of actors) a?.place(narrow);
    if (narrow) { POSE.sit.fov = 53 * Math.min(1.5, 1.5 / cam.aspect); POSE.sit.t.set(0, 0.9, -0.15); POSE.sit.p.set(0, 1.68, 1.42).sub(POSE.sit.t).multiplyScalar(Math.max(1, Math.min(1.45, 0.62 / cam.aspect))).add(POSE.sit.t); } // 세로: 원본 게임(last-trade)의 카메라 값 그대로
    else { POSE.sit.fov = 2 * Math.atan(0.642 * Math.max(1, 1.778 / cam.aspect)) * 180 / Math.PI; POSE.sit.p.set(0, 1.77, 1.95); POSE.sit.t.set(0, 1.377, 0); } // 가로: 상대와 같은 눈높이
    eye.position.copy(POSE.sit.p); eye.lookAt(POSE.sit.t); eye.updateMatrix(); seatInv.copy(eye.matrix).invert(); crowd.matrix.identity(); crowd.updateMatrixWorld(true);
    scene.fog.near = narrow ? 6 : 3; scene.fog.far = narrow ? 11 : 8; // 멀리 물러난 만큼 안개도 뒤로 민다
    cam.fov = (lean ? POSE.lean : POSE.sit).fov; cam.updateProjectionMatrix(); fitLean(); { const c = cam.clone(); c.fov = POSE.sit.fov; c.updateProjectionMatrix(); c.position.copy(POSE.sit.p); c.lookAt(POSE.sit.t); c.updateMatrixWorld(); if (narrow) for (const i of [1, 3]) reach(i, c); backdrop.fit(cam.aspect, (1 - V3(0, TY, tall ? TB : BACK).project(c).y) / 2); } } // 좁고 긴 창에서는 물러나 판 양옆이 잘리지 않게
  addEventListener('resize', resize); resize(); backdrop.ready.then(resize); for (const i of [1, 3]) actors[i].ready.then(resize); // 배경 그림의 실제 비율로 한 번 더 맞춘다

  const dg = new THREE.BufferGeometry(), N = 160, da = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) da.set([(Math.random() - 0.5) * 1.8, 0.85 + Math.random() * 1, -0.8 + Math.random() * 1.1], i * 3);
  dg.setAttribute('position', new THREE.BufferAttribute(da, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: '#ffdca8', size: 0.0036, transparent: true, opacity: 0.4, depthWrite: false })); scene.add(dust);

  let last = performance.now();
  function frame() {
    const now = performance.now(), dt = Math.max(0, Math.min(0.05, (now - last) / 1000)), t = now / 1000; balance(now - last); last = now;
    for (const a of anims) { const k = Math.min(1, (now - a.t0) / a.ms); a.f(k); if (k >= 1) { anims.delete(a); a.res(); } }
    const P = lean ? POSE.lean : POSE.sit, f = 1 - Math.exp(-dt * 4.5);
    cp.lerp(P.p, f); ct.lerp(P.t, f); if (Math.abs(cam.fov - P.fov) > 0.01) { cam.fov += (P.fov - cam.fov) * f; cam.updateProjectionMatrix(); }
    const mx = Math.abs(mouse.x) > 1 ? 0 : mouse.x, my = Math.abs(mouse.y) > 1 ? 0 : mouse.y;
    { const L = POSE.lean.p, q = THREE.MathUtils.smoothstep(cp.distanceTo(L) / POSE.sit.p.distanceTo(L), 0.3, 0.85), v = q > 0.995 ? 1 : q; for (let i = 1; i < 4; i++) actors[i].fade(v); } // 근접 시점에서는 인물이 카메라 거리에 맞춰 사라지고, 물러나면 다시 나타난다
    if (!tall) { eye.position.copy(cp); eye.lookAt(ct); eye.updateMatrix(); crowd.matrix.multiplyMatrices(eye.matrix, seatInv); crowd.matrixWorldNeedsUpdate = true; }
    { const to = lean ? 0 : faceP === 1 ? TURN : faceP === 3 ? -TURN : 0, d = to - yaw; yaw = Math.abs(d) < 1e-3 ? to : yaw + d * (1 - Math.exp(-dt * 5.2 * clock.speed ** 0.5)); }
    const [vp, vt] = yaw ? turned(cp, ct, yaw) : [cp, ct], half = Math.abs(yaw) > TURN * 0.35; for (let i = 1; i < 4; i++) actors[i].turnTo(yaw, half && i === (yaw > 0 ? 1 : 3)); backdrop.turn(yaw / TURN); if (stalker) stalker.rotation.y = yaw;
    if (!tall) { const k = Math.abs(yaw) / TURN, W = SEAT[2].wide.at; actors[2].g.position.set(Math.sign(yaw) * 0.42 * k, W[1] - 0.26 * k, W[2] - 0.62 * k); } // 가운데 사람은 물러나 거래 상대를 가리지 않는다
    cam.position.set(vp.x + (lean ? 0 : mx * 0.03), vp.y + Math.sin(t * 1.1) * 0.003, vp.z);
    cam.lookAt(vt.x + mx * (lean ? 0 : 0.1), vt.y + my * (lean ? 0 : 0.05), vt.z);
    scare = Math.max(0, scare - dt * 0.45);
    const dread = Math.sin(scare * Math.PI); // 불은 깜빡이지 않는다. 감염자 무리가 움직일 때 붉은 빛만 천천히 번졌다 빠진다
    lamp.intensity = 8;
    const under = !lean; dust.visible = under;
    lampPivot.rotation.z = Math.sin(t * 1.6) * (0.006 + scare * 0.05); lampPivot.rotation.x = Math.cos(t * 1.3) * (0.004 + scare * 0.03);
    red.intensity = dread * 2.4;
    if (held) dice.forEach((d, i) => { d.position.copy(near(i)); d.quaternion.copy(toward(i, held[i])); });
    if (lit > 0) { lit = Math.max(0, lit - dt * 0.55 * clock.speed); const q = Math.min(1, Math.sin(Math.min(1, lit * 1.15) * Math.PI) * 1.6); for (const m of veils) { m.visible = lit > 0; m.material.opacity = q * (m.won ? 0.2 : 0.66); } }
    for (const k of signs) if (k.pulse > 0) { k.pulse = Math.max(0, k.pulse - dt * 0.55 * clock.speed); const q = Math.sin(Math.min(1, k.pulse * 1.15) * Math.PI); k.mat.emissiveIntensity = 0.07 + q * 0.3; k.g.position.y = k.y + q * 0.02; k.ring.material.opacity = q * 0.85; k.ring.visible = k.pulse > 0; }
    if (++tick % 3 === 0) side2.shadow.needsUpdate = true; if (phone && tick % 3 === 1) lamp.shadow.needsUpdate = true;
    for (let i = 1; i < 4; i++) actors[i].update(now, dt);
    jolt = Math.max(0, jolt - dt * 3.2); cam.position.y += Math.sin(t * 90) * jolt * 0.006; cam.rotation.z += Math.sin(t * 70) * jolt * 0.0025;
    robberFrame(now, dt); if (stalker?.pivot) { const q = THREE.MathUtils.smoothstep(Math.atan2(cp.y - ct.y, Math.hypot(cp.x - ct.x, cp.z - ct.z)), 0.7, 1.25), P = stalker.pivot; P.rotation.x = -0.95 * q; P.position.set(-0.012 * q, 0.02 * q, 0.045 * q); } // 위에서 내려다볼 때는 뒤로 눕혀 앞모습이 보이게 한다
    nudged = Math.max(0, nudged - dt * 1.8); { const q = 1 + Math.abs(Math.sin(nudged * 9)) * nudged * 0.3; for (const m of marks.children) if (m.material !== ghostHit) m.scale.setScalar(q); } // 다른 곳을 누르면 고를 자리가 튄다
    markOff.opacity = 0.9 + Math.sin(t * 4) * 0.1; markSoft.opacity = 0.85;
    dust.position.x = Math.sin(t * 0.13) * 0.05; dust.position.y = Math.sin(t * 0.2) * 0.03;
    if (api.peek) { cam.position.set(...api.peek[0]); cam.lookAt(...api.peek[1]); }
    backdrop.edge((1 - V3(0, TY, tall ? TB : BACK).project(cam).y) / 2); backdrop.dim(tall ? Math.max(0.18, actors[2].alpha) : 1); // 세로 근접 시점에서는 방의 은은한 윤곽만 남긴다
    post.uniforms.t.value = t; post.uniforms.dusk.value += ((lean ? 0 : 1) - post.uniforms.dusk.value) * f; // 앉은 시점에서는 천장의 어둠이 얼굴까지 내려온다
    { const a = V3(0, 1.62, -1.22).project(cam), b = V3(1.0, 1.62, -0.46).project(cam), u = (1 - a.y) / 2; post.uniforms.chin.value.set(u, Math.max(0, ((1 - b.y) / 2 - u) / (b.x * b.x / 4))); } // 어둠이 세 등신대의 머리 바로 위까지 내려온다
    { const q = V3(0, 0.79, BZ).project(cam), e = V3(0.8, 0.79, BZ).project(cam), n = V3(0, 0.79, BZ + 0.7).project(cam); post.uniforms.foc.value.set(q.x / 2 + 0.5, q.y / 2 + 0.5, (e.x - q.x) / 2, (q.y - n.y) / 2 * 1.02); } // 내려다볼 때 판 바깥은 어둡게
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.render(pScene, pCam);
    api.onFrame?.();
  }
  renderer.setAnimationLoop(frame);

  const api = window.__scene = {
    frame, face(p) { faceP = p; }, // 거래 상대를 돌아본다. 가운데(2)나 0이면 원래 시점
    who, recast, setBoard, addRoad, inkRoad, addSett, addCity, moveRobber, roll, glowTiles, showSpots, showSets, clearSpots, moveSpot, pickSpot, get picking() { return hits.length > 0; }, get hovering() { return !!hover; }, nudge: () => { nudged = 1; }, robberMode: (v) => { robbing = v; }, wait, actors,
    act(p, what, cb) { const A = actors[p]; if (what === 'think') return A.think(); if (what === 'decide') return A.decide(cb); if (what === 'idle') return A.state() === 'idle' ? undefined : A.rest(); return A[what]?.(); },
    mood: (p, s) => actors[p]?.mood(s), pose: (p, s) => actors[p]?.set(s), ready: Promise.all([backdrop.ready, diceReady, propsReady, landReady, banditReady, ...actors.map((a) => a?.ready)]),
    look() {}, // 종이 말은 고개를 돌리지 않는다
    setLean: (v) => { lean = v; if (v) fitLean(); document.body.classList.toggle('lean', v); }, get lean() { return lean; }, refit: fitLean, settle() { const P = lean ? POSE.lean : POSE.sit; cp.copy(P.p); ct.copy(P.t); cam.fov = P.fov; cam.updateProjectionMatrix(); post.uniforms.dusk.value = lean ? 0 : 1; yaw = lean ? 0 : faceP === 1 ? TURN : faceP === 3 ? -TURN : 0; }, // 갈무리용: 시점 이동을 건너뛴다
   
    setTurn: (p) => { turnP = p; actors.forEach((a, i) => a?.focus(p > 0 ? (i === p ? 1 : 0.55) : 0.85)); }, scare: () => { scare = 1; },
    get camAt() { return cp.toArray(); }, // 확인용: 지금 카메라 위치
    anchor(p) { const P = actors[p], v = P.headTop.clone().applyMatrix4(P.g.matrixWorld).project(cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; },
    spotXY(kind, id) { const v = (kind === 'road' ? epos(id) : kind === 'hex' ? hpos(id) : vpos(id)).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; },
  };
  return api;
}
