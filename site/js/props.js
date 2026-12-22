/* Реалистичные объекты квартала: деревья нескольких пород, легковые машины и автобусы,
   детская площадка, скамейки, фонари, урны, беседки, спортплощадка. */
import * as THREE from '../vendor/three/three.module.min.js';
import { mergeGeometries } from '../vendor/three/addons/utils/BufferGeometryUtils.js';
import { glow, snowable } from './look.js';

const mat = o => new THREE.MeshStandardMaterial(o);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, s = 12) => new THREE.CylinderGeometry(rt, rb, h, s);

/* ---------- Материалы ---------- */
export const PM = {
  trunk: mat({ color: 0x6b5644, roughness: 1 }),
  leaf: snowable(mat({ color: 0xffffff, roughness: 0.95, emissive: 0xffffff, emissiveIntensity: 0 }), 'tree'),
  // краска с лаком: 0 белый, 1 чёрный, 2 серебро, 3 бордо, 4 синий, 5 жемчуг, 6 графит, 7 оливковый, 8 бежевый, 9 платина
  bodies: [0xf4f4f2, 0x111316, 0xa9aeb3, 0x6e1a1c, 0x1e3d66, 0xe9e4d8, 0x3d4045, 0x4a5236, 0xc9c3b4, 0xc7cacd].map(c => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.28, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.06 })),
  chrome: mat({ color: 0xe4e7ea, roughness: 0.1, metalness: 1 }),
  glass: mat({ color: 0x1e2a33, roughness: 0.05, metalness: 0.6, envMapIntensity: 1.5 }),
  tyre: mat({ color: 0x18191b, roughness: 0.92 }),
  rim: mat({ color: 0xb9bdc2, roughness: 0.3, metalness: 0.9 }),
  trim: mat({ color: 0x141517, roughness: 0.5 }),
  head: glow(mat({ color: 0xf2f4f6, emissive: 0xfff3d8, roughness: 0.2 }), 0.1, 2.5),
  tail: glow(mat({ color: 0x8a1410, emissive: 0xff2a1a, roughness: 0.3 }), 0.15, 1.8),
  bus: mat({ color: 0xf2f2ee, roughness: 0.35, metalness: 0.3 }),
  busStripe: mat({ color: 0x1f6fb5, roughness: 0.4 }),
  red: mat({ color: 0xd8443a, roughness: 0.45 }), yellow: mat({ color: 0xf4c430, roughness: 0.45 }), blue: mat({ color: 0x2f7fd0, roughness: 0.45 }),
  green: mat({ color: 0x3fa65a, roughness: 0.45 }), orange: mat({ color: 0xf0872e, roughness: 0.45 }), purple: mat({ color: 0x8a56b8, roughness: 0.45 }),
  steel: mat({ color: 0xaeb4ba, roughness: 0.35, metalness: 0.85 }),
  iron: mat({ color: 0x23262a, roughness: 0.5, metalness: 0.6 }),
  wood: mat({ color: 0x9a6b42, roughness: 0.75 }),
  woodDark: mat({ color: 0x5e4029, roughness: 0.7 }),
  sand: snowable(mat({ color: 0xe2cfa0, roughness: 1 }), 'roof'),
  rope: mat({ color: 0xd9c9a0, roughness: 0.9 }),
  stone: mat({ color: 0xcfcac0, roughness: 0.9 }),
  turf: snowable(mat({ color: 0x2f8a4e, roughness: 0.95 }), 'roof'),
  courtLine: mat({ color: 0xf6f6f2, roughness: 0.8 }),
  bloom: mat({ color: 0x9a4f97, roughness: 1, flatShading: true }),
  lamp: glow(mat({ color: 0xfff8ea, emissive: 0xffe3b5, roughness: 0.4 }), 0.3, 3.2),
};

// размещение детали: поворот вокруг Y и перенос
export function placer(B, x, z, rot = 0, y = 0) {
  return (m, g, lx = 0, ly = 0, lz = 0, r2 = 0) => { g.rotateY(r2); g.translate(lx, ly, lz); g.rotateY(rot); g.translate(x, y, z); B.add(m, g); };
}
const tube = (a, b, r = 0.03, s = 8) => {            // цилиндр между двумя точками
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), L = A.distanceTo(Bv);
  const g = cyl(r, r, L, s);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), Bv.clone().sub(A).normalize()));
  return g.translate((A.x + Bv.x) / 2, (A.y + Bv.y) / 2, (A.z + Bv.z) / 2);
};

