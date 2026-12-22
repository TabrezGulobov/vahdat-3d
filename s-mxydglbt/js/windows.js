/* Окна с «интерьером за стеклом» (interior mapping): каждое окно — объёмная комната с перспективой,
   без настоящей геометрии внутри. Квартиры — гостиные, спальни, кухни, детские; витрины — кафе,
   магазины одежды, минимаркеты, рестораны. Свет внутри зависит от времени суток, стекло отражает небо. */
import * as THREE from '../vendor/three/three.module.min.js';

const COLS = 5;                 // грани комнаты: задняя, левая, правая, пол, потолок
export const ROOM = { living: 0, bed: 1, kitchen: 2, living2: 3, kids: 4, dining: 5, cafe: 6, fashion: 7, market: 8, rest: 9 };
const ROWS = 10, CELL = 256;

/* ---------- Атлас интерьеров ---------- */
function paint(g, rng) {
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const glow = (x, y, r, c, a = 0.7) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c.replace('A', a)); gr.addColorStop(1, c.replace('A', 0)); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
  const parquet = (x, y, base) => { R(x, y, CELL, CELL, base); for (let j = 0; j < 16; j++) for (let i = 0; i < 4; i++) { g.fillStyle = `rgba(${rng() > 0.5 ? '255,235,200' : '80,50,25'},${0.05 + rng() * 0.08})`; g.fillRect(x + i * 64 + (j % 2) * 32, y + j * 16, 64, 15); } };
  const tiles = (x, y, a, b) => { for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) R(x + i * 32, y + j * 32, 31, 31, (i + j) % 2 ? a : b); };
  const ceil = (x, y, c = '#efece6', lamp = true) => { R(x, y, CELL, CELL, c); if (lamp) { glow(x + 128, y + 128, 110, 'rgba(255,240,210,A)', 0.55); R(x + 108, y + 118, 40, 20, '#fffdf6'); } };
  const art = (x, y, w, h) => { R(x - 4, y - 4, w + 8, h + 8, '#3a2a1e'); R(x, y, w, h, ['#c2643c', '#7d8f9c', '#d2a24c', '#9fae8f'][Math.floor(rng() * 4)]); R(x + w * 0.2, y + h * 0.3, w * 0.5, h * 0.4, 'rgba(255,255,255,.35)'); };
  const plant = (x, y) => { R(x - 12, y - 30, 24, 30, '#c9b8a4'); for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#3e6b34' : '#5c8c45'; g.beginPath(); g.ellipse(x + (rng() - 0.5) * 40, y - 40 - rng() * 50, 12, 22, rng() * 3, 0, 7); g.fill(); } };
  const door = (x, y, c = '#6e4b33') => { R(x, y + 60, 70, 196, c); R(x + 56, y + 150, 8, 4, '#d8c39b'); };
  const shelfRow = (x, y, w, h, n, cols) => { for (let r = 0; r < n; r++) { const yy = y + r * (h / n); R(x, yy + h / n - 6, w, 6, '#ded9cf'); for (let k = 0; k < w; k += 9 + rng() * 6) R(x + k, yy + 6 + rng() * 10, 7, h / n - 14 - rng() * 8, cols[Math.floor(rng() * cols.length)]); } };
  const sofa = (x, y, w, c) => { R(x, y + 40, w, 50, c); R(x, y, w, 60, c); R(x - 12, y + 20, 16, 70, c); R(x + w - 4, y + 20, 16, 70, c); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x, y + 56, w, 6); R(x + 20, y + 14, 40, 34, '#c2643c'); R(x + w - 62, y + 14, 40, 34, '#9fae8f'); };
  const lamp = (x, y) => { R(x - 2, y, 4, 120, '#222'); g.fillStyle = '#fff3df'; g.beginPath(); g.moveTo(x - 22, y + 30); g.lineTo(x + 22, y + 30); g.lineTo(x + 14, y); g.lineTo(x - 14, y); g.fill(); glow(x, y + 20, 60, 'rgba(255,220,160,A)', 0.4); };
  const people = (x, y, s = 1) => { const c = ['#2f4a63', '#b33a3a', '#e8e2d6', '#3b8e5a', '#d2a24c'][Math.floor(rng() * 5)]; R(x - 9 * s, y - 52 * s, 18 * s, 34 * s, c); R(x - 7 * s, y - 18 * s, 6 * s, 18 * s, '#2b2f36'); R(x + 1 * s, y - 18 * s, 6 * s, 18 * s, '#2b2f36'); g.fillStyle = '#c99a73'; g.beginPath(); g.arc(x, y - 60 * s, 8 * s, 0, 7); g.fill(); };
  const cellXY = (row, col) => [col * CELL, row * CELL];
  const wall = (row, col, c) => { const [x, y] = cellXY(row, col); R(x, y, CELL, CELL, c); R(x, y + 236, CELL, 20, 'rgba(255,255,255,.55)'); return [x, y]; };

  // 0 гостиная
  { const c = '#e9e1d2'; let [x, y] = wall(0, 0, c); R(x + 50, y + 186, 156, 50, '#b98d60'); R(x + 66, y + 110, 124, 72, '#111'); R(x + 70, y + 114, 116, 64, '#1f2a36'); art(x + 100, y + 40, 56, 40); plant(x + 30, y + 236);
    [x, y] = wall(0, 1, c); shelfRow(x + 70, y + 70, 120, 166, 4, ['#c2643c', '#9fae8f', '#d2a24c', '#5b3f2c', '#f5f2ec']); lamp(x + 30, y + 120);
    [x, y] = wall(0, 2, c); door(x + 150, y); art(x + 40, y + 80, 60, 70);
    [x, y] = cellXY(0, 3); parquet(x, y, '#b48a5e'); R(x + 50, y + 70, 156, 110, '#ded4c2'); R(x + 60, y + 80, 136, 90, '#cbb48f');
    [x, y] = cellXY(0, 4); ceil(x, y); }
  // 1 спальня
  { const c = '#dfe6ea'; let [x, y] = wall(1, 0, c); R(x + 50, y + 120, 156, 50, '#6f6a62'); R(x + 46, y + 160, 164, 76, '#f5f2ec'); R(x + 46, y + 196, 164, 40, '#c2643c'); R(x + 14, y + 190, 30, 46, '#b98d60'); R(x + 212, y + 190, 30, 46, '#b98d60'); glow(x + 30, y + 176, 30, 'rgba(255,220,160,A)'); glow(x + 226, y + 176, 30, 'rgba(255,220,160,A)'); art(x + 92, y + 50, 72, 44);
    [x, y] = wall(1, 1, c); R(x + 40, y + 30, 170, 206, '#f4f1ea'); for (let i = 1; i < 4; i++) R(x + 40 + i * 42, y + 30, 2, 206, '#cfc8bc');
    [x, y] = wall(1, 2, c); door(x + 160, y, '#8a6a4f'); plant(x + 60, y + 236);
    [x, y] = cellXY(1, 3); parquet(x, y, '#a88360'); R(x + 40, y + 20, 176, 120, '#e8e2d6');
    [x, y] = cellXY(1, 4); ceil(x, y); }
  // 2 кухня
  { const c = '#f0ede6'; let [x, y] = wall(2, 0, c); R(x + 10, y + 150, 236, 86, '#f7f6f2'); R(x + 10, y + 146, 236, 8, '#323234'); R(x + 10, y + 40, 236, 70, '#f7f6f2'); for (let i = 0; i < 6; i++) { R(x + 12 + i * 39, y + 160, 1.5, 76, '#bbb'); R(x + 12 + i * 39, y + 42, 1.5, 66, '#bbb'); } R(x + 10, y + 110, 236, 36, '#d9dcdc'); R(x + 186, y + 30, 60, 206, '#e9eaea');
    [x, y] = wall(2, 1, c); R(x + 60, y + 150, 120, 10, '#b98d60'); R(x + 66, y + 160, 8, 76, '#5b3f2c'); R(x + 166, y + 160, 8, 76, '#5b3f2c'); g.fillStyle = '#333'; g.beginPath(); g.arc(x + 120, y + 70, 22, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 120, y + 70, 18, 0, 7); g.fill();
    [x, y] = wall(2, 2, c); shelfRow(x + 40, y + 60, 160, 90, 2, ['#c2643c', '#f5f2ec', '#9fae8f', '#d2a24c']);
    [x, y] = cellXY(2, 3); tiles(x, y, '#d8d3cb', '#cbc5bb');
    [x, y] = cellXY(2, 4); ceil(x, y); }
  // 3 гостиная с диваном
  { const c = '#c9d6dc'; let [x, y] = wall(3, 0, c); sofa(x + 40, y + 146, 176, '#8f877b'); art(x + 70, y + 50, 50, 64); art(x + 140, y + 60, 50, 50); plant(x + 228, y + 236);
    [x, y] = wall(3, 1, c); R(x + 60, y + 190, 140, 46, '#5b3f2c'); R(x + 70, y + 110, 120, 70, '#121416');
    [x, y] = wall(3, 2, c); door(x + 30, y); lamp(x + 200, y + 116);
    [x, y] = cellXY(3, 3); parquet(x, y, '#9c7552'); R(x + 30, y + 90, 196, 130, '#7d8f9c');
    [x, y] = cellXY(3, 4); ceil(x, y); }
  // 4 детская
  { const c = '#f4e3b8'; let [x, y] = wall(4, 0, c); R(x + 30, y + 90, 150, 12, '#3b8ed0'); R(x + 30, y + 180, 150, 56, '#f5f2ec'); R(x + 30, y + 100, 150, 30, '#e57a2e'); R(x + 30, y + 90, 8, 146, '#3b8ed0'); R(x + 172, y + 90, 8, 146, '#3b8ed0'); for (let i = 0; i < 5; i++) { g.fillStyle = ['#d94f3d', '#4fa35a', '#3b8ed0', '#f2b134', '#8e5bb5'][i]; g.beginPath(); g.arc(x + 210 + (i % 2) * 18, y + 60 + i * 30, 10, 0, 7); g.fill(); }
    [x, y] = wall(4, 1, c); shelfRow(x + 50, y + 100, 150, 136, 3, ['#d94f3d', '#4fa35a', '#3b8ed0', '#f2b134']);
    [x, y] = wall(4, 2, c); door(x + 150, y, '#f4f1ea'); art(x + 40, y + 70, 70, 50);
    [x, y] = cellXY(4, 3); parquet(x, y, '#c29a6e'); g.fillStyle = '#4fa35a'; g.beginPath(); g.arc(x + 128, y + 128, 80, 0, 7); g.fill();
    [x, y] = cellXY(4, 4); ceil(x, y, '#f6f1e2'); }
  // 5 столовая
  { const c = '#e6ddd0'; let [x, y] = wall(5, 0, c); R(x + 30, y + 120, 196, 116, '#5b3f2c'); for (let i = 0; i < 3; i++) R(x + 40 + i * 64, y + 130, 56, 60, '#d9cbb5'); art(x + 92, y + 30, 72, 60);
    [x, y] = wall(5, 1, c); R(x + 70, y + 170, 140, 10, '#b98d60'); for (let i = 0; i < 3; i++) { R(x + 80 + i * 46, y + 120, 30, 50, '#8f877b'); R(x + 84 + i * 46, y + 180, 4, 56, '#5b3f2c'); }
    [x, y] = wall(5, 2, c); plant(x + 128, y + 236); lamp(x + 60, y + 116);
    [x, y] = cellXY(5, 3); parquet(x, y, '#8f6a48');
    [x, y] = cellXY(5, 4); ceil(x, y); }
  // 6 кафе
  { const c = '#3d2a1e'; let [x, y] = wall(6, 0, '#e9dcc6'); R(x + 10, y + 160, 236, 76, c); R(x + 10, y + 154, 236, 8, '#f1eee9'); R(x + 30, y + 120, 50, 34, '#b9bdc2'); R(x + 160, y + 126, 70, 28, 'rgba(255,240,214,.9)'); for (let i = 0; i < 6; i++) R(x + 164 + i * 11, y + 136, 8, 8, '#c2643c');
    R(x + 40, y + 30, 176, 70, '#1d1f1e'); g.fillStyle = '#e9d9b6'; for (let i = 0; i < 6; i++) R(x + 52 + (i % 2) * 86, y + 44 + Math.floor(i / 2) * 16, 60, 5, '#e9d9b6'); for (let i = 0; i < 3; i++) glow(x + 60 + i * 68, y + 112, 26, 'rgba(255,215,150,A)', 0.8); people(x + 128, y + 160, 0.9);
    [x, y] = wall(6, 1, '#d8c7ad'); for (let i = 0; i < 3; i++) { R(x + 20 + i * 76, y + 176, 50, 8, '#f1eee9'); R(x + 42 + i * 76, y + 184, 6, 52, '#222'); R(x + 14 + i * 76, y + 150, 16, 50, '#8f6a48'); people(x + 64 + i * 76, y + 200, 0.75); }
    art(x + 60, y + 50, 60, 70); art(x + 150, y + 60, 50, 50);
    [x, y] = wall(6, 2, '#d8c7ad'); shelfRow(x + 30, y + 50, 200, 90, 3, ['#f1eee9', '#c2643c', '#b98d60']); plant(x + 128, y + 236);
    [x, y] = cellXY(6, 3); parquet(x, y, '#9c7552'); for (let i = 0; i < 6; i++) { g.fillStyle = '#f1eee9'; g.beginPath(); g.arc(x + 50 + (i % 3) * 78, y + 70 + Math.floor(i / 3) * 110, 20, 0, 7); g.fill(); }
    [x, y] = cellXY(6, 4); R(x, y, CELL, CELL, '#2b2420'); for (let i = 0; i < 6; i++) glow(x + 50 + (i % 3) * 78, y + 70 + Math.floor(i / 3) * 110, 40, 'rgba(255,210,140,A)', 0.9); }
  // 7 магазин одежды
  { const c = '#f3f1ec'; let [x, y] = wall(7, 0, c); shelfRow(x + 14, y + 40, 228, 160, 4, ['#2f4a63', '#c2643c', '#e8e2d6', '#1d1f22', '#9fae8f', '#b33a3a']); R(x + 14, y + 30, 228, 6, 'rgba(255,255,255,.9)'); glow(x + 128, y + 30, 120, 'rgba(255,250,235,A)', 0.4); people(x + 60, y + 236, 0.95); people(x + 190, y + 236, 0.95);
    for (const ci of [1, 2]) { [x, y] = wall(7, ci, c); R(x + 20, y + 90, 216, 5, '#b9bdc2'); for (let k = 0; k < 40; k++) R(x + 24 + k * 5.2, y + 95, 4.4, 70 + (k % 3) * 8, ['#2f4a63', '#c2643c', '#e8e2d6', '#1d1f22', '#9fae8f', '#b33a3a', '#d2a24c'][(k * 3 + ci) % 7]); R(x + 20, y + 190, 216, 46, '#b98d60'); }
    [x, y] = cellXY(7, 3); tiles(x, y, '#ece8e1', '#e4dfd6');
    [x, y] = cellXY(7, 4); R(x, y, CELL, CELL, '#fbfaf7'); for (let i = 0; i < 4; i++) R(x + 20, y + 30 + i * 60, 216, 8, '#fffef8'); }
  // 8 минимаркет / аптека
  { const c = '#eef2f3'; let [x, y] = wall(8, 0, c); for (let i = 0; i < 4; i++) { R(x + 10 + i * 60, y + 40, 56, 196, '#dfe9f1'); shelfRow(x + 14 + i * 60, y + 50, 48, 180, 5, ['#d94f3d', '#f2b134', '#3b8ed0', '#4fa35a', '#f4f1ea']); R(x + 10 + i * 60, y + 40, 3, 196, '#9aa'); } glow(x + 128, y + 30, 140, 'rgba(230,245,255,A)', 0.5);
    for (const ci of [1, 2]) { [x, y] = wall(8, ci, c); R(x + 10, y + 40, 236, 196, '#f7f8f8'); shelfRow(x + 14, y + 50, 228, 186, 5, ['#d94f3d', '#f2b134', '#3b8ed0', '#4fa35a', '#8e5bb5', '#e57a2e']); people(x + 128, y + 236, 0.9); }
    [x, y] = cellXY(8, 3); tiles(x, y, '#e5e2dc', '#dcd8d0');
    [x, y] = cellXY(8, 4); R(x, y, CELL, CELL, '#f4f5f5'); for (let i = 0; i < 4; i++) R(x + 20 + i * 60, y + 20, 14, 216, '#ffffff'); }
  // 9 ресторан / чайхана
  { const c = '#4a2f22'; let [x, y] = wall(9, 0, '#6b4430'); R(x + 10, y + 70, 236, 166, c); shelfRow(x + 20, y + 80, 216, 90, 3, ['#d2a24c', '#9fae8f', '#c2643c', '#f1eee9']); R(x + 10, y + 180, 236, 56, '#2b1d16'); for (let i = 0; i < 4; i++) glow(x + 40 + i * 60, y + 40, 30, 'rgba(255,200,120,A)', 0.9);
    for (const ci of [1, 2]) { [x, y] = wall(9, ci, '#7a5038'); for (let i = 0; i < 2; i++) { R(x + 30 + i * 110, y + 150, 90, 86, '#8c2f2a'); R(x + 40 + i * 110, y + 180, 70, 8, '#d8c39b'); people(x + 75 + i * 110, y + 200, 0.75); } art(x + 90, y + 50, 70, 60); }
    [x, y] = cellXY(9, 3); parquet(x, y, '#5e3b28'); for (let i = 0; i < 4; i++) R(x + 40 + (i % 2) * 110, y + 50 + Math.floor(i / 2) * 110, 66, 66, '#f1eee9');
    [x, y] = cellXY(9, 4); R(x, y, CELL, CELL, '#2e1f18'); for (let i = 0; i < 4; i++) glow(x + 70 + (i % 2) * 116, y + 70 + Math.floor(i / 2) * 116, 50, 'rgba(255,190,110,A)', 0.95); }
}
let ATLAS = null;
export function roomAtlas(aniso) {
  if (ATLAS) return ATLAS;
  const cv = document.createElement('canvas'); cv.width = COLS * CELL; cv.height = ROWS * CELL;
  paint(cv.getContext('2d'), window.RES.rng(808));
  ATLAS = new THREE.CanvasTexture(cv);
  ATLAS.colorSpace = THREE.SRGBColorSpace;
  ATLAS.anisotropy = aniso;
  ATLAS.generateMipmaps = true;
  return ATLAS;
}

