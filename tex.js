import * as THREE from 'three';

export function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}
export function tex(w, h, draw, rep) {
  const t = new THREE.CanvasTexture(canvas(w, h, draw));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); }
  return t;
}
const R = Math.random;
const hi = (w, h, draw) => tex(w * 2, h * 2, (x) => { x.scale(2, 2); draw(x, w, h); });
export function grain(x, w, h, amt) {
  w = x.canvas.width; h = x.canvas.height; amt *= 0.3;
  const d = x.getImageData(0, 0, w, h);
  for (let i = 0; i < d.data.length; i += 4) {
    const n = (R() - 0.5) * amt;
    d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n;
  }
  x.putImageData(d, 0, 0);
}
export function blots(x, w, h, n, color, lo, hi, alpha) {
  for (let i = 0; i < n; i++) {
    const px = R() * w, py = R() * h, r = lo + R() * (hi - lo);
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, `rgba(${color},${alpha * R()})`);
    g.addColorStop(1, `rgba(${color},0)`);
    x.fillStyle = g;
    x.fillRect(px - r, py - r, r * 2, r * 2);
  }
}
export const concrete = (rep) => tex(1024, 1024, (x, w, h) => {
  x.fillStyle = '#77736a'; x.fillRect(0, 0, w, h);
  blots(x, w, h, 120, '30,27,22', 30, 200, 0.35);
  blots(x, w, h, 60, '165,160,145', 20, 120, 0.22);
  for (let i = 0; i < 26; i++) { // 물 흐른 자국
    const px = R() * w, len = 200 + R() * 700, wd = 4 + R() * 26;
    const g = x.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, 'rgba(24,20,15,.4)'); g.addColorStop(1, 'rgba(24,20,15,0)');
    x.fillStyle = g; x.fillRect(px, 0, wd, len);
  }
  x.strokeStyle = 'rgba(15,13,10,.65)'; x.lineWidth = 4;
  for (const y of [h / 2, h - 2]) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
  x.lineWidth = 1.5;
  for (let i = 0; i < 9; i++) {
    let px = R() * w, py = R() * h;
    x.beginPath(); x.moveTo(px, py);
    for (let k = 0; k < 14; k++) { px += (R() - 0.5) * 50; py += R() * 34; x.lineTo(px, py); }
    x.stroke();
  }
  grain(x, w, h, 32);
}, rep);
export const wood = () => tex(2048, 1024, (x, w, h) => {
  const n = 7, bh = h / n;
  for (let i = 0; i < n; i++) {
    const s = 34 + R() * 20;
    x.fillStyle = `rgb(${s * 1.32},${s * 1.06},${s * 0.8})`;
    x.fillRect(0, i * bh, w, bh);
    for (let k = 0; k < 110; k++) {
      const y = i * bh + R() * bh, a = R() * 6;
      x.strokeStyle = `rgba(${R() < 0.6 ? '12,7,4' : '125,90,58'},${R() * 0.3})`;
      x.lineWidth = 0.5 + R() * 2;
      x.beginPath(); x.moveTo(0, y);
      for (let px = 0; px <= w; px += 64) x.lineTo(px, y + Math.sin(px / 190 + a) * 3);
      x.stroke();
    }
    x.fillStyle = 'rgba(0,0,0,.8)'; x.fillRect(0, i * bh - 2, w, 5);
  }
  blots(x, w, h, 50, '8,4,2', 20, 150, 0.5);
  blots(x, w, h, 5, '70,8,5', 20, 90, 0.55);
  for (let i = 0; i < 70; i++) {
    x.strokeStyle = `rgba(165,130,95,${R() * 0.3})`; x.lineWidth = 1;
    const px = R() * w, py = R() * h;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + (R() - 0.5) * 180, py + (R() - 0.5) * 60); x.stroke();
  }
  grain(x, w, h, 14);
});
export const metal = (base = '#4b4a46', rust = 40) => tex(512, 512, (x, w, h) => {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  blots(x, w, h, rust, '98,48,20', 10, 90, 0.55);
  blots(x, w, h, 40, '10,9,8', 10, 90, 0.45);
  grain(x, w, h, 26);
});

