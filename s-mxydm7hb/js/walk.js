/* Прогулка по квартире. Идти можно по-разному: нажать на пол, нажать на комнату внизу, клавиши W A S D или стрелки, на телефоне — кружок-джойстик.
   По нажатию человек сам находит дорогу через двери и обходит мебель. */
import * as THREE from '../vendor/three/three.module.min.js';

const R = window.RES, EYE = 1.6, STEP = 0.1;
const wrap = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

export function makeWalk({ camera, canvas, invalidate, emit, st }) {
  let u = null, y0 = 0, G = null, path = [], aim = null, yaw = 0, pitch = 0, drag = null, moved = 0, own = false, spin = [0, 0], bob = 0, room = -1;
  const keys = new Set(), vel = new THREE.Vector2(), stick = { x: 0, y: 0 }, spots = {};
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.2, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
  ring.visible = false; ring.renderOrder = 5;

  /* ---------- Карта проходов ---------- */
  function grid(unit, T) {
    const [x0, z0, x1, z1] = unit.box, nx = Math.ceil((x1 - x0) / STEP), nz = Math.ceil((z1 - z0) / STEP), cell = new Uint8Array(nx * nz), dx = T.group.position.x;
    const hit = (list, x, z, m) => list.some(b => x > b[0] + dx - m && x < b[2] + dx + m && z > b[1] - m && z < b[3] + m);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * STEP, z = z0 + (j + 0.5) * STEP;
      cell[j * nx + i] = !R.inRects(unit.rects, x, z, -0.02) || hit(T.blockers, x, z, 0) ? 0 : hit(T.furn, x, z, 0.08) ? 1 : 2;   // 0 — стена, 1 — мебель, 2 — свободно
    }
    const g = { x0, z0, nx, nz, cell, at: (x, z) => { const i = Math.floor((x - x0) / STEP), j = Math.floor((z - z0) / STEP); return i < 0 || j < 0 || i >= nx || j >= nz ? 0 : cell[j * nx + i]; }, xy: k => [x0 + ((k % nx) + 0.5) * STEP, z0 + (Math.floor(k / nx) + 0.5) * STEP] };
    g.key = (x, z) => Math.floor((z - z0) / STEP) * nx + Math.floor((x - x0) / STEP);
    // мебель не должна запирать комнату: если к ней не пройти, узкое место открываем
    const e = unit.entry, start = near(g, e.x + e.nx * 0.9, e.z + e.nz * 0.9, 1);
    let reach = flood(g, start, 2);
    unit.roomList.forEach(r => {
      const cells = roomCells(g, r); if (!cells.length || cells.some(k => reach[k])) return;
      const goal = cells.reduce((m, k) => (g.cell[k] === 2 && !m ? k : m), 0) || cells[0], p = route(g, start, goal, 1);
      (p || []).forEach(k => [0, 1, -1, nx, -nx].forEach(d => { if (g.cell[k + d] === 1) g.cell[k + d] = 2; })); reach = flood(g, start, 2);
    });
    g.reach = reach; return g;
  }
  const roomCells = (g, r) => { const out = []; for (let k = 0; k < g.cell.length; k++) if (g.cell[k] === 2) { const [x, z] = g.xy(k); if (R.inRects(r.rects, x, z)) out.push(k); } return out; };
  function near(g, x, z, min = 2, reach) {
    let best = -1, bd = 1e9; for (let k = 0; k < g.cell.length; k++) if (g.cell[k] >= min && (!reach || reach[k])) { const [a, b] = g.xy(k), d = (a - x) ** 2 + (b - z) ** 2; if (d < bd) { bd = d; best = k; } } return best;
  }
  const NB = g => [[1, 1], [-1, 1], [g.nx, 1], [-g.nx, 1], [g.nx + 1, 1.41], [g.nx - 1, 1.41], [-g.nx + 1, 1.41], [-g.nx - 1, 1.41]];
  function flood(g, s, min) { const seen = new Uint8Array(g.cell.length), q = [s]; if (s < 0) return seen; seen[s] = 1; while (q.length) { const k = q.pop(); [1, -1, g.nx, -g.nx].forEach(d => { const n = k + d; if (n >= 0 && n < seen.length && !seen[n] && g.cell[n] >= min) { seen[n] = 1; q.push(n); } }); } return seen; }
  function route(g, s, t, min) {
    const D = new Float32Array(g.cell.length).fill(1e9), P = new Int32Array(g.cell.length).fill(-1), B = [[s]]; D[s] = 0;   // волна по корзинам расстояний
    for (let b = 0; b < B.length; b++) for (const k of B[b] || []) {
      if (Math.floor(D[k]) !== b) continue; if (k === t) { b = B.length; break; }
      for (const [d, c0] of NB(g)) { const n = k + d; if (n < 0 || n >= D.length || g.cell[n] < min) continue; if (c0 > 1 && (g.cell[k + (d > 0 ? g.nx : -g.nx)] < min || g.cell[n - (d > 0 ? g.nx : -g.nx)] < min)) continue;
        const c = D[k] + c0 * (g.cell[n] === 1 ? 6 : 1); if (c < D[n] - 1e-4) { D[n] = c; P[n] = k; const i = Math.floor(c); (B[i] = B[i] || []).push(n); } }
    }
    if (D[t] > 1e8) return null; const out = []; for (let k = t; k >= 0; k = P[k]) out.push(k); return out.reverse();
  }
  const los = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.05); for (let i = 1; i < n; i++) if (G.at(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n) < 2) return false; return true; };
  const free = (x, z, dx, dz, max = 9) => { let d = 0.1; while (d < max && G.at(x + dx * d, z + dz * d) > 0) d += 0.1; return d; };

  const clear = (x, z, dx, dz) => { let d = 0.1; while (d < 2.6 && G.at(x + dx * d, z + dz * d) === 2) d += 0.1; return d; };

  /* ---------- Откуда лучше всего видно комнату ---------- */
  function bestSpot(r) {
    const cells = roomCells(G, r).filter(k => G.reach[k]); if (!cells.length) return null;
    let best = null; const n = Math.max(1, Math.floor(cells.length / 90));
    const fx = (u.fix || []).filter(q => R.inRects(r.rects, q[1], q[2], -0.1)), tx = fx.reduce((s, q) => s + q[1], 0) / fx.length, tz = fx.reduce((s, q) => s + q[2], 0) / fx.length;   // в санузле смотрим на сантехнику
    const wins = R.getLayout(u.tower, u.floor).wins.filter(q => q.unit === u.idx && R.inRects(r.rects, q.x, q.z, -0.2));
    const inside = (x, z, dx, dz, max) => { let d = 0.1; while (d < max && G.at(x + dx * d, z + dz * d) > 0 && R.inRects(r.rects, x + dx * d, z + dz * d, -0.05)) d += 0.1; return d; };   // смотрим в саму комнату, а не в открытую дверь
    const cx = cells.reduce((s, k) => s + G.xy(k)[0], 0) / cells.length, cz = cells.reduce((s, k) => s + G.xy(k)[1], 0) / cells.length;
    cells.forEach((k, i) => {
      if (i % n) return; const [x, z] = G.xy(k);
      for (let a = 0; a < 24; a++) {
        const w = (a / 24) * 2 * Math.PI, f = [-0.55, -0.28, 0, 0.28, 0.55].map(o => inside(x, z, -Math.sin(w + o), -Math.cos(w + o), 6)), mid = f[2];
        if (free(x, z, Math.sin(w), Math.cos(w), 1) < 0.15) continue;
        const toC = ((cx - x) * -Math.sin(w) + (cz - z) * -Math.cos(w)) / (Math.hypot(cx - x, cz - z) + 0.3);
        // хорошо, когда в кадре окно, и плохо, когда перед глазами шкаф или торшер
        const win = Math.max(0, ...wins.map(q => { const d = Math.hypot(q.x - x, q.z - z), c = ((q.x - x) * -Math.sin(w) + (q.z - z) * -Math.cos(w)) / d; return d > 1.6 && c > 0.8 ? c : 0; }));
        const shut = [-0.35, 0, 0.35].filter(o => clear(x, z, -Math.sin(w + o), -Math.cos(w + o)) < 0.95).length;
        const s = f.reduce((p, q) => p + q, 0) / 5 + Math.min(mid, 5) * 0.5 + toC * 1.1 + win * 2.2 - shut * 1.1 + clear(x, z, -Math.sin(w), -Math.cos(w)) * 1.3 + (r.type === 'bath' && fx.length ? (Math.min(1.4, Math.hypot(tx - x, tz - z)) * 2 + 4) * ((tx - x) * -Math.sin(w) + (tz - z) * -Math.cos(w)) / (Math.hypot(tx - x, tz - z) + 0.05) : 0); if (!best || s > best.s) best = { s, x, z, yaw: w };
      }
    });
    return best;
  }
  const spotOf = i => (spots[i] !== undefined ? spots[i] : (spots[i] = bestSpot(u.roomList[i])));

  /* ---------- Движение ---------- */
  function goPoint(x, z, look = null) {
    const p = camera.position, s = near(G, p.x, p.z, 2, G.reach), t = near(G, x, z, 2, G.reach); if (s < 0 || t < 0) return;
    const r = route(G, s, t, 2); if (!r) return;
    const pts = r.map(G.xy), out = []; let i = 0;       // спрямляем: идём сразу к самой дальней точке, которую видно
    while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !los(...pts[i], ...pts[j])) j--; out.push(pts[j]); i = j; }
    path = out; aim = look; own = false; spin = [0, 0]; invalidate();
  }
  function goRoom(i) { const s = spotOf(i); if (s) goPoint(s.x, s.z, s.yaw); }
  const okAt = (x, z) => G.at(x, z) === 2 && G.reach[G.key(x, z)];
  function step(dt) {
    const p = camera.position; let f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - stick.y * Math.hypot(stick.x, stick.y), s = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + stick.x * Math.hypot(stick.x, stick.y);
    const turn = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0); if (turn) { yaw += turn * dt * 1.8; aim = null; }
    if (f || s) { path = []; aim = null; }
    const n = Math.hypot(f, s); if (n > 1) { f /= n; s /= n; }
    let vx = (-Math.sin(yaw) * f + Math.cos(yaw) * s) * 1.9, vz = (-Math.cos(yaw) * f - Math.sin(yaw) * s) * 1.9;
    if (path.length) {
      const [tx, tz] = path[0], dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      if (d < 0.07) { path.shift(); vx = vz = 0; } else {
        const sp = Math.min(1.9, path.length === 1 ? 0.35 + d * 2.2 : 1.9), want = Math.atan2(-dx, -dz), off = wrap(want - yaw); vx = (dx / d) * sp; vz = (dz / d) * sp;
        if (!drag && !own && !(path.length === 1 && d < 0.7 && aim != null)) yaw += off * (1 - Math.exp(-dt * 3.2));
      }
    }
    if (aim != null && (!path.length || (path.length === 1 && Math.hypot(path[0][0] - p.x, path[0][1] - p.z) < 0.9)) && !drag) { const o = wrap(aim - yaw); yaw += o * (1 - Math.exp(-dt * 3)); pitch += (-0.06 - pitch) * (1 - Math.exp(-dt * 3)); if (!path.length && Math.abs(o) < 0.004) aim = null; invalidate(); }
    const k = path.length ? 1 - Math.exp(-dt * 12) : 1 - Math.exp(-dt * 9); vel.x += (vx - vel.x) * k; vel.y += (vz - vel.y) * k;
    const sp = vel.length();
    if (sp > 0.004) {
      const nx = p.x + vel.x * dt, nz = p.z + vel.y * dt;
      if (okAt(nx, nz) || path.length) { p.x = nx; p.z = nz; } else if (okAt(nx, p.z)) p.x = nx; else if (okAt(p.x, nz)) p.z = nz; else if (!okAt(p.x, p.z)) { const [a, b] = G.xy(near(G, p.x, p.z, 2, G.reach)); p.x += (a - p.x) * 0.2; p.z += (b - p.z) * 0.2; }
      bob += dt * sp * 5; invalidate();
    }
    // после быстрого взмаха взгляд плавно доворачивается
    if (!drag && (Math.abs(spin[0]) > 0.02 || Math.abs(spin[1]) > 0.02)) { yaw += spin[0] * dt; pitch = Math.max(-1.25, Math.min(1.25, pitch + spin[1] * dt)); const q = Math.exp(-dt * 6); spin[0] *= q; spin[1] *= q; invalidate(); }
    if (turn || path.length) invalidate();
    p.y = y0 + EYE + Math.sin(bob) * 0.012; camera.rotation.set(pitch, yaw, 0, 'YXZ');
    const i = u.roomList.findIndex(r => R.inRects(r.rects, p.x, p.z)); if (i >= 0 && i !== room) { room = i; emit('room', i); }
  }

  /* ---------- Ввод ---------- */
  const MOVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  addEventListener('keydown', e => { if (!st.walk || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; if (MOVE.includes(e.code)) { keys.add(e.code); e.preventDefault(); invalidate(); } });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  const floorAt = (e, tap) => {                                  // точка на полу под курсором, если её видно и туда можно дойти
    const r = canvas.getBoundingClientRect(), v = new THREE.Vector3(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
    if (v.y > -0.02 && !tap) return null; const t = v.y > -0.12 ? EYE / 0.12 : -EYE / v.y, L = Math.hypot(v.x, v.z), p = camera.position, d = Math.min(t * L, free(p.x, p.z, v.x / L, v.z / L, 14) - 0.1), hit = d >= t * L - 0.01;
    const x = p.x + (v.x / L) * d, z = p.z + (v.z / L) * d; return { x, z, ok: hit && okAt(x, z) };
  };
  canvas.addEventListener('pointerdown', e => { if (!st.walk) return; if (drag) return; drag = [e.clientX, e.clientY, e.pointerId, e.clientX, e.clientY, performance.now()]; moved = 0; spin = [0, 0]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!st.walk) return;
    if (drag) {
      if (e.pointerId !== drag[2]) return; const soft = e.pointerType === 'touch'; moved = Math.max(moved, Math.hypot(e.clientX - drag[3], e.clientY - drag[4])); if (moved < (soft ? 9 : 4)) { drag[0] = e.clientX; drag[1] = e.clientY; return; }
      // взмах через экран телефона — половина оборота, мышью через окно — полный обзор
      // взгляд идёт туда же, куда палец: вправо — смотрим вправо, вниз — смотрим вниз
      const dx = drag[0] - e.clientX, dy = drag[1] - e.clientY, k = soft ? 3.1 / Math.min(560, canvas.clientWidth) : 0.0042, now = performance.now(), t = Math.max(0.008, (now - drag[5]) / 1000), ky = k * 0.7;
      yaw += dx * k; pitch = Math.max(-1.25, Math.min(1.25, pitch + dy * ky)); if (soft) spin = [spin[0] * 0.5 + ((dx * k) / t) * 0.5, spin[1] * 0.5 + ((dy * ky) / t) * 0.5].map(q => Math.max(-3, Math.min(3, q))); drag[0] = e.clientX; drag[1] = e.clientY; drag[5] = now; own = true; aim = null; ring.visible = false; invalidate();
    } else if (e.pointerType !== 'touch') { const p = floorAt(e); ring.visible = !!(p && p.ok); if (p && p.ok) ring.position.set(p.x, y0 + 0.045, p.z); canvas.style.cursor = p && p.ok ? 'pointer' : 'grab'; invalidate(); }
  });
  canvas.addEventListener('pointerup', e => { if (!st.walk || !drag || e.pointerId !== drag[2]) return; if (performance.now() - drag[5] > 90) spin = [0, 0]; drag = null; if (moved < (e.pointerType === 'touch' ? 9 : 4)) { spin = [0, 0]; const p = floorAt(e, true); if (p) goPoint(p.x, p.z); } invalidate(); });
  // колесо мыши — шаг вперёд или назад
  canvas.addEventListener('wheel', e => { if (!st.walk) return; e.preventDefault(); const p = camera.position, s = e.deltaY < 0 ? 1 : -1; for (let d = 0.8; d > 0.15; d -= 0.1) { const x = p.x - Math.sin(yaw) * d * s, z = p.z - Math.cos(yaw) * d * s; if (okAt(x, z) && los(p.x, p.z, x, z)) { path = [[x, z]]; own = true; aim = null; invalidate(); break; } } }, { passive: false });
  canvas.addEventListener('pointercancel', () => { drag = null; });

  return {
    ring, goRoom, step, stick, get room() { return room; },
    start(unit, T, y) {
      u = unit; y0 = y; G = grid(unit, T); path = []; aim = null; room = -1; vel.set(0, 0); keys.clear(); Object.keys(spots).forEach(k => delete spots[k]);
      if (!ring.parent) T.group.parent.add(ring);
      const main = u.roomList.map((r, i) => [r.area, i, r.type]).filter(r => r[2] === 'living' || r[2] === 'bed').sort((a, b) => b[0] - a[0])[0];
      const s = spotOf(main ? main[1] : 0) || { x: u.entry.x + u.entry.nx, z: u.entry.z + u.entry.nz, yaw: 0 };
      camera.position.set(s.x, y0 + EYE, s.z); yaw = s.yaw; pitch = -0.06; step(0);
    },
    stop() { ring.visible = false; path = []; keys.clear(); stick.x = stick.y = 0; drag = null; spin = [0, 0]; },
    pose: () => ({ x: camera.position.x, z: camera.position.z, yaw }),
    // для проверки: в какие комнаты можно дойти
    check: (unit, T) => { u = unit; G = grid(unit, T); Object.keys(spots).forEach(k => delete spots[k]); return unit.roomList.map((r, i) => [r.name, roomCells(G, r).some(k => G.reach[k]), !!spotOf(i)]); },
  };
}