/* ---------- Деревья ---------- */
// Крона — пучок полупрозрачных карточек с нарисованной листвой (как в играх): живой силуэт с просветами.
// Нормали карточек направлены от центра кроны — свет ложится мягко, как на настоящей листве.
// Листва на текстуре серая, оттенок каждому дереву задаёт цвет экземпляра (plantTrees → setColorAt).
function seeded(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
function leafTexture() {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), r = seeded(1234);
  // веточки
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, l = S * (0.18 + r() * 0.22);
    g.strokeStyle = 'rgba(92,74,56,0.95)'; g.lineWidth = 2 + r() * 2;
    g.beginPath(); g.moveTo(S / 2, S / 2); g.quadraticCurveTo(S / 2 + Math.cos(a + 0.4) * l * 0.5, S / 2 + Math.sin(a + 0.4) * l * 0.5, S / 2 + Math.cos(a) * l, S / 2 + Math.sin(a) * l); g.stroke();
  }
  // листья: плотнее к центру, по краю — просветы
  for (let i = 0; i < 1500; i++) {
    const a = r() * Math.PI * 2, d = Math.pow(r(), 0.7) * S * 0.46;
    if (d > S * 0.3 && r() < 0.35) continue;
    const x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, L = 11 + r() * 15, W = L * (0.42 + r() * 0.15), rot = r() * Math.PI;
    const l = 120 + r() * 135, warm = r() < 0.15;
    g.save(); g.translate(x, y); g.rotate(rot);
    g.fillStyle = `rgb(${Math.round(l * (warm ? 1.0 : 0.9))},${Math.round(l)},${Math.round(l * (warm ? 0.7 : 0.84))})`;
    g.beginPath(); g.moveTo(-L / 2, 0); g.quadraticCurveTo(0, -W, L / 2, 0); g.quadraticCurveTo(0, W, -L / 2, 0); g.fill();
    g.strokeStyle = `rgba(255,255,255,${0.12 + r() * 0.12})`; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(L / 2, 0); g.stroke();
    g.restore();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function barkTexture() {
  const W = 128, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), r = seeded(77);
  g.fillStyle = '#7a6a5a'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) {
    const x = r() * W, w = 1 + r() * 4, l = 70 + r() * 70;
    g.fillStyle = `rgba(${r() < 0.5 ? '45,36,28' : '170,155,135'},${0.15 + r() * 0.35})`;
    g.fillRect(x, r() * H, w, 10 + r() * 60);
    if (r() < 0.2) { g.fillStyle = `rgba(200,190,170,${0.2 + r() * 0.2})`; g.fillRect(x, r() * H, 6 + r() * 10, 4 + r() * 8); }   // пятна коры платана
    void l;
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 2);
  return t;
}
PM.leaf = snowable(mat({ map: leafTexture(), color: 0xffffff, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85, emissive: 0xffffff, emissiveIntensity: 0 }), 'tree');
PM.trunk = mat({ map: barkTexture(), color: 0xffffff, roughness: 0.95 });
// крона из карточек: lumps — [x, y, z, радиус, растяжение по высоте]
function cardCrown(lumps, n, size, seed) {
  const r = seeded(seed), geos = [], tot = lumps.reduce((s, q) => s + q[3], 0);
  lumps.forEach(([cx, cy, cz, rad, sy = 1]) => {
    const k = Math.max(4, Math.round((n * rad) / tot));
    for (let i = 0; i < k; i++) {
      const u = r() * 2 - 1, v = r() * 2 - 1, w = r() * 2 - 1, L = Math.hypot(u, v, w) || 1, rr = 0.4 + 0.6 * Math.cbrt(r());
      const px = cx + (u / L) * rad * rr, py = cy + (v / L) * rad * rr * sy, pz = cz + (w / L) * rad * rr;
      const s = size * (0.75 + r() * 0.5), p = new THREE.PlaneGeometry(s, s);
      p.rotateX((r() - 0.5) * Math.PI); p.rotateY(r() * Math.PI * 2); p.rotateZ((r() - 0.5) * 0.8);
      p.translate(px, py, pz);
      const pos = p.attributes.position, nor = p.attributes.normal;
      for (let j = 0; j < pos.count; j++) {
        const dx = (pos.getX(j) - cx) / rad, dy = (pos.getY(j) - cy) / (rad * sy), dz = (pos.getZ(j) - cz) / rad, l = Math.hypot(dx, dy, dz) || 1;
        nor.setXYZ(j, dx / l, dy / l, dz / l);
      }
      geos.push(p);
    }
  });
  return mergeGeometries(geos);
}
const ni = g => (g.index ? g.toNonIndexed() : g);
const TREE = {
  // чинара / платан: широкая раскидистая крона на ветвистом стволе
  plane: () => {
    const crown = cardCrown([[0, 6.3, 0, 2.6, 0.8], [1.9, 5.7, 0.6, 1.9, 0.85], [-1.7, 5.9, -0.9, 1.8, 0.85], [0.4, 7.5, -1.4, 1.6], [-0.6, 5.4, 1.8, 1.7, 0.9], [1.2, 7.1, 1.3, 1.5], [-1.9, 7.0, 0.9, 1.4]], 120, 1.9, 11);
    const trunk = mergeGeometries([cyl(0.2, 0.32, 5, 8).translate(0, 2.5, 0), tube([0, 3.6, 0], [1.6, 5.6, 0.5], 0.11, 6), tube([0, 3.9, 0], [-1.5, 5.8, -0.7], 0.1, 6),
      tube([0, 4.2, 0], [0.2, 6.2, 1.6], 0.09, 6), tube([0, 4.6, 0], [0.3, 7.2, -1.2], 0.08, 6), tube([1.0, 4.9, 0.3], [1.9, 6.4, 1.1], 0.05, 5), tube([-0.9, 5.0, -0.4], [-1.8, 6.6, 0.6], 0.05, 5)].map(ni));
    return { crown, trunk, h: 9 };
  },
  // пирамидальный тополь
  poplar: () => {
    const crown = cardCrown([[0, 8.5, 0, 1.25, 2.9], [0.2, 12.3, 0.1, 1.05, 1.9], [-0.15, 5.6, -0.1, 1.2, 1.3]], 90, 1.35, 23);
    const trunk = mergeGeometries([cyl(0.14, 0.24, 9, 7).translate(0, 4.5, 0), tube([0, 4, 0], [0.5, 7, 0.2], 0.05, 5), tube([0, 6, 0], [-0.4, 9.5, -0.2], 0.05, 5)].map(ni));
    return { crown, trunk, h: 15 };
  },
  // фруктовое дерево во дворах частных домов
  fruit: () => {
    const crown = cardCrown([[0, 3.0, 0, 1.5, 0.7], [0.9, 3.2, 0.4, 1.0, 0.8], [-0.8, 3.1, -0.5, 1.0, 0.8]], 50, 1.2, 37);
    const trunk = mergeGeometries([cyl(0.1, 0.16, 2.4, 6).translate(0, 1.2, 0), tube([0, 1.8, 0], [0.8, 2.8, 0.3], 0.06, 5), tube([0, 1.9, 0], [-0.7, 2.8, -0.4], 0.06, 5)].map(ni));
    return { crown, trunk, h: 4.5 };
  },
  // туя / кипарис у фасада и в сквере
  cypress: () => {
    const crown = cardCrown([[0, 2.6, 0, 0.75, 3.2]], 44, 0.85, 41);
    const trunk = ni(cyl(0.06, 0.09, 0.6, 5).translate(0, 0.3, 0));
    return { crown, trunk, h: 5 };
  },
};
const LEAF = { plane: [0.27, 0.42, 0.27], poplar: [0.25, 0.4, 0.3], fruit: [0.24, 0.45, 0.33], cypress: [0.36, 0.35, 0.2] };
// list: [вид, x, z, масштаб]
export function plantTrees(list, rng) {
  const g = new THREE.Group(), col = new THREE.Color();
  Object.keys(TREE).forEach(kind => {
    const items = list.filter(t => t[0] === kind);
    if (!items.length) return;
    const proto = TREE[kind]();
    const crowns = new THREE.InstancedMesh(proto.crown, PM.leaf, items.length);
    const trunks = new THREE.InstancedMesh(proto.trunk, PM.trunk, items.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    items.forEach(([, x, z, s], i) => {
      q.setFromEuler(e.set(0, rng() * 6.28, 0));
      m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s * (0.9 + rng() * 0.25), s));
      crowns.setMatrixAt(i, m); trunks.setMatrixAt(i, m);
      const [h, sat, l] = LEAF[kind];
      col.setHSL(h + (rng() - 0.5) * 0.05, sat + (rng() - 0.5) * 0.12, l * (0.85 + rng() * 0.3) * 0.95);   // листва на текстуре серая — оттенок даёт цвет экземпляра
      crowns.setColorAt(i, col);
    });
    crowns.castShadow = trunks.castShadow = true;
    crowns.receiveShadow = true;
    crowns.userData.treeKind = trunks.userData.treeKind = kind;   // для выгрузки деревьев в Unreal (там свои модели)
    g.add(crowns, trunks);
  });
  return g;
}