export const RES_COLOR = ['#8fa58c', '#c0805c', '#8fb0ba', '#d0a950', '#a9b0b8'];
export const ICON_SRC = ['wood', 'clay', 'silk', 'grain', 'iron', 'boat'].map((n) => `assets/ui/${n}.png`); // paint/icons.py가 만든 그림. 마지막은 아무 자원이나 받는 교역소의 배
export const tokenFace = (n, pip) => hi(192, 192, (x) => {
  const hot = n === 6 || n === 8;
  const blob = (R0, c, s = 0) => { x.fillStyle = c; x.beginPath(); for (let i = 0; i <= 72; i++) { const a = i / 72 * 6.2832, r = R0 + Math.sin(a * 5 + n + s) * 1.2 + Math.sin(a * 11 + n * 2) * 0.9; x.lineTo(96 + Math.cos(a) * r, 96 + Math.sin(a) * r); } x.fill(); };
  blob(94, '#0c0907');
  blob(88, hot ? '#8d1d12' : '#efe3c8', 1);
  x.save(); x.beginPath(); x.arc(96, 96, 87, 0, 7); x.clip();
  blots(x, 192, 192, hot ? 10 : 8, hot ? '55,10,6' : '155,134,102', 12, 48, hot ? 0.28 : 0.22);
  grain(x, 192, 192, 10);
  x.restore();
  x.strokeStyle = hot ? 'rgba(247,234,208,.48)' : 'rgba(24,18,12,.36)'; x.lineWidth = 2.2;
  x.beginPath(); for (let i = 0; i <= 72; i++) { const a = i / 72 * 6.2832, r = 80 + Math.sin(a * 7 + n) * 0.7; i ? x.lineTo(96 + Math.cos(a) * r, 96 + Math.sin(a) * r) : x.moveTo(96 + Math.cos(a) * r, 96 + Math.sin(a) * r); } x.closePath(); x.stroke();
  x.fillStyle = hot ? '#f8ecd2' : '#120d09';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `700 ${n >= 10 ? 94 : 108}px "Noto Serif KR", serif`;
  x.fillText(n, 96, 88);
  for (let i = 0; i < pip; i++) { x.beginPath(); x.arc(96 + (i - (pip - 1) / 2) * 16, 148, 5.4, 0, 7); x.fill(); }
});
export const portTag = (r, on) => hi(304, 112, (x, w, h) => {
  x.fillStyle = '#b8a682'; x.fillRect(0, 0, w, h); blots(x, w, h, 12, '84,60,32', 14, 70, 0.4); x.lineWidth = 1;
  for (let i = 0; i < 46; i++) { const y = R() * h; x.strokeStyle = `rgba(74,52,28,${R() * 0.22})`; x.beginPath(); x.moveTo(R() * w * 0.6, y); x.lineTo(w * (0.4 + R() * 0.6), y + (R() - 0.5) * 5); x.stroke(); }
  const e = x.createLinearGradient(0, 0, 0, h); e.addColorStop(0, 'rgba(30,18,8,.55)'); e.addColorStop(0.16, 'rgba(30,18,8,0)'); e.addColorStop(0.9, 'rgba(30,18,8,0)'); e.addColorStop(1, 'rgba(30,18,8,.35)'); x.fillStyle = e; x.fillRect(0, 0, w, h);
  const any = r === 5, s = any ? '3:1' : '2:1', cx = any ? w / 2 : 74; x.textBaseline = 'middle'; x.textAlign = 'center'; x.font = `800 ${any ? 104 : 88}px "Pretendard Variable", sans-serif`; x.fillStyle = 'rgba(255,240,205,.55)'; x.fillText(s, cx + 2, h / 2 + 7.5); x.fillStyle = '#1c120b'; x.fillText(s, cx, h / 2 + 5);
  if (!on) { x.fillStyle = 'rgba(22,15,10,.2)'; x.fillRect(0, 0, w, h); }
});
const portPic = {};
export const portIcon = (r) => (portPic[r] ??= (() => { const t = new THREE.TextureLoader().load(ICON_SRC[r]); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })());
export const glow = (inner, outer) => tex(128, 128, (x) => {
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner); g.addColorStop(0.45, inner); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
});
