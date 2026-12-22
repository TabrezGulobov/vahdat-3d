/* Небо, солнце и луна по времени суток, облака, звёзды, холмы на горизонте; погода (ясно, облачно, дождь, гроза, снег, туман)
   и времена года. Всё меняется плавно. Снег на крышах и мокрый асфальт — общая добавка к материалам (outdoor). */
import * as THREE from '../vendor/three/three.module.min.js';
import { WIN } from './windows.js';
import { GLOW } from './look.js';

const R = window.RES, C = c => new THREE.Color(c), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const WEATHER = {
  clear: { label: 'Ясно', cloud: 0.27, gray: 0, sun: 1, hemi: 1, fogN: 420, fogF: 1500, rain: 0, snow: 0, dark: 0 },
  cloudy: { label: 'Облачно', cloud: 0.74, gray: 0.35, sun: 0.55, hemi: 1.5, fogN: 300, fogF: 1200, rain: 0, snow: 0, dark: 0.1 },
  rain: { label: 'Дождь', cloud: 1, gray: 0.85, sun: 0.12, hemi: 1.9, fogN: 120, fogF: 760, rain: 0.75, snow: 0, dark: 0.45 },
  storm: { label: 'Гроза', cloud: 1, gray: 1, sun: 0.05, hemi: 1.5, fogN: 90, fogF: 620, rain: 1, snow: 0, dark: 0.75 },
  snow: { label: 'Снег', cloud: 1, gray: 0.7, sun: 0.25, hemi: 2.1, fogN: 90, fogF: 620, rain: 0, snow: 1, dark: 0.25 },
  fog: { label: 'Туман', cloud: 0.9, gray: 0.65, sun: 0.3, hemi: 2, fogN: 10, fogF: 270, rain: 0, snow: 0, dark: 0.2 },
};
export const TIMES = [['Рассвет', 6.6], ['Утро', 9.5], ['День', 13], ['Закат', 18.2], ['Вечер', 19.6], ['Ночь', 23]];
export const SEASONS = { spring: 'Весна', summer: 'Лето', autumn: 'Осень', winter: 'Зима' };

