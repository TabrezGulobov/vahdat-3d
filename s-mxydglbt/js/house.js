/* Дом снаружи: один дом из трёх одинаковых блоков стена к стене, фасад по рендерам архитектора (1–8).
   Геометрия та же, что в 3D-приложении (Unreal: building_block.py), размеры и окна — из js/data.js.
   Всё собрано из коробок: одинаковые материалы рисуются одним вызовом (InstancedMesh). */
import * as THREE from '../vendor/three/three.module.min.js';
import { ROOM, roomAtlas, windowMaterial, windowMesh } from './windows.js';
import { outdoor } from './sky.js';

const R = window.RES;
const W = 27, E = 0.15;                                   // ширина блока по осям; наружная грань стены от оси
const PODIUM = R.floorY(R.RES_FROM), TOP = R.TOP, FH = R.FH, CEIL = R.CEIL, ROOF = TOP + R.ATTIC, FLOORS = R.FLOORS;
const fy = f => R.floorY(f);
const RES_F = Array.from({ length: FLOORS - R.RES_FROM + 1 }, (_, i) => R.RES_FROM + i);
const BELTS = [6, 11];                                    // карнизы под полом этих этажей
export const HOUSE_TOP = ROOF + 2.9;

// остальные дома комплекса с рендера 8: только фасад. Блок: [x, z, поворот°, вид]; вид: T — глухой торец, F — стык (слева и справа)
export const COMPLEX = [
  { box: [-105, -69.3, -54.2, 8.5], corner: [-105, -15.3, 23.8], blocks: [[-67.7, 0, 0, 'FT'], [-96.5, -28.8, 90, 'FF'], [-96.5, -55.8, 90, 'TF']] },
  { box: [-105, -186.1, -88, -78.1], blocks: [[-96.5, -91.6, 90, 'FT'], [-96.5, -118.6, 90, 'FF'], [-96.5, -145.6, 90, 'FF'], [-96.5, -172.6, 90, 'TF']] },
  { box: [-71.7, -68.7, -17.7, -51.7], blocks: [[-58.2, -60.2, 0, 'TF'], [-31.2, -60.2, 0, 'FT']] },
  { box: [-71.7, -122.7, -17.7, -105.7], blocks: [[-58.2, -114.2, 0, 'TF'], [-31.2, -114.2, 0, 'FT']] },
  { box: [-71.7, -175.9, -17.7, -158.9], blocks: [[-58.2, -167.4, 0, 'TF'], [-31.2, -167.4, 0, 'FT']] },
  { box: [-6, -176.7, 11, -95.7], blocks: [[2.5, -109.2, -90, 'TF'], [2.5, -136.2, -90, 'FF'], [2.5, -163.2, -90, 'FT']] },
  { box: [-5.7, -83.8, 11.3, -29.8], blocks: [[2.8, -43.3, -90, 'TF'], [2.8, -70.3, -90, 'FT']] },
];