/* ---------- Машины по мотивам реальных моделей ---------- */
// S-класс, G-класс, BMW 7, Rolls-Royce, Land Cruiser, Camry — силуэт, решётка, фары и хром как у прототипов
function extrude(pts, depth, bevel = 0.05) {
  const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -depth / 2);
  g.rotateY(-Math.PI / 2);                // длина машины — вдоль оси Z, перед — +Z
  return g;
}
const CARS = {
  mercS: { W: 1.92, r: 0.36, ax: [1.62, -1.58], palette: [1, 9, 0, 6],
    body: [[-2.6, 0.32], [2.6, 0.32], [2.64, 0.5], [2.56, 0.74], [1.55, 0.9], [1.2, 0.97], [-1.6, 1.0], [-2.5, 0.96], [-2.64, 0.62]],
    cabin: [[-1.68, 0.98], [-0.98, 1.45], [0.55, 1.47], [1.27, 0.96]] },
  bmw: { W: 1.9, r: 0.35, ax: [1.55, -1.5], palette: [4, 0, 1, 2],
    body: [[-2.52, 0.33], [2.52, 0.33], [2.57, 0.54], [2.49, 0.78], [1.5, 0.94], [-1.55, 1.0], [-2.45, 0.97], [-2.57, 0.62]],
    cabin: [[-1.62, 0.99], [-0.92, 1.43], [0.5, 1.45], [1.22, 0.96]] },
  rolls: { W: 2.0, r: 0.42, ax: [1.85, -1.75], palette: [9, 3, 0, 5], roof: 1,
    body: [[-2.9, 0.38], [2.9, 0.38], [2.95, 0.72], [2.88, 1.08], [1.45, 1.13], [-1.9, 1.13], [-2.86, 1.07], [-2.95, 0.7]],
    cabin: [[-1.96, 1.11], [-1.28, 1.62], [0.78, 1.64], [1.42, 1.11]] },
  gclass: { W: 1.95, r: 0.42, ax: [1.42, -1.42], palette: [1, 0, 7, 2], boxy: true,
    body: [[-2.42, 0.48], [2.42, 0.48], [2.46, 1.0], [2.32, 1.13], [1.05, 1.15], [-2.4, 1.17], [-2.46, 0.9]],
    cabin: [[-2.37, 1.15], [-2.35, 1.93], [0.98, 1.93], [1.08, 1.15]] },
  lc: { W: 1.98, r: 0.41, ax: [1.43, -1.43], palette: [0, 1, 5, 2],
    body: [[-2.47, 0.45], [2.47, 0.45], [2.53, 0.82], [2.42, 1.1], [1.3, 1.18], [-2.4, 1.21], [-2.5, 0.8]],
    cabin: [[-2.38, 1.19], [-2.24, 1.83], [0.76, 1.87], [1.39, 1.17]] },
  camry: { W: 1.84, r: 0.33, ax: [1.42, -1.38], palette: [0, 2, 1, 3, 4],
    body: [[-2.44, 0.32], [2.44, 0.32], [2.49, 0.55], [2.38, 0.78], [1.35, 0.93], [-1.5, 0.98], [-2.38, 0.94], [-2.48, 0.6]],
    cabin: [[-1.56, 0.97], [-0.86, 1.4], [0.45, 1.43], [1.26, 0.95]] },
};
const carCache = {};
// детали машины: [ключ материала, геометрия] в локальных координатах (перед — +Z)
export function carParts(kind = 'camry') {
  if (carCache[kind]) return carCache[kind];
  const S = CARS[kind], P = [], W = S.W;
  const add = (k, g) => P.push([k, g]);
  const front = Math.max(...S.body.map(p => p[0])), back = Math.min(...S.body.map(p => p[0]));
  const belt = Math.max(...S.body.map(p => p[1]));
  add('body', extrude(S.body, W - 0.1, S.boxy ? 0.03 : 0.06));
  add('glass', extrude(S.cabin, W - 0.24, 0.04));
  const top = S.cabin.slice(1, 3);                        // крыша
  add(S.roof != null ? 'roof' : 'body', extrude([[top[0][0] - 0.03, top[0][1] - 0.07], [top[1][0] + 0.03, top[1][1] - 0.07], [top[1][0], top[1][1] + 0.025], [top[0][0], top[0][1] + 0.025]], W - 0.16, 0.03));
  // стойки кабины
  const pil = (a, b) => { const g = new THREE.CylinderGeometry(0.035, 0.035, 1, 6); const A = new THREE.Vector3(0, a[1], a[0]), Bv = new THREE.Vector3(0, b[1], b[0]); g.scale(1, A.distanceTo(Bv), 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), Bv.clone().sub(A).normalize())); return g.translate(0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2); };
  [-1, 1].forEach(sx => {
    [[S.cabin[0], S.cabin[1]], [S.cabin[3], S.cabin[2]]].forEach(([a, b]) => add(S.roof != null ? 'roof' : 'body', pil(a, b).translate(sx * (W / 2 - 0.14), 0, 0)));
    // хромированный молдинг окон, двери, зеркала, ручки
    add('chrome', box(0.02, 0.03, S.cabin[3][0] - S.cabin[0][0]).translate(sx * (W / 2 - 0.1), belt + 0.01, (S.cabin[3][0] + S.cabin[0][0]) / 2));
    [0.15, -0.95].forEach(z => add('trim', box(0.01, belt - 0.42, 0.012).translate(sx * (W / 2 - 0.02), (belt + 0.42) / 2, z)));
    [0.35, -0.7].forEach(z => add('chrome', box(0.03, 0.03, 0.16).translate(sx * (W / 2 - 0.01), belt - 0.12, z)));
    add('body', box(0.08, 0.1, 0.22).translate(sx * (W / 2 + 0.03), belt + 0.08, S.cabin[3][0] - 0.12));
    // колёса: шина, диск, спицы
    S.ax.forEach(z => {
      const x = sx * (W / 2 - 0.1);
      add('tyre', new THREE.CylinderGeometry(S.r, S.r, 0.26, 20).rotateZ(Math.PI / 2).translate(x, S.r, z));
      add('rim', new THREE.CylinderGeometry(S.r * 0.66, S.r * 0.66, 0.27, 16).rotateZ(Math.PI / 2).translate(x, S.r, z));
      for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; add('trim', box(0.02, S.r * 1.0, 0.05).rotateX(a).translate(x + sx * 0.14, S.r, z)); }
      add('chrome', new THREE.CylinderGeometry(0.06, 0.06, 0.28, 10).rotateZ(Math.PI / 2).translate(x, S.r, z));
    });
    // фары и фонари
    if (kind === 'gclass') {
      add('head', new THREE.CylinderGeometry(0.11, 0.11, 0.06, 18).rotateX(Math.PI / 2).translate(sx * 0.7, 0.98, front + 0.04));
      add('chrome', new THREE.TorusGeometry(0.11, 0.015, 6, 18).translate(sx * 0.7, 0.98, front + 0.06));
      add('head', box(0.1, 0.06, 0.04).translate(sx * (W / 2 - 0.05), 1.17, 0.95));     // поворотники на крыльях
    } else add('head', box(0.46, kind === 'rolls' ? 0.08 : 0.1, 0.05).translate(sx * (W / 2 - 0.34), belt - (kind === 'rolls' ? 0.18 : 0.2), front - 0.02));
    add('tail', box(kind === 'gclass' ? 0.12 : 0.42, kind === 'gclass' ? 0.3 : 0.11, 0.05).translate(sx * (W / 2 - (kind === 'gclass' ? 0.1 : 0.3)), kind === 'gclass' ? 0.82 : belt - 0.16, back - 0.03));
  });
  // бамперы
  add('trim', box(W - 0.12, 0.16, 0.08).translate(0, S.boxy ? 0.56 : 0.42, front + 0.02));
  add('trim', box(W - 0.12, 0.16, 0.08).translate(0, S.boxy ? 0.56 : 0.42, back - 0.02));
  // решётки радиатора
  const gz = front + 0.04;
  switch (kind) {
    case 'mercS':
      add('chrome', box(0.92, 0.32, 0.04).translate(0, 0.6, gz)); add('trim', box(0.84, 0.25, 0.05).translate(0, 0.6, gz));
      [0.54, 0.62, 0.68].forEach(y => add('chrome', box(0.84, 0.025, 0.06).translate(0, y, gz)));
      add('chrome', new THREE.TorusGeometry(0.07, 0.012, 6, 20).translate(0, 0.62, gz + 0.04));
      break;
    case 'bmw':
      [-0.2, 0.2].forEach(x => { add('chrome', box(0.34, 0.3, 0.04).translate(x, 0.6, gz)); add('trim', box(0.28, 0.24, 0.05).translate(x, 0.6, gz)); for (let i = 0; i < 6; i++) add('chrome', box(0.012, 0.24, 0.06).translate(x - 0.12 + i * 0.048, 0.6, gz)); });
      add('chrome', new THREE.CylinderGeometry(0.05, 0.05, 0.02, 16).rotateX(Math.PI / 2).translate(0, 0.86, gz - 0.05));
      break;
    case 'rolls':
      add('chrome', box(0.74, 0.58, 0.08).translate(0, 0.82, gz + 0.02));
      for (let i = 0; i < 12; i++) add('chrome', box(0.02, 0.52, 0.1).translate(-0.31 + i * 0.056, 0.82, gz + 0.02));
      add('trim', box(0.68, 0.52, 0.05).translate(0, 0.82, gz - 0.005));
      add('chrome', box(0.04, 0.025, 2.2).translate(0, belt + 0.01, front - 1.2));      // хромовая полоса по капоту
      add('chrome', new THREE.ConeGeometry(0.03, 0.1, 6).translate(0, belt + 0.08, front - 0.1));
      break;
    case 'gclass':
      add('trim', box(1.12, 0.36, 0.05).translate(0, 0.98, gz)); [0.9, 0.98, 1.06].forEach(y => add('chrome', box(1.1, 0.025, 0.06).translate(0, y, gz)));
      add('chrome', new THREE.TorusGeometry(0.08, 0.014, 6, 20).translate(0, 0.98, gz + 0.04));
      add('tyre', new THREE.CylinderGeometry(0.4, 0.4, 0.24, 20).rotateX(Math.PI / 2).translate(0, 1.15, back - 0.16));   // запасное колесо
      add('roof', new THREE.CylinderGeometry(0.31, 0.31, 0.25, 20).rotateX(Math.PI / 2).translate(0, 1.15, back - 0.16));
      [-1, 1].forEach(sx => add('trim', box(0.12, 0.05, 2.4).translate(sx * (W / 2 + 0.02), 0.5, 0)));       // подножки
      break;
    case 'lc':
      add('chrome', box(1.24, 0.44, 0.04).translate(0, 0.88, gz)); add('trim', box(1.16, 0.38, 0.05).translate(0, 0.88, gz));
      [0.78, 0.86, 0.94, 1.02].forEach(y => add('chrome', box(1.16, 0.03, 0.06).translate(0, y, gz)));
      break;
    default:                                              // camry
      add('trim', box(1.3, 0.24, 0.05).translate(0, 0.46, gz)); add('chrome', box(0.9, 0.03, 0.06).translate(0, 0.7, gz));
  }
  carCache[kind] = P;
  return P;
}
const CAR_KINDS = ['camry', 'mercS', 'lc', 'bmw', 'camry', 'gclass', 'mercS', 'lc', 'rolls', 'camry', 'bmw', 'lc'];
const carColor = (kind, k) => { const pal = CARS[kind].palette; return PM.bodies[pal[Math.floor(k / CAR_KINDS.length) % pal.length]]; };
export const carMat = (key, kind, k) => (key === 'body' ? carColor(kind, k) : key === 'roof' ? PM.bodies[CARS[kind].roof ?? 1] : PM[key]);
export const carKind = k => CAR_KINDS[k % CAR_KINDS.length];
// машина в общий Bucket (неподвижная)
export function parkCar(B, x, z, rot, k) {
  const kind = carKind(k), mtx = new THREE.Matrix4().makeRotationY(rot).setPosition(x, 0.02, z);
  carParts(kind).forEach(([key, g]) => B.add(carMat(key, kind, k), g.clone().applyMatrix4(mtx)));
}
// машина отдельной группой (для движения)
export function carGroup(k) {
  const g = new THREE.Group(), kind = carKind(k);
  // детали одного материала склеиваем — меньше вызовов отрисовки
  const by = new Map();
  carParts(kind).forEach(([key, geo]) => { const m = carMat(key, kind, k); if (!by.has(m)) by.set(m, []); by.get(m).push(geo.index ? geo.toNonIndexed() : geo); });
  by.forEach((list, m) => g.add(new THREE.Mesh(mergeGeometries(list.map(x => { const c = x.clone(); ['uv1', 'uv2'].forEach(a => c.deleteAttribute(a)); return c; })), m)));
  return g;
}
// городской автобус (для автовокзала)
export function bus(B, x, z, rot) {
  const p = placer(B, x, z, rot);
  p(PM.bus, box(2.5, 2.6, 11.5), 0, 1.65, 0);
  p(PM.glass, box(2.52, 1.0, 10.2), 0, 2.15, -0.3);
  p(PM.glass, box(2.3, 1.5, 0.04), 0, 1.9, 5.76);
  p(PM.busStripe, box(2.54, 0.25, 11.52), 0, 1.1, 0);
  [[-1, 3.9], [1, 3.9], [-1, -3.6], [1, -3.6]].forEach(([s, zz]) => p(PM.tyre, cyl(0.5, 0.5, 0.3, 16).rotateZ(Math.PI / 2), s * 1.12, 0.5, zz));
  p(PM.head, box(2.0, 0.15, 0.05), 0, 0.75, 5.77);
}

