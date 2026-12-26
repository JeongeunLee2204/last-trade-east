import * as THREE from 'three';
export const NOISE = `float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){float a=.5,r=0.;for(int i=0;i<5;i++){r+=a*vn(p);p=p*2.03+7.;a*=.5;}return r;}`;
export const LAMP = `vec3 lamp(vec3 p){float r=length(p.xz);return vec3(1.,.85,.64)*(1.06*exp(-r*r*.95)+.05);}vec3 dull(vec3 c){float l=dot(c,vec3(.3,.59,.11));return mix(vec3(l),c,.8);}`;
export function inked(c, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: c, roughness: o.rough ?? 0.92, metalness: o.metal ?? 0, side: 2, map: o.map ?? null, vertexColors: !!o.vc, transparent: !!o.clear, opacity: o.clear ?? 1, fog: !o.keep });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vInk;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvInk=${o.uv ? 'vec3(uv.x*.34,uv.y*.30,0.)' : 'position'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vInk;${NOISE}`).replace('#include <fog_fragment>', `{
      vec3 q=gl_FragColor.rgb,wp=(inverse(viewMatrix)*vec4(-vViewPosition,1.)).xyz,wn=inverseTransformDirection(normal,viewMatrix);
      vec2 p=vec2(vInk.x+vInk.z*.6,vInk.y);float up=clamp(dot(wn,normalize(vec3(0.,.8,0.)-wp)),0.,1.),face=abs(dot(normal,normalize(vViewPosition)));
      q+=diffuseColor.rgb*${(o.glow ?? 0).toFixed(3)}*(.35+.65*max(wn.y,0.)+.9*up);
      float l=max(dot(q,vec3(.3,.59,.11)),.0005),g=sqrt(l)+(fb(p*vec2(24.,15.))-.47)*.24,w=0.;for(int i=0;i<4;i++){float e=.10+float(i)*.17;w+=smoothstep(e-.03,e+.06,g)*.19;} // 농담 네 단
      q*=mix(1.,(w*w+.004)/l,.62);
      float st=fb(vec2(p.x*${(o.fold ?? 58).toFixed(1)}+fb(p*9.)*2.5,p.y*6.));q*=1.-.72*smoothstep(.53,.68,st+(.30-sqrt(l))*.35)*${(o.brush ?? 1).toFixed(2)}; // 갈필
      float ed=smoothstep(.46,.20,face+(vn(p*60.)-.5)*.22);q*=1.-.88*ed; // 먹선
      q+=vec3(.95,.66,.36)*ed*up*up*.20*smoothstep(.34,.62,fb(p*vec2(70.,24.)))*${(o.rim ?? 1).toFixed(2)}; // 판에서 올라온 빛
      gl_FragColor.rgb=max(q,0.);}\n#include <fog_fragment>`).replace(/}\s*$/, `${o.keep ? `gl_FragColor.a=${(1 + o.keep).toFixed(2)};` : ''}}`);
  };
  m.customProgramCacheKey = () => JSON.stringify([o.glow, o.keep, o.uv, o.fold, o.brush, o.rim]); return m;
}
