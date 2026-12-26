import * as THREE from 'three';
import { NOISE } from './ink.js';

export const BLEED_MS = 550;
const HALF = [0.38, 0.1]; // 길의 반길이와 반너비(타일 반지름 1 기준)
const easeOut = (k) => 1 - (1 - k) ** 2;

const FRONT = `${NOISE}
uniform float uProgress,uSeed;varying vec3 vRoad;
float front(){vec2 p=vRoad.xz;float d=length(vec2(p.x/${HALF[0]},p.y/${HALF[1]}*.4));
  float n=(fb(p*vec2(9.,13.)+uSeed)-.48)*.62+(fb(p*34.+uSeed*1.7)-.48)*.2;
  return mix(-.25,1.95,uProgress)-d-n;}`;
const VARY = (S) => ['#include <begin_vertex>', `#include <begin_vertex>\nvRoad=position/${S.toFixed(5)};`];

function soaked(src, S, u) {
  const m = src.clone(); m.transparent = true;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoad;').replace(...VARY(S));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRONT}`).replace('#include <fog_fragment>', `#include <fog_fragment>
      {float v=front(),soft=mix(.16,.035,smoothstep(.1,.6,uProgress)),a=smoothstep(0.,soft,v)*smoothstep(0.,.05,uProgress);if(a<.01)discard;
      float wet=1.-smoothstep(.09,.2+soft,v),damp=1.-smoothstep(.15,.45,v);
      gl_FragColor.rgb*=mix(vec3(1.),vec3(.13,.1,.08),wet)*mix(1.,.7,damp); // 젖은 가장자리는 짙고 조금 따뜻하다
      gl_FragColor.a*=a;}`);
  };
  m.customProgramCacheKey = () => 'soaked'; return m;
}

const stainMat = (u) => new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  vertexShader: 'varying vec3 vRoad;void main(){vRoad=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `${FRONT}void main(){vec2 q=abs(vRoad.xz)-vec2(${HALF[0]},${HALF[1]});float o=length(max(q,0.)),r=.08+.26*fb(vRoad.xz*vec2(15.,19.)+uSeed*2.3);
    float a=(1.-smoothstep(r*.15,r,o))*smoothstep(0.,.35,front()+.5)*smoothstep(0.,.12,uProgress)*(1.-smoothstep(.6,1.,uProgress))*.8;gl_FragColor=vec4(.018,.012,.008,a);}` });

export function makeBleed(S) {
  const pool = [], stainGeo = new THREE.PlaneGeometry(1.24, 0.66, 1, 1).rotateX(-Math.PI / 2);
  const take = (road) => { // 쓰고 난 재질은 버리지 않고 돌려쓴다. 놓을 때마다 셰이더를 다시 만들지 않게
    const parts = road.children.filter((o) => o.isMesh), key = parts.map((o) => o.material.uuid).join(); let k = pool.find((q) => !q.busy && q.key === key);
    if (!k) { const u = { uProgress: { value: 0 }, uSeed: { value: 0 } }; k = { key, u, mats: parts.map((o) => soaked(o.material, S, u)), stain: new THREE.Mesh(stainGeo, stainMat(u)) }; k.stain.scale.setScalar(S); k.stain.position.y = 0.0135; /* 타일 그림 바로 위 */ pool.push(k); }
    k.busy = true; return [k, parts];
  };
  return function bleed(road, seed = 0) {
    const [k, parts] = take(road), own = parts.map((o) => [o.material, o.renderOrder, o.castShadow]);
    k.u.uSeed.value = (seed * 7.31) % 50; road.add(k.stain); k.stain.renderOrder = 0.1;
    const h = (o) => { o.geometry.computeBoundingBox(); return o.geometry.boundingBox.max.y; }, rank = [...parts].sort((a, b) => h(a) - h(b));
    parts.forEach((o, i) => { o.material = k.mats[i]; o.renderOrder = 0.2 + rank.indexOf(o) * 0.1; });
    const set = (p) => { k.u.uProgress.value = p; const w = 1 + 0.08 * (1 - THREE.MathUtils.smoothstep(p, 0.2, 0.7)); road.scale.set(w, 1, w); parts.forEach((o, i) => { o.castShadow = p > 0.6 && own[i][2]; }); };
    set(0);
    return { set, step: (t) => set(easeOut(t)), end() { set(1); parts.forEach((o, i) => { [o.material, o.renderOrder, o.castShadow] = own[i]; }); road.scale.setScalar(1); k.stain.removeFromParent(); k.busy = false; } };
  };
}