export function makeHouse(plane, aniso, coarse) {
  const clip = { clippingPlanes: [plane], clipShadows: true, envMapIntensity: 0.72 };
  const mat = (color, roughness, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...clip, ...o });
  const M = {
    Plaster: mat(0xf6f4ef, 0.9), Trim: mat(0xfefdfa, 0.75), Granite: mat(0xa8947a, 0.62), RoofLight: mat(0xd2cfc8, 0.95),
    Grille: mat(0x1c1d20, 0.65, 0.2), Mullion: mat(0x1a1c1f, 0.45, 0.5), Spandrel: mat(0x35506b, 0.08, 0.35, { envMapIntensity: 1.3 }),
    Gold: mat(0xc9a86a, 0.35, 0.8), Solar: mat(0x1b3156, 0.15, 0.55),
  };
  // травертин цоколя: горизонтальные швы через 0,65 м и лёгкая неоднородность камня
  M.Granite.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wp = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nwp = instanceMatrix * wp;\n#endif\nvW = (modelMatrix * wp).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;\nfloat h3(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float row = floor(vW.y / 0.65), j = abs(fract(vW.y / 0.65) - 0.5) * 0.65;
        float st = h3(vec3(row, floor((vW.x + vW.z) / 1.3 + mod(row, 2.0) * 0.5), 1.0));
        diffuseColor.rgb *= 0.94 + 0.1 * st;
        diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 0.03, 0.325 - j));`);
  };
  Object.values(M).forEach(m => outdoor(m));
  let B = {}, WIN = [];
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), X1 = new THREE.Vector3(1, 0, 0), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  const matrix = (w, h, d, x, y, z, pitch = 0) => m4.compose(v1.set(x, y, z), q4.setFromAxisAngle(X1, pitch), v2.set(w, h, d)).clone();
  const box = (k, w, h, d, x, y, z, pitch) => { if (w > 0.004 && h > 0.004 && d > 0.004) (B[k] = B[k] || []).push(matrix(w, h, d, x, y, z, pitch)); };
  const rnd = R.rng(2026);
  const aptRoom = type => { const r = rnd(); return type === 'kitchen' ? (r < 0.3 ? ROOM.dining : ROOM.kitchen) : type === 'loggia' ? (r < 0.5 ? ROOM.bed : ROOM.kitchen) : r < 0.45 ? ROOM.living2 : ROOM.living; };

  R.TOWERS.forEach((t, ti) => block(t, ti === 0, ti === R.TOWERS.length - 1));

  function block(t, first, last) {
    const res = R.LAYOUTS[t.id + 'res'], c1 = R.LAYOUTS[t.id + 'com1'], use = R.byFloor(t.id, 1);
    const gx = x => x - W / 2 + t.ox, gz = z => z - R.ZC;
    const lo = first ? -99 : 0, hi = last ? 99 : W;
    // коробка в метрах плана блока, обрезанная по соседям
    const lb = (k, x0, x1, y0, y1, z0, z1) => { x0 = Math.max(x0, lo); x1 = Math.min(x1, hi); if (x1 - x0 > 0.005) box(k, x1 - x0, y1 - y0, z1 - z0, gx((x0 + x1) / 2), (y0 + y1) / 2, gz((z0 + z1) / 2)); };
    const both = (k, x0, x1, ...a) => { lb(k, x0, x1, ...a); lb(k, W - x1, W - x0, ...a); };
    const L = first ? -E : 0, Rr = last ? W + E : W;
    const S0 = 17 + E, N0 = -E, SB = 18.65 + E, SA = 18.85 + E, NB = -1.65 - E, NK = -1.9 - E;   // плоскости стен и выступов
    const BX = 2.65 - E, AX = 6.5 - E, GX = 10.9 + E;

    // ---- объём ----
    lb('Granite', L, Rr, 0, PODIUM, N0, S0);
    lb('Granite', 6.5 - E, 20.5 + E, 0, PODIUM, NK, 0);
    lb('Plaster', L, Rr, PODIUM, TOP, N0, S0);
    both('Plaster', BX, GX, PODIUM, TOP, 17, SB);
    both('Plaster', AX, 9.9 + E, PODIUM, TOP, 17, SA);
    both('Plaster', BX, 6.5, PODIUM, TOP, NB, 0);
    both('Plaster', 6.5 - E, 9.9 + E, PODIUM, TOP, NK, 0);

    // ---- двойные карнизы: нижняя полка и верхняя, шире ----
    const cornice = (x0, x1, zf, s, y, k = 1, side0 = true, side1 = true, back = 0.4) => [[-0.42, -0.08, 0.3 * k], [-0.08, 0.24, 0.58 * k]].forEach(([d0, d1, out]) => {
      const a = x0 - (side0 ? out : 0), b = x1 + (side1 ? out : 0), z = [zf - s * back, zf + s * out].sort((p, q) => p - q);
      lb('Trim', a, b, y + d0, y + d1, z[0], z[1]);
    });
    const corniceM = (x0, x1, zf, s, y, k = 1, side0 = true, side1 = true, back = 0.4) => { cornice(x0, x1, zf, s, y, k, side0, side1, back); cornice(W - x1, W - x0, zf, s, y, k, side1, side0, back); };
    const LEG0 = 9.3, LEG1 = GX;                          // «нога» портала: идёт снизу доверху, карнизы в неё упираются
    BELTS.forEach(f => {
      const y = fy(f) - 0.1;
      corniceM(-E, BX, S0, 1, y, 1, true, false);
      corniceM(BX, AX, SB, 1, y, 1, true, false, SB - S0 + 0.1);
      corniceM(AX, LEG0, SA, 1, y, 1, true, false, SA - S0 + 0.1);
      corniceM(-E, BX, N0, -1, y, 1, true, false);
      corniceM(BX, 6.5, NB, -1, y, 1, true, false, 1.6);
      corniceM(6.5 - E, 9.35, NK, -1, y, 1, true, false, 1.8);
    });
    const yt = TOP - 0.12;
    corniceM(-E, BX, S0, 1, yt, 1.25, true, false);
    corniceM(BX, AX, SB, 1, yt, 1.25, true, false, SB - S0 + 0.1);
    cornice(AX, W - AX, SA, 1, yt, 1.25, true, true, SA - S0 + 0.1);
    lb('Trim', LEG0, W - LEG0, TOP - 1.15, TOP - 0.5, S0, SA + 0.12);
    corniceM(-E, BX, N0, -1, yt, 1.25, true, false);
    corniceM(BX, 6.5, NB, -1, yt, 1.25, true, false, 1.6);
    corniceM(6.5 - E, 9.35, NK, -1, yt, 1.25, true, false, 1.8);
    lb('RoofLight', L, Rr, TOP, TOP + 0.14, N0, S0);

    // ---- ноги портала, пилястры ----
    both('Plaster', LEG0, LEG1, PODIUM, TOP - 0.5, SB, SA + 0.22);
    both('Trim', LEG0 + 0.1, LEG0 + 0.24, PODIUM, TOP - 1.15, SA + 0.22, SA + 0.27);
    both('Trim', LEG1 - 0.24, LEG1 - 0.1, PODIUM, TOP - 1.15, SA + 0.22, SA + 0.27);
    both('Plaster', 9.35, 9.9 + E, PODIUM, ROOF + 0.3, NK - 0.22, NK);
    const tiers = [[PODIUM, fy(6) - 0.5], [fy(6) + 0.1, fy(11) - 0.5], [fy(11) + 0.1, TOP - 0.6]];
    tiers.forEach(([y0, y1]) => {
      both('Trim', BX, BX + 0.4, y0, y1, SB, SB + 0.08);
      both('Trim', AX, AX + 0.45, y0, y1, SA, SA + 0.1);
      both('Trim', 6.2, 6.5 - E, y0, y1, NB - 0.08, NB);
      both('Trim', 6.5 - E, 6.7, y0, y1, NK - 0.08, NK);
    });
    // ---- решётки ниш кондиционеров на боковых гранях выступов ----
    RES_F.forEach(f => {
      const a = fy(f) + 0.12, b = fy(f) + FH - 0.06;
      both('Grille', BX - 0.04, BX + 0.02, a, b, S0 + 0.12, SB - 0.1);
      both('Grille', GX - 0.02, GX + 0.04, a, Math.min(b, TOP - 1.2), S0 + 0.12, SB - 0.1);
      both('Grille', BX - 0.04, BX + 0.02, a, b, NB + 0.1, N0 - 0.12);
    });

    // ---- окна: стекло с комнатой за ним, тёмная рама, белый широкий наличник ----
    const wbox = (k, w, h, dep, wn, off, y, shift = 0) => box(k, w, h, dep, wn.x + shift, y, wn.z + wn.nz * (E + off));
    const pane = (wn, y, h, w, room, mid, depth = 4.2, ceil = CEIL, off = 0) => {
      const mm = new THREE.Matrix4().compose(new THREE.Vector3(wn.x, y, wn.z + wn.nz * (E + off)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), wn.nz > 0 ? 0 : Math.PI), new THREE.Vector3(w, h, 0.06));
      WIN.push({ matrix: mm, room, seed: rnd(), box: [-mid, ceil - mid, Math.max(w + 1.2, 3), depth] });
    };
    res.wins.forEach(wn => {
      if (wn.inner || wn.type === 'vest') return;
      const w = wn.w, gh = wn.y1 - wn.y0;
      if (wn.type === 'loggia' && gh > 2.2) {             // витраж лоджии: синяя лента от карниза до карниза
        RES_F.forEach(f => {
          pane(wn, fy(f) + 1.34, 2.52, w, aptRoom('loggia'), 1.34, 3.2);
          const y0 = fy(f) + 2.6, y1 = fy(f) + 3.08;
          if (!BELTS.includes(f + 1) && f !== FLOORS) wbox('Spandrel', w, y1 - y0, 0.07, wn, 0, (y0 + y1) / 2);
          [0.1, 1.0, 2.6].forEach(d => wbox('Mullion', w, 0.07, 0.1, wn, 0.02, fy(f) + d));
        });
        tiers.forEach(([y0, y1]) => {
          const yc = (y0 + y1) / 2, h = y1 - y0;
          [-0.5, -0.17, 0.17, 0.5].forEach(k => wbox('Mullion', 0.06, h, 0.1, wn, 0.02, yc, k * w));
          [-1, 1].forEach(k => wbox('Trim', 0.16, h, 0.2, wn, 0.05, yc, k * (w / 2 + 0.08)));
        });
        return;
      }
      RES_F.forEach(f => {
        const y0 = fy(f) + wn.y0, yc = y0 + gh / 2;
        pane(wn, yc, gh, w, aptRoom(wn.type), wn.y0 + gh / 2, wn.type === 'loggia' ? 3.2 : 4.2);
        [-1, 1].forEach(k => wbox('Mullion', 0.06, gh, 0.1, wn, 0.02, yc, k * (w / 2 - 0.03)));
        [y0 + 0.03, y0 + gh - 0.03].forEach(yy => wbox('Mullion', w, 0.06, 0.1, wn, 0.02, yy));
        wbox('Mullion', 0.05, gh, 0.09, wn, 0.02, yc, w * 0.12);
        [-1, 1].forEach(k => wbox('Trim', 0.2, gh + 0.4, 0.14, wn, 0.05, yc, k * (w / 2 + 0.1)));
        [-1, 1].forEach(k => wbox('Trim', w, 0.2, 0.14, wn, 0.05, yc + k * (gh / 2 + 0.1)));
        wbox('Trim', w + 0.56, 0.08, 0.24, wn, 0.1, y0 - 0.22);
      });
    });

    // ---- открытые лоджии лифтового ядра со двора ----
    lb('Grille', 9.9 + E, 17.1 - E, PODIUM, TOP, N0 - 0.03, N0 + 0.02);
    [...RES_F, FLOORS + 1].forEach(f => {
      const y0 = fy(f);
      lb('Plaster', 9.9 + E, 17.1 - E, y0 - 0.2, y0, NK, 0);
      lb('Plaster', 9.9 + E, 17.1 - E, y0 - 0.45, y0 + 1.0, NK, NK + 0.18);
      for (let x = 10.25; x < 16.9; x += 0.3) lb('Grille', x, x + 0.035, y0 + 1.0, y0 + FH - 0.45, NK + 0.06, NK + 0.1);
    });

    // ---- первый этаж: витрины между каменными пилонами ----
    const entab = (x0, x1, zf, s, side0 = true, side1 = true, back = 0.3) => [[3.86, 4.5, 0.1], [4.5, 4.72, 0.28]].forEach(([y0, y1, out]) => {
      const z = [zf - s * back, zf + s * out].sort((p, q) => p - q);
      lb('Granite', x0 - (side0 ? out : 0), x1 + (side1 ? out : 0), y0, y1, z[0], z[1]);
    });
    const entabM = (x0, x1, zf, s, side0 = true, side1 = true, back = 0.3) => { entab(x0, x1, zf, s, side0, side1, back); entab(W - x1, W - x0, zf, s, side1, side0, back); };
    entabM(-E, BX, S0 + 0.45, 1, true, false, 0.6);
    entabM(BX, AX, SB, 1, true, false, SB - S0 + 0.1);
    entabM(AX, LEG1, SA, 1, true, true, SA - S0 + 0.1);
    entab(GX - 0.1, W - GX + 0.1, S0 + 0.45, 1, false, false, 0.6);
    entabM(-E, BX, N0 - 0.1, -1, true, false);
    entabM(BX, 6.5, NB, -1, true, false, 1.7);
    entab(6.5 - E, 20.5 + E, NK, -1, true, true, 2);
    const shop = c1.wins.filter(w => w.type === 'shop'), doors = [];
    c1.segs.forEach(s => { if (s.cls === 'ext' && s.dir === 'h') s.ops.forEach(o => { if (o.type === 'glass' || o.type === 'door') doors.push([s, o]); }); });
    const fit = u => (u ? ROOM[u.fit] ?? ROOM.fashion : ROOM.dining);
    shop.forEach(wn => {
      const w = wn.w, gh = wn.y1 - wn.y0, yc = wn.y0 + gh / 2;
      pane(wn, yc, gh, w, fit(use[wn.unit]), yc, 9, c1.H, 0.02);
      [wn.y1, wn.y0].forEach(yy => wbox('Mullion', w + 0.12, 0.1, 0.16, wn, 0.02, yy));
      const n = Math.max(2, Math.round(w / 1.3));
      for (let i = 0; i <= n; i++) wbox('Mullion', 0.07, gh, 0.14, wn, 0.02, yc, -w / 2 + (i * w) / n);
      wbox('Mullion', w, 0.06, 0.14, wn, 0.02, 2.9);
    });
    doors.forEach(([s, o]) => {
      const w = o.s1 - o.s0, h = Math.min(2.9, c1.H - 0.3), cu = c1.cells[s.a].unit, u = Number.isInteger(cu) ? use[cu] : null, wn = { x: (o.s0 + o.s1) / 2, z: s.at, nz: s.out };
      pane(wn, h / 2, h, w, fit(u), h / 2, 7, c1.H, 0.03);
      [-0.5, 0, 0.5].forEach(k => wbox('Mullion', 0.08, h, 0.14, wn, 0.03, h / 2, k * w));
      wbox('Mullion', w + 0.1, 0.12, 0.16, wn, 0.03, h);
      if (!u) { wbox('Granite', w + 2.4, 0.3, 1.7, wn, 0.85, 3.2); wbox('Gold', w + 2.4, 0.05, 0.05, wn, 1.7, 3.03); }   // козырёк подъезда — со двора
    });
    [[1, 8.5], [-1, -8.5], [-1, -10.4]].forEach(([nz, z]) => {
      const sp = [...shop.filter(w => w.nz === nz && Math.abs(w.z - z) < 0.01).map(w => [w.x - w.w / 2, w.x + w.w / 2]), ...doors.filter(([s]) => s.out === nz && Math.abs(s.at - z) < 0.01).map(([, o]) => [o.s0, o.s1])].sort((a, b) => a[0] - b[0]);
      const ends = z < -10 ? [gx(6.5), gx(20.5)] : [gx(0), gx(W)], ed = [ends[0], ...sp.flat(), ends[1]];
      for (let i = 0; i < ed.length; i += 2) {
        const a = ed[i], b = ed[i + 1]; if (b - a < 0.25) continue;
        const a2 = a + (a !== ends[0] ? 0.08 : 0), b2 = b - (b !== ends[1] ? 0.08 : 0);
        box('Granite', b2 - a2, 3.9, 0.28, (a2 + b2) / 2, 1.95, z + nz * (E + 0.14));
        box('Granite', b2 - a2, 0.45, 0.36, (a2 + b2) / 2, 0.22, z + nz * (E + 0.18));
      }
    });

    // ---- глухой торец дома ----
    [[-1, first], [1, last]].forEach(([side, on]) => {
      if (!on) return;
      const xf = side < 0 ? -E : W + E;
      const eb = (k, out, y0, y1, z0, z1) => { const x = [xf, xf + side * out].sort((a, b) => a - b); lb(k, x[0], x[1], y0, y1, z0, z1); };
      eb('Plaster', 0.22, PODIUM, TOP - 0.5, 4.2, 12.8);
      [[4.0, 4.35], [12.65, 13.0]].forEach(([a, b]) => eb('Trim', 0.32, PODIUM, TOP - 0.5, a, b));
      [[N0, 0.35], [16.65, S0]].forEach(([a, b]) => eb('Trim', 0.1, PODIUM, TOP - 0.5, a, b));
      [[fy(6) - 0.1, 1], [fy(11) - 0.1, 1], [TOP - 0.12, 1.25]].forEach(([yb, k]) => [[-0.42, -0.08, 0.3 * k], [-0.08, 0.24, 0.58 * k]].forEach(([d0, d1, out]) =>
        (k === 1 ? [[N0 - out, 4.0], [13.0, S0 + out]] : [[N0 - out, S0 + out]]).forEach(([a, b]) => eb('Trim', out, yb + d0, yb + d1, a, b))));
      [[3.86, 4.5, 0.1], [4.5, 4.72, 0.28]].forEach(([y0, y1, out]) => eb('Granite', out, y0, y1, N0 - 0.1 - out, S0 + 0.45 + out));
    });

    // ---- технический этаж: высокая середина, ступени к стыкам, перголы, солнечные панели ----
    const R1 = ROOF + 0.35, LOW = TOP + 2.85;
    lb('Plaster', 5.7, 21.3, TOP, R1, 0.3, 16.9);
    lb('Plaster', 9.9 + E, 17.1 - E, TOP, R1, NK, 0.4);
    lb('Grille', 9.9 + E + 0.05, 17.1 - E - 0.05, TOP + 1.0, TOP + 2.55, NK - 0.03, NK + 0.05);
    const cap = (x0, x1, z0, z1, y, out = 0.12) => {
      lb('Trim', x0 - out, x1 + out, y - 0.3, y, z0 - out, z1 + out);
      lb('Mullion', x0 - out - 0.03, x1 + out + 0.03, y, y + 0.06, z0 - out - 0.03, z1 + out + 0.03);
      lb('RoofLight', x0 + 0.2, x1 - 0.2, y + 0.06, y + 0.1, z0 + 0.2, z1 - 0.2);
    };
    cap(5.7, 21.3, 0.3, 16.9, R1 + 0.05);
    both('Plaster', 3.9, 5.7, TOP, LOW, 2.6, 14.9); both('Trim', 3.8, 5.7, LOW, LOW + 0.18, 2.5, 15.0); both('Mullion', 3.77, 5.7, LOW + 0.18, LOW + 0.23, 2.47, 15.03); both('RoofLight', 4.0, 5.7, LOW + 0.23, LOW + 0.26, 2.7, 14.8);
    both('Plaster', first ? L : 0, 3.9, TOP, LOW, 5.2, 12.2); both('Trim', -E - 0.1, 3.9, LOW, LOW + 0.18, 5.1, 12.3);
    [[5.07, 5.3], [12.1, 12.33]].forEach(([a, b]) => both('Mullion', -E - 0.13, 3.8, LOW + 0.18, LOW + 0.23, a, b));
    both('RoofLight', -E, 4.0, LOW + 0.18, LOW + 0.2, 5.3, 12.1);
    const glaze = (x0, x1, z, nz, h = 2.1, y = TOP + 0.5) => {
      const zz = z + nz * 0.02, n = Math.max(1, Math.round((x1 - x0) / 0.9));
      lb('Spandrel', x0, x1, y, y + h, zz - 0.04, zz + 0.04);
      lb('Trim', x0 - 0.16, x1 + 0.16, y - 0.16, y + h + 0.16, nz > 0 ? zz - 0.06 : zz, nz > 0 ? zz : zz + 0.06);
      for (let i = 0; i <= n; i++) { const x = x0 + (i * (x1 - x0)) / n; lb('Mullion', x - 0.03, x + 0.03, y, y + h, zz - 0.07, zz + 0.07); }
      lb('Mullion', x0, x1, y + h * 0.62, y + h * 0.62 + 0.05, zz - 0.07, zz + 0.07);
    };
    [[6.6, 9.1], [17.9, 20.4], [10.9, 16.1]].forEach(([a, b]) => glaze(a, b, 16.9, 1));
    [[6.6, 8.6], [18.4, 20.4]].forEach(([a, b]) => glaze(a, b, 0.3, -1));
    [[4.2, 5.5], [21.5, 22.8]].forEach(([a, b]) => { glaze(a, b, 14.9, 1, 1.9); glaze(a, b, 2.6, -1, 1.9); });
    [5.7, 9.65, 16.75, 20.95].forEach(x => lb('Trim', x, x + (x === 9.65 || x === 16.75 ? 0.6 : 0.35), TOP + 0.3, R1 - 0.3, 16.9, 17.0));
    const pergola = (x0, x1, z0, z1, y, d) => {
      lb('Trim', x0, x1, y, y + 0.3, z0, z0 + 0.16); lb('Trim', x0, x1, y, y + 0.3, z1 - 0.16, z1);
      lb('Trim', x0, x0 + 0.16, y, y + 0.3, z0, z1); lb('Trim', x1 - 0.16, x1, y, y + 0.3, z0, z1);
      for (let x = x0 + d; x < x1 - 0.1; x += d) lb('Trim', x, x + 0.1, y + 0.04, y + 0.26, z0, z1);
    };
    [0, 1].forEach(k => {
      const P = (a, b) => (k ? [W - b, W - a] : [a, b]), edge = k ? last : first;
      [[11.9, 18.2, 14.6, 18.5], [-1.2, 5.4, -1.2, 2.8]].forEach(([z0, z1, z2, z3]) => { pergola(...P(edge ? -0.75 : 0, 3.9), z0, z1, LOW - 0.1, 0.3); pergola(...P(3.3, 5.7), z2, z3, R1 - 0.55, 0.3); });
    });
    lb('Plaster', 10.7, 16.3, R1, R1 + 2.3, -1.2, 4.9); cap(10.7, 16.3, -1.2, 4.9, R1 + 2.35);
    for (let z = 6.6; z <= 15.2; z += 2.1) [7.2, 14.2].forEach(x0 => { for (let i = 0; i < 5; i++) { const x = x0 + 0.55 + i * 1.12; box('Solar', 1.04, 0.04, 1.9, gx(x), R1 + 0.75, gz(z), (28 * Math.PI) / 180); box('Mullion', 0.05, 0.75, 0.05, gx(x), R1 + 0.4, gz(z - 0.6)); } });
  }

  /* ---------- Другие дома комплекса ---------- */
  const MAIN = { B, WIN }, geo = new THREE.BoxGeometry(1, 1, 1), others = [], mid = R.TOWERS.find(t => t.ox === 0), KIND = {};
  ['FF', 'TF', 'FT'].forEach(k => { B = {}; WIN = []; block(mid, k[0] === 'T', k[1] === 'T'); KIND[k] = { B, WIN }; });
  const N = {}; Object.entries(M).forEach(([k, m]) => { const c = m.clone(); c.clippingPlanes = null; if (k !== 'Granite') outdoor(c); else { c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = () => 'granite-far'; } N[k] = c; });
  const far = windowMaterial(roomAtlas(aniso), []), scl = new THREE.Vector3(), tmp = new THREE.Matrix4(), rx = new THREE.Matrix4();
  // издали мелочь не видна: тонкие рейки у дальних домов не строим, на телефоне — и оконные рамы
  const keep = (k, q) => { scl.setFromMatrixScale(q); const e = [scl.x, scl.y, scl.z].sort((a, b) => a - b); return !(k === 'Grille' && e[1] < 0.06) && !(coarse && (k === 'Mullion' || (k === 'Trim' && e[2] < 2.2))); };
  COMPLEX.forEach(h => {
    const acc = {}, wins = [];
    h.blocks.forEach(([x, z, yaw, k]) => {
      tmp.makeRotationY((yaw * Math.PI) / 180 * -1).setPosition(x, 0, z);
      Object.entries(KIND[k].B).forEach(([mk, list]) => list.forEach(q => { if (keep(mk, q)) (acc[mk] = acc[mk] || []).push(tmp.clone().multiply(q)); }));
      KIND[k].WIN.forEach(w => wins.push({ ...w, seed: rnd(), matrix: tmp.clone().multiply(w.matrix) }));
    });
    if (h.corner) {                                        // угловой блок: два уличных фасада, каждый — кусок обычного от стыка
      const [cx, cz, S] = h.corner, x1 = cx + S, z1 = cz + S, add = (k, a, b, y0, y1, c, d) => { if (b - a > 0.004 && d - c > 0.004) (acc[k] = acc[k] || []).push(matrix(b - a, y1 - y0, d - c, (a + b) / 2, (y0 + y1) / 2, (c + d) / 2)); };
      const P = new THREE.Vector3(), Q = new THREE.Quaternion();
      const side = (q, cb) => { q.decompose(P, Q, scl); if (scl.x > 20 || Math.abs(Q.x) > 0.01 || P.z + scl.z / 2 < 8.45 || P.y + scl.y / 2 > TOP + 0.6) return; const s0 = P.x - scl.x / 2 + 13.5, s1 = Math.min(P.x + scl.x / 2 + 13.5, 24.5); if (s1 - s0 > 0.02) cb(s0, s1, P.y - scl.y / 2, P.y + scl.y / 2, Math.max(P.z - scl.z / 2, 7.5), P.z + scl.z / 2); };
      Object.entries(KIND.FF.B).forEach(([k, list]) => list.forEach(q => { if (keep(k, q)) side(q, (s0, s1, y0, y1, a, b) => { if (k === 'Grille' && s1 > 23) return; add(k, x1 - s1, x1 - s0, y0, y1, a, b); add(k, cx - (b - 8.5), cx - (a - 8.5), y0, y1, cz + s0, cz + s1); }); }));
      KIND.FF.WIN.forEach(w => { w.matrix.decompose(P, Q, scl); if (P.z < 8 || P.x + 13.5 > 23.5) return; const s = P.x + 13.5, z = P.z; wins.push({ ...w, seed: rnd(), matrix: matrix(scl.x, scl.y, scl.z, x1 - s, P.y, z) }, { ...w, seed: rnd(), matrix: new THREE.Matrix4().compose(new THREE.Vector3(cx - (z - 8.5), P.y, cz + s), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2), scl.clone()) }); });
      add('Granite', cx - 0.15, x1, 0, PODIUM, cz, z1 + 0.15); add('Plaster', cx - 0.15, x1, PODIUM, TOP, cz, z1 + 0.15); add('RoofLight', cx, x1, TOP, TOP + 0.14, cz, z1);
      const R1 = ROOF + 0.35; add('Plaster', cx + 1.6, x1, TOP, R1, cz, z1 - 1.6); add('Trim', cx + 1.48, x1 + 0.12, R1 - 0.25, R1 + 0.05, cz - 0.12, z1 - 1.48); add('Mullion', cx + 1.45, x1 + 0.15, R1 + 0.05, R1 + 0.11, cz - 0.15, z1 - 1.45); add('RoofLight', cx + 1.8, x1 - 0.2, R1 + 0.11, R1 + 0.15, cz + 0.2, z1 - 1.8);
      [[2.2, 5], [6.6, 11.6], [13.2, 18.2], [19.6, 21.4]].forEach(([a, b]) => { add('Spandrel', x1 - b, x1 - a, TOP + 0.5, TOP + 2.6, z1 - 1.62, z1 - 1.54); add('Spandrel', cx + 1.54, cx + 1.62, TOP + 0.5, TOP + 2.6, cz + a, cz + b); });
      add('Plaster', -91.2, -85.6, R1, R1 + 2.3, -10.2, -4.2); add('Trim', -91.32, -85.48, R1 + 2.05, R1 + 2.35, -10.32, -4.08);
      [-101.6, -94.6].forEach(px => { for (let r = 0; r < 4; r++) for (let i = 0; i < 5; i++) (acc.Solar = acc.Solar || []).push(matrix(1.04, 0.04, 1.9, px + i * 1.12, R1 + 0.75, 4.6 - r * 2.1, (28 * Math.PI) / 180)); });
    }
    const g = new THREE.Group();
    Object.entries(acc).forEach(([k, list]) => { const im = new THREE.InstancedMesh(geo, N[k], list.length); list.forEach((q, i) => im.setMatrixAt(i, q)); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); g.add(im); });
    const wm2 = windowMesh(wins, far); wm2.computeBoundingSphere(); g.add(wm2);
    others.push({ group: g, box: new THREE.Box3(new THREE.Vector3(h.box[0] - 2, 0, h.box[1] - 2), new THREE.Vector3(h.box[2] + 2, HOUSE_TOP, h.box[3] + 2)) });
  });
  ({ B, WIN } = MAIN);

  const group = new THREE.Group();
  Object.entries(B).forEach(([k, list]) => {
    const im = new THREE.InstancedMesh(geo, M[k], list.length);
    list.forEach((q, i) => im.setMatrixAt(i, q));
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false;
    group.add(im);
  });
  const wm = windowMesh(WIN, windowMaterial(roomAtlas(aniso), [plane])); wm.frustumCulled = false; group.add(wm);

  // крышка среза: закрывает дом сверху на уровне, где он «отрезан»; у каждого блока своя
  const capMat = new THREE.MeshStandardMaterial({ color: 0xeeebe4, roughness: 0.95 }), caps = {};
  R.TOWERS.forEach(t => {
    const g = new THREE.Group();
    [...t.foot, ...t.logg].forEach(([x0, z0, x1, z1], i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 0.3, 0.1, z1 - z0 + 0.3), capMat); m.position.set((x0 + x1) / 2, -0.05 - i * 0.0004, (z0 + z1) / 2); m.receiveShadow = true; g.add(m); });
    g.visible = false; group.add(g); caps[t.id] = g;
  });
  return { group, caps, others, count: Object.fromEntries(Object.entries(B).map(([k, l]) => [k, l.length])) };
}