/* ---------- Детская площадка ---------- */
export function playTower(B, x, z, rot = 0, accent = PM.red) {
  const p = placer(B, x, z, rot);
  [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]].forEach(([a, b]) => p(PM.wood, box(0.12, 2.9, 0.12), a, 1.45, b));
  p(PM.woodDark, box(1.95, 0.08, 1.95), 0, 1.2, 0);
  const roof = new THREE.ConeGeometry(1.55, 1.0, 4); roof.rotateY(Math.PI / 4); p(accent, roof, 0, 3.3, 0);
  [[0, -0.95, 0], [-0.95, 0, Math.PI / 2]].forEach(([a, b, r]) => p(PM.yellow, box(1.8, 0.7, 0.05), a, 1.6, b, r));      // бортики
  // горка
  const L = 2.6, ang = Math.atan2(1.2, L);
  const sl = box(0.62, 0.04, Math.hypot(L, 1.2)); sl.rotateX(-ang); p(accent, sl, 0, 0.62, 0.95 + L / 2);
  [-0.33, 0.33].forEach(s => { const r2 = box(0.05, 0.22, Math.hypot(L, 1.2)); r2.rotateX(-ang); p(accent, r2, s, 0.72, 0.95 + L / 2); });
  p(accent, box(0.62, 0.04, 0.5), 0, 0.03, 0.95 + L + 0.2);
  // лестница
  for (let i = 0; i < 5; i++) { const y = 0.22 + i * 0.22; p(PM.steel, box(0.6, 0.04, 0.04), 1.3, y, 0.6 - (y / 1.25) * 0.6); }
  [1.0, 1.6].forEach(x2 => p(PM.steel, tube([x2, 0, 0.6], [x2, 1.25, 0], 0.03)));
  // скалодром
  p(PM.blue, box(0.05, 1.2, 1.6), -0.98, 0.65, 0.0);
  for (let i = 0; i < 6; i++) p([PM.yellow, PM.orange, PM.green][i % 3], new THREE.SphereGeometry(0.06, 6, 5), -1.02, 0.3 + (i % 3) * 0.35, -0.5 + Math.floor(i / 3) * 0.7 + (i % 2) * 0.15);
}
export function swings(B, x, z, rot = 0) {
  const p = placer(B, x, z, rot), W = 3.2, Hh = 2.3;
  [-W / 2, W / 2].forEach(sx => [-1, 1].forEach(s => p(PM.iron, tube([sx, 0, s * 0.9], [sx, Hh, 0], 0.05))));
  p(PM.iron, tube([-W / 2, Hh, 0], [W / 2, Hh, 0], 0.06));
  [-0.75, 0.75].forEach((sx, i) => {
    [-0.22, 0.22].forEach(d => p(PM.steel, tube([sx + d, Hh, 0], [sx + d, 0.48, 0], 0.012, 4)));
    p(i ? PM.blue : PM.red, box(0.5, 0.05, 0.24), sx, 0.46, 0);
  });
}
export function seesaw(B, x, z, rot = 0) {
  const p = placer(B, x, z, rot);
  p(PM.iron, box(0.2, 0.5, 0.3), 0, 0.25, 0);
  const plank = box(3.0, 0.08, 0.28); plank.rotateZ(0.13); p(PM.yellow, plank, 0, 0.55, 0);
  [-1.25, 1.25].forEach((a, i) => { p(PM.iron, tube([a, 0.55 + a * 0.13 + 0.05, -0.14], [a, 0.55 + a * 0.13 + 0.05, 0.14], 0.025)); p(i ? PM.green : PM.red, box(0.35, 0.06, 0.32), a - 0.2 * Math.sign(a), 0.6 + a * 0.13, 0); });
}
export function carousel(B, x, z) {
  const p = placer(B, x, z);
  p(PM.iron, cyl(0.1, 0.15, 0.3, 10), 0, 0.15, 0);
  p(PM.red, cyl(1.0, 1.0, 0.08, 28), 0, 0.32, 0);
  p(PM.steel, cyl(0.04, 0.04, 0.9, 8), 0, 0.8, 0);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; p(PM.yellow, tube([0, 1.2, 0], [Math.cos(a) * 0.9, 0.36, Math.sin(a) * 0.9], 0.025)); }
}
export function springRider(B, x, z, rot, m) {
  const p = placer(B, x, z, rot);
  p(PM.steel, new THREE.TorusGeometry(0.12, 0.03, 6, 12).rotateX(Math.PI / 2), 0, 0.2, 0);
  p(PM.steel, cyl(0.1, 0.1, 0.35, 10), 0, 0.3, 0);
  p(m, new THREE.CapsuleGeometry(0.18, 0.5, 4, 8).rotateX(Math.PI / 2), 0, 0.62, 0);
  p(m, new THREE.SphereGeometry(0.16, 10, 8), 0, 0.85, 0.35);
  p(PM.iron, box(0.36, 0.03, 0.03), 0, 0.95, 0.33);
}
export function sandbox(B, x, z, rot = 0) {
  const p = placer(B, x, z, rot), w = 3, d = 3;
  p(PM.sand, box(w - 0.2, 0.2, d - 0.2), 0, 0.12, 0);
  [[0, -d / 2, w], [0, d / 2, w]].forEach(([a, b, L]) => p(PM.wood, box(L, 0.3, 0.12), a, 0.15, b));
  [[-w / 2, 0], [w / 2, 0]].forEach(([a, b]) => p(PM.wood, box(0.12, 0.3, d), a, 0.15, b));
  p(PM.yellow, new THREE.ConeGeometry(0.3, 0.25, 12), 0.5, 0.33, 0.3);
  p(PM.blue, box(0.3, 0.2, 0.2), -0.6, 0.32, -0.4);
}
export function climbDome(B, x, z) {
  const p = placer(B, x, z), r = 1.5;
  for (let i = 0; i < 8; i++) { const g = new THREE.TorusGeometry(r, 0.025, 5, 24, Math.PI); g.rotateY((i / 8) * Math.PI); p(PM.orange, g, 0, 0, 0); }
  [0.5, 1.0].forEach(h => { const rr = Math.sqrt(r * r - h * h); p(PM.orange, new THREE.TorusGeometry(rr, 0.025, 5, 32).rotateX(Math.PI / 2), 0, h, 0); });
}
export function fence(B, x0, z0, x1, z1, h = 0.8, m = PM.green) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2)), rot = -Math.atan2(z1 - z0, x1 - x0);
  const p = placer(B, (x0 + x1) / 2, (z0 + z1) / 2, rot);
  [0.15, h - 0.05].forEach(y => p(m, box(L, 0.04, 0.04), 0, y, 0));
  for (let i = 0; i <= n; i++) p(m, box(0.05, h, 0.05), -L / 2 + (i * L) / n, h / 2, 0);
  for (let i = 0; i < n * 8; i++) p(m, box(0.02, h - 0.2, 0.02), -L / 2 + (i + 0.5) * L / (n * 8), h / 2, 0);
}

