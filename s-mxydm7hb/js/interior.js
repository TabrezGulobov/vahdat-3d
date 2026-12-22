/* Интерьер этажа: стены с дверями и окнами по раскладке из data.js, отделка, мебель, свет.
   Квартиры, кафе и магазины 1–2 этажей, подземный паркинг.
   Шаблон этажа строится один раз на блок и тип этажа (на высоте 0) и переставляется по высоте. */
import * as THREE from '../vendor/three/three.module.min.js';
import { RoundedBoxGeometry } from '../vendor/three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from '../vendor/three/addons/utils/BufferGeometryUtils.js';
import { Bucket, flat, boxAt, canvasTex } from './geo.js';
const PLAN3D = {};

const R = window.RES;
let H = R.CEIL;            // высота потолка текущего шаблона (используется мебелью)
const RP = q => [[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]];
const bigRect = rs => rs.reduce((m, q) => ((q[2] - q[0]) * (q[3] - q[1]) > (m[2] - m[0]) * (m[3] - m[1]) ? q : m), rs[0]);

// внешний контур набора прямоугольников: отрезки [x1, z1, x2, z2]
export function outline(rects) {
  const xs = [...new Set(rects.flatMap(q => [q[0], q[2]]))].sort((a, b) => a - b);
  const zs = [...new Set(rects.flatMap(q => [q[1], q[3]]))].sort((a, b) => a - b);
  const inside = (x, z) => rects.some(q => x > q[0] && x < q[2] && z > q[1] && z < q[3]);
  const out = [];
  rects.forEach(([x0, z0, x1, z1]) => {
    [[z0, -1], [z1, 1]].forEach(([z, s]) => { const p = [x0, ...xs.filter(v => v > x0 && v < x1), x1]; for (let i = 0; i < p.length - 1; i++) if (!inside((p[i] + p[i + 1]) / 2, z + s * 0.02)) out.push([p[i], z, p[i + 1], z]); });
    [[x0, -1], [x1, 1]].forEach(([x, s]) => { const p = [z0, ...zs.filter(v => v > z0 && v < z1), z1]; for (let i = 0; i < p.length - 1; i++) if (!inside(x + s * 0.02, (p[i] + p[i + 1]) / 2)) out.push([x, p[i], x, p[i + 1]]); });
  });
  return out;
}

