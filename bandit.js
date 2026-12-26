import * as THREE from 'three';
let map = null; export const banditReady = new Promise((ok) => { map = new THREE.TextureLoader().load('assets/land/bandit.webp', ok, undefined, () => { console.warn('약탈대 그림 없음'); ok(); }); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; });
export function makeBandit() {
  const g = new THREE.Group(), H = 1.62, geo = new THREE.PlaneGeometry(H * 896 / 1024, H).translate(0, H / 2 - 0.03, 0);
  const back = new THREE.MeshBasicMaterial({ map, color: '#2b241c', alphaTest: 0.5, side: 2 }), paper = new THREE.MeshBasicMaterial({ map, color: '#8f8272', alphaTest: 0.35, side: 2 }); // 뒤의 두 장은 종이의 두께
  for (const [z, m] of [[-0.03, back], [-0.015, back], [0, paper]]) { const q = new THREE.Mesh(geo, m); q.position.z = z; q.castShadow = z === 0; g.add(q); }
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.33, 0.05, 28), new THREE.MeshStandardMaterial({ color: '#1a100a', roughness: 0.8 })); base.scale.z = 0.5; base.position.y = 0.02; base.castShadow = true; g.add(base);
  return g;
}