/* ---------- Малые формы ---------- */
export function bench(B, x, z, rot = 0) {
  const p = placer(B, x, z, rot);
  for (let i = 0; i < 4; i++) p(PM.wood, box(1.8, 0.04, 0.1), 0, 0.45, -0.18 + i * 0.12);
  for (let i = 0; i < 3; i++) p(PM.wood, box(1.8, 0.09, 0.03), 0, 0.62 + i * 0.12, -0.27 - i * 0.02);
  [-0.75, 0.75].forEach(s => { p(PM.iron, box(0.06, 0.45, 0.5), s, 0.22, 0); p(PM.iron, box(0.05, 0.42, 0.05), s, 0.68, -0.28); p(PM.iron, box(0.06, 0.04, 0.45), s, 0.66, -0.02); });
}
export function bin(B, x, z) {
  const p = placer(B, x, z);
  p(PM.iron, cyl(0.22, 0.2, 0.75, 12), 0, 0.42, 0);
  p(PM.steel, cyl(0.24, 0.24, 0.05, 12), 0, 0.8, 0);
  p(PM.iron, box(0.08, 0.05, 0.3), 0, 0.05, 0);
}
export function globeLamp(B, x, z) {
  const p = placer(B, x, z);
  p(PM.iron, cyl(0.06, 0.1, 3.6, 8), 0, 1.8, 0);
  p(PM.iron, cyl(0.16, 0.2, 0.3, 10), 0, 0.15, 0);
  [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]].forEach(([dx, dz], i) => p(PM.lamp, new THREE.SphereGeometry(0.19, 14, 10), dx, i ? 3.6 : 3.9, dz));
  p(PM.iron, box(0.95, 0.04, 0.04), 0, 3.42, 0); p(PM.iron, box(0.04, 0.04, 0.95), 0, 3.42, 0);
}
export function streetLamp(B, x, z, rot = 0) {
  const p = placer(B, x, z, rot);
  p(PM.steel, cyl(0.08, 0.13, 8, 8), 0, 4, 0);
  p(PM.steel, tube([0, 7.8, 0], [0, 8.1, 1.6], 0.05));
  p(PM.steel, box(0.3, 0.12, 0.6), 0, 8.1, 1.7);
  p(PM.lamp, box(0.24, 0.03, 0.5), 0, 8.03, 1.7);
}
export function gazebo(B, x, z) {
  const p = placer(B, x, z);
  p(PM.stone, cyl(3.3, 3.3, 0.15, 8), 0, 0.075, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8, cx = Math.cos(a) * 2.7, cz = Math.sin(a) * 2.7;
    p(PM.woodDark, box(0.16, 2.6, 0.16), cx, 1.45, cz);
    if (i !== 2) { const b = box(2.0, 0.06, 0.06); b.rotateY(-a - Math.PI / 2); p(PM.woodDark, b, Math.cos(a + Math.PI / 8) * 2.5, 0.85, Math.sin(a + Math.PI / 8) * 2.5); }
  }
  const roof = new THREE.ConeGeometry(3.6, 1.6, 8); roof.rotateY(Math.PI / 8); p(PM.woodDark, roof, 0, 3.55, 0);
  p(PM.bloom, new THREE.SphereGeometry(3.1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1), 0, 2.85, 0);
  p(PM.wood, cyl(0.7, 0.7, 0.05, 16), 0, 0.78, 0); p(PM.woodDark, cyl(0.1, 0.1, 0.75, 8), 0, 0.4, 0);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; p(PM.wood, box(1.2, 0.05, 0.4), Math.cos(a) * 2.25, 0.45, Math.sin(a) * 2.25, -a + Math.PI / 2); }
}
export function sportsCourt(B, x0, z0, x1, z1) {
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, p = placer(B, cx, cz);
  p(PM.turf, box(w, 0.05, d), 0, 0.06, 0);
  const line = (a, b, c, e) => p(PM.courtLine, box(Math.max(0.08, Math.abs(c - a)), 0.01, Math.max(0.08, Math.abs(e - b))), (a + c) / 2, 0.09, (b + e) / 2);
  line(-w / 2 + 0.5, -d / 2 + 0.5, w / 2 - 0.5, -d / 2 + 0.5); line(-w / 2 + 0.5, d / 2 - 0.5, w / 2 - 0.5, d / 2 - 0.5);
  line(-w / 2 + 0.5, -d / 2 + 0.5, -w / 2 + 0.5, d / 2 - 0.5); line(w / 2 - 0.5, -d / 2 + 0.5, w / 2 - 0.5, d / 2 - 0.5); line(-w / 2 + 0.5, 0, w / 2 - 0.5, 0);
  p(PM.courtLine, new THREE.TorusGeometry(2, 0.05, 4, 40).rotateX(Math.PI / 2), 0, 0.09, 0);
  [-1, 1].forEach(s => {                                       // ворота и баскетбольные кольца
    const zz = s * (d / 2 - 0.7);
    [-1.5, 1.5].forEach(a => p(PM.steel, cyl(0.05, 0.05, 2, 8), a, 1, zz));
    p(PM.steel, cyl(0.05, 0.05, 3, 8).rotateZ(Math.PI / 2), 0, 2, zz);
    p(PM.iron, cyl(0.08, 0.08, 3.4, 8), w / 2 - 1.2, 1.7, zz - s * 0.2);
    p(PM.stone, box(1.4, 0.9, 0.05), w / 2 - 1.2, 3.2, zz + s * 0.1);
    p(PM.orange, new THREE.TorusGeometry(0.23, 0.02, 6, 16).rotateX(Math.PI / 2), w / 2 - 1.2, 2.95, zz + s * 0.38);
  });
  fence(B, x0, z0, x1, z0, 3, PM.green); fence(B, x0, z1, x1, z1, 3, PM.green); fence(B, x0, z0, x0, z1, 3, PM.green); fence(B, x1, z0, x1, z1, 3, PM.green);
}