/* ---------- Снег и дождь на любых уличных материалах ---------- */
export const U = { snow: { value: 0 }, wet: { value: 0 } };
let uid = 0;
export function outdoor(m, k = 1) {
  const prev = m.onBeforeCompile, id = 'od' + ++uid;
  m.onBeforeCompile = (s, r) => {
    if (prev) prev(s, r);
    s.uniforms.uSnow = U.snow; s.uniforms.uWet = U.wet;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow, uWet;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float up = inverseTransformDirection(normal, viewMatrix).y;
          float sn = uSnow * ${k.toFixed(2)} * smoothstep(0.3, 0.75, up);
          diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.34 * uWet * smoothstep(0.2, 0.8, up)), vec3(0.86, 0.9, 0.95), sn);
          roughnessFactor = mix(mix(roughnessFactor, 0.16, uWet * 0.85 * smoothstep(0.5, 0.95, up)), 0.95, sn);
          metalnessFactor *= 1.0 - sn; }`);
  };
  m.customProgramCacheKey = () => id;
  return m;
}

export function makeSky({ scene, renderer, sun, hemi, coarse, footprint, top }) {
  /* ---------- Купол ---------- */
  const u = { sunD: { value: new THREE.Vector3(0, 1, 0) }, zen: { value: C(0) }, hor: { value: C(0) }, glow: { value: C(0) }, cLit: { value: C(0) }, cShade: { value: C(0) }, hill: { value: C(0) },
    day: { value: 1 }, gold: { value: 0 }, cloud: { value: 0.3 }, gray: { value: 0 }, t: { value: 0 }, hillSnow: { value: 0 }, haze: { value: 0 }, flash: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u, defines: { OCT: coarse ? 4 : 6 },
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 d; uniform vec3 sunD, zen, hor, glow, cLit, cShade, hill; uniform float day, gold, cloud, gray, t, hillSnow, haze, flash;
      float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < OCT; i++) { s += a * ns(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
      float ridge(float a, float s) { float v = 0.0; v += sin(a * 3.0 + s) * 0.42; v += sin(a * 7.0 + s * 2.3) * 0.26; v += sin(a * 17.0 + s * 4.1) * 0.12; v += (ns(vec2(a * 26.0, s)) - 0.5) * 0.3; v += (ns(vec2(a * 70.0, s)) - 0.5) * 0.12; return v; }
      void main() {
        vec3 n = normalize(d); float h = n.y, hh = max(h, 0.0), a = atan(n.x, n.z), sd = max(dot(n, sunD), 0.0);
        vec3 c = mix(hor, zen, 1.0 - pow(1.0 - hh, 5.2));
        c += glow * (pow(sd, 6.0) * 0.35 + pow(sd, 40.0) * 0.4) * (1.0 - 0.85 * gray);
        c += glow * pow(1.0 - hh, 8.0) * gold * (0.35 + 0.65 * sd) * (1.0 - gray);
        c += vec3(1.0, 0.95, 0.85) * smoothstep(0.99955, 0.9998, dot(n, sunD)) * 12.0 * day * (1.0 - gray);
        // звёзды и луна
        float night = 1.0 - day;
        if (night > 0.02 && h > 0.0) {
          vec2 g = vec2(a * 90.0, asin(clamp(h, -1.0, 1.0)) * 90.0), id = floor(g); float r = h2(id);
          vec2 q = fract(g) - 0.5 - 0.35 * (vec2(h2(id + 7.1), h2(id + 3.7)) - 0.5);
          c += vec3(0.9, 0.95, 1.0) * step(0.93, r) * smoothstep(0.11, 0.0, length(q)) * (0.35 + 0.9 * fract(r * 91.7)) * night * night;
          float md = dot(n, -sunD); c += vec3(1.0, 0.97, 0.88) * (smoothstep(0.99935, 0.9995, md) * 1.6 + pow(max(md, 0.0), 220.0) * 0.18) * night;
        }
        // облака: дальше к горизонту — сплющиваются, как на настоящем небе
        if (h > 0.01) {
          vec2 p = n.xz / (h + 0.12) * 1.15 + vec2(t, t * 0.4);
          float f = fbm(p * 1.4 + fbm(p * 0.7) * 0.9), cov = mix(0.72, 0.2, cloud);
          float m = smoothstep(cov, cov + 0.26, f) * smoothstep(0.01, 0.12, h);
          float f2 = fbm((p + sunD.xz * 0.12) * 1.4 + 0.3), lit = clamp(0.62 + (f - f2) * 2.2 + 0.25 * pow(sd, 3.0), 0.0, 1.0);
          vec3 cc = mix(cShade, cLit, lit * (1.0 - 0.45 * smoothstep(cov + 0.1, cov + 0.5, f)));
          cc += glow * pow(sd, 12.0) * 0.5 * (1.0 - gray);
          c = mix(c, cc, m * mix(0.94, 1.0, cloud));
        }
        // холмы за городом: дальние светлее
        vec3 hz = mix(hor, vec3(dot(hor, vec3(0.33))), 0.2);
        for (int i = 0; i < 3; i++) {
          float k = float(i), top = 0.085 - k * 0.026 + (0.026 - k * 0.005) * ridge(a, 1.7 + k * 2.9), mk = smoothstep(0.0012, -0.0012, h - top);
          vec3 hc = mix(hill, vec3(0.8, 0.86, 0.94) * (0.12 + 0.88 * day), max(hillSnow, (1.0 - k * 0.5) * 0.55 * smoothstep(top - 0.03, top, h)));
          hc *= 0.82 + 0.3 * ns(vec2(a * 40.0 + k * 9.0, h * 160.0));
          c = mix(c, mix(hc, hz, clamp(0.6 - k * 0.2 + haze, 0.0, 1.0)), mk);
        }
        c = mix(c, hor, smoothstep(0.03, -0.02, h) * 0.9);
        c += flash * vec3(0.55, 0.6, 0.75);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1500, 64, 40), mat); dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome);
  /* отражения и рассеянный свет: то же небо, но почти без синевы — иначе белый дом синеет */
  const pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(); let rt = null;
  const eu = { a: { value: C(0) }, b: { value: C(0) }, g: { value: C(0) }, sunD: u.sunD, sunC: { value: C(0) } };
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: eu, vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 d; uniform vec3 a, b, g, sunD, sunC; void main() { vec3 n = normalize(d); vec3 c = mix(b, a, smoothstep(0.0, 0.7, n.y)); c = mix(g, c, smoothstep(-0.04, 0.04, n.y)); c += sunC * pow(max(dot(n, sunD), 0.0), 24.0); gl_FragColor = vec4(c, 1.0); }' })));

  /* ---------- Осадки и листья ---------- */
  const BOX = 80, LOW = -20, HIGH = 62, rnd = R.rng(3), P0 = new THREE.Vector3();
  const inFoot = (x, z) => footprint.some(q => x > q[0] - 1 && x < q[2] + 1 && z > q[1] - 1 && z < q[3] + 1);
  const sprite = draw => { const cv = document.createElement('canvas'); cv.width = cv.height = 32; draw(cv.getContext('2d')); return new THREE.CanvasTexture(cv); };
  function flock(n, make) { const pos = new Float32Array(n * 3), ph = new Float32Array(n); for (let i = 0; i < n; i++) ph[i] = rnd() * 6.28; const g = new THREE.BufferGeometry(); return { n, pos, ph, g, seeded: false, mesh: make(g) }; }
  const NR = coarse ? 3500 : 9000, NS = coarse ? 4500 : 12000, NL = coarse ? 220 : 600;
  const rain = flock(NR, g => new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xb9c6d4, transparent: true, opacity: 0.4, depthWrite: false })));
  rain.line = new Float32Array(NR * 6); rain.g.setAttribute('position', new THREE.BufferAttribute(rain.line, 3));
  const flake = sprite(g => { const q = g.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.4, 'rgba(255,255,255,.8)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 32, 32); });
  const snow = flock(NS, g => new THREE.Points(g, new THREE.PointsMaterial({ map: flake, color: 0xffffff, size: 0.42, transparent: true, depthWrite: false })));
  const leafT = sprite(g => { g.translate(16, 16); g.rotate(0.7); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-13, 0); g.quadraticCurveTo(0, -11, 13, 0); g.quadraticCurveTo(0, 11, -13, 0); g.fill(); });
  const leaves = flock(NL, g => new THREE.Points(g, new THREE.PointsMaterial({ map: leafT, size: 0.5, vertexColors: true, alphaTest: 0.4 })));
  { const c = new Float32Array(NL * 3), pal = [0xd98a2b, 0xc4551f, 0xe0b23c, 0xa8431c, 0xd1702a].map(C); for (let i = 0; i < NL; i++) pal[i % 5].toArray(c, i * 3); leaves.g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  [snow, leaves].forEach(f => f.g.setAttribute('position', new THREE.BufferAttribute(f.pos, 3)));
  [rain, snow, leaves].forEach(f => { f.mesh.frustumCulled = false; f.mesh.visible = false; scene.add(f.mesh); });
  function put(f, i, c, any, hi = HIGH) { let x, z, k = 0; do { x = c.x + (rnd() * 2 - 1) * BOX; z = c.z + (rnd() * 2 - 1) * BOX; } while (inFoot(x, z) && ++k < 8); f.pos[i * 3] = x; f.pos[i * 3 + 2] = z; f.pos[i * 3 + 1] = any ? Math.max(0, c.y + LOW) + rnd() * (hi - LOW) : c.y + hi * (0.8 + 0.2 * rnd()); }
  function drift(f, count, c, dt, vy, sway, wind, hi = HIGH) {
    if (!f.seeded) { for (let i = 0; i < f.n; i++) put(f, i, c, true, hi); f.seeded = true; }
    const p = f.pos;
    for (let i = 0; i < count; i++) {
      const j = i * 3; p[j + 1] -= vy * dt * (0.8 + 0.4 * ((f.ph[i] * 7) % 1)); p[j] += (Math.sin(clock * 0.9 + f.ph[i]) * sway + wind) * dt; p[j + 2] += Math.cos(clock * 0.7 + f.ph[i] * 1.3) * sway * 0.7 * dt;
      for (const [a, b] of [[0, c.x], [2, c.z]]) { const d = p[j + a] - b; if (d > BOX) p[j + a] -= 2 * BOX; else if (d < -BOX) p[j + a] += 2 * BOX; }
      const y = p[j + 1]; if (y < 0 || y < c.y + LOW - 4 || y > c.y + hi + 8 || (y < top && inFoot(p[j], p[j + 2]))) put(f, i, c, y < c.y - 200, hi);
    }
  }

  /* ---------- Состояние ---------- */
  const st = { hour: 9.5, rot: 0, weather: 'clear', season: 'summer', playing: false };
  const cur = { ...WEATHER.clear, snowAcc: 0, wet: 0 }, dir = new THREE.Vector3(), out = { day: 1, dark: 0, gold: 0, sunI: 3, hemiI: 0.3, exp: 0.94, dir };
  let settle = 0, flash = 0, next = 3, clock = 0, envDirty = true, envT = 0; const subs = [];
  const winter = () => st.season === 'winter' || st.weather === 'snow';
  function apply() {
    const h = st.hour, el = 58 * Math.sin((Math.PI * (h - 6)) / 13), az = ((112 + (136 * (h - 6)) / 13 + st.rot) * Math.PI) / 180, er = (el * Math.PI) / 180, w = cur;
    dir.set(Math.cos(er) * Math.sin(az), Math.sin(er), -Math.cos(er) * Math.cos(az));
    const day = smooth(-8, 8, el), gold = (1 - smooth(4, 26, el)) * smooth(-7, 2, el), dark = Math.max(1 - day, w.dark * 0.75), clear = 1 - w.gray;
    Object.assign(out, { day, dark, gold });
    u.sunD.value.copy(dir); u.day.value = day; u.gold.value = gold; u.cloud.value = w.cloud; u.gray.value = w.gray; u.flash.value = flash; u.haze.value = Math.max(0, (900 - w.fogF) / 900); u.hillSnow.value = w.snowAcc * 0.8;
    // цвета неба: ночь → день, закатное золото, пасмурная серость
    const mixC = (night, dayC, goldC, grayC) => C(night).lerp(C(dayC), day).lerp(C(goldC), gold * 0.85 * clear).lerp(C(grayC).multiplyScalar(0.1 + 0.9 * day), w.gray * 0.92);
    u.zen.value = mixC(0x0a1330, 0x1f63b8, 0x3f6bb8, 0x8794a3).multiplyScalar(1.35); u.hor.value = mixC(0x1b2645, 0xa3cbee, 0xff9d55, 0xb3bcc6).multiplyScalar(1.45);
    u.glow.value = C(0xfff0d0).lerp(C(0xff8a3c), gold).multiplyScalar(day * 1.1);
    u.cLit.value = mixC(0x3a4566, 0xffffff, 0xffb27a, 0xb9c1ca).multiplyScalar(1.7 - w.gray * 0.5); u.cShade.value = mixC(0x161d33, 0xaebccb, 0x8c6f86, 0x747e8a).multiplyScalar(1.25 - w.gray * 0.35);
    u.hill.value = C(0x0c1220).lerp(C({ spring: 0x7f9a63, summer: 0x9c9668, autumn: 0x9a7f55, winter: 0xc7d2dd }[st.season]), day).lerp(C(0x8a5a4a), gold * 0.4);
    // солнце, луна
    const moon = el < -5;
    if (moon) { sun.color.set(0x9fb6ff); out.sunI = 0.55 * (1 - w.cloud * 0.7) * smooth(-5, -14, el); } else { sun.color.copy(C(0xfff3e0)).lerp(C(0xff8f45), gold); out.sunI = (3.4 + 0.8 * gold) * smooth(-4, 9, el) * w.sun; }
    out.dir = moon ? dir.clone().negate() : dir;
    hemi.color.copy(C(0x46587f)).lerp(C(0xf1f4f7), day).lerp(C(0xffc796), gold * 0.8 * clear); hemi.groundColor.copy(C(0x20232c)).lerp(C(0xb5ab99), day).lerp(C(0xdfe6ee), w.snowAcc * 0.6 * day);
    out.hemiI = (0.32 - 0.12 * day + 0.5 * gold * day * clear) * w.hemi + flash * 2.5; out.exp = 0.94 + (1 - day) * 0.35;
    scene.fog.color.copy(u.hor.value).lerp(C(0xffffff).multiplyScalar(0.06 + 0.94 * day), w.gray * 0.15); scene.fog.near = w.fogN; scene.fog.far = w.fogF;
    // окна домов и фонари вечером
    WIN.uDay.value = 0.06 + 0.94 * day * (1 - w.dark * 0.45); WIN.uLitProb.value = lerp(0.03, st.hour > 23.5 || st.hour < 5 ? 0.22 : 0.62, smooth(0.25, 0.8, dark)); WIN.uSky.value.copy(C(0x16213f)).lerp(C(0x5d8fc2), day).lerp(C(0xe39a68), gold * 0.55 * clear).lerp(C(0x8c98a5).multiplyScalar(0.15 + 0.85 * day), w.gray * 0.8);
    GLOW.forEach(([m, a, b]) => { m.emissiveIntensity = lerp(a, b, smooth(0.25, 0.75, dark)) + flash * 0.2; });
    U.snow.value = w.snowAcc; U.wet.value = w.wet;
    rain.mesh.visible = w.rain > 0.03; snow.mesh.visible = w.snow > 0.03; leaves.mesh.visible = st.season === 'autumn' && w.rain < 0.3 && w.snow < 0.1;
    rain.mesh.material.opacity = 0.16 + 0.3 * day; snow.mesh.material.color.setScalar(0.45 + 0.55 * day); leaves.mesh.material.color.setScalar(0.2 + 0.8 * day);
    eu.a.value.copy(u.zen.value).lerp(C(0xffffff).multiplyScalar(0.05 + 0.8 * day), 0.78).multiplyScalar(0.78 + 0.2 * w.gray); eu.b.value.copy(u.hor.value).lerp(C(0xffffff).multiplyScalar(0.05 + 0.95 * day), 0.6).multiplyScalar(0.72);
    eu.g.value.copy(C({ spring: 0x8f9a78, summer: 0x9c957f, autumn: 0xa08a6a, winter: 0xb9c0c8 }[st.season])).lerp(C(0xe2e8ee), w.snowAcc * 0.8).multiplyScalar(0.05 + 0.6 * day); eu.sunC.value.copy(u.glow.value).multiplyScalar(0.6 * clear);
    envDirty = true; subs.forEach(f => f(st, out));
  }
  function set(o, now) {
    if (o.hour != null) st.hour = ((o.hour % 24) + 24) % 24; if (o.rot != null) st.rot = o.rot; if (o.playing != null) st.playing = o.playing; if (o.season) st.season = o.season; if (o.weather) st.weather = o.weather;
    settle = 1; if (now) { Object.assign(cur, WEATHER[st.weather], { snowAcc: winter() ? 1 : 0, wet: WEATHER[st.weather].rain > 0 ? 1 : 0 }); settle = 0; }
    apply();
  }
  // каждый кадр; true — картинку надо перерисовать
  function step(dt, eye, look, walking) {
    let on = false; clock += dt;
    if (settle) {
      const T = { ...WEATHER[st.weather], snowAcc: winter() ? 1 : 0, wet: WEATHER[st.weather].rain > 0 ? 1 : 0 }, k = 1 - Math.exp(-dt * 1.9); let mv = false;
      for (const q in T) { if (typeof T[q] !== 'number') continue; const d = T[q] - cur[q], eps = q[0] === 'f' ? 1 : 0.004; if (Math.abs(d) > eps) { cur[q] += d * k; mv = true; } else cur[q] = T[q]; }
      if (!mv) settle = 0; apply(); on = true;
    }
    if (st.playing) { st.hour = (st.hour + dt * 0.9) % 24; apply(); on = true; }
    if (st.weather === 'storm') { next -= dt; if (next < 0) { flash = 1; next = 2.5 + Math.random() * 6; } if (flash > 0) { flash = Math.max(0, flash - dt * 4.5); if (flash < 0.6 && flash > 0.45 && Math.random() < 0.3) flash = 0.9; apply(); } } else if (flash) { flash = 0; apply(); }
    P0.copy(walking ? eye : look); if (!walking) P0.lerp(eye, 0.4);
    if (rain.mesh.visible) {
      const n = Math.floor(NR * Math.min(1, cur.rain)), vx = 2 + cur.rain * 3; drift(rain, n, P0, dt, 25, 0, vx);
      for (let i = 0; i < n; i++) { const j = i * 3, q = i * 6, L = rain.line; L[q] = rain.pos[j]; L[q + 1] = rain.pos[j + 1]; L[q + 2] = rain.pos[j + 2]; L[q + 3] = L[q] - vx * 0.03; L[q + 4] = L[q + 1] + 0.85; L[q + 5] = L[q + 2]; }
      rain.g.setDrawRange(0, n * 2); rain.g.attributes.position.needsUpdate = true; on = true;
    }
    if (snow.mesh.visible) { const n = Math.floor(NS * cur.snow); drift(snow, n, P0, dt, 1.5, 0.7, 0.4); snow.g.setDrawRange(0, n); snow.g.attributes.position.needsUpdate = true; on = true; }
    if (leaves.mesh.visible) { drift(leaves, NL, P0, dt, 0.9, 1.3, 0.8, 22); leaves.g.attributes.position.needsUpdate = true; on = true; }
    envT -= dt; if (envDirty && envT <= 0) { const r = pmrem.fromScene(envScene, 0.03); if (rt) rt.dispose(); rt = r; scene.environment = r.texture; envDirty = false; envT = 0.3; on = true; }
    return on;
  }
  // облака плывут, только когда картинка и так движется
  const windy = dt => { u.t.value += dt * 0.004; };
  return { st, out, set, step, windy, dome, apply, on: f => subs.push(f), noAO: [rain.mesh, snow.mesh, leaves.mesh, dome] };
}
