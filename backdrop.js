import * as THREE from 'three';
const FLOOR = 0.7, DOOR = 0.7; // 그림에서 탁자 뒷모서리와 만날 높이(위에서부터)와, 세로 화면의 가운데에 둘 가로 위치(불꽃놀이가 보이는 문)
export function makeBackdrop(scene) {
  let was = 0, base = [1, 1, 0.5, 0, 0.5]; // 화면 비율, 그림 높이, 놓은 자리 x·y, 탁자 뒷모서리
  const u = { m: { value: null }, asp: { value: 1195 / 756 }, view: { value: new THREE.Vector2(1, 1) }, off: { value: new THREE.Vector2(0.5, 0) }, edge: { value: 0.5 }, dim: { value: 1 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 p;void main(){p=vec2(uv.x,1.-uv.y);gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader: `varying vec2 p;uniform sampler2D m;uniform float asp,edge,dim;uniform vec2 view,off; // view: 화면 비율, 그림 높이(화면 높이=1), off: 화면 가운데에 올 그림의 x, 그림 윗변의 화면 높이
    void main(){vec2 q=vec2((p.x-.5)*view.x/(asp*view.y)+off.x,(p.y-off.y)/view.y);vec3 c=texture2D(m,vec2(q.x,1.-min(q.y,.995))).rgb;
    float d=smoothstep(edge-.10,edge+.02,p.y)*.30+smoothstep(edge+.02,1.,p.y)*.34;c=mix(c,vec3(.028,.025,.023),d); c=mix(c,vec3(.028,.025,.023),smoothstep(.86,1.,q.y)*.8); // 탁자와 만나는 곳과 그림 아래 끝의 먹색 안개
    c=mix(vec3(.028,.025,.023),c,dim);vec3 y=pow(min(c*1.02,.9),vec3(2.2)),A=2.43*y-2.51,B=.59*y-.03,C=.14*y;gl_FragColor=vec4((-B-sqrt(max(B*B-4.*A*C,0.)))/(2.*A)/1.3,2.);}` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; quad.renderOrder = -1000; quad.visible = false; scene.add(quad);
  const ready = new Promise((ok) => new THREE.TextureLoader().load('assets/bg_festival.png', (t) => { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; u.m.value = t; u.asp.value = t.image.width / t.image.height; quad.visible = true; ok(); }, undefined, () => { console.warn('배경 그림 없음'); ok(); }));
  return { ready, dim(v) { u.dim.value = v; },
    turn(v) { if (v === was) return; was = v; const [asp, s, x, y, e] = base, z = s * (1 + 0.28 * Math.abs(v)), half = asp / (u.asp.value * z) / 2; u.view.value.set(asp, z); u.off.value.set(Math.min(1 - half, Math.max(half, x - v * 0.24)), Math.min(0, Math.max(1 - z, e - (e - y) * z / s))); }, // 거래 시점이 도는 만큼(-1~1) 그림을 당겨 옆으로 민다
    edge(v) { u.edge.value = v; }, fit(aspect, sitEdge) { // 방바닥이 탁자 뒷모서리 높이에 오도록 놓는다. 세로 화면은 문 쪽을 크게 잡는다
    const A = u.asp.value, tall = aspect < 0.85, s = tall ? Math.max(aspect / A, sitEdge / FLOOR, 0.66) : Math.max(1, aspect / A), half = aspect / (A * s) / 2;
    u.view.value.set(aspect, s); u.off.value.set(Math.min(1 - half, Math.max(half, tall ? DOOR : 0.5)), Math.min(0, Math.max(tall ? -1 : 1 - s, sitEdge - s * FLOOR))); base = [aspect, s, u.off.value.x, u.off.value.y, sitEdge]; was = 0;
  } };
}