// opts.props — виды предметов, которые не строятся, а записываются точками (Unreal ставит на их место настоящие модели)
// opts.carMap — замена видов машин в паркинге, например { mercS: 'camry' }
export function makeInterior(aniso, opts = {}) {
  const rnd = R.rng(901);
  const tex = (w, h, draw, rep) => { const t = canvasTex(w, h, draw, aniso); if (rep) t.repeat.set(rep[0], rep[1]); return t; };

  /* ---------- Текстуры ---------- */
  const OAK = tex(1024, 1024, (g, W, Hh) => {              // 4 × 4 м, доска 18 см
    const ph = 46;
    for (let y = 0; y < Hh; y += ph) {
      let x = -rnd() * 400;
      while (x < W) {
        const L = (1.1 + rnd()) * 256, hue = 29 + rnd() * 5, sat = 36 + rnd() * 10, lig = 53 + rnd() * 9;
        g.fillStyle = `hsl(${hue},${sat}%,${lig}%)`; g.fillRect(x, y, L, ph);
        for (let k = 0; k < 16; k++) {
          g.strokeStyle = `rgba(${110 + rnd() * 30},${75 + rnd() * 20},45,${0.04 + rnd() * 0.09})`;
          g.lineWidth = 0.6 + rnd() * 1.2;
          const yy = y + rnd() * ph; g.beginPath(); g.moveTo(x, yy);
          for (let s = 0; s <= L; s += 40) g.lineTo(x + s, yy + Math.sin(s * 0.02 + k) * 1.6);
          g.stroke();
        }
        if (rnd() < 0.25) { g.fillStyle = 'rgba(90,60,35,.25)'; g.beginPath(); g.ellipse(x + rnd() * L, y + ph / 2, 5, 2.5, 0, 0, 7); g.fill(); }
        g.fillStyle = 'rgba(80,55,35,.35)'; g.fillRect(x, y, 1.5, ph);
        x += L;
      }
      g.fillStyle = 'rgba(80,55,35,.3)'; g.fillRect(0, y, W, 1.5);
    }
  }, [1 / 4, 1 / 4]);
  const TILE = tex(512, 512, (g, W) => {                    // керамогранит 60 × 60, светло-серый под бетон
    g.fillStyle = '#bdbab5'; g.fillRect(0, 0, W, W);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      g.fillStyle = `hsl(30, 3%, ${80 + rnd() * 4}%)`; g.fillRect(i * 256 + 1.5, j * 256 + 1.5, 253, 253);
      for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '90,85,80'},${0.03 + rnd() * 0.04})`; g.beginPath(); g.ellipse(i * 256 + rnd() * 253, j * 256 + rnd() * 253, 10 + rnd() * 40, 6 + rnd() * 25, rnd() * 3, 0, 7); g.fill(); }
    }
  }, [1 / 1.2, 1 / 1.2]);
  const TILEW_M = 1.2;                                       // метров на картинку
  const TILEW = tex(1024, 1024, (g, W) => {                  // плитка санузлов 60 × 30 со швом, светлый камень двух тонов
    g.fillStyle = '#a9a49b'; g.fillRect(0, 0, W, W);
    for (let r = 0; r < 4; r++) for (let c = -1; c < 2; c++) {
      const x = c * 512 + (r % 2) * 256, y = r * 256;
      g.fillStyle = `hsl(36, 12%, ${79 + rnd() * 6}%)`; g.fillRect(x + 4, y + 4, 504, 248);
      g.strokeStyle = 'rgba(120,108,92,.16)'; g.lineWidth = 2;
      g.save(); g.beginPath(); g.rect(x + 4, y + 4, 504, 248); g.clip();
      for (let k = 0; k < 3; k++) { let px = x + rnd() * 500, py = y; g.beginPath(); g.moveTo(px, py); for (let q = 0; q < 6; q++) { px += (rnd() - 0.4) * 90; py += 46; g.lineTo(px, py); } g.stroke(); }
      g.restore();
    }
  }, [1, 1]);
  const RUG = tex(512, 512, (g, W) => {
    g.fillStyle = '#d8cdbf'; g.fillRect(0, 0, W, W);
    g.strokeStyle = 'rgba(150,130,110,.35)'; g.lineWidth = 6; g.strokeRect(16, 16, W - 32, W - 32);
    for (let k = 0; k < 9000; k++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '90,70,50'},.05)`; g.fillRect(rnd() * W, rnd() * W, 2, 2); }
  });
  const art = seed => tex(300, 400, (g, W, Hh) => {
    const r = R.rng(seed);
    g.fillStyle = '#efe7da'; g.fillRect(0, 0, W, Hh);
    const pal = ['#cdbba5', '#a8957f', '#8c7462', '#e6dccf', '#b9a48c', '#6f5a4b'];
    for (let i = 0; i < 5; i++) {
      g.fillStyle = pal[Math.floor(r() * pal.length)];
      g.beginPath();
      if (r() < 0.5) g.arc(r() * W, r() * Hh, 40 + r() * 90, 0, Math.PI * (1 + r()));
      else g.rect(r() * W * 0.7, r() * Hh * 0.7, 60 + r() * 120, 40 + r() * 140);
      g.fill();
    }
  }, null);
  [TILEW, RUG].forEach(t => t.repeat.set(1, 1));

  /* ---------- Материалы ---------- */
  const m = (o, extra = {}) => { const x = new THREE.MeshStandardMaterial(o); Object.assign(x.userData, extra); return x; };
  const I = {
    wall: m({ color: 0xf3f0ea, roughness: 0.95 }),
    trim: m({ color: 0xfbfaf7, roughness: 0.55 }),
    oak: m({ map: OAK, roughness: 0.5 }),
    tile: m({ map: TILE, roughness: 0.3 }),
    tileW: m({ map: TILEW, roughness: 0.25 }),
    corr: m({ color: 0xd8d3cb, roughness: 0.55 }),
    slab: m({ color: 0xe6e2da, roughness: 0.9 }),
    core: m({ color: 0xe2ded7, roughness: 0.85 }),
    glass: m({ color: 0xe4f1f5, roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }, { noShadow: true }),
    frame: m({ color: 0xf6f6f4, roughness: 0.45 }),
    fabric: m({ color: 0xd5cabc, roughness: 1 }),
    fabric2: m({ color: 0xa79a8c, roughness: 1 }),
    linen: m({ color: 0xf5f2ec, roughness: 0.95 }),
    terracotta: m({ color: 0x8a6c58, roughness: 0.9 }),
    sage: m({ color: 0xbcab95, roughness: 0.9 }),
    ochre: m({ color: 0xc9b49a, roughness: 0.9 }),
    oakF: m({ color: 0xb98d60, roughness: 0.5 }),
    walnut: m({ color: 0x5b3f2c, roughness: 0.45 }),
    lacquer: m({ color: 0xf7f6f2, roughness: 0.3 }),
    stone: m({ color: 0xe8e4dd, roughness: 0.25 }),
    metal: m({ color: 0xc3c7cb, roughness: 0.3, metalness: 0.3 }),       // не зеркальный: иначе в комнате без отражений краны и ручки чёрные
    black: m({ color: 0x1c1d20, roughness: 0.45 }),
    tv: m({ color: 0x0b0c0e, roughness: 0.12, metalness: 0.4 }),
    glassM: m({ color: 0xc9d6dc, roughness: 0.06, metalness: 0.25 }),      // зеркало: светлое, без тёмной заливки
    mirror: m({ color: 0xe9eef1, roughness: 0.03, metalness: 1 }),
    porcelain: m({ color: 0xfdfdfb, roughness: 0.1 }),
    water: m({ color: 0xbfe2ea, roughness: 0.03, transparent: true, opacity: 0.55 }, { noShadow: true }),
    leaf: m({ color: 0x3e6b34, roughness: 0.75, flatShading: true }),
    leaf2: m({ color: 0x5c8c45, roughness: 0.75, flatShading: true }),
    pot: m({ color: 0xebe6dd, roughness: 0.7 }),
    potT: m({ color: 0xb4673f, roughness: 0.8 }),
    shade: m({ color: 0xfff3df, emissive: 0xffd9a3, emissiveIntensity: 0.9, roughness: 0.8, side: THREE.DoubleSide }),
    spot: m({ color: 0xffffff, emissive: 0xfff6e8, emissiveIntensity: 2.2 }, { noShadow: true }),
    curtain: m({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }, { noShadow: true }),
    rug: m({ map: RUG, roughness: 1 }),
    art: [art(11), art(23), art(37)].map(t => m({ map: t, roughness: 0.85 })),
    ceil: m({ color: 0xf6f4f0, emissive: 0xa9a59e, roughness: 1 }),
    steelDoor: m({ color: 0xaeb3b8, roughness: 0.35, metalness: 0.8 }),
  };

  /* ---------- Примитивы ---------- */
  const rb = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
  const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cy = (rt, rbm, h, s = 20, open = false) => new THREE.CylinderGeometry(rt, rbm, h, s, 1, open);
  const sp = (r, ws = 10, hs = 8) => new THREE.SphereGeometry(r, ws, hs);
  // вложенная система координат: (ox, oz, rot) относительно родителя
  const nest = (part, ox, oz, rot) => (mt, geo, px, py, pz, prot = 0) => {
    const c = Math.cos(rot), s = Math.sin(rot);
    part(mt, geo, ox + px * c + pz * s, py, oz - px * s + pz * c, prot + rot);
  };

  /* ---------- Мебель (локально: +z — «лицом» вперёд, y — от пола) ---------- */
  const F = {
    sofa(p, L = 2.1) {
      [-1, 1].forEach(sx => [-1, 1].forEach(sz => p(I.walnut, cy(0.025, 0.018, 0.12, 8), sx * (L / 2 - 0.12), 0.06, sz * 0.33)));
      p(I.fabric, rb(L, 0.22, 0.9, 0.05), 0, 0.23, 0);
      [-1, 1].forEach(s => p(I.fabric, rb(L / 2 - 0.2, 0.17, 0.64, 0.07), s * (L / 4 - 0.05), 0.42, 0.09));
      [-1, 1].forEach(s => p(I.fabric, rb(L / 2 - 0.22, 0.44, 0.2, 0.09), s * (L / 4 - 0.05), 0.62, -0.33, s * 0.03));
      [-1, 1].forEach(s => p(I.fabric, rb(0.18, 0.56, 0.9, 0.07), s * (L / 2 - 0.09), 0.4, 0));
      p(I.terracotta, rb(0.44, 0.4, 0.13, 0.07), L / 2 - 0.5, 0.68, -0.17, 0.18);
      p(I.sage, rb(0.42, 0.38, 0.13, 0.07), -L / 2 + 0.5, 0.67, -0.17, -0.15);
    },
    coffee(p) {
      p(I.porcelain, cy(0.46, 0.46, 0.035, 40), 0, 0.42, 0);
      p(I.walnut, cy(0.12, 0.2, 0.4, 20), 0, 0.2, 0);
      p(I.terracotta, bx(0.24, 0.03, 0.17), 0.12, 0.455, 0.05, 0.3);
      p(I.linen, bx(0.22, 0.025, 0.16), 0.12, 0.482, 0.05, 0.1);
      p(I.lacquer, cy(0.06, 0.05, 0.18, 14), -0.18, 0.53, -0.1);
    },
    rug(p, w, d) { p(I.rug, bx(w, 0.012, d), 0, 0.006, 0); },
    floorLamp(p) {
      p(I.black, cy(0.15, 0.15, 0.025, 20), 0, 0.012, 0);
      p(I.black, cy(0.012, 0.012, 1.5, 8), 0, 0.77, 0);
      p(I.shade, cy(0.17, 0.23, 0.3, 24, true), 0, 1.55, 0);
    },
    pendant(p, r = 0.32, drop = 0.7) {
      p(I.black, cy(0.006, 0.006, drop, 6), 0, H - drop / 2, 0);
      p(I.shade, cy(r * 0.55, r, 0.24, 32, true), 0, H - drop - 0.1, 0);
      p(I.shade, cy(r * 0.95, r * 0.95, 0.01, 32), 0, H - drop - 0.2, 0);
    },
    plant(p, s = 1, terracotta = false) {
      p(terracotta ? I.potT : I.pot, cy(0.2 * s, 0.15 * s, 0.38 * s, 18), 0, 0.19 * s, 0);
      p(I.walnut, cy(0.18 * s, 0.18 * s, 0.02, 18), 0, 0.37 * s, 0);
      const r = R.rng(Math.round(s * 100));
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + r(), rad = 0.12 + r() * 0.16, y = 0.55 + r() * 0.65;
        p(i % 2 ? I.leaf : I.leaf2, sp(0.2 * s, 7, 5).scale(1.3, 0.45, 0.9), Math.cos(a) * rad * s, y * s, Math.sin(a) * rad * s, a);
      }
      p(I.leaf, cy(0.012, 0.012, 0.8 * s, 5), 0, 0.75 * s, 0);
    },
    tvUnit(p, L = 1.8) {
      p(I.oakF, rb(L, 0.42, 0.42, 0.02), 0, 0.3, 0);
      [-1, 1].forEach(s => p(I.black, bx(0.03, 0.09, 0.03), s * (L / 2 - 0.1), 0.045, 0));
      p(I.tv, bx(1.3, 0.75, 0.04), 0, 1.15, -0.17);
      p(I.black, bx(0.7, 0.06, 0.08), 0, 0.55, 0.05);
      F.plant(nest(p, L / 2 - 0.22, 0, 0), 0.45, true);
    },
    bed(p, W = 1.6) {
      p(I.fabric2, rb(W + 0.12, 0.3, 2.12, 0.04), 0, 0.2, 0);
      p(I.linen, rb(W, 0.22, 2.0, 0.06), 0, 0.45, 0.02);
      p(I.linen, rb(W + 0.05, 0.09, 1.45, 0.045), 0, 0.58, 0.3);
      p(I.terracotta, rb(W + 0.1, 0.05, 0.42, 0.025), 0, 0.63, 0.72);
      [-1, 1].forEach(s => p(I.linen, rb(0.62, 0.15, 0.4, 0.07), s * W / 4, 0.64, -0.72, s * 0.05));
      p(I.sage, rb(0.45, 0.12, 0.3, 0.06), 0, 0.66, -0.55);
      p(I.fabric2, rb(W + 0.24, 1.1, 0.1, 0.04), 0, 0.55, -1.06);
    },
    nightstand(p) {
      p(I.oakF, rb(0.45, 0.45, 0.38, 0.02), 0, 0.25, 0);
      p(I.walnut, cy(0.06, 0.08, 0.18, 14), 0, 0.56, 0);
      p(I.shade, cy(0.1, 0.14, 0.18, 20, true), 0, 0.72, 0);
    },
    wardrobe(p, L, Hh = 2.35, D = 0.6) {
      p(I.lacquer, bx(L, Hh, D), 0, Hh / 2, 0);            // светлый шкаф не «съедает» комнату
      const n = Math.max(2, Math.round(L / 0.5));
      for (let i = 1; i < n; i++) p(I.black, bx(0.006, Hh - 0.1, 0.004), -L / 2 + (L * i) / n, Hh / 2, D / 2 + 0.002);
      for (let i = 0; i < n; i++) p(I.metal, bx(0.02, 0.3, 0.02), -L / 2 + (L * (i + (i % 2 ? 0.1 : 0.9))) / n, 1.1, D / 2 + 0.02);
    },
    kitchen(p, L) {
      p(I.black, bx(L, 0.1, 0.52), 0, 0.05, 0.02);
      p(I.oakF, bx(L, 0.76, 0.56), 0, 0.48, -0.02);
      const n = Math.max(1, Math.round(L / 0.6));
      for (let i = 0; i < n; i++) {
        const x = -L / 2 + (L * (i + 0.5)) / n;
        p(I.oakF, rb(L / n - 0.008, 0.74, 0.02, 0.006), x, 0.48, 0.27);
        p(I.metal, bx(0.16, 0.012, 0.02), x, 0.82, 0.29);
      }
      p(I.stone, bx(L + 0.02, 0.04, 0.62), 0, 0.88, 0);
      p(I.tileW, bx(L, 0.62, 0.015), 0, 1.21, -0.3);
      p(I.oakF, bx(L, 0.7, 0.35), 0, 1.87, -0.13);
      for (let i = 1; i < n; i++) p(I.black, bx(0.004, 0.68, 0.004), -L / 2 + (L * i) / n, 1.87, 0.045);
      p(I.black, bx(0.58, 0.008, 0.5), -L / 2 + 0.5, 0.905, 0);
      [-0.13, 0.13].forEach(dx => [-0.11, 0.11].forEach(dz => p(I.stone, cy(0.07, 0.07, 0.004, 20), -L / 2 + 0.5 + dx, 0.912, dz)));
      p(I.metal, bx(0.5, 0.01, 0.4), L / 2 - 0.55, 0.902, 0);
      p(I.metal, cy(0.012, 0.012, 0.3, 8), L / 2 - 0.55, 1.05, -0.22);
      p(I.metal, bx(0.02, 0.02, 0.18), L / 2 - 0.55, 1.2, -0.14);
      p(I.metal, bx(0.6, 0.3, 0.36), -L / 2 + 0.5, 1.37, -0.13);
    },
    fridge(p) {
      p(I.lacquer, rb(0.62, 2.05, 0.64, 0.02), 0, 1.025, 0);
      p(I.black, bx(0.6, 0.006, 0.003), 0, 1.3, 0.322);
      p(I.metal, bx(0.02, 0.5, 0.03), 0.25, 1.6, 0.34);
      p(I.metal, bx(0.02, 0.4, 0.03), 0.25, 0.9, 0.34);
    },
    chair(p) {
      p(I.oakF, rb(0.44, 0.04, 0.43, 0.015), 0, 0.44, 0);
      p(I.fabric, rb(0.4, 0.05, 0.38, 0.025), 0, 0.485, 0.01);
      [-1, 1].forEach(sx => {
        p(I.walnut, cy(0.018, 0.013, 0.44, 8), sx * 0.18, 0.22, 0.18);
        p(I.walnut, cy(0.018, 0.013, 0.86, 8), sx * 0.18, 0.43, -0.19);
      });
      for (let i = 0; i < 4; i++) p(I.oakF, bx(0.028, 0.32, 0.018), -0.105 + i * 0.07, 0.68, -0.19);
      p(I.oakF, rb(0.4, 0.06, 0.03, 0.012), 0, 0.85, -0.19);
      p(I.walnut, bx(0.36, 0.02, 0.02), 0, 0.12, 0.18);
    },
    bookshelf(p, L = 1.2) {
      p(I.lacquer, bx(L, 1.9, 0.34), 0, 0.95, 0);
      const r = R.rng(Math.round(L * 37)), cols = [I.terracotta, I.sage, I.ochre, I.walnut, I.linen, I.fabric2, I.oakF];
      for (let row = 0; row < 4; row++) {
        const y = 0.12 + row * 0.45;
        p(I.oakF, bx(L - 0.04, 0.025, 0.3), 0, y, 0.02);
        let x = -L / 2 + 0.06;
        while (x < L / 2 - 0.12) {
          const w = 0.025 + r() * 0.035, hh = 0.2 + r() * 0.12;
          if (r() < 0.12) { x += 0.1; continue; }
          p(cols[Math.floor(r() * cols.length)], bx(w, hh, 0.2), x + w / 2, y + 0.015 + hh / 2, 0.04, r() < 0.1 ? 0.2 : 0);
          x += w + 0.004;
        }
        if (row === 2) p(I.pot, cy(0.07, 0.05, 0.14, 12), L / 2 - 0.15, y + 0.08, 0.05);
      }
    },
    // открытые полочки гардеробной: тонкие стойки, 5 полок, сложенные вещи, коробки и обувь внизу
    openShelves(p, L = 1.6, Hh = 2.1, D = 0.3) {
      const n = Math.max(1, Math.round(L / 0.8)), r = R.rng(Math.round(L * 53)), cols = [I.linen, I.fabric2, I.sage, I.terracotta, I.ochre, I.fabric];
      for (let i = 0; i <= n; i++) p(I.lacquer, bx(0.025, Hh, D), -L / 2 + 0.0125 + ((L - 0.025) * i) / n, Hh / 2, 0);
      const ys = [0.08, 0.5, 0.92, 1.34, 1.76, Hh - 0.0125];
      ys.forEach(y => p(I.lacquer, bx(L, 0.025, D), 0, y, 0));
      for (let i = 0; i < n; i++) {
        const x0 = -L / 2 + ((L - 0.025) * i) / n + 0.04, cw = (L - 0.025) / n - 0.06;
        // низ — пары обуви
        for (let x = x0; x < x0 + cw - 0.14; x += 0.2) { const c = cols[Math.floor(r() * cols.length)]; p(c, bx(0.08, 0.09, 0.24), x + 0.04, 0.14, 0.01); p(c, bx(0.08, 0.09, 0.24), x + 0.13, 0.14, 0.01); }
        // средние полки — стопки сложенных вещей, верхняя — коробки
        for (let k = 1; k < 4; k++) {
          for (let x = x0; x < x0 + cw - 0.25; x += 0.3) {
            if (r() < 0.15) continue;
            const hh = 0.08 + r() * 0.16;
            p(cols[Math.floor(r() * cols.length)], bx(0.26, hh, 0.24), x + 0.13, ys[k] + 0.0125 + hh / 2, 0.01);
          }
        }
        for (let x = x0; x < x0 + cw - 0.3; x += 0.36) p(r() < 0.5 ? I.linen : I.oakF, bx(0.32, 0.22, 0.26), x + 0.16, ys[4] + 0.0125 + 0.11, 0);
      }
    },
    dining(p, tw = 1.3, td = 0.8, chairs = 4) {
      p(I.oakF, rb(tw, 0.04, td, 0.015), 0, 0.74, 0);
      [-1, 1].forEach(sx => [-1, 1].forEach(sz => p(I.walnut, bx(0.05, 0.72, 0.05), sx * (tw / 2 - 0.1), 0.36, sz * (td / 2 - 0.1))));
      const pos = chairs === 2 ? [[0, td / 2 + 0.28, Math.PI], [0, -td / 2 - 0.28, 0]] : [[-tw / 4, td / 2 + 0.28, Math.PI], [tw / 4, td / 2 + 0.28, Math.PI], [-tw / 4, -td / 2 - 0.28, 0], [tw / 4, -td / 2 - 0.28, 0]];
      pos.forEach(([x, z, r]) => F.chair(nest(p, x, z, r)));
      p(I.lacquer, cy(0.07, 0.05, 0.16, 14), 0.1, 0.84, 0);
      p(I.leaf2, sp(0.08, 7, 5), 0.1, 0.95, 0);
      F.pendant(nest(p, 0, 0, 0), 0.26, 0.85);
    },
    desk(p) {
      p(I.oakF, rb(1.2, 0.035, 0.6, 0.01), 0, 0.74, 0);
      [-1, 1].forEach(sx => [-1, 1].forEach(sz => p(I.black, bx(0.025, 0.72, 0.025), sx * 0.56, 0.36, sz * 0.26)));
      p(I.metal, bx(0.34, 0.015, 0.24), 0.1, 0.765, 0.02);
      p(I.metal, bx(0.34, 0.22, 0.01), 0.1, 0.88, -0.1, 0);
      p(I.black, cy(0.06, 0.08, 0.03, 14), -0.4, 0.77, -0.1);
      p(I.black, cy(0.008, 0.008, 0.35, 6), -0.4, 0.95, -0.1);
      p(I.shade, cy(0.06, 0.1, 0.12, 14, true), -0.4, 1.14, -0.05);
      F.chair(nest(p, 0, 0.5, Math.PI));
    },
    tub(p, L = 1.6) {
      p(I.porcelain, rb(0.76, 0.56, L, 0.08), 0, 0.28, 0);
      p(I.water, bx(0.6, 0.01, L - 0.16), 0, 0.5, 0);
      p(I.metal, cy(0.015, 0.015, 0.18, 8), 0.25, 0.65, -L / 2 + 0.08);
    },
    toilet(p) {
      p(I.porcelain, rb(0.38, 0.4, 0.55, 0.14), 0, 0.2, 0.05);
      p(I.porcelain, rb(0.38, 0.035, 0.46, 0.015), 0, 0.42, 0.06);
      p(I.porcelain, rb(0.4, 0.38, 0.14, 0.04), 0, 0.6, -0.22);
    },
    vanity(p, L = 0.8) {
      p(I.oakF, rb(L, 0.45, 0.46, 0.02), 0, 0.6, 0);
      p(I.porcelain, rb(L - 0.06, 0.1, 0.42, 0.04), 0, 0.88, 0.01);
      p(I.metal, cy(0.012, 0.012, 0.22, 8), 0, 1.0, -0.17);
      p(I.mirror, bx(L, 0.85, 0.015), 0, 1.55, -0.22);
      p(I.spot, bx(L - 0.1, 0.02, 0.03), 0, 2.02, -0.2);
      p(I.linen, rb(0.04, 0.55, 0.32, 0.015), L / 2 + 0.08, 1.05, -0.12);
    },
    art(p, w, h, k = 0, y = 1.55) {
      p(I.walnut, bx(w + 0.05, h + 0.05, 0.03), 0, y, 0.015);
      p(I.art[k % 3], bx(w, h, 0.004), 0, y, 0.032);
    },
    curtains(p, width) {
      const rod = cy(0.012, 0.012, width, 8); rod.rotateZ(Math.PI / 2);
      p(I.metal, rod, 0, H - 0.12, 0);
      [-1, 1].forEach(s => {
        for (let k = 0; k < 4; k++) p(I.curtain, bx(0.17, H - 0.18, 0.012), s * (width / 2 - 0.12 - k * 0.15), (H - 0.18) / 2 + 0.03, (k % 2) * 0.05, s * 0.12 * (k % 2 ? 1 : -1));
      });
    },
    // кресло-«ракушка», как на планировках застройщика
    armchair(p) {
      [-1, 1].forEach(sx => [-1, 1].forEach(sz => p(I.walnut, cy(0.02, 0.014, 0.22, 8), sx * 0.28, 0.11, sz * 0.26)));
      p(I.fabric, rb(0.74, 0.18, 0.7, 0.08), 0, 0.3, 0);
      p(I.fabric, rb(0.56, 0.12, 0.5, 0.06), 0, 0.44, 0.07);
      p(I.fabric, rb(0.76, 0.44, 0.18, 0.08), 0, 0.6, -0.27);
      [-1, 1].forEach(sd => p(I.fabric, rb(0.14, 0.3, 0.62, 0.06), sd * 0.31, 0.52, 0));
    },
    // угловой диван: основная часть L вдоль стены, лежанка уходит вперёд на C (от стены) с края side (+1 — по +x)
    cornerSofa(p, L = 2.6, C = 1.6, side = 1) {
      const xs = side * (L / 2 - 0.45), n = Math.max(2, Math.round((L - 0.9) / 0.85));
      [[-xs, -0.33], [-xs, 0.33], [xs, -0.33], [xs, C - 0.57]].forEach(([x, z]) => p(I.walnut, cy(0.025, 0.018, 0.12, 8), x, 0.06, z));
      p(I.fabric, rb(L, 0.22, 0.9, 0.05), 0, 0.23, 0);
      p(I.fabric, rb(0.9, 0.22, C - 0.9, 0.05), xs, 0.23, C / 2);
      const seatL = L - 0.18;
      for (let i = 0; i < n; i++) p(I.fabric, rb(seatL / n - 0.04, 0.16, 0.64, 0.07), -side * 0.09 + (-seatL / 2 + (seatL * (i + 0.5)) / n), 0.41, 0.09);
      p(I.fabric, rb(0.84, 0.16, C - 0.95, 0.07), xs, 0.41, C / 2 + 0.02);
      for (let i = 0; i < n; i++) p(I.fabric, rb(seatL / n - 0.06, 0.44, 0.2, 0.09), -side * 0.09 + (-seatL / 2 + (seatL * (i + 0.5)) / n), 0.62, -0.33);
      p(I.fabric, rb(0.18, 0.56, 0.9, 0.07), -side * (L / 2 - 0.09), 0.4, 0);
      p(I.fabric, rb(0.18, 0.56, C, 0.07), side * (L / 2 - 0.09), 0.4, C / 2 - 0.45);
      p(I.terracotta, rb(0.44, 0.4, 0.13, 0.07), -side * (L / 2 - 0.5), 0.68, -0.17, -side * 0.18);
      p(I.sage, rb(0.42, 0.38, 0.13, 0.07), xs - side * 0.05, 0.67, -0.17, side * 0.15);
    },
    roundTable(p, r = 0.3, h = 0.5) {
      p(I.porcelain, cy(r, r, 0.03, 32), 0, h, 0);
      p(I.walnut, cy(0.04, 0.04, h - 0.02, 10), 0, h / 2, 0);
      p(I.walnut, cy(r * 0.5, r * 0.55, 0.02, 20), 0, 0.01, 0);
    },
    roundDining(p, r = 0.55, n = 4) {
      p(I.oakF, cy(r, r, 0.04, 40), 0, 0.74, 0);
      p(I.walnut, cy(0.05, 0.05, 0.7, 12), 0, 0.37, 0);
      p(I.walnut, cy(0.26, 0.29, 0.03, 20), 0, 0.015, 0);
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.PI / n; F.chair(nest(p, Math.sin(a) * (r + 0.26), Math.cos(a) * (r + 0.26), a + Math.PI)); }
      p(I.lacquer, cy(0.07, 0.05, 0.16, 14), 0, 0.84, 0);
      F.pendant(nest(p, 0, 0, 0), 0.26, 0.85);
    },
    // прямоугольный стол у стены: стулья спереди (nf) и с торцов (ns — по одному)
    tableAt(p, tw, td, nf = 2, ns = 1) {
      p(I.oakF, rb(tw, 0.04, td, 0.015), 0, 0.74, 0);
      [-1, 1].forEach(sx => [-1, 1].forEach(sz => p(I.walnut, bx(0.05, 0.72, 0.05), sx * (tw / 2 - 0.08), 0.36, sz * (td / 2 - 0.08))));
      for (let i = 0; i < nf; i++) F.chair(nest(p, -tw / 2 + (tw * (i + 0.5)) / nf, td / 2 + 0.26, Math.PI));
      if (ns) { F.chair(nest(p, tw / 2 + 0.26, 0, -Math.PI / 2)); F.chair(nest(p, -tw / 2 - 0.26, 0, Math.PI / 2)); }
      F.pendant(nest(p, 0, 0, 0), 0.24, 0.85);
    },
    washer(p) {
      p(I.porcelain, rb(0.6, 0.85, 0.58, 0.02), 0, 0.425, 0);
      p(I.black, cy(0.2, 0.2, 0.02, 28).rotateX(Math.PI / 2), 0, 0.48, 0.29);
      p(I.metal, cy(0.15, 0.15, 0.024, 28).rotateX(Math.PI / 2), 0, 0.48, 0.3);
    },
    shower(p, sz = 0.9) {
      p(I.porcelain, bx(sz, 0.06, sz), 0, 0.03, 0);
      p(I.glass, bx(sz, 2.0, 0.01), 0, 1.03, sz / 2);
      p(I.glass, bx(0.01, 2.0, sz), sz / 2, 1.03, 0);
      p(I.metal, cy(0.012, 0.012, 1.1, 8), -sz / 2 + 0.05, 1.5, -sz / 2 + 0.05);
      p(I.metal, cy(0.1, 0.1, 0.015, 16), -sz / 2 + 0.15, 2.0, -sz / 2 + 0.15);
    },
    // ванна у стены: длина L по z от стены с кранами, настоящая чаша, экран и смеситель
    bathtub(p, L = 1.7) {
      const W2 = 0.72, h = 0.56, t = 0.06, zc = L / 2;
      p(I.porcelain, bx(W2, 0.1, L), 0, 0.15, zc);
      [-1, 1].forEach(s => p(I.porcelain, rb(t, h, L, 0.02), s * (W2 - t) / 2, h / 2, zc));
      [t / 2, L - t / 2].forEach(z => p(I.porcelain, rb(W2, h, t, 0.02), 0, h / 2, z));
      p(I.water, bx(W2 - 2 * t, 0.01, L - 2 * t), 0, 0.4, zc);
      p(I.metal, bx(0.2, 0.05, 0.05), 0, 0.78, 0.03);
      p(I.metal, cy(0.014, 0.014, 0.16, 8).rotateX(Math.PI / 2), 0, 0.76, 0.11);
      p(I.metal, cy(0.01, 0.01, 1.15, 8), 0.16, 1.4, 0.03);
      p(I.metal, cy(0.07, 0.07, 0.014, 16), 0.16, 1.97, 0.12);
    },
    // раковина с тумбой и зеркалом у стены
    sink(p, L = 0.6) {
      const D2 = L < 0.55 ? 0.34 : 0.44;
      p(I.oakF, rb(L - 0.04, 0.46, D2 - 0.04, 0.015), 0, 0.56, D2 / 2);
      p(I.porcelain, rb(L, 0.12, D2, 0.03), 0, 0.85, D2 / 2 + 0.005);
      p(I.stone, cy(L * 0.3, L * 0.24, 0.006, 24), 0, 0.914, D2 / 2 + 0.02);
      p(I.metal, cy(0.012, 0.012, 0.16, 8), 0, 0.99, 0.06);
      p(I.metal, bx(0.02, 0.02, 0.12), 0, 1.06, 0.11);
      p(I.glassM, bx(L, 0.8, 0.015), 0, 1.6, 0.012);
      p(I.spot, bx(L - 0.06, 0.025, 0.03), 0, 2.04, 0.025);
    },
    // унитаз: бачок у стены, чаша и крышка
    wc(p) {
      p(I.porcelain, rb(0.36, 0.36, 0.15, 0.03), 0, 0.6, 0.085);
      p(I.metal, cy(0.02, 0.02, 0.012, 14), 0, 0.785, 0.085);
      p(I.porcelain, cy(0.11, 0.13, 0.36, 24).scale(1, 1, 1.5), 0, 0.18, 0.34);
      p(I.porcelain, cy(0.185, 0.12, 0.2, 30).scale(1, 1, 1.28), 0, 0.31, 0.39);
      p(I.lacquer, cy(0.19, 0.19, 0.03, 30).scale(1, 1, 1.28), 0, 0.425, 0.385);
    },
    // наружный блок кондиционера в нише «Мк»
    ac(p) {
      p(I.lacquer, rb(0.8, 0.56, 0.3, 0.02), 0, 0.42, 0.16);
      p(I.black, cy(0.21, 0.21, 0.012, 28).rotateX(Math.PI / 2), -0.12, 0.42, 0.312);
      p(I.metal, cy(0.05, 0.05, 0.02, 16).rotateX(Math.PI / 2), -0.12, 0.42, 0.316);
      [-0.28, 0.28].forEach(x => p(I.metal, bx(0.05, 0.14, 0.34), x, 0.07, 0.16));
    },
    shoeBench(p, L = 1.0) {
      p(I.oakF, rb(L, 0.06, 0.36, 0.015), 0, 0.46, 0);
      p(I.lacquer, bx(L - 0.04, 0.42, 0.34), 0, 0.22, 0);
      p(I.glassM, bx(0.6, 1.0, 0.015), 0, 1.5, -0.17);
      [-0.3, 0, 0.3].forEach(x => p(I.walnut, cy(0.015, 0.015, 0.08, 8).rotateX(Math.PI / 2), x, 1.75, -0.13));
    },
  };

  // точки предметов для Unreal: отрезок (0,0,0)→(1,0,0) проходит через расстановку и даёт место и поворот
  const MARK = new THREE.MeshBasicMaterial();
  (opts.props || []).forEach(k => {
    F[k] = (p, ...args) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
      g.userData.prop = { k, args: args.filter(a => typeof a === 'number') };
      p(MARK, g, 0, 0, 0);
    };
  });

  /* ---------- Коммерция и паркинг: текстуры и материалы ---------- */
  const GRANITE = tex(512, 512, (g, W) => {                 // керамогранит 120 × 60 «под мрамор»
    g.fillStyle = '#e9e5de'; g.fillRect(0, 0, W, W);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) {
      g.fillStyle = `hsl(40, 10%, ${88 + rnd() * 4}%)`; g.fillRect(c * 256 + 1.5, r * 128 + 1.5, 253, 125);
    }
    g.strokeStyle = 'rgba(120,110,100,.12)'; g.lineWidth = 1.2;
    for (let k = 0; k < 26; k++) { g.beginPath(); let x = rnd() * W, y = rnd() * W; g.moveTo(x, y); for (let s = 0; s < 8; s++) { x += (rnd() - 0.3) * 60; y += (rnd() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
  }, [1 / 2.4, 1 / 2.4]);
  const CONCRETE = tex(512, 512, (g, W) => {
    g.fillStyle = '#9a9c9c'; g.fillRect(0, 0, W, W);
    for (let k = 0; k < 9000; k++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '40,40,40'},${rnd() * 0.05})`; g.fillRect(rnd() * W, rnd() * W, 2 + rnd() * 3, 2 + rnd() * 3); }
    g.strokeStyle = 'rgba(60,60,60,.25)'; g.lineWidth = 2; g.strokeRect(0, 0, W, W);
  }, [1 / 6, 1 / 6]);
  const MENU = tex(512, 256, (g, W, Hh) => {
    g.fillStyle = '#1d1f1e'; g.fillRect(0, 0, W, Hh);
    g.fillStyle = '#e9d9b6'; g.font = '700 34px Manrope, sans-serif'; g.fillText('МЕНЮ · КОФЕ', 28, 52);
    g.font = '500 20px Manrope, sans-serif'; g.fillStyle = '#f3f0ea';
    ['Эспрессо', 'Капучино', 'Латте', 'Чой сабз', 'Самбуса', 'Десерты'].forEach((t, i) => { g.fillText(t, 30 + (i % 2) * 250, 100 + Math.floor(i / 2) * 50); g.fillText('·····', 160 + (i % 2) * 250, 100 + Math.floor(i / 2) * 50); });
  });
  MENU.wrapS = MENU.wrapT = THREE.ClampToEdgeWrapping;
  const NUMS = tex(768, 384, (g) => {                       // номера машино-мест 1…18
    g.clearRect(0, 0, 768, 384);
    g.fillStyle = '#ffffff'; g.font = '800 84px Manrope, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 18; i++) g.fillText(String(i + 1), (i % 6) * 128 + 64, Math.floor(i / 6) * 128 + 66);
  });
  NUMS.wrapS = NUMS.wrapT = THREE.ClampToEdgeWrapping;
  const STRIPE = tex(64, 64, (g) => { g.fillStyle = '#f2c230'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#1d1f22'; for (let i = -64; i < 64; i += 32) { g.beginPath(); g.moveTo(i, 64); g.lineTo(i + 16, 64); g.lineTo(i + 80, 0); g.lineTo(i + 64, 0); g.fill(); } });

  const FABRIC = tex(256, 256, (g, W) => {                 // рогожка: светлая основа, умножается на цвет
    g.fillStyle = '#e9e9e9'; g.fillRect(0, 0, W, W);
    for (let y = 0; y < W; y += 4) for (let x = 0; x < W; x += 4) { g.fillStyle = (x + y) % 8 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.35)'; g.fillRect(x, y, 3, 3); }
    for (let k = 0; k < 3000; k++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},.05)`; g.fillRect(rnd() * W, rnd() * W, 1, 2); }
  }, [3, 3]);
  const GRAIN = tex(512, 512, (g, W) => {                  // волокна дерева для мебели
    g.fillStyle = '#e6e0d8'; g.fillRect(0, 0, W, W);
    for (let k = 0; k < 140; k++) { g.strokeStyle = `rgba(${90 + rnd() * 40},${60 + rnd() * 30},30,${0.06 + rnd() * 0.12})`; g.lineWidth = 1 + rnd() * 3; g.beginPath(); const y0 = rnd() * W; g.moveTo(0, y0); for (let x = 0; x <= W; x += 32) g.lineTo(x, y0 + Math.sin(x * 0.01 + k) * 6 + (rnd() - 0.5) * 3); g.stroke(); }
  }, [1, 1]);
  [I.fabric, I.fabric2, I.linen, I.terracotta, I.sage, I.ochre].forEach(m2 => { m2.map = FABRIC; m2.needsUpdate = true; });
  [I.oakF, I.walnut].forEach(m2 => { m2.map = GRAIN; m2.color.multiplyScalar(1.12); m2.needsUpdate = true; });

  Object.assign(I, {
    granite: m({ map: GRANITE, roughness: 0.18 }),
    concrete: m({ map: CONCRETE, roughness: 0.92 }),
    paint: m({ color: 0xf4f4f0, roughness: 0.6 }),
    paintY: m({ color: 0xf2c230, roughness: 0.6 }),
    stripe: m({ map: STRIPE, roughness: 0.6 }),
    gold: m({ color: 0xc9a24a, roughness: 0.3, metalness: 0.85 }),
    darkWood: m({ color: 0x3d2a1e, roughness: 0.5 }),
    leather: m({ color: 0x6b3f2a, roughness: 0.55 }),
    green: m({ color: 0x24563f, roughness: 0.8 }),
    marble: m({ color: 0xf1eee9, roughness: 0.15 }),
    showGlass: m({ color: 0xe6f3f6, roughness: 0.02, transparent: true, opacity: 0.22, depthWrite: false }, { noShadow: true }),
    vitrine: m({ color: 0xfff1d6, emissive: 0xffd9a0, emissiveIntensity: 0.7, roughness: 0.6 }),
    fridgeLit: m({ color: 0xeef7ff, emissive: 0xd2ebff, emissiveIntensity: 0.9, roughness: 0.5 }),
    menu: m({ map: MENU, emissive: 0xffffff, emissiveMap: MENU, emissiveIntensity: 0.55, roughness: 0.6 }),
    mannequin: m({ color: 0xe9e5dd, roughness: 0.45 }),
    led: m({ color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 1.8 }, { noShadow: true }),
    lamp: m({ color: 0xfff7e8, emissive: 0xffe2b0, emissiveIntensity: 0.8, roughness: 0.5 }),
    tyre: m({ color: 0x1b1b1c, roughness: 0.9 }),
    nums: m({ map: NUMS, transparent: true, depthWrite: false, roughness: 0.7 }, { noShadow: true }),
    clothes: [0x2f4a63, 0xc2643c, 0xe8e2d6, 0x1d1f22, 0x9fae8f, 0xb33a3a, 0xd2a24c, 0x7d8f9c].map(c => m({ color: c, roughness: 0.95 })),
    goods: [0xd94f3d, 0xf2b134, 0x3b8ed0, 0x4fa35a, 0xf4f1ea, 0x8e5bb5, 0xe57a2e].map(c => m({ color: c, roughness: 0.6 })),
    car: [0xf2f2f0, 0x2b2f36, 0x9aa0a6, 0x8c2f2a, 0x2f4a63, 0xd9d4c7, 0x1f3d2e].map(c => m({ color: c, roughness: 0.28, metalness: 0.55 })),
  });

  /* ---------- Мебель кафе, магазинов, паркинга ---------- */
  Object.assign(F, {
    cafeTable(p, chairs = 2) {
      p(I.marble, cy(0.32, 0.32, 0.03, 28), 0, 0.74, 0);
      p(I.black, cy(0.03, 0.03, 0.72, 8), 0, 0.37, 0);
      p(I.black, cy(0.22, 0.24, 0.02, 20), 0, 0.01, 0);
      (chairs === 2 ? [0, Math.PI] : [0, Math.PI / 2, Math.PI, -Math.PI / 2]).forEach(a => F.chair(nest(p, Math.sin(a) * 0.55, Math.cos(a) * 0.55, a + Math.PI)));
      p(I.lacquer, cy(0.05, 0.04, 0.09, 12), 0.06, 0.8, 0.04);
    },
    restTable(p) {
      p(I.darkWood, rb(1.0, 0.05, 0.9, 0.015), 0, 0.75, 0);
      [-1, 1].forEach(sx => [-1, 1].forEach(sz => p(I.black, bx(0.05, 0.73, 0.05), sx * 0.42, 0.365, sz * 0.37)));
      [[0, 0.72, Math.PI], [0, -0.72, 0], [0.75, 0, -Math.PI / 2], [-0.75, 0, Math.PI / 2]].forEach(([x, z, r]) => F.chair(nest(p, x, z, r)));
      p(I.linen, bx(0.36, 0.01, 0.28), 0.2, 0.78, 0.2); p(I.linen, bx(0.36, 0.01, 0.28), -0.2, 0.78, -0.2);
      p(I.lacquer, cy(0.04, 0.03, 0.12, 10), 0, 0.84, 0);
    },
    booth(p, L) {
      p(I.leather, rb(L, 0.45, 0.6, 0.05), 0, 0.23, 0);
      p(I.leather, rb(L, 0.7, 0.18, 0.06), 0, 0.75, -0.24);
      p(I.darkWood, bx(L, 0.08, 0.66), 0, 0.04, 0.01);
    },
    stool(p) {
      p(I.black, cy(0.02, 0.02, 0.72, 8), 0, 0.36, 0);
      p(I.black, cy(0.18, 0.18, 0.015, 16), 0, 0.01, 0);
      p(I.leather, cy(0.18, 0.17, 0.06, 18), 0, 0.75, 0);
    },
    cafeBar(p, L) {                                  // стойка бариста: витрина, кофемашина, полки, меню
      p(I.darkWood, bx(L, 1.0, 0.6), 0, 0.5, 0.65);
      p(I.gold, bx(L, 0.03, 0.62), 0, 0.12, 0.66);
      p(I.marble, bx(L + 0.06, 0.05, 0.7), 0, 1.03, 0.65);
      p(I.metal, rb(0.62, 0.42, 0.45, 0.03), -L / 2 + 0.7, 1.27, 0.6);
      p(I.black, bx(0.5, 0.08, 0.12), -L / 2 + 0.7, 1.2, 0.86);
      p(I.metal, cy(0.11, 0.09, 0.3, 14), -L / 2 + 1.25, 1.2, 0.6);
      p(I.showGlass, bx(1.1, 0.45, 0.55), L / 2 - 0.75, 1.28, 0.62);
      p(I.vitrine, bx(1.06, 0.03, 0.5), L / 2 - 0.75, 1.1, 0.62);
      for (let i = 0; i < 6; i++) p(I.terracotta, cy(0.07, 0.07, 0.05, 12), L / 2 - 1.15 + i * 0.16, 1.15, 0.55 + (i % 2) * 0.15);
      p(I.lacquer, bx(L, 0.9, 0.42), 0, 0.45, -0.75);
      p(I.stone, bx(L, 0.04, 0.44), 0, 0.92, -0.75);
      [1.45, 1.85].forEach(y => p(I.darkWood, bx(L - 0.6, 0.04, 0.26), 0, y, -0.83));
      for (let i = 0; i < Math.floor(L / 0.32); i++) p(I.porcelain, cy(0.045, 0.035, 0.09, 10), -L / 2 + 0.45 + i * 0.3, 1.52, -0.83);
      p(I.menu, bx(Math.min(2.4, L - 0.8), 1.0, 0.03), 0, 2.55, -0.94);
      for (let i = 0; i < 3; i++) F.pendant(nest(p, -L / 3 + i * L / 3, 0.65, 0), 0.16, 0.9);
    },
    windowBar(p, L) {
      p(I.oakF, rb(L, 0.05, 0.45, 0.015), 0, 1.05, 0);
      for (let x = -L / 2 + 0.35; x <= L / 2 - 0.3; x += 0.8) { p(I.black, bx(0.04, 1.03, 0.04), x, 0.52, 0.12); F.stool(nest(p, x + 0.2, 0.55, 0)); }
    },
    shelfWall(p, L, goods = false) {
      p(goods ? I.lacquer : I.darkWood, bx(L, 2.4, 0.45), 0, 1.2, -0.01);
      const rows = goods ? 6 : 4, n = Math.max(2, Math.round(L / 0.42));
      for (let r = 0; r < rows; r++) {
        const y = 0.3 + r * (2.0 / rows);
        p(goods ? I.metal : I.oakF, bx(L - 0.04, 0.025, 0.42), 0, y, 0.02);
        for (let i = 0; i < n; i++) {
          if (rnd() < 0.15) continue;
          const mt = goods ? I.goods[(i + r * 3) % I.goods.length] : I.clothes[(i * 3 + r) % I.clothes.length];
          const hh = goods ? 0.16 + rnd() * 0.12 : 0.14;
          p(mt, bx(L / n - 0.06, hh, goods ? 0.22 : 0.3), -L / 2 + (L * (i + 0.5)) / n, y + 0.0125 + hh / 2, goods ? 0.08 : 0.04);
        }
      }
      if (!goods) p(I.led, bx(L - 0.1, 0.02, 0.02), 0, 2.38, 0.2);
    },
    rack(p, L = 1.5) {
      [-1, 1].forEach(s => { p(I.metal, cy(0.015, 0.015, 1.5, 8), s * L / 2, 0.75, 0); p(I.metal, bx(0.04, 0.02, 0.5), s * L / 2, 0.01, 0); });
      const rod = cy(0.012, 0.012, L, 8); rod.rotateZ(Math.PI / 2); p(I.metal, rod, 0, 1.5, 0);
      const n = Math.floor(L / 0.11);
      for (let i = 0; i < n; i++) p(I.clothes[(i * 5 + Math.floor(L * 10)) % I.clothes.length], bx(0.05, 0.85 + (i % 3) * 0.08, 0.46), -L / 2 + 0.1 + i * 0.105, 1.05 - (i % 3) * 0.04, 0);
    },
    mannequin(p, k = 0) {
      p(I.black, cy(0.16, 0.18, 0.02, 18), 0, 0.01, 0);
      p(I.metal, cy(0.012, 0.012, 0.75, 6), 0, 0.4, 0);
      p(I.clothes[k % I.clothes.length], rb(0.4, 0.62, 0.24, 0.1), 0, 1.15, 0);
      p(I.clothes[(k + 3) % I.clothes.length], rb(0.36, 0.42, 0.22, 0.08), 0, 0.72, 0);
      p(I.mannequin, sp(0.11, 12, 10), 0, 1.62, 0);
      p(I.mannequin, cy(0.04, 0.05, 0.12, 8), 0, 1.5, 0);
    },
    cash(p, L = 1.6) {
      p(I.lacquer, bx(L, 1.0, 0.6), 0, 0.5, 0);
      p(I.gold, bx(L, 0.03, 0.61), 0, 0.85, 0.005);
      p(I.stone, bx(L + 0.04, 0.04, 0.64), 0, 1.02, 0);
      p(I.black, bx(0.36, 0.26, 0.03), -L / 4, 1.27, -0.05, 0.3);
      p(I.black, cy(0.02, 0.06, 0.14, 8), -L / 4, 1.11, -0.06);
      F.plant(nest(p, L / 2 - 0.2, 0, 0), 0.4, true);
    },
    fitting(p, L = 2.2) {                            // примерочные с шторами
      const n = 2, bw = L / n;
      p(I.lacquer, bx(L, 2.3, 0.04), 0, 1.15, -0.6);
      for (let i = 0; i <= n; i++) p(I.lacquer, bx(0.04, 2.3, 1.2), -L / 2 + i * bw, 1.15, 0);
      for (let i = 0; i < n; i++) {
        p(I.green, bx(bw - 0.1, 2.1, 0.03), -L / 2 + (i + 0.5) * bw, 1.12, 0.6);
        p(I.mirror, bx(0.5, 1.4, 0.01), -L / 2 + (i + 0.5) * bw, 1.2, -0.57);
      }
    },
    displayTable(p) {
      p(I.oakF, rb(1.6, 0.06, 0.9, 0.02), 0, 0.78, 0);
      p(I.oakF, bx(1.4, 0.75, 0.7), 0, 0.38, 0);
      for (let i = 0; i < 6; i++) p(I.clothes[i % I.clothes.length], bx(0.3, 0.06 + (i % 3) * 0.05, 0.25), -0.6 + (i % 3) * 0.5, 0.84 + (i % 3) * 0.02, -0.18 + Math.floor(i / 3) * 0.36);
    },
    gondola(p, L) {                                  // двусторонний стеллаж с товарами
      p(I.lacquer, bx(L, 1.6, 0.12), 0, 0.8, 0);
      p(I.lacquer, bx(L, 0.12, 0.9), 0, 0.06, 0);
      [-1, 1].forEach(s => {
        for (let r = 0; r < 4; r++) {
          const y = 0.25 + r * 0.38;
          p(I.metal, bx(L, 0.02, 0.38), 0, y, s * 0.25);
          const n = Math.round(L / 0.24);
          for (let i = 0; i < n; i++) { const hh = 0.14 + ((i * 7 + r * 3) % 5) * 0.03; p(I.goods[(i + r * 2 + (s > 0 ? 3 : 0)) % I.goods.length], bx(0.2, hh, 0.24), -L / 2 + 0.12 + i * (L - 0.24) / Math.max(1, n - 1), y + 0.01 + hh / 2, s * 0.27); }
        }
      });
      p(I.gold, bx(L + 0.02, 0.18, 0.95), 0, 1.7, 0);
    },
    fridges(p, L) {
      p(I.lacquer, bx(L, 2.1, 0.75), 0, 1.05, 0);
      p(I.fridgeLit, bx(L - 0.1, 1.8, 0.02), 0, 1.0, 0.37);
      const n = Math.max(1, Math.round(L / 0.75));
      for (let i = 0; i <= n; i++) p(I.metal, bx(0.04, 1.85, 0.04), -L / 2 + 0.05 + (i * (L - 0.1)) / n, 1.0, 0.39);
      for (let i = 0; i < n * 5; i++) p(I.goods[i % I.goods.length], bx(0.1, 0.2, 0.08), -L / 2 + 0.2 + ((i % (n * 5)) * (L - 0.4)) / (n * 5), 0.45 + (i % 4) * 0.42, 0.26);
    },
  });

  /* ---------- Стены ---------- */
  // p1 → p2 — ось стены; openings: {s0, s1, type, swing, y0, y1}; blk — 2D-препятствия для прогулки
  function wall(B, Wl, p1, p2, th, openings, opt = {}) {
    const { inN = null, skirt = true, blk = null } = opt;
    const L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    if (L < 0.02) return;
    const dx = (p2[0] - p1[0]) / L, dz = (p2[1] - p1[1]) / L, ang = -Math.atan2(dz, dx);
    const at = s => [p1[0] + dx * s, p1[1] + dz * s];
    const piece = (s0, s1, y0, h, mt = null) => {
      const e0 = s0 <= 0.001 ? th / 2 : 0, e1 = s1 >= L - 0.001 ? th / 2 : 0;
      const a0 = s0 - e0, a1 = s1 + e1, len = a1 - a0;
      if (len < 0.01 || h < 0.005) return;
      const [cx, cz] = at((a0 + a1) / 2);
      (mt ? g => B.add(mt, g) : g => Wl.push(g))(boxAt(len, h, th, cx, y0 + h / 2, cz, ang));
      if (skirt && y0 < 0.01) B.add(I.trim, boxAt(len, 0.08, th + 0.024, cx, 0.04, cz, ang));
      if (blk && y0 < 0.6) {
        const [ax, az] = at(a0), [bx2, bz2] = at(a1), m2 = th / 2 + 0.2;
        blk.push([Math.min(ax, bx2) - (dz ? m2 : 0.05), Math.min(az, bz2) - (dx ? m2 : 0.05), Math.max(ax, bx2) + (dz ? m2 : 0.05), Math.max(az, bz2) + (dx ? m2 : 0.05)]);
      }
    };
    let s = 0;
    openings.filter(o => o.type !== 'lift' && o.s1 > 0.05 && o.s0 < L - 0.05).forEach(o => {
      const s0 = Math.max(0, o.s0), s1 = Math.min(L, o.s1), w = s1 - s0;
      if (s0 > s) piece(s, s0, 0, H);
      const [mx, mz] = at((s0 + s1) / 2);
      if (o.type === 'win') {
        const y0 = o.y0, y1 = Math.min(o.y1, H - 0.08), gh = y1 - y0;
        piece(s0, s1, 0, y0);
        piece(s0, s1, y1, H - y1);
        B.add(I.glass, boxAt(w, gh, 0.02, mx, y0 + gh / 2, mz, ang));
        B.add(I.frame, boxAt(w, 0.06, 0.08, mx, y0 + 0.03, mz, ang));
        B.add(I.frame, boxAt(w, 0.06, 0.08, mx, y1 - 0.03, mz, ang));
        const mull = Math.max(1, Math.round(w / 1.2));
        for (let i = 0; i <= mull; i++) { const [qx, qz] = at(s0 + 0.03 + (i * (w - 0.06)) / mull); B.add(I.frame, boxAt(0.06, gh, 0.08, qx, y0 + gh / 2, qz, ang)); }
        if (gh > 2.6) { B.add(I.frame, boxAt(w, 0.05, 0.07, mx, y0 + 2.6, mz, ang)); }
        if (inN && y0 > 0.3) B.add(I.trim, boxAt(w + 0.1, 0.03, 0.26, mx + inN[0] * (th / 2 + 0.06), y0 - 0.015, mz + inN[1] * (th / 2 + 0.06), ang));
      } else {
        const top = o.type === 'gap' ? 2.3 : o.type === 'gate' ? 2.6 : o.type === 'glass' ? Math.min(H - 0.3, 2.8) : 2.1;
        piece(s0, s1, top, H - top);
        if (o.type === 'door' || o.type === 'glass') {
          [s0, s1].forEach((q, i) => { const [qx, qz] = at(q + (i ? 0.035 : -0.035)); B.add(o.type === 'glass' ? I.black : I.trim, boxAt(0.07, top + 0.03, th + 0.05, qx, (top + 0.03) / 2, qz, ang)); });
          B.add(o.type === 'glass' ? I.black : I.trim, boxAt(w + 0.14, 0.07, th + 0.05, mx, top + 0.035, mz, ang));
          if (o.swing) {
            // входная (o.leaf) — закрыта: в прогулке не загораживает обзор ни в квартире, ни в подъезде
            // o.end — петли в конце проёма; двери санузлов распахнуты почти до стены, чтобы не перегораживать прихожую
            const al = o.leaf ? 0 : ((o.type === 'glass' ? 70 : o.bath ? 160 : 92) * Math.PI) / 180, lw = w - 0.03, hd = o.end ? -1 : 1;
            const ddx = Math.cos(al) * dx * hd + Math.sin(al) * o.swing[0], ddz = Math.cos(al) * dz * hd + Math.sin(al) * o.swing[1];
            const out = o.bath ? th / 2 + 0.03 : 0;
            const th2 = Math.atan2(-ddz, ddx), [hx0, hz0] = at(o.end ? s1 - 0.01 : s0 + 0.01), hx = hx0 + o.swing[0] * out, hz = hz0 + o.swing[1] * out;
            const leaf = new THREE.BoxGeometry(lw, top - 0.05, 0.04).translate(lw / 2, (top - 0.05) / 2 + 0.01, 0).rotateY(th2).translate(hx, 0, hz);
            B.add(o.type === 'glass' ? I.showGlass : o.leaf || I.lacquer, leaf);
            B.add(I.metal, boxAt(0.12, 0.02, 0.1, hx + ddx * (lw - 0.08), 1.0, hz + ddz * (lw - 0.08), th2));
          }
        }
      }
      s = s1;
    });
    if (s < L) piece(s, L, 0, H);
  }

  /* ---------- Система координат помещения и «слоты» у стен ---------- */
  let FURN = [];
  let FK = 1;                    // масштаб мебели: 1 — магазины, 0,85 — квартиры (просторнее при прогулке)
  const scaled = (L, rects) => {
    const k = 1 / FK;
    return [{ wins: L.wins.map(w => ({ ...w, x: w.x * k, z: w.z * k, w: w.w * k })),
      segs: L.segs.map(s => ({ ...s, at: s.at * k, s0: s.s0 * k, s1: s.s1 * k, ops: s.ops.map(o => ({ ...o, s0: o.s0 * k, s1: o.s1 * k })) })) }, rects.map(q => q.map(v => v * k))];
  };
  function roomCtx(L0, rects0) {
    const [L, rects] = FK === 1 ? [L0, rects0] : scaled(L0, rects0);
    const q = bigRect(rects), cx = (q[0] + q[2]) / 2, cz = (q[1] + q[3]) / 2;
    const onEdge = (x, z) => ((Math.abs(x - q[0]) < 0.05 || Math.abs(x - q[2]) < 0.05) && z > q[1] - 0.01 && z < q[3] + 0.01) ||
      ((Math.abs(z - q[1]) < 0.05 || Math.abs(z - q[3]) < 0.05) && x > q[0] - 0.01 && x < q[2] + 0.01);
    const ws = L.wins.filter(w => onEdge(w.x, w.z));
    const doorsQ = [];
    L.segs.forEach(s => s.ops.forEach(o => {
      if (o.type === 'win' || o.type === 'lift') return;
      const m = (o.s0 + o.s1) / 2, x = s.dir === 'h' ? m : s.at, z = s.dir === 'h' ? s.at : m;
      if (onEdge(x, z)) doorsQ.push({ x, z, s, o });
    }));
    let N;
    if (ws.length) {
      const tally = {};
      ws.forEach(w => { const k = w.nx + ',' + w.nz; tally[k] = (tally[k] || 0) + w.w; });
      N = Object.entries(tally).sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
    } else if (doorsQ.length) {
      const d = doorsQ[0];
      const ex = Math.abs(d.x - q[0]) < 0.05 ? -1 : Math.abs(d.x - q[2]) < 0.05 ? 1 : 0, ez = ex ? 0 : Math.abs(d.z - q[1]) < 0.05 ? -1 : 1;
      N = [-ex, -ez];
    } else N = [0, 1];
    const T = [N[1], -N[0]];
    const W = Math.abs(T[0]) > 0.5 ? q[2] - q[0] : q[3] - q[1], D = Math.abs(N[0]) > 0.5 ? q[2] - q[0] : q[3] - q[1];
    const w = W - 0.3 / FK, d = D - 0.3 / FK;
    const loc = (x, z) => [(x - cx) * T[0] + (z - cz) * T[1], (x - cx) * N[0] + (z - cz) * N[1]];
    const sideOf = (lx, lz) => (Math.abs(lz - D / 2) < 0.1 ? 'front' : Math.abs(lz + D / 2) < 0.1 ? 'back' : Math.abs(lx - W / 2) < 0.1 ? 'right' : Math.abs(lx + W / 2) < 0.1 ? 'left' : null);
    const span = { front: [], back: [], left: [], right: [] }, wspan = { front: [], back: [], left: [], right: [] };
    const addSpan = (store, x0, z0, x1, z1) => {
      const [ax, az] = loc(x0, z0), [bx2, bz2] = loc(x1, z1), sd = sideOf((ax + bx2) / 2, (az + bz2) / 2);
      if (!sd) return;
      const a = sd === 'front' || sd === 'back' ? [ax, bx2] : [az, bz2];
      store[sd].push([Math.min(...a), Math.max(...a)]);
    };
    doorsQ.forEach(({ s, o }) => { const pad = 0.15; if (s.dir === 'h') addSpan(span, o.s0 - pad, s.at, o.s1 + pad, s.at); else addSpan(span, s.at, o.s0 - pad, s.at, o.s1 + pad); });
    ws.forEach(wn => { const hx = wn.nz ? wn.w / 2 : 0, hz = wn.nx ? wn.w / 2 : 0; addSpan(wspan, wn.x - hx, wn.z - hz, wn.x + hx, wn.z + hz); });
    // проходы в другие части той же комнаты
    rects.forEach(o2 => {
      if (o2 === q) return;
      const ox0 = Math.max(q[0], o2[0]), ox1 = Math.min(q[2], o2[2]), oz0 = Math.max(q[1], o2[1]), oz1 = Math.min(q[3], o2[3]);
      if (Math.abs(o2[1] - q[3]) < 0.01 || Math.abs(o2[3] - q[1]) < 0.01) { if (ox1 > ox0) addSpan(span, ox0, o2[1] === q[3] ? q[3] : q[1], ox1, o2[1] === q[3] ? q[3] : q[1]); }
      else if (Math.abs(o2[0] - q[2]) < 0.01 || Math.abs(o2[2] - q[0]) < 0.01) { const xx = Math.abs(o2[0] - q[2]) < 0.01 ? q[2] : q[0]; if (oz1 > oz0) addSpan(span, xx, oz0, xx, oz1); }
    });
    const occ = { front: [], back: [], left: [], right: [] }, zones = [];
    const len = sd => (sd === 'front' || sd === 'back' ? w : d);
    const hit = (list, a, b, m = 0) => list.some(([p, q2]) => q2 > a - m && p < b + m);
    function zoneOf(sd, p, ln, dep, off = 0) {
      const [x, z] = posOf(sd, p, dep, off), along = sd === 'front' || sd === 'back';
      const hw = along ? ln / 2 : dep / 2, hd = along ? dep / 2 : ln / 2;
      return [x - hw, z - hd, x + hw, z + hd];
    }
    function posOf(sd, p, dep, off = 0) {
      return sd === 'back' ? [p, -d / 2 + dep / 2 + off] : sd === 'front' ? [p, d / 2 - dep / 2 - off] : sd === 'left' ? [-w / 2 + dep / 2 + off, p] : [w / 2 - dep / 2 - off, p];
    }
    const rotOf = sd => (sd === 'back' ? 0 : sd === 'front' ? Math.PI : sd === 'left' ? Math.PI / 2 : -Math.PI / 2);
    const zoneHit = (z) => zones.some(o2 => o2[2] > z[0] + 0.02 && o2[0] < z[2] - 0.02 && o2[3] > z[1] + 0.02 && o2[1] < z[3] - 0.02);
    // свободное место у стены: длина ln, глубина dep; {win} — окна тоже мешают (высокая мебель)
    function slot(ln, dep, sides, o = {}) {
      for (const sd of sides) {
        const S = len(sd);
        if (ln > S + 0.01) continue;
        const cands = [];
        for (let p = -S / 2 + ln / 2; p <= S / 2 - ln / 2 + 1e-6; p += 0.05) cands.push(p);
        const target = o.near ?? 0;
        cands.sort((a, b) => Math.abs(a - target) - Math.abs(b - target));
        for (const p of cands) {
          if (hit(span[sd], p - ln / 2, p + ln / 2, 0.05)) continue;
          if (o.win && hit(wspan[sd], p - ln / 2, p + ln / 2, 0.05)) continue;
          if (hit(occ[sd], p - ln / 2, p + ln / 2)) continue;
          const z = zoneOf(sd, p, ln, dep);
          if (zoneHit(z)) continue;
          // {avoid}: не ближе avoid м к входу в помещение (шкаф у самой двери загораживает проход и вид)
          if (o.avoid && doorsQ.some(dq => { if (dq.o.type !== 'door') return false; const [a, b] = loc(dq.x, dq.z); return Math.hypot(Math.max(z[0] - a, 0, a - z[2]), Math.max(z[1] - b, 0, b - z[3])) < o.avoid; })) continue;
          occ[sd].push([p - ln / 2, p + ln / 2]);
          zones.push(z);
          return { side: sd, p, ln, dep };
        }
      }
      return null;
    }
    const doorsLocal = doorsQ.map(dq => loc(dq.x, dq.z));
    // под распахнутой в комнату дверью и у вентшахты мебель не ставим
    const zadd = (x0, z0, x1, z1) => { const [a0, b0] = loc(x0, z0), [a1, b1] = loc(x1, z1); zones.push([Math.min(a0, a1), Math.min(b0, b1), Math.max(a0, a1), Math.max(b0, b1)]); };
    doorsQ.forEach(({ x, z, s, o }) => {
      if (o.type !== 'door' || !o.swing || o.bath) return;
      const L2 = o.s1 - o.s0, ix = x + o.swing[0] * 0.3 / FK, iz = z + o.swing[1] * 0.3 / FK;
      if (ix < q[0] || ix > q[2] || iz < q[1] || iz > q[3]) return;
      const hc = o.end ? o.s1 : o.s0, t2 = o.end ? -1 : 1;
      if (s.dir === 'h') zadd(hc - t2 * 0.08, z, hc + t2 * L2, z + o.swing[1] * L2); else zadd(x, hc - t2 * 0.08, x + o.swing[0] * L2, hc + t2 * L2);
    });
    L.segs.forEach(s => {
      if (!s.duct) return;
      const m = (s.s0 + s.s1) / 2, x = s.dir === 'v' ? s.at : m, z = s.dir === 'v' ? m : s.at;
      if (x < q[0] || x > q[2] || z < q[1] || z > q[3]) return;
      if (s.dir === 'v') { const e = s.at - q[0] < q[2] - s.at ? q[0] : q[2]; zadd(e, s.s0, s.at, s.s1); } else { const e = s.at - q[1] < q[3] - s.at ? q[1] : q[3]; zadd(s.s0, e, s.s1, s.at); }
    });
    const nearDoor = (x, z, r2 = 1.3) => doorsLocal.some(([a, b]) => Math.hypot(a - x, b - z) < r2);
    return { base: zones.length, q, c: [cx, cz], T, N, W, D, w, d, span, wspan, occ, zones, slot, posOf, rotOf, zoneHit, nearDoor, hasWin: ws.length > 0, area: W * D * FK * FK, rw: W * FK, rd: D * FK };
  }
  function placer(B, X) {
    const yaw = -Math.atan2(X.T[1], X.T[0]);
    return (mt, geo, lx, ly, lz, prot = 0) => {
      geo.rotateY(yaw + prot);
      geo.translate(X.c[0] + X.T[0] * lx + X.N[0] * lz, ly, X.c[1] + X.T[1] * lx + X.N[1] * lz);
      if (FK !== 1) geo.scale(FK, FK, FK);
      B.add(mt, geo);
    };
  }

  /* ---------- Обстановка квартир ---------- */
  function furnish(B, L, room) {
    const X = roomCtx(L, room.rects), p = placer(B, X), { w, d } = X;
    const o = (x, z, rot, fn) => fn(nest(p, x, z, rot));
    const put = (s, fn, off = 0, dp = s.dep, along = s.p) => { const [x, z] = X.posOf(s.side, along, dp, off); o(x, z, X.rotOf(s.side), fn); return [x, z]; };
    const spots = [];
    if (w < 0.6 || d < 0.6) return spots;
    const curtains = () => ['front', 'left', 'right', 'back'].forEach(sd => X.wspan[sd].forEach(([a, b]) => { const [x, z] = X.posOf(sd, (a + b) / 2, 0.1); o(x, z, X.rotOf(sd), q => F.curtains(q, b - a + 0.3)); }));
    const corner = (fn, r = 0.5) => {
      for (const [x, z] of [[w / 2 - r / 2, d / 2 - r / 2], [-w / 2 + r / 2, d / 2 - r / 2], [w / 2 - r / 2, -d / 2 + r / 2], [-w / 2 + r / 2, -d / 2 + r / 2]]) {
        const zn = [x - r / 2, z - r / 2, x + r / 2, z + r / 2];
        if (X.zoneHit(zn) || X.nearDoor(x, z, 1.0)) continue;
        X.zones.push(zn); o(x, z, 0, fn); return true;
      }
      return false;
    };
    const opp = { left: 'right', right: 'left', back: 'front', front: 'back' };
    switch (room.type) {
      case 'living': {
        const sl = Math.max(1.6, Math.min(2.2, Math.max(w, d) - 2.6));
        const s = X.slot(sl + 0.6, 0.95, d >= w ? ['left', 'right', 'back'] : ['back', 'left', 'right'], { win: true });
        if (s) {
          const ps = s.p - 0.3;
          put(s, q => F.sofa(q, sl), 0, 0.95, ps);
          put(s, F.floorLamp, 0, 0.4, s.p + sl / 2);
          put(s, q => F.art(q, 0.9, 0.6, 0, 1.6), 0, 0.06, ps);
          const across = s.side === 'back' || s.side === 'front' ? d : w;
          if (across > 2.8) {
            const [cx, cz] = put(s, F.coffee, 1.45, 0, ps);
            put(s, q => F.rug(q, sl + 0.6, 2.0), 1.0, 0, ps);
            o(cx, cz, 0, q => F.pendant(q, 0.36, 0.65));
            X.zones.push([cx - 0.6, cz - 0.6, cx + 0.6, cz + 0.6]);
          }
          if (across > 2.85) { const t = X.slot(1.8, 0.45, [opp[s.side]], { win: true, near: ps }); if (t) put(t, F.tvUnit); }
          if (X.area > 24 && Math.max(X.rw, X.rd) > 5.7) {
            const along = s.side === 'back' || s.side === 'front' ? [0, -s.p] : [-s.p * 0.2, (ps > 0 ? -1 : 1) * (d / 2 - 1.25)];
            const [dx2, dz2] = along, zn = [dx2 - 1.1, dz2 - 0.9, dx2 + 1.1, dz2 + 0.9];
            if (!X.zoneHit(zn) && !X.nearDoor(dx2, dz2, 1.2)) { X.zones.push(zn); o(dx2, dz2, s.side === 'left' || s.side === 'right' ? 0 : Math.PI / 2, q => F.dining(q, 1.2, 0.8, 4)); }
          }
        }
        corner(q => F.plant(q, 0.95), 0.95);             // с запасом: листья не проходят сквозь стену
        curtains();
        spots.push([-w / 4, -d / 4], [w / 4, -d / 4], [-w / 4, d / 4], [w / 4, d / 4]);
        break;
      }
      case 'bed': {
        let s = null, bw = 1.6;
        for (const b of [1.6, 1.4, 1.2, 0.9]) { s = X.slot(b + 0.95, 2.2, ['back', 'left', 'right'], { win: true }); if (s) { bw = b; s.ns = true; break; } }
        if (!s) for (const b of [1.4, 1.2, 0.9]) { s = X.slot(b + 0.12, 2.2, ['back', 'left', 'right', 'front'], {}); if (s) { bw = b; break; } }
        if (s) {
          const [bx2, bz2] = put(s, q => F.bed(q, bw), 0, 2.2);
          if (s.ns) [-1, 1].forEach(k => put(s, F.nightstand, 0, 0.38, s.p + k * (bw / 2 + 0.25)));
          put(s, q => F.art(q, Math.min(1.1, bw), 0.6, 1, 1.5), 0, 0.06);
          o(bx2, bz2, 0, q => F.pendant(q, 0.3, 0.55));
        }
        for (const ln of [1.8, 1.4, 1.0]) { const t = X.slot(ln, 0.6, ['left', 'right', 'back', 'front'], { win: true }); if (t) { put(t, q => F.wardrobe(q, ln)); break; } }
        corner(q => F.plant(q, 0.9, true));
        curtains();
        spots.push([-w / 4, -d / 4], [w / 4, d / 4]);
        break;
      }
      case 'kitchen': {
        let s = null, kl = 0;
        for (const win of [true, false]) { for (const k of [3.0, 2.6, 2.2, 1.8, 1.4]) { s = X.slot(k + 0.66, 0.62, ['left', 'right', 'back', 'front'], { win }); if (s) { kl = k; break; } } if (s) break; }
        if (s) {
          put(s, q => F.kitchen(q, kl), 0, 0.62, s.p - 0.33);
          put(s, F.fridge, 0, 0.66, s.p + kl / 2);
          const across = s.side === 'back' || s.side === 'front' ? d : w;
          if (across > 2.2) {
            const [x, z] = X.posOf(s.side, s.p * 0.4, 0, Math.min(across - 0.75, 0.62 + 0.9 + 0.5));
            const zn = [x - 0.9, z - 0.8, x + 0.9, z + 0.8];
            if (!X.zoneHit(zn)) { X.zones.push(zn); o(x, z, X.rotOf(s.side), q => F.dining(q, 1.1, 0.75, across * FK > 3.2 && Math.min(X.rw, X.rd) > 3.2 ? 4 : 2)); }
          }
        }
        curtains();
        spots.push([0, -d / 4], [0, d / 4]);
        break;
      }
      case 'ward': {
        // гардеробная: один шкаф у дальней от двери стены (front), по бокам — открытые полочки, посередине проход
        const far = X.W <= X.D ? 'front' : 'right', sides = far === 'front' ? ['left', 'right'] : ['back', 'front'];
        const across = far === 'front' ? w : d, deep = far === 'front' ? d : w;
        let wd = 0;
        for (const ln of [Math.min(2.2, across), 1.8, 1.4, 1.0, 0.8]) { const t = X.slot(ln, 0.6, [far], {}); if (t) { put(t, q => F.wardrobe(q, ln)); wd = 0.6; break; } }
        // полки вдоль боковых стен: от двери до шкафа, если проход между ними остаётся ≥ 0,65 м
        const sl = deep - wd - 0.1, sd = 0.3;
        if (sl >= 0.6 && across - 2 * sd >= 0.65) {
          const at = (far === 'front' || far === 'right' ? -1 : 1) * (wd + 0.1) / 2;
          for (const s of sides) { const t = X.slot(sl, sd, [s], { near: at }); if (t) put(t, q => F.openShelves(q, sl)); }
        }
        spots.push([0, 0]);
        break;
      }
      case 'hall': {
        // прихожая свободная: только лавка с вешалкой — шкаф и цветы у входа делали квартиру тесной
        const narrow = Math.min(X.rw, X.rd);
        if (narrow >= 1.69) { const t = X.slot(0.9, 0.36, ['left', 'right', 'back', 'front'], {}); if (t) put(t, q => F.shoeBench(q, 0.9)); }
        spots.push([0, 0]);
        break;
      }
      case 'bath': {
        // плитка и сантехника — fixtures(), точно по чертежу
        spots.push([0, 0]);
        break;
      }
      case 'loggia': case 'mk':                       // балкон свободный: кресло и растение в дальнем от двери углу — fixtures()
        spots.push([0, 0]);
        break;
    }
    // места, занятые мебелью (метры этажа): прогулка не начинается внутри дивана
    X.zones.slice(X.base).forEach(([x0, z0, x1, z1]) => {
      const P = [[x0, z0], [x1, z1]].map(([x, z]) => [(X.c[0] + X.T[0] * x + X.N[0] * z) * FK, (X.c[1] + X.T[1] * x + X.N[1] * z) * FK]);
      FURN.push([Math.min(P[0][0], P[1][0]), Math.min(P[0][1], P[1][1]), Math.max(P[0][0], P[1][0]), Math.max(P[0][1], P[1][1])]);
    });
    return spots.map(([x, z]) => [(X.c[0] + X.T[0] * x + X.N[0] * z) * FK, (X.c[1] + X.T[1] * x + X.N[1] * z) * FK]);
  }

  /* ---------- Сантехника и балконы: места с чертежа (js/data.js → fix), размеры настоящие ---------- */
  function bathTiles(B, L, u) {
    L.cells.forEach((c, ci) => {
      if (c.type !== 'bath' || c.unit !== u.idx) return;
      const cx = (c.r[0] + c.r[2]) / 2, cz = (c.r[1] + c.r[3]) / 2, top = L.H - 0.02, k = 1 / TILEW_M;
      L.segs.forEach(sg => {
        if (sg.a !== ci && sg.b !== ci) return;
        const h = sg.dir === 'h', sd = Math.sign((h ? cz : cx) - sg.at) || 1, at = sg.at + sd * (sg.th / 2 + 0.006);   // лицо стены — по её толщине
        const tile = (p0, p1, y0, y1) => {
          if (p1 - p0 < 0.02) return;
          const L2 = p1 - p0, geo = h ? bx(L2, y1 - y0, 0.012) : bx(0.012, y1 - y0, L2), uv = geo.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * L2 + p0) * k, (uv.getY(i) * (y1 - y0) + y0) * k);   // плитка настоящего размера
          geo.translate(h ? (p0 + p1) / 2 : at, (y0 + y1) / 2, h ? at : (p0 + p1) / 2);
          B.add(I.tileW, geo);
        };
        let p = sg.s0;
        sg.ops.forEach(o => { tile(p, o.s0 - 0.08, 0, top); tile(o.s0 - 0.08, o.s1 + 0.08, 2.19, top); p = o.s1 + 0.08; });
        tile(p, sg.s1, 0, top);
      });
    });
  }
  function fixtures(B, L, u) {
    bathTiles(B, L, u);
    const ROT = { d: 0, u: Math.PI, r: Math.PI / 2, l: -Math.PI / 2 };
    const pw = (mt, geo, x, y, z, prot = 0) => { geo.rotateY(prot); geo.translate(x, y, z); B.add(mt, geo); };
    (u.fix || []).forEach(([k, x, z, dir, len]) => {
      const fn = { tub: q => F.bathtub(q, len), sink: q => F.sink(q, len), toilet: F.wc, arm: q => F.armchair(nest(q, 0, 0.4, 0)), dine: q => F.dining(q, 1.1, 0.72, 4), plant: q => F.plant(q, 0.75, true), ac: F.ac }[k];
      if (fn) fn(nest(pw, x, z, ROT[dir]));
    });
  }

  /* ---------- Обстановка по 3D-планировкам застройщика (js/plan3d.js) ---------- */
  const DIR = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
  const DEPTH = { sofa: 0.95, corner: 0.95, tv: 0.45, bed: 2.2, ns: 0.42, desk: 0.6, ward: 0.6, shelf: 0.36, kit: 0.62, fridge: 0.66, toilet: 0.66, vanity: 0.48, tub: 0.78, washer: 0.62, bench: 0.36 };
  const unionBox = rs => [Math.min(...rs.map(q => q[0])), Math.min(...rs.map(q => q[1])), Math.max(...rs.map(q => q[2])), Math.max(...rs.map(q => q[3]))];
  function planRooms(u) {
    const spec = PLAN3D[u.type];
    if (!spec) return null;
    const seen = {};
    return { spec, rooms: u.roomList.map(r => { const key = seen[r.name] ? r.name + '#2' : r.name; seen[r.name] = 1; return { r, key, box: spec.rooms[key], bb: unionBox(r.rects) }; }) };
  }
  function furnishPlan(B, L, u, P) {
    const spots = [];
    const flip = !!P.spec.m !== (u.tower === 'B');      // блок Б — зеркало блока А
    const pw = (mt, geo, x, y, z, prot = 0) => { geo.rotateY(prot); geo.translate(x, y, z); B.add(mt, geo); };
    const rooms = P.rooms.filter(x => x.box);
    rooms.forEach(({ r }) => {
      // шторы на окнах и плитка в санузлах — как в автоматической обстановке
      const X = roomCtx(L, r.rects), p = placer(B, X), o = (x, z, rot, fn) => fn(nest(p, x, z, rot));
      ['front', 'left', 'right', 'back'].forEach(sd => X.wspan[sd].forEach(([a, b]) => { const [x, z] = X.posOf(sd, (a + b) / 2, 0.1); o(x, z, X.rotOf(sd), q => F.curtains(q, b - a + 0.3)); }));
      if (r.type === 'bath') ['back', 'left', 'right', 'front'].forEach(sd => {
        if (X.span[sd].length) return;
        const ln = sd === 'front' || sd === 'back' ? X.W - 0.2 : X.D - 0.2;
        const [x, z] = X.posOf(sd, 0, 0.012, -0.09);
        p(I.tileW, sd === 'front' || sd === 'back' ? bx(ln, 2.2, 0.012) : bx(0.012, 2.2, ln), x, 1.1, z);
      });
      r.rects.forEach(q => spots.push([(q[0] + q[2]) / 2, (q[1] + q[3]) / 2]));
    });
    P.spec.items.forEach(it => {
      const [kind, px, py] = it;
      // помещение — самый маленький прямоугольник рендера, где лежит точка
      const room = rooms.filter(x => px >= x.box[0] && px <= x.box[2] && py >= x.box[1] && py <= x.box[3])
        .sort((a, b) => (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]) - (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]))[0];
      if (!room) return;
      const { box, bb, r } = room, W = bb[2] - bb[0], D = bb[3] - bb[1];
      const sx = W / (box[2] - box[0]), sy = D / (box[3] - box[1]);
      const fu = (px - box[0]) / (box[2] - box[0]);
      let X = flip ? bb[2] - fu * W : bb[0] + fu * W, Z = bb[1] + (py - box[1]) * sy;
      const face = typeof it[3] === 'string' ? it[3] : null;
      const [rx, ry] = face ? DIR[face] : [0, 1];
      const dx = flip ? -rx : rx, dz = ry, rot = Math.atan2(dx, dz);
      const along = face === 'l' || face === 'r' ? sy : sx, across = face === 'l' || face === 'r' ? sx : sy;
      const lenM = typeof it[4] === 'number' && kind !== 'bed' && kind !== 'rdin' ? it[4] * along : 0;
      // прижать к стене за спиной (и не вылезти вдоль неё)
      const dep = DEPTH[kind];
      if (dep && face) {
        const q = r.rects.find(q2 => X >= q2[0] - 0.05 && X <= q2[2] + 0.05 && Z >= q2[1] - 0.05 && Z <= q2[3] + 0.05) || bigRect(r.rects);
        if (dz < -0.5 && Math.abs(Z - (q[3] - dep / 2)) < 0.8) Z = q[3] - dep / 2 - 0.01;
        if (dz > 0.5 && Math.abs(Z - (q[1] + dep / 2)) < 0.8) Z = q[1] + dep / 2 + 0.01;
        if (dx < -0.5 && Math.abs(X - (q[2] - dep / 2)) < 0.8) X = q[2] - dep / 2 - 0.01;
        if (dx > 0.5 && Math.abs(X - (q[0] + dep / 2)) < 0.8) X = q[0] + dep / 2 + 0.01;
        const half = (lenM || (kind === 'bed' ? (it[4] || 1.6) + 0.12 : 0.5)) / 2 + 0.02;
        if (Math.abs(dz) > 0.5) X = Math.max(q[0] + half, Math.min(q[2] - half, X));
        else Z = Math.max(q[1] + half, Math.min(q[3] - half, Z));
      }
      const at = (fn, rr = rot) => fn(nest(pw, X, Z, rr));
      switch (kind) {
        case 'sofa': at(q => F.sofa(q, lenM)); break;
        case 'corner': {
          const [ex, ez] = DIR[it[6]], ewx = flip ? -ex : ex;
          const side = Math.sign(ewx * Math.cos(rot) - ez * Math.sin(rot)) || 1;   // локальная ось x мебели в мире: (cos, −sin)
          at(q => F.cornerSofa(q, lenM, it[5] * across, side));
          break;
        }
        case 'arm': at(F.armchair); break;
        case 'coffee': at(F.coffee); at(q => F.pendant(q, 0.36, 0.65)); break;
        case 'side': at(q => F.roundTable(q, 0.28, 0.5)); break;
        case 'rug': at(q => F.rug(q, it[3] * sx, it[4] * sy), 0); break;
        case 'tv': at(q => F.tvUnit(q, Math.max(1.0, lenM))); break;
        case 'bed': at(q => F.bed(q, it[4] || 1.6)); at(q => F.pendant(q, 0.3, 0.55)); break;
        case 'ns': at(F.nightstand); break;
        case 'desk': at(F.desk); break;
        case 'ward': at(q => F.wardrobe(q, Math.max(0.5, lenM))); break;
        case 'shelf': at(q => F.bookshelf(q, Math.max(0.6, lenM))); break;
        case 'kit': at(q => F.kitchen(q, Math.max(0.9, lenM))); break;
        case 'fridge': at(F.fridge); break;
        case 'din': at(q => F.tableAt(q, it[4] * along, Math.max(0.7, it[5] * across), it[6], it[7])); break;
        case 'rdin': at(q => F.roundDining(q, Math.max(0.45, it[3] * sx), it[4]), 0); break;
        case 'toilet': at(F.toilet); break;
        case 'vanity': at(q => F.vanity(q, 0.6)); break;
        case 'tub': at(q => F.tub(nest(q, 0, 0, Math.PI / 2), Math.max(1.4, lenM))); break;
        case 'shower': {
          // стекло — к середине санузла
          const cx = (bb[0] + bb[2]) / 2, cz = (bb[1] + bb[3]) / 2;
          at(q => F.shower(q, 0.85), Math.atan2(cx - X, cz - Z) - Math.PI / 4);
          break;
        }
        case 'washer': at(F.washer); break;
        case 'bench': at(q => F.shoeBench(q, Math.max(0.6, lenM))); break;
        case 'plant': at(q => F.plant(q, 1)); break;
      }
    });
    return spots;
  }

  /* ---------- Обстановка кафе, ресторанов и магазинов ---------- */
  function fitOut(B, L, u, fit) {
    const X = roomCtx(L, u.rects), p = placer(B, X), { w, d } = X;
    const o = (x, z, rot, fn) => fn(nest(p, x, z, rot));
    const put = (s, fn, off = 0, dp = s.dep, along = s.p) => { const [x, z] = X.posOf(s.side, along, dp, off); o(x, z, X.rotOf(s.side), fn); return [x, z]; };
    const back3 = ['back', 'left', 'right'];
    // сетка столов / стоек в свободной середине
    const grid = (sx, sz, r, fn) => {
      for (let z = -d / 2 + sz / 2 + 0.4; z <= d / 2 - sz / 2 - 0.3; z += sz) for (let x = -w / 2 + sx / 2 + 0.4; x <= w / 2 - sx / 2 - 0.3; x += sx) {
        const zn = [x - r, z - r, x + r, z + r];
        if (X.zoneHit(zn) || X.nearDoor(x, z, 1.6)) continue;
        X.zones.push(zn); fn(x, z);
      }
    };
    const plants = n => { let k = 0; for (const [x, z] of [[w / 2 - 0.4, d / 2 - 0.4], [-w / 2 + 0.4, d / 2 - 0.4], [w / 2 - 0.4, -d / 2 + 0.4], [-w / 2 + 0.4, -d / 2 + 0.4]]) { if (k >= n) break; const zn = [x - 0.35, z - 0.35, x + 0.35, z + 0.35]; if (X.zoneHit(zn) || X.nearDoor(x, z, 1.2)) continue; X.zones.push(zn); o(x, z, 0, q => F.plant(q, 1.3)); k++; } };
    if (fit === 'cafe' || fit === 'rest') {
      const cl = Math.min(fit === 'cafe' ? 5.5 : 3.6, Math.max(w, d) - 1.6);
      const s = X.slot(cl, 2.0, back3, { win: true });
      if (s) put(s, q => F.cafeBar(q, cl), 0, 2.0);
      if (X.hasWin) { const t = X.slot(Math.min(4.2, w - 2.2), 1.2, ['front'], {}); if (t) put(t, q => F.windowBar(q, t.ln), 0, 0.45); }
      if (fit === 'rest') { for (let i = 0; i < 2; i++) { const b = X.slot(2.8, 0.7, ['left', 'right'], { win: true }); if (b) { put(b, q => F.booth(q, 2.8)); const [x, z] = X.posOf(b.side, b.p, 0, 1.05); o(x, z, X.rotOf(b.side), q => { q(I.darkWood, rb(2.0, 0.05, 0.7, 0.015), 0, 0.75, 0); q(I.black, bx(0.08, 0.72, 0.5), 0, 0.36, 0); F.pendant(q, 0.3, 1.2); }); X.zones.push([x - 1.1, z - 1.1, x + 1.1, z + 1.1]); } } }
      grid(fit === 'cafe' ? 2.1 : 2.7, fit === 'cafe' ? 2.0 : 2.5, fit === 'cafe' ? 0.75 : 1.05, (x, z) => { o(x, z, 0, fit === 'cafe' ? q => F.cafeTable(q, (Math.round(x + z) & 1) ? 2 : 4) : F.restTable); o(x, z, 0, q => F.pendant(q, fit === 'cafe' ? 0.22 : 0.4, fit === 'cafe' ? 1.3 : 1.15)); });
      plants(3);
    } else if (fit === 'fashion') {
      const c = X.slot(1.8, 0.8, back3, { win: true }); if (c) put(c, q => F.cash(q, 1.8));
      const f2 = X.slot(2.2, 1.3, back3, { win: true }); if (f2) put(f2, q => F.fitting(q, 2.2), 0, 1.3);
      for (let i = 0; i < 8; i++) { const t = X.slot(2.4, 0.5, back3, { win: true }) || X.slot(1.6, 0.5, back3, { win: true }); if (!t) break; put(t, q => F.shelfWall(q, t.ln), 0, 0.45); }
      if (X.hasWin) [-1, 0, 1].forEach(k => { const x = k * Math.min(2.2, w / 4), z = d / 2 - 1.1, zn = [x - 0.4, z - 0.4, x + 0.4, z + 0.4]; if (!X.zoneHit(zn) && !X.nearDoor(x, z, 1.2)) { X.zones.push(zn); o(x, z, Math.PI + k * 0.25, q => F.mannequin(q, k + 2)); } });
      { const x = 0, z = d / 2 - 2.8, zn = [x - 1.0, z - 0.6, x + 1.0, z + 0.6]; if (d > 7 && !X.zoneHit(zn) && !X.nearDoor(x, z)) { X.zones.push(zn); o(x, z, 0, F.displayTable); } }
      grid(2.4, 2.2, 0.9, (x, z) => o(x, z, (Math.round(x * 3) & 1) * Math.PI / 2, q => F.rack(q, 1.5)));
      plants(2);
    } else if (fit === 'market') {
      const fl = Math.min(6, Math.max(w, d) - 2.0), s = X.slot(fl, 0.8, back3, { win: true }); if (s) put(s, q => F.fridges(q, fl));
      { const x = -w / 2 + 1.3, z = d / 2 - 1.7, zn = [x - 0.9, z - 0.5, x + 0.9, z + 0.5]; if (!X.zoneHit(zn) && !X.nearDoor(x, z, 1.0)) { X.zones.push(zn); o(x, z, 0, q => F.cash(q, 1.6)); } else { const c = X.slot(1.6, 0.8, back3, { win: true }); if (c) put(c, q => F.cash(q, 1.6)); } }
      for (let i = 0; i < 6; i++) { const t = X.slot(2.4, 0.5, ['left', 'right'], { win: true }); if (!t) break; put(t, q => F.shelfWall(q, 2.4, true), 0, 0.45); }
      const gl = Math.max(2, Math.min(7, d - 5.2));
      for (let x = -w / 2 + 1.9; x <= w / 2 - 1.9; x += 2.1) {
        const z = -0.4, zn = [x - 0.5, z - gl / 2, x + 0.5, z + gl / 2];
        if (X.zoneHit(zn) || X.nearDoor(x, z, 1.4)) continue;
        X.zones.push(zn); o(x, z, Math.PI / 2, q => F.gondola(q, gl));
      }
      plants(1);
    }
    const spots = [];
    u.rects.forEach(([x0, z0, x1, z1]) => { for (let x = x0 + 1.2; x < x1 - 0.6; x += 2.4) for (let z = z0 + 1.2; z < z1 - 0.6; z += 2.4) spots.push([x, z]); });
    return spots;
  }

  /* ---------- Лестница ---------- */
  function stairs(B, c) {
    const [x0, z0, x1, z1] = c.r, wdt = x1 - x0, dpt = z1 - z0, n = 11, rise = H / 2 / n, run = Math.min(0.28, (dpt - 2.4) / n);
    const fw = wdt / 2 - 0.1, land = 1.2;
    for (let i = 0; i < n; i++) {
      B.add(I.concrete, boxAt(fw, rise * (i + 1), run, x0 + 0.05 + fw / 2, rise * (i + 1) / 2, z1 - land - run * (i + 0.5)));
      B.add(I.concrete, boxAt(fw, rise * (i + 1), run, x1 - 0.05 - fw / 2, H / 2 + rise * (i + 1) / 2, z0 + land + run * (i + 0.5)));
    }
    B.add(I.concrete, boxAt(wdt - 0.1, 0.2, land, (x0 + x1) / 2, H / 2 - 0.1, z0 + land / 2 + 0.05));
    B.add(I.metal, boxAt(0.04, 0.04, n * run, (x0 + x1) / 2, H / 2 + 0.9, (z0 + z1) / 2));
  }

  /* ---------- Без мерцания: детали чуть внутрь своих границ ---------- */
  // Мебель, плинтусы, рамы и двери собраны из коробок «впритык»: грани разных деталей лежат в одной плоскости
  // (плинтус торцом выходит заподлицо с соседней стеной, бок шкафа — со стеной, фасад — с корпусом), и видеокарта
  // не может решить, какая ближе, — они мерцают (z-fighting). Каждая деталь сжимается к своему центру на 0,5–5 мм,
  // у каждого материала свой отступ — совпадавшие грани расходятся. Миллиметр глазу не виден.
  // Стены, полы и перекрытия не трогаем: у них грани одного материала совпадают без мерцания.
  const NO_INSET = () => new Set([I.wall, I.slab, I.oak, I.tile, I.granite]);
  function insetParts(B) {
    const skip = NO_INSET(), box = new THREE.Box3(), c = new THREE.Vector3(), s = new THREE.Vector3();
    let k = 0;
    for (const [mt, list] of B.m) {
      if (skip.has(mt)) continue;
      const eps = 0.0005 + (k++) * 0.0001;                  // у каждого материала свой отступ (0,5 мм + 0,1 мм × номер)
      list.forEach(geo => {
        box.setFromBufferAttribute(geo.attributes.position);
        box.getCenter(c); box.getSize(s);
        const f = v => (v > 1e-4 ? Math.max(0.7, (v - 2 * Math.min(eps, v * 0.15)) / v) : 1);
        const fx = f(s.x), fy = f(s.y), fz = f(s.z);
        if (fx === 1 && fy === 1 && fz === 1) return;
        geo.translate(-c.x, -c.y, -c.z); geo.scale(fx, fy, fz); geo.translate(c.x, c.y, c.z);
      });
    }
  }

  /* ---------- Шаблон этажа ---------- */
  function buildTemplate(tid, kind, STATUS_COL) {
    const L = R.LAYOUTS[tid + kind], t = R.tower(tid);
    H = L.H; FURN = [];
    const g = new THREE.Group(), B = new Bucket(), Wl = [], CB = new Bucket(), spots = [], blockers = [];
    const res = R.isRes(kind);
    const units = res ? L.units : R.byFloor(tid, kind === 'park' ? -1 : +kind.slice(3));      // res — по проекту, res2 — с новой 55 м²
    [...t.foot, ...(res && t.logg ? t.logg : [])].forEach(([x0, z0, x1, z1]) => B.add(kind === 'park' ? I.concrete : I.slab, boxAt(x1 - x0 + 0.3, 0.3, z1 - z0 + 0.3, (x0 + x1) / 2, -0.15, (z0 + z1) / 2)));
    const FLOOR = { hall: I.oak, living: I.oak, bed: I.oak, mk: I.tile, loggia: I.tile, ward: I.oak, kitchen: I.tile, bath: I.tile, corr: I.granite, vest: I.granite, shop: I.granite, tech: I.concrete, store: I.concrete, aisle: I.concrete, bay: I.concrete };
    L.cells.forEach(c => {
      const [x0, z0, x1, z1] = c.r;
      if (c.type === 'lift' || c.type === 'shaft') { B.add(I.core, boxAt(x1 - x0 - 0.1, H, z1 - z0 - 0.1, (x0 + x1) / 2, H / 2, (z0 + z1) / 2)); return; }
      if (c.type === 'stair') { B.add(I.concrete, flat(RP(c.r), 0.02)); stairs(B, c); return; }
      let mt = FLOOR[c.type] || I.oak;
      if (c.type === 'shop') { const u = units[c.unit]; mt = u && (u.fit === 'cafe' || u.fit === 'rest') ? I.oak : I.granite; }
      B.add(mt, flat(RP(c.r), 0.03));
    });
    // стены
    L.segs.forEach(s => {
      const p1 = s.dir === 'h' ? [s.s0, s.at] : [s.at, s.s0], p2 = s.dir === 'h' ? [s.s1, s.at] : [s.at, s.s1];
      const inN = s.cls === 'ext' ? (s.dir === 'h' ? [0, -s.out] : [-s.out, 0]) : null;
      const ops = s.ops.map(o => ({ ...o, s0: o.s0 - s.s0, s1: o.s1 - s.s0, leaf: o.type === 'door' && L.cells[s.a] && (s.b < 0 || L.cells[s.b].unit === 'c' || L.cells[s.a].unit === 'c') ? I.walnut : null }));
      wall(B, Wl, p1, p2, s.th, ops, { inN, skirt: kind !== 'park', blk: blockers });
      s.ops.forEach(o => {
        if (o.type !== 'lift') return;
        const m = (o.s0 + o.s1) / 2, off = s.th / 2 + 0.015, sg = -o.swing[0] - o.swing[1];
        const x = s.dir === 'h' ? m : s.at + sg * off, z = s.dir === 'h' ? s.at + sg * off : m;
        const wx = s.dir === 'h' ? o.s1 - o.s0 : 0.03, wz = s.dir === 'h' ? 0.03 : o.s1 - o.s0;
        B.add(I.steelDoor, boxAt(wx, 2.1, wz, x, 1.05, z));
        B.add(I.black, boxAt(s.dir === 'h' ? 0.006 : 0.035, 2.1, s.dir === 'h' ? 0.035 : 0.006, x, 1.05, z));
      });
    });
    // мебель и оснащение
    if (res) { FK = 0.85; H = L.H / FK; }
    if (res) units.forEach(u => {
      // типы квартир с 3D-планировкой застройщика — мебель как на ней, остальные помещения — автоматически
      const P = planRooms(u);
      u.roomList.forEach((r, i) => { if (!(P && P.rooms[i].box)) spots.push(...furnish(B, L, r)); });
      if (P) spots.push(...furnishPlan(B, L, u, P));
      { const k = FK, h = H; FK = 1; H = L.H; fixtures(B, L, u); FK = k; H = h; }
    });
    else if (kind !== 'park') units.forEach(u => spots.push(...fitOut(B, L, u, u.fit)));
    FK = 1; H = L.H;
    L.cells.forEach(c => { if (c.type === 'corr' || c.type === 'vest' || c.type === 'aisle') { const [x0, z0, x1, z1] = c.r; for (let x = x0 + 1.2; x < x1 - 0.5; x += 2.6) for (let z = z0 + 1.0; z < z1 - 0.4; z += 2.6) spots.push([x, z]); } });
    Wl.forEach(x => B.add(kind === 'park' ? I.concrete : I.wall, x));
    // точки предметов (opts.props) — в список, в геометрию этажа не идут
    const props = (B.m.get(MARK) || []).map(gm => {
      const p0 = gm.attributes.position;
      const o = { k: gm.userData.prop.k, args: gm.userData.prop.args, x: p0.getX(0), y: p0.getY(0), z: p0.getZ(0), yaw: Math.atan2(-(p0.getZ(1) - p0.getZ(0)), p0.getX(1) - p0.getX(0)) };
      gm.dispose();
      return o;
    });
    B.m.delete(MARK);
    insetParts(B);
    // имена материалов = ключи словаря I: в .glb они попадают как есть и Unreal подменяет их реалистичными
    Object.entries(I).forEach(([k, mt]) => { if (Array.isArray(mt)) mt.forEach((x, i) => { if (!x.name) x.name = k + i; }); else if (mt && mt.isMaterial && !mt.name) mt.name = k; });
    B.build(g);

    // подсветка помещений
    const overlays = [];
    L.units.forEach(u => {
      const geo = mergeGeometries(u.rects.map(q => flat(RP(q), kind === 'park' ? 0.05 : 0.06)), false);
      const ov = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: STATUS_COL.free, transparent: true, opacity: 0.12, depthWrite: false, toneMapped: false }));
      ov.renderOrder = 2;
      ov.userData.idx = u.idx;
      const ly = kind === 'park' ? 0.07 : H + 0.02, pts = [];
      outline(u.rects).forEach(([x1, z1, x2, z2]) => pts.push(new THREE.Vector3(x1, ly, z1), new THREE.Vector3(x2, ly, z2)));
      const ln = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: STATUS_COL.free, transparent: true, opacity: 0.85, toneMapped: false }));
      ov.userData.line = ln;
      g.add(ov, ln);
      overlays[u.idx] = ov;
    });

    // потолок со встроенными светильниками (виден в режиме прогулки)
    L.cells.forEach(c => { if (c.type !== 'lift' && c.type !== 'shaft' && c.type !== 'stair') CB.add(I.ceil, flat(RP(c.r), H, true)); });
    spots.forEach(([x, z]) => CB.add(kind === 'park' ? I.led : I.spot, kind === 'park' ? boxAt(1.2, 0.03, 0.12, x, H - 0.02, z) : new THREE.CylinderGeometry(0.055, 0.055, 0.012, 18).translate(x, H - 0.006, z)));
    const ceiling = new THREE.Group();
    CB.build(ceiling, { cast: false });
    ceiling.visible = false;
    g.add(ceiling);
    (L.marks || []).filter(m2 => m2[0] === 'r').forEach(m2 => FURN.push(m2.slice(1, 5)));
    return { group: g, overlays, ceiling, blockers, furn: FURN, H, kind, tower: tid, props };
  }

  return { buildTemplate, I, F };
}
