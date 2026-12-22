/* Сцена: дом среди комплекса и города, срез по этажу, выбор квартиры, прогулка внутри, пролёты камеры.
   Рисуем только когда что-то меняется: на телефоне не греется и не ест батарею. */
import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/addons/controls/OrbitControls.js';
import { makeHouse, HOUSE_TOP } from './house.js';
import { makeInterior } from './interior.js';
import { makeSky } from './sky.js';
import { makeAround } from './around.js';
import { makeWalk } from './walk.js';
import { makePost } from './post.js';

const R = window.RES;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = t => t * t * t * (t * (6 * t - 15) + 10), mix = (a, b, t) => a + (b - a) * t;
const COL = { free: 0x1fae6b, reserved: 0xf0b429, sold: 0xe5484d };

export function makeStage(host, emit) {
  const coarse = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 1.75 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.94;
  renderer.localClippingEnabled = true;
  host.append(renderer.domElement);
  const canvas = renderer.domElement, aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.5, 3200);

  /* ---------- Небо, земля, свет ---------- */
  scene.fog = new THREE.Fog(0xdfebf2, 400, 1500);
  const hemi = new THREE.HemisphereLight(0xf1f3f6, 0xb8ad9c, 0.2), sun = new THREE.DirectionalLight(0xfff1de, 3.3);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(coarse ? 2048 : 4096); sun.shadow.bias = -0.00025; scene.add(hemi, sun, sun.target);
  const sky = makeSky({ scene, renderer, sun, hemi, coarse, footprint: R.TOWERS.flatMap(t => [...t.foot, ...t.logg]), top: R.TOP + 4 });
  const around = makeAround({ aniso, coarse, invalidate: n => invalidate(n) }); scene.add(around.group);
  // тени — точно по тому, на что смотрим: весь комплекс, один этаж или одна квартира
  let aimed = [0, 18, 0, 62];
  function aimSun(cx, cy, cz, r) {
    aimed = [cx, cy, cz, r]; const c = sun.shadow.camera; sun.target.position.set(cx, cy, cz); sun.position.set(cx, cy, cz).addScaledVector(sky.out.dir, 420);
    Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 60, far: 900 }); c.updateProjectionMatrix(); sun.shadow.normalBias = Math.min(0.09, r / 1100); renderer.shadowMap.needsUpdate = true;
  }
  // яркость: снаружи — по небу; на срезе этажа и внутри квартиры ночью добавляем свет, чтобы всё было видно
  function light() {
    const o = sky.out, n = 1 - o.day, d = o.dark, m = st.mode;
    if (m === 'walk') { hemi.intensity = 0.5 + 0.2 * o.day; sun.intensity = o.sunI * 1.08; renderer.toneMappingExposure = 0.98; const day0 = 0.85 + d * 1.5; lamps.forEach(l => { l.intensity = (l.userData.i || 0) * day0; }); }
    else { hemi.intensity = o.hemiI + (m === 'house' ? 0 : 0.35 * d + 1.9 * n); sun.intensity = o.sunI; renderer.toneMappingExposure = o.exp; }
  }

  /* ---------- Дом и этажи ---------- */
  const OPEN = HOUSE_TOP + 2, plane = new THREE.Plane(V(0, -1, 0), OPEN);
  const house = makeHouse(plane, aniso, coarse); scene.add(house.group); house.others.forEach(o => scene.add(o.group));
  // полоса наведения на этаж
  const band = new THREE.Group(); band.visible = false; scene.add(band);
  { const m = new THREE.MeshBasicMaterial({ color: 0xe0a83a, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }); band.userData.m = m; band.add(new THREE.Mesh(new THREE.BoxGeometry(27.5, 1, 18.6), m)); }
  let INT = null; const TPL = {};
  // шаблон этажа: комнаты, стены, мебель; жилые этажи трёх блоков одинаковые — строим один раз и переставляем
  function template(tid, kind) {
    const base = R.isRes(kind) ? 'B' : tid, key = base + kind;
    if (TPL[key]) return TPL[key];
    if (!INT) { INT = makeInterior(aniso); Object.assign(INT.I.glass, { roughness: 0.35, metalness: 0 }); INT.I.oakF.color.set(0xb6946f); }
    const T = TPL[key] = INT.buildTemplate(base, kind, COL);
    T.base = base; T.group.visible = false; T.meshes = T.group.children.filter(m => m.isMesh && !T.overlays.includes(m));
    T.ceiling.children.forEach(m => { m.castShadow = true; });
    scene.add(T.group);
    return T;
  }

  /* ---------- Состояние ---------- */
  const st = { mode: 'house', tower: null, floor: null, unit: null, hover: null, walk: false, tour: false, rooms: 0, onlyFree: false };
  const fits = u => u.kind !== 'apt' ? !st.onlyFree || u.status === 'free' : (!st.rooms || u.rooms === st.rooms) && (!st.onlyFree || u.status === 'free');
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.14, enablePan: true, zoomToCursor: true, rotateSpeed: coarse ? 0.75 : 0.65, zoomSpeed: coarse ? 1 : 1.7 });
  // дом крутим одним пальцем (левой кнопкой), а план этажа двигаем, как карту: одним пальцем — сдвиг, двумя — приблизить и повернуть
  let room = null, moved = false, from2 = null;
  function grip(plan) {
    controls.mouseButtons = plan ? { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE } : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    controls.touches = plan ? { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN } : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    controls.screenSpacePanning = !plan;
  }
  // не даём увести камеру так далеко, что дом потеряется
  const keep = V();
  function stayNear() { if (!room) return; keep.copy(controls.target).clamp(room[0], room[1]).sub(controls.target); if (keep.lengthSq() > 1e-8) { controls.target.add(keep); camera.position.add(keep); invalidate(); } }
  const setMoved = v => { if (moved !== v) { moved = v; emit('moved', v); } };
  let dirty = 2, cur = null, fly = null, dive = null, film = null, inset = { l: 0, r: 0, t: 0, b: 0 }, w = 1, h = 1;
  const invalidate = (n = 2) => { dirty = Math.max(dirty, n); };
  controls.addEventListener('change', () => invalidate());
  const post = makePost(renderer, scene, camera, coarse);
  const walk = makeWalk({ camera, canvas, invalidate, emit, st });

  /* ---------- Камера ---------- */
  // расстояние, с которого коробка w×h×d целиком помещается в свободную часть экрана
  function fit(bw, bh, bd, dir) {
    const fw = Math.max(0.3, (w - inset.l - inset.r) / w), fh = Math.max(0.3, (h - inset.t - inset.b) / h);
    const f = dir.clone().normalize(), side = V(f.z, 0, -f.x).normalize(), up = V().crossVectors(f, side).normalize().multiplyScalar(-1), t = Math.tan((camera.fov * Math.PI) / 360);
    let best = 0;
    [-1, 1].forEach(a => [-1, 1].forEach(b => [-1, 1].forEach(c => { const p = V((a * bw) / 2, (b * bh) / 2, (c * bd) / 2), z = p.dot(f); best = Math.max(best, Math.abs(p.dot(side)) / (t * camera.aspect * fw) + z, Math.abs(p.dot(up)) / (t * fh) + z); })));
    return best * 1.05;
  }
  function moveTo(target, dir, box, ms = 1500) {
    // гасим остаток движения от прошлого жеста, чтобы вид не уплывал после перелёта
    from2 = null; { const p = camera.position.clone(), q = controls.target.clone(); controls.enableDamping = false; controls.update(); controls.enableDamping = true; camera.position.copy(p); controls.target.copy(q); camera.lookAt(q); }
    setMoved(false); emit('inset');                        // панели уже другие — сначала узнаём свободное место
    const pos = target.clone().addScaledVector(dir.clone().normalize(), fit(...box, dir));
    if (calm || !ms) { camera.position.copy(pos); controls.target.copy(target); fly = null; controls.update(); invalidate(); return; }
    // летим по дуге: меняем угол и расстояние, а не прямую линию сквозь дом
    const s0 = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), s1 = new THREE.Spherical().setFromVector3(pos.clone().sub(target));
    let dth = s1.theta - s0.theta; dth -= Math.round(dth / (2 * Math.PI)) * 2 * Math.PI;
    fly = { t: 0, ms, c0: controls.target.clone(), c1: target, s0, s1, dth }; controls.enabled = false; invalidate();
  }
  function stepFly(dt) {
    fly.t = Math.min(1, fly.t + (dt * 1000) / fly.ms);
    const k = ease(fly.t), { s0, s1 } = fly, s = new THREE.Spherical(s0.radius * (s1.radius / s0.radius) ** k, s0.phi + (s1.phi - s0.phi) * k, s0.theta + fly.dth * k);
    controls.target.lerpVectors(fly.c0, fly.c1, k); camera.position.setFromSpherical(s).add(controls.target); camera.lookAt(controls.target);
    if (fly.t >= 1) { fly = null; controls.enabled = !st.walk; }
    invalidate();
  }
  // срез дома: плоскость плавно опускается до выбранного этажа
  let cutTo = OPEN;
  function stepCut(dt) {
    const d = cutTo - plane.constant; if (Math.abs(d) < 0.001) return;
    plane.constant = Math.abs(d) < 0.02 || calm ? cutTo : plane.constant + d * (1 - Math.exp(-dt * 5.5));
    placeCaps(); renderer.shadowMap.needsUpdate = true; invalidate();
  }
  function placeCaps() {
    const y = plane.constant, on = y < R.TOP - 0.01;
    R.TOWERS.forEach(t => { house.caps[t.id].visible = on; house.caps[t.id].position.y = y + 0.02; });
    if (cur) { const near = Math.abs(plane.constant - cutTo) < 1.4; cur.group.visible = near; house.caps[st.tower].visible = on && !near; }
  }

  /* ---------- Режимы ---------- */
  const DIR = { house: V(0.72, 0.2, 1), floor: V(0.0001, 1.5, 1), unit: V(0.0001, 1.9, 1) };
  function limits(o) { Object.assign(controls, { minPolarAngle: 0.15, maxPolarAngle: 1.53, minDistance: 40, maxDistance: 520 }, o); }
  function goHouse(ms) {
    if (st.walk) leaveWalk(true);
    if (cur) cur.group.visible = false; cur = null;
    Object.assign(st, { mode: 'house', tower: null, floor: null, unit: null }); cutTo = OPEN; band.visible = false;
    limits({ minDistance: 30 }); grip(false); room = [V(-60, 3, -45), V(50, 42, 25)]; placeCaps(); light(); aimSun(-12, 10, -30, 150);
    moveTo(V(0, 19, 0), w / h < 0.8 ? V(1.35, 0.24, 1) : DIR.house, [92, 48, 30], ms ?? 1200); emit('state');
  }
  function goFloor(tid, f, ms) {
    if (st.walk) leaveWalk(true);
    const T = template(tid, R.kindAt(tid, f)), t = R.tower(tid), y = R.floorY(f);
    if (cur && cur !== T) cur.group.visible = false; cur = T;
    T.group.position.set(R.isRes(T.kind) ? t.ox : 0, y, 0);
    Object.assign(st, { mode: 'floor', tower: tid, floor: f, unit: null, hover: null }); cutTo = y; band.visible = false;
    T.ceiling.visible = false; light(); paint(); placeCaps(); aimSun(t.ox, y, 0, 26);
    limits({ maxPolarAngle: 1.25, minDistance: 7, maxDistance: 170 }); grip(true); room = [V(t.ox - 17, y - 3, -13), V(t.ox + 17, y + 3, 13)];
    moveTo(V(t.ox, y + 0.6, 0.6), DIR.floor, [28, 3, 21], ms ?? 1100); emit('state');
  }
  function goUnit(u, ms) {
    if (!u) return goFloor(st.tower, st.floor);
    if (st.walk) leaveWalk(true);
    if (st.tower !== u.tower || st.floor !== u.floor || !cur) goFloor(u.tower, u.floor, 0.001);
    st.mode = 'unit'; st.unit = u; paint();
    const [x0, z0, x1, z1] = u.box;
    moveTo(V((x0 + x1) / 2, R.floorY(u.floor) + 0.4, (z0 + z1) / 2), DIR.unit, [x1 - x0 + 1, 2.7, z1 - z0 + 1], ms ?? 850); emit('state');
  }
  // свет в квартире: по лампе в каждой комнате; число ламп постоянное, чтобы материалы не пересобирались
  const lamps = Array.from({ length: coarse ? 4 : 7 }, () => { const l = new THREE.PointLight(0xfff0e0, 0, 6.5, 1.7); scene.add(l); return l; });
  let saved = null;
  const envOf = (T, k) => [...T.meshes, ...T.ceiling.children].forEach(m => { if (m.material.userData.env0 == null) m.material.userData.env0 = m.material.envMapIntensity ?? 1; m.material.envMapIntensity = m.material.userData.env0 * k; });
  const wide = () => (w / h < 0.8 ? 82 : 66);
  // нырок: камера с высоты влетает прямо в комнату (и обратно) — положение, поворот и угол обзора меняются вместе
  function startDive(to, ms, done) { dive = { t: 0, ms: calm ? 1 : ms, p0: camera.position.clone(), q0: camera.quaternion.clone(), f0: camera.fov, ...to, done }; const m = to.p1.clone().lerp(dive.p0, 0.35); dive.pm = V(m.x, Math.max(dive.p0.y, to.p1.y) * (to.up ? 0.4 : 0.25) + m.y * (to.up ? 0.6 : 0.75), m.z); invalidate(); }
  function stepDive(dt) {
    dive.t = Math.min(1, dive.t + (dt * 1000) / dive.ms); const k = ease(dive.t), a = dive, p = camera.position;
    ['x', 'y', 'z'].forEach(c => { p[c] = (1 - k) ** 2 * a.p0[c] + 2 * (1 - k) * k * a.pm[c] + k * k * a.p1[c]; });
    camera.quaternion.slerpQuaternions(a.q0, a.q1, ease(Math.min(1, dive.t * 1.12))); camera.fov = mix(a.f0, a.f1, k); view(k); if (dive.t >= 1) { dive = null; a.done(); } invalidate();
  }
  function enterWalk(u = st.unit, now) {
    if (!u || u.kind !== 'apt') return;
    if (st.unit !== u) goUnit(u, 0);
    saved = { p: camera.position.clone(), t: controls.target.clone() };
    fly = null; plane.constant = cutTo; placeCaps();
    st.walk = true; st.mode = 'walk'; controls.enabled = false; cur.ceiling.visible = true; paint();
    const y = R.floorY(u.floor), rooms = [...u.roomList].filter(r => r.type !== 'mk' && r.type !== 'loggia').sort((a, b) => b.area - a.area);
    lamps.forEach((l, i) => { const r = rooms[i]; l.userData.i = 0; if (!r) return; const q = big(r.rects); l.position.set((q[0] + q[2]) / 2, y + 1.75, (q[1] + q[3]) / 2); l.userData.i = Math.min(5.5, 1.4 + r.area * 0.2); });
    const p0 = camera.position.clone(), q0 = camera.quaternion.clone(); camera.near = 0.05; envOf(cur, 0.42);
    walk.start(u, cur, y); const p1 = camera.position.clone(), q1 = camera.quaternion.clone();
    const arrive = () => { camera.fov = wide(); view(); light(); aimSun((u.box[0] + u.box[2]) / 2, y + 1.2, (u.box[1] + u.box[3]) / 2, 9.5); invalidate(4); emit('arrived'); };
    if (now) arrive(); else { camera.position.copy(p0); camera.quaternion.copy(q0); cur.ceiling.children.forEach(m => { m.castShadow = false; }); renderer.shadowMap.needsUpdate = true; startDive({ p1, q1, f1: wide() }, 2100, () => { cur.ceiling.children.forEach(m => { m.castShadow = true; }); arrive(); }); }
    emit('state');
  }
  function leaveWalk(silent) {
    dive = null; walk.stop(); st.walk = false; st.mode = 'unit'; envOf(cur, 1); lamps.forEach(l => { l.intensity = 0; l.userData.i = 0; }); light(); paint();
    const end = () => { cur.ceiling.visible = false; cur.ceiling.children.forEach(m => { m.castShadow = true; }); camera.fov = 32; camera.near = 0.5; view(); controls.enabled = true; aimSun(R.tower(st.tower).ox, R.floorY(st.floor), 0, 26); };
    if (silent) { if (saved) { camera.position.copy(saved.p); controls.target.copy(saved.t); } end(); return; }
    cur.ceiling.children.forEach(m => { m.castShadow = false; }); aimSun(R.tower(st.tower).ox, R.floorY(st.floor), 0, 26);
    const c = camera.clone(); c.position.copy(saved.p); c.lookAt(saved.t); emit('state');
    startDive({ p1: saved.p.clone(), q1: c.quaternion.clone(), f1: 32, up: true }, 1500, () => { controls.target.copy(saved.t); end(); goUnit(st.unit, 500); });
  }

  /* ---------- Пролёт: одна длинная съёмка вокруг дома, между домами и через двор, от дня к вечерним огням ---------- */
  // [где камера, куда смотрит, угол обзора]; между точками — плавная кривая
  const FILM = [
    [[260, 120, 270], [-20, 10, -40], 34], [[150, 46, 150], [0, 18, 0], 36], [[92, 13, 66], [20, 15, 8], 42], [[30, 8, 44], [-14, 17, 8], 48], [[-24, 10, 41], [-52, 19, 0], 50],
    [[-47, 15, 24], [-46, 15, -30], 54], [[-47.5, 14, -12], [-40, 8, -44], 56], [[-38, 13, -25], [4, 16, -20], 56], [[2, 19, -20.5], [46, 18, -22], 54], [[50, 27, -32], [22, 26, -8], 50],
    [[92, 44, -44], [10, 26, -6], 44], [[112, 58, 34], [0, 24, -4], 38], [[84, 66, 110], [-18, 20, -34], 36], [[-20, 74, 168], [-22, 18, -40], 36], [[-150, 92, 150], [-40, 14, -60], 36], [[-60, 60, 190], [-6, 18, -6], 34], [[108, 46, 150], [0, 19, 0], 32],
  ];
  function tour() {
    if (st.walk) leaveWalk(true); goHouse(0);
    const P = new THREE.CatmullRomCurve3(FILM.map(q => V(...q[0])), false, 'centripetal'), T = new THREE.CatmullRomCurve3(FILM.map(q => V(...q[1])), false, 'centripetal'); P.arcLengthDivisions = 600; const L = P.getLengths(600), total = L[600];
    // скорость: у земли и между домами медленнее, на высоте быстрее
    const N = 600, tm = [0]; for (let i = 1; i <= N; i++) { const p = P.getPoint(i / N), v = 11 + Math.max(0, p.y - 12) * 0.42; tm.push(tm[i - 1] + (L[i] - L[i - 1]) / v); }
    film = { t: 0, dur: tm[N], tm, N, P, T, i: 0, total, hour: sky.st.hour, w: sky.st.weather, look: null }; sky.set({ playing: false });
    st.tour = true; controls.enabled = false; band.visible = false; setHover(null); emit('state'); invalidate();
  }
  function stepFilm(dt) {
    const m = film; m.t += dt; const e = Math.min(1, m.t / m.dur), soft = 0.06, k = e < soft ? (e * e) / (2 * soft) : e > 1 - soft ? 1 - soft - (1 - e) ** 2 / (2 * soft) : e - soft / 2, x = Math.min(1, Math.max(0, k / (1 - soft))) * m.dur;
    while (m.i < m.N - 1 && m.tm[m.i + 1] < x) m.i++; const u = (m.i + (x - m.tm[m.i]) / Math.max(1e-6, m.tm[m.i + 1] - m.tm[m.i])) / m.N;
    m.P.getPoint(Math.min(1, u), camera.position); const l = m.T.getPoint(Math.min(1, u)); if (!m.look) m.look = l.clone(); m.look.lerp(l, 1 - Math.exp(-dt * 3)); camera.lookAt(m.look);
    // лёгкий крен в поворотах, как у самолёта
    const a = m.P.getTangent(Math.min(1, u)), b = m.P.getTangent(Math.min(1, u + 0.02)), turn = a.x * b.z - a.z * b.x; m.roll = mix(m.roll || 0, Math.max(-0.07, Math.min(0.07, turn * 0.5)), 1 - Math.exp(-dt * 1.6)); camera.rotateZ(-m.roll);
    const q = Math.min(1, u) * (FILM.length - 1), i = Math.min(FILM.length - 2, Math.floor(q)); camera.fov = mix(FILM[i][2], FILM[i + 1][2], ease(q - i)) * (w / h < 0.8 ? 1.5 : 1); view();
    const hh = mix(15.2, 20.4, ease(Math.max(0, Math.min(1, (e - 0.12) / 0.8)))); if (Math.abs(hh - sky.st.hour) > 0.012) { sky.st.hour = hh; sky.apply(); }
    invalidate(); if (e >= 1) endTour();
  }
  function endTour() { if (!film) return; const m = film; film = null; st.tour = false; camera.fov = 32; view(); controls.target.set(0, 19, 0); emit('state'); backHour = { from: sky.st.hour, to: m.hour, t: 0 }; goHouse(1800); }
  let backHour = null;
  function stepHour(dt) { const b = backHour; b.t = Math.min(1, b.t + dt / 2.2); let d = b.to - b.from; if (d > 12) d -= 24; if (d < -12) d += 24; sky.st.hour = (b.from + d * ease(b.t) + 24) % 24; sky.apply(); if (b.t >= 1) backHour = null; }
  // появление при загрузке: спускаемся издалека к дому
  function intro() { goHouse(0); if (calm) return; const p = camera.position.clone(), t = controls.target.clone(); camera.position.set(-190, 150, 330); controls.target.set(-40, 0, -60); const s1 = p.sub(t); fly = { t: 0, ms: 4600, c0: controls.target.clone(), c1: t, s0: new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), s1: new THREE.Spherical().setFromVector3(s1), dth: 0 }; fly.dth = fly.s1.theta - fly.s0.theta; controls.enabled = false; }

  /* ---------- Подсветка квартир ---------- */
  function paint() {
    if (!cur) return;
    const list = R.byFloor(st.tower, st.floor);
    cur.overlays.forEach((ov, i) => {
      const u = list[i], ln = ov.userData.line, sel = st.unit && st.unit.idx === i, hot = st.hover && st.hover.idx === i, live = R.LIVE;
      ov.visible = ln.visible = !st.walk;
      const c = live ? COL[u.status] : COL.free; ov.material.color.set(c); ln.material.color.set(c);
      const ok = fits(u); ov.material.opacity = st.mode === 'unit' ? 0 : !ok ? 0.02 : hot ? 0.34 : live && u.status === 'free' ? 0.07 : live ? 0.2 : 0.04;
      ln.material.opacity = sel ? 1 : st.mode === 'unit' ? 0.12 : hot ? 1 : ok ? 0.75 : 0.12;
    });
    invalidate();
  }

  /* ---------- Мышь и касания ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const boxes = R.TOWERS.map(t => ({ t, b: new THREE.Box3(V(t.ox - 13.5, 0, -10.6), V(t.ox + 13.5, R.TOP, 10.4)) }));
  function pick(e) {
    const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
    const p = V();
    if (st.mode === 'house') {
      let best = null;
      boxes.forEach(({ t, b }) => { if (ray.ray.intersectBox(b, p)) { const d = p.distanceTo(camera.position); if (!best || d < best.d) best = { d, t, y: p.y }; } });
      if (!best || best.y > R.TOP - 0.05) return best && { tower: best.t.id, floor: R.FLOORS };
      return { tower: best.t.id, floor: best.y < R.floorY(2) ? 1 : Math.min(R.FLOORS, 2 + Math.floor((best.y - R.floorY(2)) / R.FH)) };
    }
    if (!cur) return null;
    const y = R.floorY(st.floor) + 1.2;
    if (!ray.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -y), p)) return null;
    const u = R.byFloor(st.tower, st.floor).find(a => R.inRects(a.rects, p.x, p.z));
    if (u) return { unit: u };
    const o = R.TOWERS.find(t => t.id !== st.tower && Math.abs(p.x - t.ox) < 13.5 && Math.abs(p.z) < 10.5);
    return o ? { tower: o.id, floor: st.floor } : null;
  }
  function showBand(tid, f) {
    if (!tid || st.mode !== 'house') { if (band.visible) { band.visible = false; invalidate(); } return; }
    const y0 = R.floorY(f), hh = R.floorY(f + 1) - y0, m = band.children[0]; m.scale.set(1, hh - 0.04, 1); m.scale.z = 22.2 / 18.6;
    band.position.set(R.tower(tid).ox, y0 + hh / 2, 0.05); band.visible = true; invalidate();
  }
  function setHover(u) { if (st.hover === u) return; st.hover = u; paint(); emit('hover', u); }
  let down = null;
  const tagged = e => { const u = st.mode === 'floor' && emit('tagAt', e); return u ? { unit: u } : null; };   // подписи квартир не мешают двигать план, но нажимаются
  // перелёт не держит человека: как только он сам потянул картинку, управление сразу у него
  const touches = new Map(); let from = null, twist = null, many = false;
  const mayGrab = () => fly && !st.walk && !st.tour && (st.mode === 'house' || fly.t > 0.4), grab = () => { fly = null; controls.enabled = true; };
  host.addEventListener('pointerdown', e => { if (mayGrab()) { controls.enabled = true; from = [e.clientX, e.clientY]; } else from = null; }, true);
  host.addEventListener('pointermove', e => { if (!from || !fly) return; if (Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 8) e.stopPropagation(); else grab(); }, true);
  host.addEventListener('wheel', () => { if (mayGrab()) grab(); }, { capture: true, passive: true });
  controls.addEventListener('start', () => { from2 = camera.position.clone(); });
  controls.addEventListener('change', () => { if (!fly && from2 && !st.walk && from2.distanceTo(camera.position) > 0.6) setMoved(true); });
  // два пальца на плане: поворот вслед за пальцами
  const angle = () => { const [a, b] = [...touches.values()]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') { many = false; return; } if (!touches.size) many = false; touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size > 1) many = true; twist = touches.size === 2 ? angle() : null; });
  canvas.addEventListener('pointermove', e => {
    if (!touches.has(e.pointerId)) return; touches.set(e.pointerId, [e.clientX, e.clientY]); if (twist == null || fly || st.walk || st.tour || st.mode === 'house') return;
    const a = angle(); let d = a - twist; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; twist = a;
    camera.position.sub(controls.target).applyAxisAngle(camera.up, d).add(controls.target); camera.lookAt(controls.target); invalidate();
  });
  ['pointerup', 'pointercancel'].forEach(k => canvas.addEventListener(k, e => { touches.delete(e.pointerId); twist = null; }));
  canvas.addEventListener('pointerdown', e => { down = st.tour ? null : [e.clientX, e.clientY, performance.now()]; if (st.tour) endTour(); });
  canvas.addEventListener('pointermove', e => {
    if (st.walk || st.tour || e.pointerType === 'touch' || e.buttons || fly) return;
    const k = tagged(e) || pick(e); canvas.style.cursor = k ? 'pointer' : 'grab';
    if (st.mode === 'house') { showBand(k && k.tower, k && k.floor); emit('band', k); } else setHover((k && k.unit) || null);
  });
  canvas.addEventListener('pointerleave', () => { showBand(null); setHover(null); emit('band', null); });
  canvas.addEventListener('pointerup', e => {
    if (st.walk || !down || many || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > (e.pointerType === 'touch' ? 12 : 6) || performance.now() - down[2] > 600) return;
    const k = tagged(e) || pick(e); if (!k) return;
    if (k.unit) { if (k.unit !== st.unit) emit('pickUnit', k.unit); } else emit('pickFloor', k);
  });

  /* ---------- Размер и цикл ---------- */
  function view(k) {
    camera.aspect = w / h; const o = st.tour ? 0 : dive ? (st.walk ? 1 - k : k) : st.walk ? 0 : 1;
    const dx = ((inset.r - inset.l) / 2) * o, dy = ((inset.b - inset.t) / 2) * o;
    if (dx || dy) camera.setViewOffset(w, h, dx, dy, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  function resize() { w = Math.max(1, host.clientWidth); h = Math.max(1, host.clientHeight); renderer.setSize(w, h); post.size(w, h); if (st.walk && !dive) camera.fov = wide(); view(); invalidate(3); }
  function recenter() { if (st.mode === 'house') goHouse(700); else if (st.mode === 'floor') goFloor(st.tower, st.floor, 700); else if (st.unit) goUnit(st.unit, 700); }
  function refit() { if (st.walk || st.tour) return; if (st.mode === 'house') goHouse(0); else if (st.mode === 'floor') goFloor(st.tower, st.floor, 0); else if (st.unit) goUnit(st.unit, 0); }
  new ResizeObserver(resize).observe(host);
  // сколько места заняли панели: дом стоит по центру свободной части экрана
  function setInset(o) { inset = { l: 0, r: 0, t: 0, b: 0, ...o }; view(); invalidate(); }
  const labelV = V(), toScreen = (x, y, z) => { labelV.set(x, y, z).project(camera); return { x: ((labelV.x + 1) / 2) * w, y: ((1 - labelV.y) / 2) * h, on: labelV.z < 1 }; };
  let last = performance.now(), drew = false;
  renderer.setAnimationLoop(now => {
    const real = (now - last) / 1000, dt = Math.min(0.05, real); last = now;
    if (film) stepFilm(dt); else if (dive) stepDive(dt); else if (fly) stepFly(dt); else if (!st.walk) { controls.update(); stayNear(); }
    if (backHour) stepHour(dt);
    stepCut(dt); if (st.walk && !dive) walk.step(dt);
    if (sky.step(Math.min(0.4, real), camera.position, controls.target, st.walk || st.tour)) invalidate();
    if (dirty > 0) {
      dirty--; if (!coarse || drew) sky.windy(dt); sky.dome.position.copy(camera.position);
      { const d = st.walk || st.tour ? 0 : camera.position.distanceTo(controls.target) * 0.55; scene.fog.near = fog0[0] + d; scene.fog.far = fog0[1] + d; }
      if (!st.tour) clearView(); if (drew) post.pace(real); drew = true; post.render(st.mode, dirty === 0); emit('frame');
    } else drew = false;
  });
  // соседний дом не должен закрывать наш: если он между камерой и целью, прячем его
  const seg = new THREE.Ray(), hitV = V();
  function clearView() {
    const e = camera.position, t = st.walk ? null : controls.target;
    house.others.forEach(o => { let v = true; if (t) { const D = t.clone().sub(e), len = D.length(); seg.origin.copy(e); seg.direction.copy(D.normalize()); const hit = seg.intersectBox(o.box, hitV); v = !(o.box.containsPoint(e) || (hit && hit.distanceTo(e) < len - 14)); } if (o.group.visible !== v) { o.group.visible = v; renderer.shadowMap.needsUpdate = true; } });
  }
  let fog0 = [400, 1500];
  sky.on((s, o) => { fog0 = [scene.fog.near, scene.fog.far]; around.night(Math.max(0, Math.min(1, (o.dark - 0.35) / 0.45))); light(); aimSun(...aimed); });
  let lastSeason = '';
  function setSky(o) { if (o.hour != null || o.playing) backHour = null; sky.set(o); if (o.season && o.season !== lastSeason) { lastSeason = o.season; around.season(o.season); renderer.shadowMap.needsUpdate = true; } invalidate(3); emit('sky'); }
  sky.set({ hour: 9.5, weather: 'clear', season: 'summer' }, true); around.season(lastSeason = 'summer');
  resize();
  return { st, fits, refit, recenter, sky, setSky, tour, endTour, intro, around, goHouse, goFloor, goUnit, enterWalk, leaveWalk, showBand, setHover, paint, setInset, toScreen, invalidate, walk, renderer, scene, camera, controls, template, sun, hemi, lamps, house, post };
}
const big = rs => rs.reduce((m, q) => ((q[2] - q[0]) * (q[3] - q[1]) > (m[2] - m[0]) * (m[3] - m[1]) ? q : m), rs[0]);
