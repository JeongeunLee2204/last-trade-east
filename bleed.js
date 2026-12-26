import * as THREE from 'three';
import { NOISE, LAMP } from './ink.js';
export const BLEED_MS = 800;
const COL = ['#f4ecd6', '#1c4f8c', '#c47400', '#b3261a'].map((c) => new THREE.Color(c).convertLinearToSRGB()); // 나, 왼쪽, 가운데, 오른쪽 자리. 셰이더에는 화면에 보이는 값 그대로 넣는다
const VERT = 'varying vec3 l,w;void main(){l=position;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}';
const FRAG = `uniform float t,d,pale,o;uniform vec3 c;varying vec3 l,w;${NOISE}${LAMP}
    void main(){vec2 p=l.xz;float e=1.-pow(1.-t,2.2);vec2 z=p*vec2(3.2,4.6)+d;vec2 k=vec2(fb(z+vec2(0.,t*.5)),fb(z+vec2(5.2,1.3-t*.5)))-.48;
      vec2 u=p+k*vec2(.10,.035+.10*(1.-smoothstep(.3,1.,t)));float curl=fb(u*vec2(7.,11.)+k*5.+d);
      float reach=mix(.03,.50,e)+(curl-.48)*.22,wide=mix(.02,.088,smoothstep(0.,.75,e))+(fb(vec2(u.x*4.+d,2.))-.48)*.03+(curl-.48)*.02;
      wide*=mix(1.,.72,smoothstep(.2,.46,abs(u.x))); // 양 끝에서 가늘어지는 획
      float sx=reach-abs(u.x),sy=wide-abs(u.y),wet=1.-smoothstep(.5,1.,t);
      float body=smoothstep(-.015,.03+.05*wet,sx)*smoothstep(-.012,.018+.03*wet,sy);
      float halo=smoothstep(-.12,.02,sx)*smoothstep(-.10,.015,sy); // 종이로 스민 물기
      float brush=smoothstep(.30,.62,vn(vec2(p.x*5.+d,p.y*70.)))*smoothstep(.22,.46,abs(p.x)); // 획 끝의 갈필
      float pool=smoothstep(.05,.0,min(sx,sy))*body;
      float a=body*(.90+.10*curl)*(1.-.45*brush);float hair=vn(vec2(p.x*3.+d,p.y*95.))*.6+vn(vec2(p.x*9.+d,p.y*48.))*.4;vec3 C=c*(.72+.42*smoothstep(.2,.8,hair))*mix(1.,.86+.3*curl,.5)*(1.-.34*pool);
      vec3 H=mix(c*.42,vec3(.09,.075,.06),pale);float ha=halo*(mix(.62,.66,pale)+.25*wet)*(.55+.6*fb(p*9.+d));
      float A=a+ha*(1.-a);C=(C*a+H*ha*(1.-a))/max(A,.001);if(A<.01)discard;
      gl_FragColor=vec4(dull(pow(C*lamp(w)*1.05,vec3(1.45)))*.95,A*o);}`;
export function makeRoads(S) {
  const geo = new THREE.PlaneGeometry(1.3, 0.6).rotateX(-Math.PI / 2);
  return function road(p, seed = 0, o = 1) { // 돌려준 것의 bleed(0~1)로 번짐을 움직인다. 처음에는 다 번진 모습이다
    const t = { value: 1 }, q = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t, d: { value: (seed * 7.31) % 50 }, c: { value: COL[p] }, pale: { value: p ? 0 : 1 }, o: { value: o } }, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, vertexShader: VERT, fragmentShader: FRAG }));
    q.position.y = 0.006 / S; q.renderOrder = 0.95; // 칸 그림(0.1) 위, 말 아래
    const g = new THREE.Group(); g.add(q); g.scale.setScalar(S); g.bleed = (v) => { t.value = v; }; return g;
  };
}
