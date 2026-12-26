import * as THREE from 'three';
import * as T from './tex.js';
import { pips } from './engine.js';
import { NOISE, LAMP, inked } from './ink.js';
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const LM = [0, -0.058], SIGN = [0, 0], ROB = [0.083, 0.012];
const TINT = { '-1': [0.56, 0.52, 0.45], 0: [0.17, 0.27, 0.19], 1: [0.46, 0.21, 0.13], 2: [0.55, 0.72, 0.75], 3: [0.72, 0.52, 0.20], 4: [0.17, 0.25, 0.40] };
const HH = new Float32Array(65536); { let a = 91; for (let i = 0; i < 65536; i++) { a = (a * 16807) % 2147483647; HH[i] = a / 2147483647; } }
const hs = (i, j) => HH[((i & 255) << 8) | (j & 255)], vnoise = (x, y, s = 0) => { x += s * 17.13; y += s * 9.71; const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hs(i, j) * (1 - a) + hs(i + 1, j) * a) * (1 - b) + (hs(i, j + 1) * (1 - a) + hs(i + 1, j + 1) * a) * b; };
const fbm = (x, y, s, o = 4) => { let r = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { r += a * vnoise(x, y, s + i); n += a; x *= 2; y *= 2; a *= 0.5; } return r / n; };
let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, seed = (n) => { sd = n * 7919 + 1; };
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
let SPR = null;
function sprites() {
  if (SPR) return SPR; const spr = {};
  const mk = (key, w, h, draw) => { spr[key] = [0, 1, 2, 3].map((i) => { const c = cv(w, h), x = c.getContext('2d'); x.lineCap = 'round'; seed(i * 13 + key.length * 5 + 2); draw(x, i); const m = new THREE.CanvasTexture(c); m.anisotropy = 8;
    return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { m: { value: m } }, vertexShader: 'varying vec2 u;varying vec3 w;void main(){u=uv;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: `uniform sampler2D m;varying vec2 u;varying vec3 w;${LAMP}void main(){vec4 c=texture2D(m,u);if(c.a<.02)discard;gl_FragColor=vec4(dull(pow(c.rgb*lamp(w)*.95,vec3(1.45)))*.8,c.a);}` }); }); };
  const dab = (x, X, Y, r, col, a) => { x.fillStyle = col; for (let i = 0; i < 60; i++) { const q = rnd() * 6.3, d = Math.sqrt(rnd()) * r; x.globalAlpha = a * (0.35 + rnd() * 0.65); x.beginPath(); x.ellipse(X + Math.cos(q) * d, Y + Math.sin(q) * d * 0.42, r * (0.12 + rnd() * 0.2), r * 0.1, (rnd() - 0.5) * 0.8, 0, 7); x.fill(); } x.globalAlpha = 1; };
  mk('pine', 128, 176, (x, i) => { const l = (rnd() - 0.5) * 40; x.strokeStyle = '#1b1512'; for (let t = 0; t < 12; t++) { const u = t / 12; x.lineWidth = 8 * (1 - u * 0.7); x.beginPath(); x.moveTo(64 + l * Math.sin(u * 3) * 0.6, 174 - u * 130); x.lineTo(64 + l * Math.sin((u + 0.09) * 3) * 0.6, 174 - (u + 0.09) * 130); x.stroke(); } const c = ['#1c2620', '#232d25', '#161d1a', '#2b3329'][i]; dab(x, 64 + l * 0.1, 34, 30, c, 0.9); dab(x, 36 + l * 0.4, 66, 27, c, 0.85); dab(x, 93 + l * 0.4, 78, 26, c, 0.85); dab(x, 46 + l * 0.6, 104, 21, c, 0.75); });
  mk('bam', 110, 160, (x) => { for (let k = 0; k < 4; k++) { const X = 22 + k * 22 + rnd() * 8, b = (rnd() - 0.5) * 24; x.strokeStyle = '#141c1e'; x.lineWidth = 3; x.globalAlpha = 0.8; x.beginPath(); x.moveTo(X, 158); x.quadraticCurveTo(X, 80, X + b, 18); x.stroke(); for (let i = 0; i < 13; i++) { const u = 0.3 + rnd() * 0.7, px = X + b * u * u, py = 158 - u * 140, a = 0.5 + rnd() * 2.2; x.lineWidth = 3.4; x.strokeStyle = rnd() < 0.5 ? '#141c1e' : '#2b3a3c'; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * 9, py + Math.sin(a) * 5, px + Math.cos(a) * 21, py + Math.sin(a) * 18); x.stroke(); } } });
  mk('rice', 120, 60, (x) => { for (let k = 0; k < 34; k++) { const X = 6 + rnd() * 108, h = 24 + rnd() * 26, b = (rnd() - 0.3) * 16; x.strokeStyle = ['#4a3409', '#6d4d10', '#2d2109'][k % 3]; x.globalAlpha = 0.85; x.lineWidth = 1.8; x.beginPath(); x.moveTo(X, 60); x.quadraticCurveTo(X, 60 - h * 0.7, X + b, 60 - h); x.stroke(); } });
  mk('kiln', 160, 170, (x, i) => { for (let k = 0; k < 14; k++) { const u = k / 14, r = 8 + u * 26, X = 92 + Math.sin(u * 5 + i) * 13, Y = 96 - u * 80, g0 = x.createRadialGradient(X, Y, 0, X, Y, r); g0.addColorStop(0, `rgba(40,34,32,${0.2 * (1 - u)})`); g0.addColorStop(1, 'rgba(40,34,32,0)'); x.fillStyle = g0; x.fillRect(0, 0, 160, 170); } const g = x.createLinearGradient(30, 100, 130, 168); g.addColorStop(0, '#6d3b24'); g.addColorStop(1, '#1d0f0a'); x.fillStyle = g; x.beginPath(); x.moveTo(22, 168); x.bezierCurveTo(22, 104, 72, 96, 84, 98); x.bezierCurveTo(126, 98, 138, 136, 138, 168); x.fill(); x.fillRect(84, 78, 15, 28); x.fillStyle = '#070403'; x.beginPath(); x.ellipse(66, 162, 15, 21, 0, Math.PI, 0); x.fill(); x.fillStyle = 'rgba(214,92,36,.75)'; x.beginPath(); x.ellipse(66, 164, 7, 10, 0, Math.PI, 0); x.fill(); });
  return (SPR = spr);
}
export function buildTerrain({ g, S, BY, TY, hpos, add, std }) {
  const B = new THREE.Group(), o0 = hpos(0), oz = o0.z - g.hexes[0].z * S; B.scale.setScalar(S); B.position.set(0, BY, oz); add(B);
  const near = (x, z) => { let a = null, d = 9; for (const h of g.hexes) { const q = Math.hypot(h.x - x, h.z - z); if (q < d) { d = q; a = h; } } return a; };
  const hexD = (h, x, z) => { let m = -9; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; m = Math.max(m, (x - h.x) * Math.cos(a) + (z - h.z) * Math.sin(a)); } return 0.866 - m; };
  const ridge = (x, z, s) => { let a = 0.55, r = 0, w = 1; for (let i = 0; i < 5; i++) { let n = 1 - Math.abs(vnoise(x, z, s + i) * 2 - 1); n *= n * w; w = Math.min(1, n * 1.7); r += n * a; x *= 2.1; z *= 2.1; a *= 0.5; } return r; };
  const fall = (TY + 0.004 - BY) / S; // 종이는 판 둘레에서 탁자로 내려앉는다
  const hgt = (x, z) => { const h = near(x, z), e = hexD(h, x, z); if (e < 0) return -0.015 + fall * ss(0.12, 0.62, -e); const u = x - h.x, v = z - h.z, m = ss(0.1, 0.42, e), tk = h.num ? ss(0.3, 0.48, Math.hypot(u, v)) : 1, wx = x + (vnoise(x * 3, z * 3, 77) - 0.5) * 0.25; let H = 0.012 + fbm(x * 3, z * 3, 5, 3) * 0.03 * ss(0, 0.2, e);
    const pk = (a, b, r) => Math.exp(-((u - a) ** 2 + (v - b) ** 2) / (r * r)); if (h.res === 4) H += m * tk * (ridge(wx * 2.1, z * 1.7, 40) * 0.75 + 0.25) * (pk(0.04, -0.5, 0.26) + pk(-0.5, -0.2, 0.2) * 0.72 + pk(0.5, -0.24, 0.2) * 0.8 + pk(-0.45, 0.3, 0.17) * 0.4 + pk(0.46, 0.32, 0.17) * 0.4); if (h.res === 0) H += m * tk * (0.07 + ridge(wx * 1.6, z * 1.6, 60) * 0.2); if (h.res === 1) { const t = ridge(wx * 1.5, z * 1.5, 80) * 0.75 * (pk(0, -0.25, 0.6) + 0.15); H += m * tk * (Math.floor(t * 7) / 7 + ss(0.6, 1, (t * 7) % 1) / 7) * 0.55; }
    if (h.res === 3) { const t = 0.3 * ss(0.5, -0.8, v) + fbm(x * 1.5, z * 2.3, 90, 3) * 0.95; H += m * tk * (Math.floor(t * 7) + ss(0.8, 1, (t * 7) % 1)) / 7 * 0.22; } if (h.res === 2) H += m * tk * fbm(x * 1.6, z * 1.6, 95, 3) * 0.2; if (h.res < 0) H += m * ridge(x * 1.4, z * 1.4, 99) * 0.13; return H; };
  const N = 520, M = 440, X1 = 6.2, Z1 = 5.35, n1 = N + 1, C = n1 * (M + 1), P = new Float32Array(C * 3), A = new Float32Array(C * 4), hh = new Float32Array(C), I = [];
  for (let j = 0, i = 0; j <= M; j++) for (let k = 0; k <= N; k++, i++) { const x = X1 * (2 * k / N - 1), z = Z1 * (2 * j / M - 1), h = near(x, z); hh[i] = hgt(x, z); P.set([x, hh[i], z], i * 3); A.set([...TINT[h.res], hexD(h, x, z)], i * 4); if (j < M && k < N && hexD(h, x, z) > -0.8) I.push(i, i + n1, i + 1, i + 1, i + n1, i + n1 + 1); }
  const Cv = new Float32Array(C); for (let j = 3; j < M - 2; j++) for (let k = 3; k < N - 2; k++) { const i = j * n1 + k; Cv[i] = (hh[i] * 4 - hh[i - 3] - hh[i + 3] - hh[i - 3 * n1] - hh[i + 3 * n1]) * 9; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('a', new THREE.BufferAttribute(A, 4)); geo.setAttribute('k', new THREE.BufferAttribute(Cv, 1)); geo.setIndex(I); geo.computeVertexNormals();
  const drops = [0, 1].map(() => new THREE.Vector4(0, 0, 0, 0)), seeds = [0, 0]; let now = 0;
  const T0 = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uBlot: { value: drops }, uDrop: { value: seeds } }, vertexShader: 'attribute vec4 a;attribute float k;varying vec4 A;varying float c;varying vec3 l,w,n;void main(){A=a;c=k;l=position;n=normalize(normal);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: `varying vec4 A;varying float c;varying vec3 l,w,n;${NOISE}${LAMP}
    vec3 sheet(vec2 p){float f=fb(p*1.3),g=vn(p*vec2(60.,9.))*.5+vn(p*vec2(8.,70.))*.5;return vec3(.74,.655,.50)*(.86+.2*f)*(.95+.1*g);}
    ${BLOT}
    void main(){vec2 p=l.xz;vec3 N=normalize(n),E=normalize(cameraPosition-w);vec3 C=sheet(p);float e=A.w,inl=smoothstep(-.02,.03,e+(vn(p*14.)-.5)*.05),slope=(1.-N.y)*inl,h=l.y,side=dot(N,normalize(vec3(-.65,.45,.35)));
    vec2 dir=normalize(N.xz+1e-4);float st=fb(vec2(dot(p,vec2(-dir.y,dir.x))*17.,dot(p,dir)*3.+h*2.)),cun=smoothstep(.40,.68,st+slope*.30),lit=smoothstep(-.1,.55,side);
    float ink=slope*mix(1.2,.42,lit)*cun+smoothstep(.12,-.55,side)*.62*smoothstep(.04,.25,slope);ink+=smoothstep(.10,.5,c)*inl*(.55+.4*vn(p*30.));ink+=smoothstep(.45,.95,1.-abs(dot(N,E)))*.45*smoothstep(.05,.2,h);
    ink*=mix(.5,1.2,smoothstep(.02,.28,h));ink+=(fb(p*2.2)-.40)*.55*inl;
    C*=mix(vec3(1.),A.rgb*1.45,inl*(.88*smoothstep(-.03,.24,e+(fb(p*4.)-.5)*.3)*(.72+.5*fb(p*2.7+3.))));
    ink+=smoothstep(.024,.005,abs(e-.012)+(vn(p*22.)-.5)*.018)*.62*step(-.05,e);
    float o=max(0.,-e),wv=sin(o*34.+fb(p*2.6)*9.);C=mix(C,C*vec3(.50,.60,.66),(1.-inl)*smoothstep(1.7,.0,o)*smoothstep(.2,.62,fb(p*1.7)+.12));ink+=(1.-inl)*(smoothstep(.6,0.,o)*.62*(.4+fb(p*5.))+smoothstep(.72,.98,wv)*.42*smoothstep(1.35,.1,o)*smoothstep(.40,.62,fb(p*3.1+4.)));
    ink=clamp(ink,0.,1.);C=mix(C,vec3(.035,.032,.036),pow(ink,.85)*.95);C*=.72+.42*max(0.,dot(N,normalize(vec3(-.35,1.,.1))));
    C=blot(C,p,uBlot[0],uDrop[0]);C=blot(C,p,uBlot[1],uDrop[1]);
    float seaA=clamp(smoothstep(.72,.0,o+(fb(p*3.)-.5)*.35)*(.55+.45*ink),0.,1.);vec3 sea=mix(vec3(.10,.115,.12),vec3(.03),ink);C=mix(sea,C,inl); // 칸 바깥은 종이 없이 탁자에 번진 먹
    gl_FragColor=vec4(dull(pow(C*lamp(w),vec3(1.45)))*.8,mix(seaA,1.,inl));}`, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })); B.add(T0);
  const sh = new THREE.Mesh(geo, new THREE.ShadowMaterial({ opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, fog: false })); sh.receiveShadow = true; sh.renderOrder = 0.05; B.add(sh);
  const spr = sprites(), L = []; seed(17);
  for (const h of g.hexes) {
    const put = (k, x, z, w, r) => L.push({ k, x, z, w, r }), sc = (n, tall, f) => { for (let i = 0, t = 0; i < n && t < 900; t++) { const u = rnd() * 1.7 - 0.85, v = rnd() * 2 - 1; let ok = hexD(h, h.x + u, h.z + v) > 0.13 && hexD(h, h.x + u, h.z + v - tall * 0.8) > 0.06; for (let k = 0; ok && h.num && k < 4; k++) ok = Math.hypot(u, v - tall * 0.8 * k / 3) > 0.4; if (ok) { f(h.x + u, h.z + v); i++; } } };
    if (h.res === 0) sc(30, 0.34, (x, z) => put('pine', x, z, 0.24 + rnd() * 0.08, 1.37)); if (h.res === 2) sc(15, 0.3, (x, z) => put('bam', x, z, 0.21 + rnd() * 0.06, 1.45)); if (h.res === 3) sc(26, 0.12, (x, z) => put('rice', x, z, 0.22 + rnd() * 0.05, 0.5)); if (h.res === 1) { put('kiln', h.x - 0.34, h.z - 0.36, 0.29, 1.06); put('kiln', h.x + 0.36, h.z - 0.4, 0.25, 1.06); } if (h.res === 4) sc(7, 0.16, (x, z) => z > h.z + 0.1 && put('pine', x, z, 0.12, 1.37)); if (h.res < 0) sc(5, 0.1, (x, z) => put('rice', x, z, 0.16, 0.5));
  }
  L.sort((a, b) => a.z - b.z).forEach((q, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(q.w, q.w * q.r), spr[q.k][i % 4]); m.position.set(q.x, hgt(q.x, q.z) + q.w * q.r * 0.42, q.z); m.rotation.x = -0.62; m.renderOrder = 0.1 + (q.z + 6) * 0.05; B.add(m); });
  return { signs: g.hexes.filter((h) => h.num).map((h) => { const o = hpos(h.id); return token(h, o.x + SIGN[0], BY + 0.004, o.z + SIGN[1], add, std); }), blot: {
    stay(id) { const h = g.hexes[id]; drops[now].set(h.x, h.z, 1, 1); seeds[now] = id * 3.7 % 11; },
    pour(id) { // 부르면 번짐이 시작된다. 돌려주는 함수에 0~1을 넣어 진행한다
      const old = now, a = drops[old].w; now = 1 - now; this.stay(id); const k = now; drops[k].z = 0; let live = true; const mine = drops[k].clone();
      return (t) => { live &&= drops[k].x === mine.x && drops[k].y === mine.y; if (live) drops[k].z = t; if (now === k) drops[old].w = a * Math.max(0, 1 - t * 1.7); };
    } } };
}
export const BLOT_MS = 2300;
const BLOT = `uniform vec4 uBlot[2];uniform float uDrop[2];
    vec3 blot(vec3 C,vec2 p,vec4 s,float d){vec2 q=p-s.xy;float hx=.866-max(abs(q.x),max(abs(q.x*.5+q.y*.866),abs(q.x*.5-q.y*.866)));if(hx<0.||s.w<=0.||s.z<=0.)return C;
      float t=s.z,e=1.-pow(1.-t,2.4);vec2 o=q-vec2(.42,.06)*(1.-.6*e),z=q*1.7+d;
      vec2 w=vec2(fb(z+vec2(0.,t*.6)),fb(z+vec2(5.2,1.3-t*.6)))-.48;vec2 u=o+w*(.5+1.5*e);
      float curl=fb(u*3.1+w*6.+d),r=length(u)+(curl-.48)*1.25,wisp=pow(max(1.-abs(curl-.48)*7.,0.),2.); // curl: 물살에 감기는 가닥
      float R=.16+1.95*e,wet=1.-smoothstep(.45,1.,t),body=smoothstep(R,R-.10-.45*e,r);
      float a=body*mix(.42+.75*smoothstep(.36,.62,curl),.30+.28*smoothstep(.36,.66,curl),smoothstep(.2,1.,t))+body*wisp*(.16+.4*wet)+body*smoothstep(R-.34,R-.05,r)*wet*.35;
      float b=hx+(vn(q*9.+d)-.5)*.10;a*=smoothstep(.015,.15,b);a+=body*smoothstep(.17,.09,b)*smoothstep(.03,.07,b)*.25*t; // 칸 끝에서 멈춘 먹이 마르며 남긴 옅은 테
      a=clamp(a,0.,.94)*s.w*smoothstep(0.,.03,t);float lum=dot(C,vec3(.3,.59,.11));return mix(C,vec3(.50,.045,.035)*(.30+1.5*lum),a);}`;
let side = null;
function token(h, x, y, z, add, std) {
  const g = new THREE.Group(); g.position.set(x, y + 0.002, z); add(g); const map = T.tokenFace(h.num, pips(h.num)); side ??= std({ color: '#2a2019' });
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0455, 0.0465, 0.006, 32), side); b.position.y = 0.003; b.castShadow = b.receiveShadow = true; g.add(b);
  const f = new THREE.Mesh(new THREE.CircleGeometry(0.0465, 40), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 1, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.07 })); f.rotation.x = -Math.PI / 2; f.position.y = 0.0068; f.receiveShadow = true; f.renderOrder = 0.8; g.add(f);
  return { g, hex: h.id, mat: f.material, y: y + 0.002, pulse: 0 };
}
export const PIECE = ['#e6decb', '#1d4274', '#b8760b', '#8a1c10'];
export function makePieces({ S, std, bake }) {
  const mt = (c, e = 0.1) => std({ color: c, roughness: 0.85, side: 2, emissive: c, emissiveIntensity: e }), ink = new THREE.MeshBasicMaterial({ color: '#0a0807' }), rim = mt('#d9caa6'), wall = mt('#a8977a', 0.05), stone = mt('#4e483f', 0.05), wd = mt('#1c0f0a', 0);
  const col = PIECE.map((c) => mt(c, 0.12)), dk = PIECE.map((c) => mt('#' + new THREE.Color(c).multiplyScalar(0.3).getHexString(), 0.1));
  const kit = () => { const o = new THREE.Group(), G = new THREE.Group(); G.scale.setScalar(S); o.add(G); const put = (geo, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; G.add(q); return q; }; return { o, G, put, bx: (w, h, d, m, y, z = 0, x = 0) => put(new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z), end: () => { bake(o); return o; } }; };
  const roof = (K, w, d, h, y, p) => {
    const n = 10, P = [], U = (u, v) => { const r = Math.max(Math.abs(u), Math.abs(v)); return [u * w / 2, Math.max(0, 1 - r) ** 1.5 * h + h * 0.42 * Math.abs(u * v) ** 4, v * d / 2]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const u = i / n * 2 - 1, v = j / n * 2 - 1, e = 2 / n, a = U(u, v), b = U(u + e, v), q = U(u + e, v + e), f = U(u, v + e); P.push(...a, ...q, ...b, ...a, ...f, ...q); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.computeVertexNormals();
    K.put(g, col[p], 0, y, 0); K.put(g, ink, 0, y - 0.03, 0).scale.set(1.13, 0.9, 1.15);
    for (const a of [-1, 1]) for (const b of [-1, 1]) K.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.3, 0.6, 0.85, 1].map((r) => { const q = U(r * a, r * b); return new THREE.Vector3(q[0], q[1] + 0.008, q[2]); })), 8, 0.012, 5), ink, 0, y, 0);
    for (let i = -4; i <= 4; i++) K.put(new THREE.BoxGeometry(0.009, 0.01, d * 0.46), dk[p], i * w * 0.1, y + h * 0.36, d * 0.24).rotation.x = Math.atan2(h * 0.75, d * 0.5);
  };
  const tier = (K, w, y, h) => { K.bx(w, h, w * 0.8, wall, y); for (const q of [-1, 0, 1]) K.bx(0.022, h, 0.02, wd, y, w * 0.41, q * w * 0.46); K.bx(w * 0.3, h * 0.8, 0.02, wd, y, w * 0.41); };
  return {
    road(p) { const K = kit(); K.bx(0.76, 0.03, 0.2, ink, 0); K.bx(0.73, 0.036, 0.165, rim, 0); K.bx(0.69, 0.05, 0.115, col[p], 0); return K.end(); },
    sett(p) { const K = kit(); K.G.scale.multiplyScalar(1.12); K.bx(0.4, 0.05, 0.34, stone, 0); tier(K, 0.29, 0.05, 0.14); roof(K, 0.52, 0.44, 0.21, 0.185, p); return K.end(); },
    city(p) { const K = kit(); K.G.scale.multiply(new THREE.Vector3(1.08, 0.72, 1.08)); K.put(new THREE.CylinderGeometry(0.29, 0.38, 0.2, 4), stone, 0, 0.1, 0).rotation.y = Math.PI / 4; tier(K, 0.36, 0.2, 0.15); roof(K, 0.66, 0.58, 0.16, 0.34, p); tier(K, 0.27, 0.43, 0.13); roof(K, 0.52, 0.46, 0.15, 0.55, p); tier(K, 0.19, 0.63, 0.12); roof(K, 0.4, 0.36, 0.22, 0.74, p); return K.end(); },
  };
}