/* ---------- Шейдер ---------- */
// общие для всех окон параметры освещения — обновляются из atmos.js
export const WIN = { uDay: { value: 1 }, uLitProb: { value: 0.05 }, uSky: { value: new THREE.Color(0xbcd0e2) }, uLamp: { value: new THREE.Color(0xffd7a0) } };

export function windowMaterial(atlas, planes) {
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uAtlas: { value: null } }]),
    vertexShader: `
      attribute float aRoom; attribute float aSeed; attribute vec4 aBox;
      varying vec3 vLocal, vCam, vScale, vN; varying float vRoom, vSeed; varying vec4 vBox;
      #include <common>
      #include <fog_pars_vertex>
      #include <clipping_planes_pars_vertex>
      #include <logdepthbuf_pars_vertex>
      void main() {
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix;
        #endif
        vLocal = position; vN = normal;
        vCam = (inverse(m) * vec4(cameraPosition, 1.0)).xyz;
        vScale = vec3(length(m[0].xyz), length(m[1].xyz), length(m[2].xyz));
        vRoom = aRoom; vSeed = aSeed; vBox = aBox;
        vec4 mvPosition = viewMatrix * m * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        #include <clipping_planes_vertex>
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform sampler2D uAtlas; uniform float uDay, uLitProb; uniform vec3 uSky, uLamp;
      varying vec3 vLocal, vCam, vScale, vN; varying float vRoom, vSeed; varying vec4 vBox;
      #include <common>
      #include <fog_pars_fragment>
      #include <clipping_planes_pars_fragment>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <clipping_planes_fragment>
        #include <logdepthbuf_fragment>
        vec3 col;
        if (vN.z < 0.5) col = vec3(0.09, 0.1, 0.11);        // торцы стекла — тёмная рама
        else {
          // луч от камеры в метрах, в осях окна: x — вдоль, y — вверх, z — вглубь комнаты
          vec3 dm = (vLocal - vCam) * vScale;
          vec3 d = vec3(dm.x, dm.y, -dm.z);
          vec3 o = vec3(vLocal.x * vScale.x, vLocal.y * vScale.y, 0.0);
          float hw = vBox.z * 0.5, fl = vBox.x, ce = vBox.y, dep = vBox.w;
          vec3 bmin = vec3(-hw, fl, 0.0), bmax = vec3(hw, ce, dep);
          vec3 tt = (mix(bmin, bmax, step(0.0, d)) - o) / d;
          float t = min(min(tt.x, tt.y), tt.z);
          vec3 h = o + d * t;
          vec3 n = (h - bmin) / (bmax - bmin);          // 0..1 внутри комнаты
          float face; vec2 uv;
          if (t == tt.z) { face = 0.0; uv = n.xy; }
          else if (t == tt.x) { face = d.x < 0.0 ? 1.0 : 2.0; uv = vec2(d.x < 0.0 ? n.z : 1.0 - n.z, n.y); }
          else { face = d.y < 0.0 ? 3.0 : 4.0; uv = vec2(n.x, d.y < 0.0 ? 1.0 - n.z : n.z); }
          float row = 9.0 - vRoom;
          vec2 auv = (vec2(face, row) + clamp(uv, 0.004, 0.996)) / vec2(5.0, 10.0);
          bool shop = vRoom > 5.5;
          col = texture2D(uAtlas, auv, shop ? 3.4 : 1.2).rgb;      // комната за стеклом чуть размыта: взгляд остаётся на фасаде
          float lit = shop ? 1.0 : step(fract(vSeed * 7.31), uLitProb);
          float deep = n.z;
          vec3 light = vec3(uDay) * mix(0.95, 0.42, deep) * (shop ? 0.34 : 0.4) + lit * uLamp * (shop ? 0.42 : 0.7) * (1.1 - 0.35 * deep);
          if (shop) col = mix(vec3(dot(col, vec3(0.3, 0.55, 0.15))) * vec3(1.08, 1.0, 0.86), col, 0.35);   // витрины спокойные, без ярких пятен
          col *= light + 0.03;
          // шторы и тюль в квартирах
          if (!shop) {
            float e = min(vLocal.x + 0.5, 0.5 - vLocal.x), cw = 0.05 + 0.13 * fract(vSeed * 3.7);
            vec3 cc = mix(vec3(0.93, 0.9, 0.84), vec3(0.62, 0.55, 0.47), step(0.6, fract(vSeed * 11.0)));
            vec3 cl = cc * (vec3(uDay * 0.85) + lit * uLamp * 0.9 + 0.03);
            col = mix(col, cl, e < cw ? 0.9 : 0.06 * step(0.5, fract(vSeed * 5.3)));
          }
          // отражение неба в стекле (Френель)
          vec3 vd = normalize(dm);
          float fr = (shop ? 0.3 : 0.55) + 0.6 * pow(1.0 - abs(vd.z), 3.0);
          vec3 sk = uSky * (0.72 + 0.5 * (vLocal.y + 0.5)) * (shop ? 0.55 : 1.0);            // к верху стекла светлее, как на рендере
          col = mix(col, sk, clamp(fr, 0.0, 1.0) * 0.86);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    fog: true,
    clipping: true,
  });
  m.uniforms.uAtlas.value = atlas;
  Object.assign(m.uniforms, WIN);
  m.clippingPlanes = planes;
  m.clipShadows = true;
  return m;
}

// InstancedMesh окон: list = [{ matrix, room, seed, box: [пол, потолок, ширина комнаты, глубина] }]
export function windowMesh(list, material) {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const n = list.length, room = new Float32Array(n), seed = new Float32Array(n), box = new Float32Array(n * 4);
  list.forEach((w, i) => { room[i] = w.room; seed[i] = w.seed; box.set(w.box, i * 4); });
  geo.setAttribute('aRoom', new THREE.InstancedBufferAttribute(room, 1));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
  geo.setAttribute('aBox', new THREE.InstancedBufferAttribute(box, 4));
  const im = new THREE.InstancedMesh(geo, material, n);
  list.forEach((w, i) => im.setMatrixAt(i, w.matrix));
  im.receiveShadow = false;
  return im;
}
