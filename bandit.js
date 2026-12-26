import * as THREE from 'three';
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
function skin(base, dark, { grain = 1, carve, wear } = {}) {
  const W = 1024, H = 512, make = (f) => { const c = document.createElement('canvas'); c.width = W; c.height = H; f(c.getContext('2d')); return c; };
  const col = make((x) => {
    x.fillStyle = base; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 520 * grain; i++) { const a = rnd() * W, w = 1 + rnd() * 5; x.fillStyle = dark; x.globalAlpha = 0.03 + rnd() * 0.13; x.beginPath(); x.moveTo(a, 0); x.bezierCurveTo(a + rnd() * 24 - 12, H * 0.3, a + rnd() * 24 - 12, H * 0.7, a + rnd() * 10 - 5, H); x.lineTo(a + w, H); x.bezierCurveTo(a + w + 8, H * 0.7, a + w - 8, H * 0.3, a + w, 0); x.fill(); }
    for (let i = 0; i < 60; i++) { const r = 10 + rnd() * 60, a = rnd() * W, b = rnd() * H, g = x.createRadialGradient(a, b, 0, a, b, r); g.addColorStop(0, dark); g.addColorStop(1, 'transparent'); x.globalAlpha = 0.1 * rnd() + 0.02; x.fillStyle = g; x.fillRect(a - r, b - r, r * 2, r * 2); } // 손때
    x.globalAlpha = 1; carve?.(x, false, W, H); wear?.(x, W, H);
  }), bump = make((x) => { x.fillStyle = '#c8c8c8'; x.fillRect(0, 0, W, H); carve?.(x, true, W, H); });
  const t = (c, srgb) => { const q = new THREE.CanvasTexture(c); q.wrapS = THREE.RepeatWrapping; q.anisotropy = 8; if (srgb) q.colorSpace = THREE.SRGBColorSpace; return q; };
  return [t(col, true), t(bump)];
}
function fret(x, y, h, n, W, color) {
  const s = W / n, u = h / 5; x.strokeStyle = color; x.lineWidth = u * 0.95; x.lineJoin = 'miter'; x.beginPath();
  for (let i = 0; i < n; i++) { const a = i * s, q = s / 6; x.moveTo(a, y + h); x.lineTo(a, y); x.lineTo(a + q * 4.6, y); x.lineTo(a + q * 4.6, y + h * 0.68); x.lineTo(a + q * 2, y + h * 0.68); x.lineTo(a + q * 2, y + h * 0.36); x.moveTo(a, y + h); x.lineTo(a + s, y + h); } x.stroke();
}
const lathe = (pts, n = 48) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...p))).getPoints(56), n);
export function makeBandit() {
  const g = new THREE.Group(), part = (geo, [map, bumpMap], o = {}) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 3, roughness: 0.55, side: 2, emissive: '#fff', emissiveMap: map, emissiveIntensity: 0.3, transparent: true, ...o })); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  part(lathe([[0, 0], [0.27, 0], [0.315, 0.025], [0.315, 0.07], [0.285, 0.1], [0.262, 0.15], [0.205, 0.26], [0.145, 0.36], [0.115, 0.43], [0.09, 0.48]]), skin('#6e4425', '#24130a', { carve(x, b, W, H) {
    fret(x, H * 0.5, H * 0.11, 14, W, b ? '#202020' : '#23130a'); for (const y of [0.455, 0.65]) { x.fillStyle = b ? '#303030' : '#23130a'; x.fillRect(0, H * y, W, H * 0.012); }
    x.fillStyle = b ? '#606060' : '#a02a1a'; x.fillRect(0, H * 0.22, W, H * 0.07); } }));
  const head = part(new THREE.SphereGeometry(0.205, 40, 28), skin('#d2a467', '#7a4f28')); head.position.y = 0.61;
  part(lathe([[0.3, 0.7], [0.345, 0.688], [0.355, 0.702], [0.33, 0.73], [0.225, 0.85], [0.11, 0.98], [0.04, 1.045], [0, 1.055]]), skin('#060505', '#000', { grain: 0.6, wear(x, W, H) { x.fillStyle = '#c08a4c'; for (let a = 0; a < W; a += 4) x.fillRect(a, H * (0.665 - rnd() * 0.025), 4, H * 0.34); } }), { roughness: 0.5, metalness: 0.8, emissiveIntensity: 0.25 });
  const brim = part(new THREE.RingGeometry(0.02, 0.325, 40), skin('#6b4a2a', '#2a1808')); brim.rotation.x = Math.PI / 2; brim.position.y = 0.706;
  return g;
}
