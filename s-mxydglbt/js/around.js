/* Что вокруг дома: земля, улицы, тротуары, парковки с машинами, двор с площадками, парк, деревья и город за комплексом.
   Расстановка — как в 3D-приложении (рендер 8 архитектора), город — OpenStreetMap (data/city.json).
   Деревья и трава меняются по временам года. */
import * as THREE from '../vendor/three/three.module.min.js';
import { mergeGeometries } from '../vendor/three/addons/utils/BufferGeometryUtils.js';
import { Bucket, flat, boxAt } from './geo.js';
import { PM, plantTrees, carParts, carMat, playTower, swings, seesaw, carousel, springRider, sandbox, climbDome, bench, bin, globeLamp, streetLamp, gazebo, sportsCourt } from './props.js';
import { glow } from './look.js';
import { outdoor } from './sky.js';

const R = window.RES, C = c => new THREE.Color(c);
const rect = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const disk = (cx, cz, r, n = 40) => Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * 6.2832) * r, cz + Math.sin((i / n) * 6.2832) * r]);

export function makeAround({ aniso, coarse, invalidate }) {
  const g = new THREE.Group(), rnd = R.rng(41);
  Object.entries(PM).forEach(([k, m]) => (Array.isArray(m) ? m : [m]).forEach(x => { if (x.isMaterial && k !== 'lamp') outdoor(x, k === 'glass' ? 0.8 : 1); }));

  /* ---------- Материалы земли ---------- */
  const photo = (file, size, color, rough, vary = 0.35, depth = 0.6) => {
    const t = new THREE.CanvasTexture(Object.assign(document.createElement('canvas'), { width: 4, height: 4 })); t.colorSpace = THREE.SRGBColorSpace;
    // с фото берём только рисунок (светлее / темнее), цвет задаём сами — он меняется по временам года
    const img = new Image(); img.onload = () => { const cv = document.createElement('canvas'); cv.width = cv.height = 512; const q = cv.getContext('2d'); q.drawImage(img, 0, 0, 512, 512); const d = q.getImageData(0, 0, 512, 512), p = d.data; let m = 0; for (let i = 0; i < p.length; i += 4) m += p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11; m /= p.length / 4;
      for (let i = 0; i < p.length; i += 4) { const l = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) / m; p[i] = p[i + 1] = p[i + 2] = Math.max(0, Math.min(255, 196 * (1 + (l - 1) * depth))); } q.putImageData(d, 0, 0); t.dispose(); t.image = cv; t.needsUpdate = true; invalidate(4); }; img.src = 's-mxydglbt/tex/' + file + '.jpg'; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(1 / size); t.anisotropy = aniso;
    const m = new THREE.MeshStandardMaterial({ map: t, color, roughness: rough, envMapIntensity: 0.8 });
    // крупные пятна поверх плитки текстуры: повтор не бросается в глаза
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <project_vertex>', '#include <project_vertex>\nvG = (modelMatrix * vec4(transformed, 1.0)).xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;\nfloat gh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\nfloat gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }')
        .replace('#include <color_fragment>', `#include <color_fragment>\n{ float q = gn(vG * 0.045) * 0.6 + gn(vG * 0.17) * 0.4; diffuseColor.rgb *= ${(1 - vary / 2).toFixed(2)} + ${vary.toFixed(2)} * q; }`);
    };
    return outdoor(m);
  };
  const solid = (color, roughness = 0.9, o = {}) => outdoor(new THREE.MeshStandardMaterial({ color, roughness, envMapIntensity: 0.8, ...o }));
  const M = {
    grass: photo('grass', 6, 0x86ad4d, 1, 0.4, 0.55), field: photo('grass', 13, 0x9bb063, 1, 0.6, 0.45), road: photo('road', 7, 0x6d7278, 0.9, 0.22, 0.7), pave: photo('pave', 4, 0xe9e2d6, 0.86, 0.12, 0.38), pave2: photo('pave', 6, 0xdcd6ca, 0.88, 0.14, 0.32),
    curb: solid(0xd9d5cc), mark: solid(0xf2f2ee, 0.7), stone: solid(0xcfc8ba), soil: solid(0x6e5a45, 1),
    orange: solid(0xe08a45), green: solid(0x5fae72), blue: solid(0x5b93cf), red: solid(0xcf6257), sand: solid(0xe5dcc6),
  };
  // тёплые пятна света под фонарями: видны только в темноте
  const LAMPS = [], lampG = (x, z) => { globeLamp(B, x, z); LAMPS.push([x, z, 5.5]); }, lampS = (x, z, r) => { streetLamp(B, x, z, r); LAMPS.push([x + Math.sin(r) * 1.7, z + Math.cos(r) * 1.7, 11]); };
  const B = new Bucket(), strip = (m, x0, x1, z0, z1, y = 0.03) => B.add(M[m] || m, flat(rect(x0, x1, z0, z1), y));
  const curb = (x0, x1, z0, z1) => B.add(M.curb, boxAt(x1 - x0, 0.15, z1 - z0, (x0 + x1) / 2, 0.075, (z0 + z1) / 2));
  const frame = (x0, x1, z0, z1, w = 0.2) => { curb(x0 - w, x1 + w, z0 - w, z0); curb(x0 - w, x1 + w, z1, z1 + w); curb(x0 - w, x0, z0, z1); curb(x1, x1 + w, z0, z1); };
  const lawn = (x0, x1, z0, z1) => { strip('grass', x0, x1, z0, z1, 0.11); frame(x0, x1, z0, z1); };
  const dashX = (x0, x1, z, s = 7) => { for (let x = x0; x < x1; x += s) strip('mark', x, x + s / 2, z - 0.08, z + 0.08, 0.075); };
  const dashZ = (z0, z1, x, s = 7) => { for (let z = z0; z < z1; z += s) strip('mark', x - 0.08, x + 0.08, z, z + s / 2, 0.075); };

  /* ---------- Земля и улицы ---------- */
  { const p = new THREE.CircleGeometry(1500, 64).rotateX(-Math.PI / 2), uv = p.attributes.uv, q = p.attributes.position; for (let i = 0; i < q.count; i++) uv.setXY(i, q.getX(i), q.getZ(i)); const m = new THREE.Mesh(p, M.field); m.position.y = -0.06; m.receiveShadow = true; g.add(m); }
  strip('pave2', -105, 69, -198, -10.3, 0.02); strip('pave', -116.8, 69, 8, 20, 0.025); strip('pave', -116.8, -105, -198, 8, 0.025); strip('pave', 40.4, 69, -10.4, 8, 0.024);
  // улица перед домом: гостевая парковка, проезжая часть, тротуары
  strip('road', -116, 67, 20, 25.4, 0.045); strip('road', -420, 420, 25.4, 35.4, 0.05); dashX(-420, 420, 30.4); curb(-116, 67, 19.9, 20.05); curb(-420, -122, 25.25, 25.45); curb(75, 420, 25.25, 25.45); curb(-420, 420, 35.35, 35.55);
  strip('pave', -420, 420, 35.5, 39.5, 0.03); strip('pave', -420, -136, 21, 25.3, 0.03); strip('pave', 75, 420, 21, 25.3, 0.03);
  for (let i = 0; i < 8; i++) { strip('mark', -3 + i * 0.95, -2.5 + i * 0.95, 26, 34.8, 0.08); strip('mark', -115.5 + i * 0.95, -115 + i * 0.95, 26, 34.8, 0.08); strip('mark', -131.4, -122.6, 12.2 + i * 0.95, 12.7 + i * 0.95, 0.08); }
  // вторая улица за углом и задняя улица
  strip('road', -132, -122, -420, 25.4, 0.05); dashZ(-420, 8, -127); strip('road', -122, -116.8, -194, 6, 0.045); strip('pave', -136, -132, -210, 25.3, 0.03); curb(-132.1, -131.95, -210, 25.3); curb(-116.95, -116.75, -194, 6);
  strip('road', -132, 75, -205, -198, 0.05); dashX(-118, 70, -201.5); strip('pave', -136, 75, -209, -205, 0.03); strip('road', 69, 75, -205, 25.4, 0.05); dashZ(-190, 18, 72);
  // проезды во дворах
  [[-122, -76, -76.7, -70.7], [-82, -76, -198, -21], [-15, -9, -198, -26], [-76, -15, -91, -85], [-76, -15, -144, -138], [-76, 69, -21, -15], [-15, 69, -26, -21]].forEach(([a, b, c, d]) => strip('road', a, b, c, d, 0.06));
  [[-73, -18, -83, -74], [-73, -18, -103, -93], [-73, -18, -136, -127.5], [-73, -18, -156, -146], [-73, -18, -195, -179.5], [18.5, 66.5, -195, -60]].forEach(q => lawn(...q));
  // парк через улицу
  lawn(-134, 80, 41, 74); strip('pave', -134, 80, 55, 58, 0.13); for (let x = -110; x < 80; x += 44) strip('pave', x, x + 2.6, 41, 74, 0.13);
  // места на парковках
  const bays = (x0, x1, z0, z1) => { for (let x = x0; x <= x1; x += 2.6) strip('mark', x - 0.05, x + 0.05, z0, z1, 0.075); };
  bays(-114, 66, 20.3, 25.2); bays(-12, 66, -25.8, -21.1); for (let z = 3.4; z > -190; z -= 2.6) if (z < -78 || z > -69) strip('mark', -121.9, -117, z - 0.05, z + 0.05, 0.075);

  /* ---------- Двор за нашим домом ---------- */
  const cols = ['orange', 'green', 'blue', 'red'], play = (x, z, i) => {
    B.add(M[cols[i % 4]], flat(disk(x, z, 5.1, 48), 0.07)); B.add(M[cols[(i + 2) % 4]], flat(disk(x + (i % 2 ? 2.4 : -2.4), z + (i % 2 ? 1.9 : -1.9), 2.5, 32), 0.085));
    [() => playTower(B, x + 1.2, z - 2.4, 0, [PM.red, PM.blue, PM.green][i % 3]), () => { swings(B, x, z + 2.8); springRider(B, x + 3.1, z - 1.6, 0.5, PM.yellow); }, () => { carousel(B, x + 2, z + 1.4); springRider(B, x - 2.6, z - 1.6, -0.4, PM.green); }, () => { sandbox(B, x - 1.8, z + 1.6); seesaw(B, x + 1.8, z - 2.2, 0.2); }, () => climbDome(B, x + 0.4, z)][i % 5]();
    bench(B, x - 2.2, z + 5.7, Math.PI); bin(B, x + 0.4, z + 5.8);
  };
  strip('sand', -74, -17, -49, -28.5, 0.04); [-67, -56, -45.5, -35, -24].forEach((x, i) => play(x, -38.5, i)); frame(-74, -17, -49, -28.5);
  lawn(19, 37, -56, -28.5); gazebo(B, 28, -42); lawn(61.5, 67, -56, -28.5); sportsCourt(B, 39.5, -54, 59.5, -31);
  for (let x = -70; x <= 64; x += 12) { if (x < -16 || x > 16) lampG(x, -27.4); lampG(x, -13.4); }
  // вдоль витрин: лавки, фонари, клумбы под деревьями
  for (let x = -110; x <= 64; x += 12) { bench(B, x + 6, 17.4, Math.PI); bin(B, x + 7.7, 17.7); lampG(x + 3, 19); B.add(M.curb, new THREE.CylinderGeometry(1.15, 1.15, 0.24, 24).translate(x, 0.12, 18.4)); B.add(M.grass, flat(disk(x, 18.4, 1.0, 20), 0.245)); }
  for (let x = -320; x <= 320; x += 28) { lampS(x, 36.2, Math.PI); if (x < -122 || x > 75) lampS(x + 14, 24.6, 0); }
  for (let z = -190; z < 8; z += 24) lampS(-133, z, Math.PI / 2);
  for (let x = -128; x < 80; x += 16) { bench(B, x, 54.2, 0); lampG(x + 7, 58.8); }
  B.build(g).forEach(m => { if (m.material === M.field) m.renderOrder = -1; });

  const poolM = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffb766, map: (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const q = cv.getContext('2d'), r = q.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,.85)'); r.addColorStop(0.35, 'rgba(255,255,255,.38)'); r.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = r; q.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(cv); })() });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), poolM, LAMPS.length); { const m = new THREE.Matrix4(); LAMPS.forEach(([x, z, r], i) => pools.setMatrixAt(i, m.makeScale(r, 1, r).setPosition(x, 0.16, z))); } pools.computeBoundingSphere(); pools.renderOrder = 1; pools.visible = false; g.add(pools);
  const night = d => { poolM.opacity = 0.62 * d; pools.visible = d > 0.02; };

  /* ---------- Деревья ---------- */
  const T = [], far = (x, z, d) => T.every(q => Math.hypot(q[1] - x, q[2] - z) > d);
  for (let x = -110; x <= 64; x += 12) T.push([x > -46 && x < 46 && Math.abs((x + 2) % 24) < 1 ? 'fruit' : 'plane', x, 18.4, x > -46 && x < 46 ? 0.72 : 0.85]);
  for (let x = -130; x <= 78; x += 10) T.push(['plane', x, 43.4, 0.9 + rnd() * 0.2]);
  for (let z = -190; z < 8; z += 11) if (z < -79 || z > -68) T.push(['plane', -112.5, z, 0.95]);
  for (let x = -330; x <= 330; x += 13) if (x < -138 || x > 84) T.push([rnd() < 0.3 ? 'poplar' : 'plane', x, 37.6, 0.9 + rnd() * 0.2]);
  for (let z = -330; z < 18; z += 14) T.push([rnd() < 0.4 ? 'poplar' : 'plane', -138.5, z, 0.9 + rnd() * 0.2]);
  for (let x = -72; x <= 66; x += 6) if (x < -42 || x > 42) T.push(['cypress', x, -12.2, 0.6]);
  const scatter = (x0, x1, z0, z1, n, gap, kinds, s = 1) => { for (let i = 0, k = 0; i < n * 30 && k < n; i++) { const x = x0 + 2 + rnd() * (x1 - x0 - 4), z = z0 + 2 + rnd() * (z1 - z0 - 4); if (far(x, z, gap)) { T.push([kinds[Math.floor(rnd() * kinds.length)], x, z, s * (0.85 + rnd() * 0.35)]); k++; } } };
  const few = coarse ? 0.55 : 1;
  scatter(-134, 80, 60, 74, 34 * few, 6, ['plane', 'plane', 'poplar', 'fruit']); scatter(-134, 80, 46, 54, 16 * few, 7, ['fruit', 'fruit', 'plane']);
  [[-73, -18, -83, -74, 7], [-73, -18, -103, -93, 8], [-73, -18, -136, -127.5, 7], [-73, -18, -156, -146, 8], [-73, -18, -195, -179.5, 12]].forEach(([a, b, c, d, n]) => scatter(a, b, c, d, n, 5.5, ['plane', 'fruit']));
  scatter(18.5, 66.5, -195, -60, 80 * few, 5.5, ['plane', 'plane', 'fruit', 'poplar'], 1.05); scatter(19, 37, -56, -28.5, 7, 4.5, ['fruit', 'plane'], 0.8); scatter(60, 68, -56, -28.5, 5, 4.5, ['plane'], 0.8);
  [-73, -61, -50, -40, -30, -18.5].forEach(x => T.push(['plane', x, -30.2, 0.75], ['fruit', x + 5, -47.6, 0.9]));
  for (let i = 0; i < 150 * few; i++) { const a = rnd() * 6.28, d = 170 + rnd() * 420, x = Math.cos(a) * d, z = -60 + Math.sin(a) * d; if ((x > -145 && x < 90 && z > -215 && z < 80) || (z > 18 && z < 42) || (x > -140 && x < -115)) continue; T.push([rnd() < 0.5 ? 'plane' : rnd() < 0.5 ? 'poplar' : 'fruit', x, z, 0.8 + rnd() * 0.5]); }
  const trees = plantTrees(T, R.rng(31)), crowns = trees.children.filter(m => m.material === PM.leaf); g.add(trees);
  crowns.forEach(m => { m.userData.noAO = true; }); trees.children.forEach(m => m.computeBoundingSphere());
  PM.leaf.alphaTest = 0.36;
  // голые ветки для зимы
  const TWIG = (() => {
    const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S; const q = cv.getContext('2d'), r = R.rng(5); q.lineCap = 'round';
    const br = (x, y, a, l, w) => { if (l < 9) return; const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; q.strokeStyle = r() < 0.3 ? '#d9dee4' : `rgb(${105 + r() * 40},${92 + r() * 34},${80 + r() * 30})`; q.lineWidth = w; q.beginPath(); q.moveTo(x, y); q.lineTo(x2, y2); q.stroke(); const n = 2 + Math.floor(r() * 2); for (let i = 0; i < n; i++) br(x2, y2, a + (r() - 0.5) * 1.5, l * (0.6 + r() * 0.2), w * 0.72); };
    for (let i = 0; i < 6; i++) br(S / 2, S / 2, (i / 6) * 6.28 + r(), 70 + r() * 22, 5.5);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return outdoor(new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 1 }), 0.55);
  })();
  // цветущие деревья весной: тот же рисунок листвы, но без зелени
  const BLOOM = (() => { const src = PM.leaf.map.image, cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height; const q = cv.getContext('2d'); q.drawImage(src, 0, 0); const d = q.getImageData(0, 0, cv.width, cv.height), p = d.data; for (let i = 0; i < p.length; i += 4) { const l = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11; p[i] = p[i + 1] = p[i + 2] = Math.min(255, 120 + l * 0.75); } q.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return outdoor(new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.36, side: THREE.DoubleSide, roughness: 1 })); })();
  const col = new THREE.Color(), AUT = [0xd9912c, 0xc65f22, 0xe3bb45, 0xa8481f, 0x9da33f, 0xd27a2a];
  function season(s) {
    crowns.forEach((m, mi) => {
      const kind = m.userData.treeKind, ever = kind === 'cypress', r = R.rng(100 + mi); m.material = s === 'winter' && !ever ? TWIG : s === 'spring' && kind === 'fruit' ? BLOOM : PM.leaf;
      for (let i = 0; i < m.count; i++) {
        const a = r(), b = r();
        if (ever) col.setHSL(0.35 + a * 0.03, 0.32, 0.2 + b * 0.05); else if (s === 'winter') col.setScalar(0.85 + a * 0.3);
        else if (s === 'autumn') col.set(AUT[Math.floor(a * AUT.length)]).multiplyScalar(0.95 + b * 0.35);
        else if (s === 'spring') { if (kind === 'fruit') col.setHSL(0.94 + a * 0.03, 0.75, 0.76 + b * 0.16); else col.setHSL(0.23 + b * 0.04, 0.58, 0.42 + a * 0.1); }
        else col.setHSL((kind === 'poplar' ? 0.25 : 0.27) + (a - 0.5) * 0.05, 0.42 + b * 0.1, 0.27 + a * 0.09);
        m.setColorAt(i, col);
      }
      m.instanceColor.needsUpdate = true;
    });
    const G = { spring: [0x8fc94c, 0xa3c661], summer: [0x7fae48, 0xa4b566], autumn: [0xa9a24e, 0xb9a263], winter: [0xa7a68c, 0xaaa68e] }[s]; M.grass.color.set(G[0]); M.field.color.set(G[1]);
  }

  /* ---------- Машины на парковках ---------- */
  {
    const spots = [], put = (x, z, ry) => spots.push([x, z, ry + (rnd() - 0.5) * 0.05]);
    const fill = coarse ? 0.26 : 0.46;
    for (let x = -112.7; x < 65; x += 2.6) if (rnd() < fill) put(x, 22.7, rnd() < 0.7 ? 0 : Math.PI);
    for (let x = -10.7; x < 65; x += 2.6) if (rnd() < fill) put(x, -23.5, rnd() < 0.6 ? Math.PI : 0);
    for (let z = 2.1; z > -188; z -= 2.6) if (rnd() < fill * 0.8 && (z < -80 || z > -67)) put(-119.4, z, rnd() < 0.5 ? Math.PI / 2 : -Math.PI / 2);
    for (let i = 0; i < (coarse ? 6 : 14); i++) put(-300 + rnd() * 600, rnd() < 0.5 ? 27.9 : 32.9, 0); spots.slice(-(coarse ? 6 : 14)).forEach(s => { s[2] = s[1] < 30 ? Math.PI / 2 : -Math.PI / 2; });
    const kinds = ['camry', 'lc', 'bmw', 'gclass', 'camry', 'mercS'], by = {}; spots.forEach((s, i) => { const k = kinds[Math.floor(rnd() * kinds.length)]; (by[k] = by[k] || []).push([...s, i]); });
    const paint = outdoor(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.08 })), PAL = [0xf2f2f0, 0xf2f2f0, 0x16181b, 0xa9aeb3, 0x5c6168, 0x7a1f20, 0x23466f, 0xe6e0d2, 0x3d4a3a].map(C), m4 = new THREE.Matrix4();
    Object.entries(by).forEach(([k, list]) => {
      const parts = {}; carParts(k).forEach(([key, geo]) => { const q = geo.index ? geo.toNonIndexed() : geo.clone(); ['uv1', 'uv2'].forEach(a => q.deleteAttribute(a)); (parts[key] = parts[key] || []).push(q); });
      Object.entries(parts).forEach(([key, arr]) => { if (coarse && (key === 'chrome' || key === 'trim')) return; const im = new THREE.InstancedMesh(mergeGeometries(arr), key === 'body' || key === 'roof' ? paint : carMat(key, k, 0), list.length); list.forEach(([x, z, ry, i], n) => { im.setMatrixAt(n, m4.makeRotationY(ry).setPosition(x, 0.06, z)); if (key === 'body' || key === 'roof') im.setColorAt(n, PAL[(i * 7) % PAL.length]); }); im.castShadow = true; im.computeBoundingSphere(); g.add(im); });
    });
  }

  /* ---------- Город за комплексом: настоящие дома и дороги ---------- */
  const cityG = new THREE.Group(); g.add(cityG);
  fetch('s-mxydglbt/data/city.json').then(r => r.json()).then(d => {
    const facade = lit => { const W = 512, cv = document.createElement('canvas'); cv.width = cv.height = W; const q = cv.getContext('2d'), r = R.rng(9), n = 8, s = W / n; q.fillStyle = lit ? '#000' : '#fff'; q.fillRect(0, 0, W, W);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i * s + s * 0.27, y = j * s + s * 0.24, w = s * 0.46, h = s * 0.5, on = r() < 0.45; if (lit) { if (on) { q.fillStyle = ['#ffd79a', '#ffe3b8', '#ffc777'][Math.floor(r() * 3)]; q.fillRect(x, y, w, h); } else r(); } else { r(); q.fillStyle = '#e9e6df'; q.fillRect(x - 3, y - 3, w + 6, h + 8); q.fillStyle = ['#56687a', '#64778a', '#4b5c6d'][Math.floor(on * 1 + r() * 2)]; q.fillRect(x, y, w, h); q.fillStyle = 'rgba(255,255,255,.7)'; q.fillRect(x + w / 2 - 1, y, 2, h); } }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t; };
    const wallM = glow(outdoor(new THREE.MeshStandardMaterial({ map: facade(false), vertexColors: true, roughness: 0.9, envMapIntensity: 0.7, emissive: 0xffffff, emissiveMap: facade(true) })), 0, 0.9), roofM = outdoor(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.7 }));
    const w = { p: [], n: [], u: [], c: [] }, f = { p: [], n: [], c: [] }, r = R.rng(77), WC = [0xf1ece2, 0xe8dfd0, 0xe6e2da, 0xdccfb9, 0xf4f0e8, 0xd9b99a].map(C), RC = [0x9a8f84, 0x8a5b4a, 0x7d7f83, 0xa8a49c, 0x5f7a6c, 0x9c6a50].map(C);
    d.b.forEach(a => {
      const h = a[0] / 10, pt = []; for (let i = 1; i < a.length; i += 2) pt.push([a[i] / 10, a[i + 1] / 10]);
      if (pt.some(([x, z]) => (z > 19 && z < 41 && Math.abs(x) < 430) || (x > -138 && x < -116 && z > -430 && z < 30))) return;     // не ставим дома на улицы
      const wc = WC[Math.floor(r() * WC.length)], rc = RC[Math.floor(r() * RC.length)]; let run = 0;
      pt.forEach(([x0, z0], i) => { const [x1, z1] = pt[(i + 1) % pt.length], L = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / L, nz = (x1 - x0) / L, k = Math.max(1, Math.round(L / 3)) / 8, v = Math.max(1, Math.round(h / 3.1)) / 8;
        [[x0, 0, z0, run, 0], [x1, 0, z1, run + k, 0], [x1, h, z1, run + k, v], [x0, 0, z0, run, 0], [x1, h, z1, run + k, v], [x0, h, z0, run, v]].forEach(([x, y, z, uu, vv]) => { w.p.push(x, y, z); w.n.push(nx, 0, nz); w.u.push(uu, vv); w.c.push(wc.r, wc.g, wc.b); }); run += k; });
      const tri = THREE.ShapeUtils.triangulateShape(pt.map(([x, z]) => new THREE.Vector2(x, -z)), []); tri.forEach(t => t.forEach(i => { f.p.push(pt[i][0], h, pt[i][1]); f.n.push(0, 1, 0); f.c.push(rc.r, rc.g, rc.b); }));
    });
    const geo = (o, uv) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); if (uv) q.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); return q; };
    wallM.side = roofM.side = THREE.DoubleSide; const a = new THREE.Mesh(geo(w, true), wallM), b = new THREE.Mesh(geo(f), roofM); [a, b].forEach(m => { m.receiveShadow = true; cityG.add(m); });
    // дороги: полосы вдоль линий, под ними шире — обочина
    const rb = new Bucket();
    d.r.forEach(q => { const wd = q[0] / 10; for (let i = 1; i + 3 < q.length; i += 2) { const x0 = q[i] / 10, z0 = q[i + 1] / 10, x1 = q[i + 2] / 10, z1 = q[i + 3] / 10, L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.5) continue; const ex = ((x1 - x0) / L) * wd * 0.35, ez = ((z1 - z0) / L) * wd * 0.35, nx = (-(z1 - z0) / L) * wd / 2, nz = ((x1 - x0) / L) * wd / 2;
      const quad = (k, y) => flat([[x0 - ex + nx * k, z0 - ez + nz * k], [x0 - ex - nx * k, z0 - ez - nz * k], [x1 + ex - nx * k, z1 + ez - nz * k], [x1 + ex + nx * k, z1 + ez + nz * k]], y); rb.add(M.pave2, quad(1.5, 0.0)); rb.add(M.road, quad(1, 0.04)); } });
    d.g.forEach(q => { const pt = []; for (let i = 0; i < q.length; i += 2) pt.push([q[i] / 10, q[i + 1] / 10]); rb.add(M.grass, flat(pt, -0.02)); });
    rb.build(cityG, { cast: false }); invalidate(4);
  }).catch(() => { /* без города — поле и холмы */ });
  g.traverse(o => { if (o.isMesh && o.material && o.material.userData) o.receiveShadow = true; });
  return { group: g, season, night, noAO: crowns, M };
}
