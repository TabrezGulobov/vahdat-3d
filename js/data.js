/* ЖК «Вахдат» — один дом из трёх одинаковых блоков (Л, К, М), пристроенных друг к другу стена к стене,
   по проекту: «План типового этажа», рендеры 1–8 (фасад с улицы — рендер 6).
   Блок: 1 этаж — магазины и кафе (витрины по периметру), 2–13 — по 6 квартир, над 13-м — технический этаж с перголами.
   Типовой этаж в осях 27 × 17 м: оси по X 6,4 · 3,5 · 7,2 · 3,5 · 6,4; по Z 6,4 · 4,2 · 6,4.
   Метры. X — вдоль улицы (блок Л слева, К в центре, М справа), Z — глубина
   (−Z — север: двор, подъезды и лифтовое ядро; +Z — юг: улица и витрины).
   Планировки заданы прямоугольниками комнат по осям стен; стены, двери и окна строятся из них.
   Левая половина этажа задана вручную, правая — её зеркало (план симметричен по оси 13,5 м). */
(function () {
  'use strict';

  const FH = 3, CEIL = 2.7, COM = 4.5, COM_CEIL = 4.1, FLOORS = 13, COM_FLOORS = 1, RES_FROM = 2, ATTIC = 3.3;
  // паркинга в проекте нет; константы оставлены для совместимости модулей
  const PARK = 3.4, PARK_CEIL = 3.0;
  const floorY = n => (n <= 1 ? 0 : COM + (n - 2) * FH);
  const floorKind = n => (n <= COM_FLOORS ? 'com1' : 'res');
  const ceilH = n => (n <= COM_FLOORS ? COM_CEIL : CEIL);
  const TOP = floorY(FLOORS + 1);
  const W = 27, ZC = 8.5;                     // ширина блока по осям и середина глубины

  /* ---------- Блоки ---------- */
  const r = (x0, z0, x1, z1) => [x0, z0, x1, z1];
  const FOOT = [r(0, 0, 27, 17), r(6.5, -1.9, 20.5, 0)];          // основной объём + выступ кухонь и ядра на север
  // лоджии и ниши кондиционеров: выступают из фасада на жилых этажах (на 1 этаже их нет)
  const LOGG = [r(2.65, -1.65, 6.5, 0), r(20.5, -1.65, 24.35, 0), r(2.65, 17, 6.5, 18.65), r(6.5, 17, 9.9, 18.85), r(9.9, 17, 10.9, 18.65),
    r(20.5, 17, 24.35, 18.65), r(17.1, 17, 20.5, 18.85), r(16.1, 17, 17.1, 18.65)];
  // блоки стоят вплотную, разрыва нет: боковые стены глухие — и общие между блоками, и торцы дома
  const TOWERS = [
    { id: 'A', name: 'Блок Л', letter: 'Л', ox: -W },
    { id: 'B', name: 'Блок К', letter: 'К', ox: 0 },
    { id: 'C', name: 'Блок М', letter: 'М', ox: W },
  ];
  const toG = (t, [x0, z0, x1, z1]) => [x0 - W / 2 + t.ox, z0 - ZC, x1 - W / 2 + t.ox, z1 - ZC];
  const ptG = (t, x, z) => [x - W / 2 + t.ox, z - ZC];
  TOWERS.forEach(t => {
    t.sx = 1;
    t.floors = FLOORS;
    t.foot = FOOT.map(q => toG(t, q));
    t.logg = LOGG.map(q => toG(t, q));
    const all = [...t.foot, ...t.logg], xs = all.flatMap(q => [q[0], q[2]]), zs = all.flatMap(q => [q[1], q[3]]);
    t.box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    t.x = (t.box[0] + t.box[2]) / 2; t.z = (t.box[1] + t.box[3]) / 2;
    t.w = t.box[2] - t.box[0]; t.d = t.box[3] - t.box[1];
  });
  const tower = id => TOWERS.find(t => t.id === id);

  /* ---------- Планировки (локально, 0…27 × −1,9…18,4) ---------- */
  const mx = q => [W - q[2], q[1], W - q[0], q[3]];
  const flip = h => (h === 'l' ? 'r' : h === 'r' ? 'l' : h);
  const mirror = ap => ({ ...ap, plan: ap.plan.map(([n, t, a, ...rs]) => [n, t, a, ...rs.map(mx)]), doors: ap.doors.map(([x, z, w, t, h]) => [W - x, z, w, t, flip(h)]),
    ducts: ap.ducts.map(([dir, at, s0, s1]) => (dir === 'v' ? [dir, W - at, s0, s1] : [dir, at, W - s1, W - s0])),
    fix: ap.fix.map(([k, x, z, dir, len]) => [k, W - x, z, flip(dir), len]) });
  // Размеры сняты с «Плана типового этажа» (plan.pdf): оси стен, двери, окна, шахты и сантехника — как на чертеже.
  // plan: [название, тип, площадь по проекту, ...прямоугольники];
  // doors: [x, z, ширина, вид, петли] — вид: door / gap (раздвижные, открыты) / win (окно) / strip (витраж) / iwin (окно на лоджию),
  //        петли: l r u d — с какой стороны проёма; ducts: стенки вентшахт [h|v, ось, от, до];
  // fix: сантехника и балкон [вид, x, z (точка у стены — середина спинки), куда смотрит, длина]
  const B2_TOP = { code: 'Б-2', rooms: 2, area: 67.50, plan: [
    ['Гостевая', 'living', 18.90, r(0, 0, 3.1, 6.4)],
    ['Спальня', 'bed', 15.10, r(3.1, 0, 6.5, 4.69)],
    ['Кухня', 'kitchen', 14.20, r(6.5, -1.9, 9.9, 2.97)],
    ['Прихожая', 'hall', 10.00, r(3.1, 4.69, 8.02, 6.4), r(6.5, 2.97, 8.02, 4.69)],
    ['С/У', 'bath', 2.70, r(8.02, 2.97, 9.9, 4.78)],
    ['С/У', 'bath', 1.80, r(8.02, 4.78, 9.9, 6.4)],
    ['Лоджия', 'loggia', 3.60, r(3.55, -1.65, 6.5, 0)],
    ['Мк', 'mk', 1.20, r(2.65, -1.65, 3.55, 0)],
  ], doors: [[7.34, 6.4, 0.95, 'door', 'l'], [3.1, 5.55, 0.9, 'door', 'd'], [3.86, 4.69, 0.85, 'door', 'l'], [7.29, 2.97, 0.9, 'door', 'l'],
    [8.02, 4.2, 0.72, 'door', 'u'], [8.02, 5.37, 0.72, 'door', 'd'], [4.09, 0, 0.8, 'door', 'l'], [3.55, -1.1, 0.65, 'door', 'u'],
    [1.58, 0, 1.5, 'win'], [7.94, -1.9, 1.5, 'win'], [4.62, -1.65, 1.8, 'win'], [5.05, 0, 0.95, 'iwin']],
  ducts: [['v', 9.36, 4.78, 6.4], ['v', 9.3, 1.65, 2.97], ['h', 1.65, 9.3, 9.9]],
  fix: [['tub', 9.4, 3.02, 'd', 1.71], ['sink', 8.52, 3.02, 'd', 0.6], ['toilet', 8.6, 6.3, 'u'], ['sink', 9.31, 5.2, 'l', 0.48],
    ['arm', 6.37, -0.62, 'l'], ['plant', 6.12, -1.28, 'l'], ['ac', 2.82, -0.8, 'r']] };
  const B2_BOT = { code: 'Б-2', rooms: 2, area: 65.80, plan: [
    ['Гостевая', 'living', 18.40, r(0, 10.74, 3.1, 17)],
    ['Спальня', 'bed', 14.70, r(3.1, 12.26, 6.5, 17)],
    ['Кухня', 'kitchen', 11.80, r(0, 6.4, 3.1, 10.74)],
    ['Прихожая', 'hall', 11.60, r(3.1, 6.4, 6.5, 8.75), r(3.1, 8.75, 4.63, 12.26)],
    ['С/У', 'bath', 2.70, r(4.63, 10.47, 6.5, 12.26)],
    ['С/У', 'bath', 1.80, r(4.63, 8.75, 6.5, 10.47)],
    ['Лоджия', 'loggia', 3.60, r(3.55, 17, 6.5, 18.65)],
    ['Мк', 'mk', 1.20, r(2.65, 17, 3.55, 18.65)],
  ], doors: [[6.5, 8.08, 0.95, 'door', 'd'], [3.1, 9.98, 0.9, 'door', 'd'], [3.1, 11.5, 0.9, 'door', 'u'], [1.63, 10.74, 1.4, 'gap'],
    [4.63, 9.87, 0.72, 'door', 'u'], [4.63, 11.03, 0.72, 'door', 'd'], [3.86, 12.26, 0.85, 'door', 'l'], [4.09, 17, 0.8, 'door', 'l'], [3.55, 18.1, 0.65, 'door', 'd'],
    [1.46, 17, 1.5, 'win'], [4.62, 18.65, 1.8, 'win'], [5.05, 17, 0.95, 'iwin']],
  ducts: [['v', 5.89, 8.75, 10.47], ['h', 7.0, 1.83, 3.1], ['v', 1.83, 6.4, 7.0]],
  fix: [['tub', 6.35, 11.79, 'l', 1.5], ['sink', 6.35, 11.0, 'l', 0.6], ['toilet', 5.2, 8.85, 'd'], ['sink', 5.84, 10.06, 'l', 0.48],
    ['arm', 6.37, 17.6, 'l'], ['plant', 6.12, 18.28, 'l'], ['ac', 2.82, 17.8, 'r']] };
  const A1 = { code: 'А-1', rooms: 1, area: 55.00, plan: [
    ['Общая комната', 'living', 20.90, r(9.9, 10.74, 13.5, 17)],
    ['Кухня', 'kitchen', 13.60, r(6.5, 12.68, 9.9, 17)],
    ['Прихожая', 'hall', 5.00, r(8.24, 9.2, 9.9, 12.68)],
    ['Гардероб', 'ward', 4.50, r(9.9, 9.2, 13.5, 10.74)],
    ['С/У', 'bath', 2.70, r(6.5, 10.86, 8.24, 12.68)],
    ['С/У', 'bath', 1.80, r(6.5, 9.2, 8.24, 10.86)],
    ['Лоджия', 'loggia', 5.30, r(6.5, 17, 9.9, 18.85)],
    ['Мк', 'mk', 1.20, r(9.9, 17, 10.9, 18.65)],
  ], doors: [[9.06, 9.2, 0.95, 'door', 'r'], [8.24, 10.28, 0.72, 'door', 'u'], [8.24, 11.44, 0.72, 'door', 'd'], [9.9, 10.02, 0.8, 'door', 'd'],
    [9.9, 11.5, 0.9, 'door', 'u'], [9.07, 12.68, 0.9, 'door', 'r'], [8.64, 17, 0.8, 'door', 'r'], [9.9, 18.1, 0.65, 'door', 'd'],
    [12.13, 17, 1.5, 'win'], [8.15, 18.85, 1.8, 'strip'], [7.68, 17, 0.95, 'iwin']],
  ducts: [['v', 6.95, 9.2, 10.86], ['v', 6.95, 12.68, 13.95], ['h', 13.95, 6.5, 6.95]],
  fix: [['tub', 7.02, 10.91, 'd', 1.72], ['sink', 7.8, 12.63, 'u', 0.6], ['toilet', 7.62, 9.3, 'd'], ['sink', 7.0, 10.42, 'r', 0.48],
    ['arm', 6.63, 17.62, 'r'], ['plant', 6.9, 18.45, 'r'], ['ac', 10.73, 17.8, 'l']] };
  // А-2 — правая 55 м² после перепланировки (рисунок заказчика, 19.12.2026): комната разделена на две, гардероб короче,
  // коридор длиннее, вход в кухню с торца коридора, балкон и ниша «Мк» объединены с кухней. Новые стены — с рисунка от руки, ±.
  const A2 = { code: 'А-2', rooms: 2, area: 55.00, plan: [
    ['Комната 1', 'bed', 9.57, r(9.9, 10.74, 13.5, 13), r(11.73, 9.2, 13.5, 10.74)],
    ['Комната 2', 'living', 13.23, r(9.9, 13, 13.5, 17)],
    ['Кухня с балконом', 'kitchen', 17.83, r(6.5, 14.5, 9.9, 17), r(6.5, 12.68, 8.24, 14.5), r(6.5, 17, 9.9, 18.85), r(9.9, 17, 10.9, 18.65)],
    ['Коридор', 'hall', 7.85, r(8.24, 9.2, 9.9, 14.5)],
    ['Гардероб', 'ward', 2.26, r(9.9, 9.2, 11.73, 10.74)],
    ['Ванная', 'bath', 2.70, r(6.5, 10.86, 8.24, 12.68)],
    ['Туалет', 'bath', 1.80, r(6.5, 9.2, 8.24, 10.86)],
  ], doors: [[9.06, 9.2, 0.95, 'door', 'r'], [8.24, 10.28, 0.72, 'door', 'u'], [8.24, 11.44, 0.72, 'door', 'd'], [9.9, 10.02, 0.8, 'door', 'd'],
    [9.9, 11.5, 0.9, 'door', 'u'], [9.9, 13.8, 0.9, 'door', 'u'], [9.2, 14.5, 0.9, 'door', 'r'],
    [12.13, 17, 1.5, 'win'], [8.15, 18.85, 1.8, 'strip']],
  ducts: A1.ducts, fix: [...A1.fix.filter(([k]) => k !== 'ac'), ['dine', 9.75, 17.82, 'd']] };      // стол — на месте балкона, у окна
  // порядок на этаже — по часовой стрелке от северо-западного угла
  const APTS = [B2_TOP, mirror(B2_TOP), mirror(B2_BOT), mirror(A1), A1, B2_BOT];
  // два вида жилого этажа: 'res2' — с новой правой 55 м² (А-2), 'res' — как в проекте (А-1).
  // 'res' остаётся там, где правая 55 м² уже продана со старым планом в договоре — эти этажи перечислены здесь.
  const OLD_PLAN = { A: [5, 6, 9, 10], B: [5, 10], C: [5, 6, 8, 9, 10, 13] };
  const APTS_OF = { res: APTS, res2: APTS.map((a, i) => (i === 3 ? mirror(A2) : a)) };
  const isRes = kind => kind === 'res' || kind === 'res2';
  const kindAt = (tid, f) => (f <= COM_FLOORS ? 'com1' : (OLD_PLAN[tid] || []).includes(f) ? 'res' : 'res2');

  // общие помещения: лифтовой холл, лифты, лестница, коридор, открытая лоджия ядра (на 1 этаже — тамбур входа)
  const CORE = [
    ['Лифтовой холл', 'corr', r(9.9, 0, 11.95, 6.4), r(11.95, 4.4, 13.95, 6.4)],
    ['Лифты', 'lift', r(11.95, 0, 13.95, 4.4)],
    ['Лестница', 'stair', r(13.95, 0, 17.1, 6.4)],
  ];
  const LIFT_DOORS = [[11.95, 1.1, 1.0, 'lift'], [11.95, 3.3, 1.0, 'lift'], [13.95, 5.4, 0.9]];
  const RES_COMMON = [
    ...CORE,
    ['Коридор', 'corr', r(6.5, 6.4, 20.5, 9.2)],
    ['Открытая лоджия', 'vest', r(9.9, -1.9, 17.1, 0)],
  ];
  const CORE_DOORS = [...LIFT_DOORS, [10.9, 6.4, 1.4], [12.95, 6.4, 1.4], [10.9, 0, 1.0], [15.5, 0, 1.0]];

  // 1 этаж: 5 торговых помещений на блок, вход в подъезд — со двора через тамбур
  const COM_UNITS = {
    com1: [
      { plan: [r(0, 0, 9.9, 6.4), r(6.5, -1.9, 9.9, 0)], doors: [[3.2, 0, 1.8, 'glass']] },
      { plan: [r(17.1, 0, 27, 6.4), r(17.1, -1.9, 20.5, 0)], doors: [[23.8, 0, 1.8, 'glass']] },
      { plan: [r(17.1, 6.4, 27, 17)], doors: [[22.1, 17, 1.8, 'glass']] },
      { plan: [r(9.9, 8.7, 17.1, 17)], doors: [[13.5, 17, 1.8, 'glass']] },
      { plan: [r(0, 6.4, 9.9, 17)], doors: [[4.9, 17, 1.8, 'glass']] },
    ],
  };
  const COM_COMMON = {
    com1: [
      ...CORE,
      ['Тамбур', 'vest', r(9.9, -1.9, 17.1, 0)],
      ['Техпомещение', 'tech', r(9.9, 6.4, 17.1, 8.7)],
    ],
  };
  const COM_DOORS = { com1: [...LIFT_DOORS, [13.5, -1.9, 1.8, 'glass'], [10.9, 0, 1.2], [15.5, 0, 1.0], [10.9, 6.4, 0.9]] };
  // назначение помещений [блок][этаж][№]
  const USES = {
    cafe: { label: 'Кофейня', fit: 'cafe' }, bistro: { label: 'Кафе', fit: 'cafe' }, rest: { label: 'Ресторан', fit: 'rest' },
    fashion: { label: 'Магазин одежды', fit: 'fashion' }, kids: { label: 'Детская одежда', fit: 'fashion' }, shoes: { label: 'Обувь и аксессуары', fit: 'fashion' },
    market: { label: 'Минимаркет', fit: 'market' }, pharm: { label: 'Аптека', fit: 'market' }, tea: { label: 'Чайхана', fit: 'rest' },
  };
  const USE_PLAN = {
    A: { 1: ['pharm', 'cafe', 'fashion', 'rest', 'market'] },
    B: { 1: ['bistro', 'kids', 'shoes', 'tea', 'fashion'] },
    C: { 1: ['market', 'cafe', 'bistro', 'fashion', 'pharm'] },
  };

  /* ---------- Стены из прямоугольников ---------- */
  const WINDOWED = new Set(['living', 'bed', 'kitchen', 'loggia', 'shop', 'vest']);      // ниши «Мк» — без окон, с решёткой сбоку
  const OUT = new Set(['loggia', 'mk']);                    // «уличные» помещения квартиры за бывшей наружной стеной
  const CORE_T = new Set(['stair', 'lift', 'shaft']);
  const TH = { ext: 0.3, wall: 0.2, core: 0.25, part: 0.1, lw: 0.25 };
  const K = v => Math.round(v * 1000);

  function walls(cells, doors, kind) {
    const xs = new Map(), zs = new Map();
    cells.forEach(c => { [c.r[0], c.r[2]].forEach(v => xs.set(K(v), v)); [c.r[1], c.r[3]].forEach(v => zs.set(K(v), v)); });
    const XS = [...xs.values()].sort((a, b) => a - b), ZS = [...zs.values()].sort((a, b) => a - b);
    const find = (x, z) => cells.findIndex(c => x > c.r[0] && x < c.r[2] && z > c.r[1] && z < c.r[3]);
    const raw = new Map();
    cells.forEach((c, ci) => {
      const [x0, z0, x1, z1] = c.r;
      [['h', z0, x0, x1, -1], ['h', z1, x0, x1, 1], ['v', x0, z0, z1, -1], ['v', x1, z0, z1, 1]].forEach(([dir, at, a, b, sg]) => {
        const pts = [a, ...(dir === 'h' ? XS : ZS).filter(v => v > a + 1e-6 && v < b - 1e-6), b];
        for (let i = 0; i < pts.length - 1; i++) {
          const s0 = pts[i], s1 = pts[i + 1], m = (s0 + s1) / 2;
          const ni = dir === 'h' ? find(m, at + sg * 0.02) : find(at + sg * 0.02, m);
          const n = ni >= 0 ? cells[ni] : null;
          if (n && n.room === c.room) continue;
          if (n && n.open && c.open) continue;
          const key = dir + K(at) + ':' + K(s0);
          if (raw.has(key)) continue;
          // a — ячейка «до» линии (меньшая координата), b — «после»; у наружной стены b = −1
          let A = ci, Bi = ni, out = sg;
          if (n && sg < 0) { A = ni; Bi = ci; out = 1; }
          const ca = cells[A], cb = Bi >= 0 ? cells[Bi] : null;
          const cls = !cb ? 'ext' : CORE_T.has(ca.type) || CORE_T.has(cb.type) ? 'core'
            // объединённый балкон (А-2): между ним и комнатой — бывшая наружная стена
            : ca.unit === cb.unit ? ((OUT.has(ca.type) || ca.bal) !== (OUT.has(cb.type) || cb.bal) ? 'lw' : 'part') : 'wall';
          raw.set(key, { dir, at, s0, s1, a: A, b: Bi, out, cls });
        }
      });
    });
    // склейка соседних кусков одной стены
    const list = [...raw.values()].sort((p, q) => (p.dir < q.dir ? -1 : p.dir > q.dir ? 1 : p.at - q.at || p.s0 - q.s0));
    const segs = [];
    list.forEach(s => {
      const pr = segs[segs.length - 1];
      const same = pr && pr.dir === s.dir && Math.abs(pr.at - s.at) < 1e-4 && Math.abs(pr.s1 - s.s0) < 1e-4 && pr.cls === s.cls &&
        cells[pr.a].room === cells[s.a].room && (pr.b < 0 ? s.b < 0 : s.b >= 0 && cells[pr.b].room === cells[s.b].room);
      if (same) pr.s1 = s.s1; else segs.push({ ...s, ops: [] });
    });
    segs.forEach(s => { s.th = TH[s.cls]; });
    // двери
    doors.forEach(([x, z, w, type = 'door', hinge]) => {
      const s = segs.find(q => (q.dir === 'h' ? Math.abs(q.at - z) < 0.06 && x > q.s0 && x < q.s1 : Math.abs(q.at - x) < 0.06 && z > q.s0 && z < q.s1));
      if (!s) { console.warn('дверь без стены', kind, x, z); return; }
      const c = s.dir === 'h' ? x : z, ca = cells[s.a], cb = s.b >= 0 ? cells[s.b] : null;
      if (type === 'win' || type === 'strip' || type === 'iwin') {          // окна квартир — точно по чертежу
        const y = type === 'strip' ? [0.1, 2.62] : [0.55, 2.5], op = { s0: c - w / 2, s1: c + w / 2, type: 'win', y0: y[0], y1: y[1] };
        if (type === 'iwin') { const sg = OUT.has(ca.type) ? -1 : 1; op.n = s.dir === 'h' ? [0, sg] : [sg, 0]; op.inner = true; }
        s.ops.push(op);
        return;
      }
      // открывание: внутрь квартиры / помещения, межкомнатные — в комнату (не в прихожую), на лоджию — наружу
      const pub = q => !q || q.unit === 'c';
      let into = 'a';
      if (!cb) into = 'a';
      else if (pub(ca) !== pub(cb)) into = (pub(ca) ? 'b' : 'a');
      else if (ca.type === 'bath' || cb.type === 'bath') into = ca.type === 'bath' ? 'b' : 'a';      // санузлы — в прихожую
      else if (ca.type === 'mk' || cb.type === 'mk') into = ca.type === 'mk' ? 'b' : 'a';            // ниша — в лоджию
      else if (OUT.has(ca.type) !== OUT.has(cb.type)) into = OUT.has(ca.type) ? 'b' : 'a';
      else if (ca.type === 'hall' || ca.type === 'corr') into = 'b';
      if (cb && isRes(kind) && pub(ca) !== pub(cb)) into = into === 'a' ? 'b' : 'a';             // входная — в коридор, как на плане
      const sg = into === 'b' ? s.out : -s.out;
      const swing = s.dir === 'h' ? [0, sg] : [sg, 0];
      s.ops.push({ s0: c - w / 2, s1: c + w / 2, type, swing, end: hinge === 'r' || hinge === 'd', bath: !!cb && (ca.type === 'bath' || cb.type === 'bath') });
    });
    // окна по фасаду
    segs.forEach(s => {
      if (s.cls !== 'ext' || s.dir !== 'h' || (isRes(kind) && cells[s.a].type !== 'vest')) return;          // по проекту окна только на улицу и во двор, боковые стены глухие
      const c = cells[s.a];
      if (!WINDOWED.has(c.type)) return;
      const L = s.s1 - s.s0;
      if (L < 0.85) return;
      const shop = c.type === 'shop', full = c.type === 'vest' || c.type === 'loggia';
      const pitch = full ? 99 : shop ? 4.4 : 3.1;
      const n = Math.max(1, Math.round(L / pitch));
      // окна квартир заданы в doors планировок; здесь — витрины 1 этажа и открытая лоджия ядра (парапет)
      const ww = c.type === 'vest' ? L - 0.5 : shop ? L / n - 0.8 : Math.max(0.6, Math.min(1.5, L / n - 0.9));
      const y = c.type === 'vest' ? (kind === 'com1' ? [0.1, 99] : [1.1, 2.55]) : kind === 'com1' ? [0.15, 3.75] : [0.55, 2.5];
      const doorsHere = s.ops.slice();
      for (let i = 0; i < n; i++) {
        const m = s.s0 + (L * (i + 0.5)) / n;
        // витрины обходят двери: окно режется на куски слева и справа от проёма
        let parts = [[m - ww / 2, m + ww / 2]];
        doorsHere.forEach(o => {
          parts = parts.flatMap(([a0, a1]) => (o.s1 + 0.3 <= a0 || o.s0 - 0.3 >= a1 ? [[a0, a1]] : [[a0, o.s0 - 0.3], [o.s1 + 0.3, a1]]));
        });
        parts.filter(([a0, a1]) => a1 - a0 >= (shop ? 0.9 : ww - 0.01)).forEach(([a0, a1]) => s.ops.push({ s0: a0, s1: a1, type: 'win', y0: y[0], y1: y[1] }));
      }
    });
    segs.forEach(s => s.ops.sort((p, q) => p.s0 - q.s0));
    return segs;
  }

  /* ---------- Сборка этажей ---------- */
  const polyArea = rs => rs.reduce((s, q) => s + (q[2] - q[0]) * (q[3] - q[1]), 0);
  const inRects = (rs, x, z, m = 0) => rs.some(q => x > q[0] + m && x < q[2] - m && z > q[1] + m && z < q[3] - m);
  const SIDE = (nx, nz) => (nz < -0.5 ? 'север (двор)' : nz > 0.5 ? 'юг (улица)' : nx > 0 ? 'восток' : 'запад');

  function layout(t, kind) {
    const cells = [], units = [], doors = [];
    const addDoors = list => list.forEach(([x, z, ...rest]) => doors.push([...ptG(t, x, z), ...rest]));
    const common = isRes(kind) ? RES_COMMON : COM_COMMON[kind];
    common.forEach(([name, type, ...rs], i) => rs.forEach(q => cells.push({ r: toG(t, q), room: 'c' + i, unit: 'c', type, name, open: type === 'aisle' })));
    addDoors(isRes(kind) ? CORE_DOORS : COM_DOORS[kind]);
    if (isRes(kind)) APTS_OF[kind].forEach((ap, ui) => {
      const rooms = ap.plan.map(([name, type, area, ...rs], ri) => {
        const g = rs.map(q => toG(t, q));
        g.forEach((q, qi) => cells.push({ r: q, room: `u${ui}r${ri}`, unit: ui, type, name, bal: !OUT.has(type) && rs[qi][1] >= 17 }));
        return { name, type, area, rects: g };
      });
      units.push({ kind: 'apt', idx: ui, type: ap.code, rooms: ap.rooms, area: ap.area, roomList: rooms, rects: rooms.flatMap(q => q.rects),
        fix: ap.fix.map(([k, x, z, ...rest]) => [k, ...ptG(t, x, z), ...rest]) });
      addDoors(ap.doors);
    });
    else COM_UNITS[kind].forEach((u, ui) => {
      const g = u.plan.map(q => toG(t, q));
      g.forEach(q => cells.push({ r: q, room: 's' + ui, unit: ui, type: 'shop', name: 'Помещение' }));
      const area = Math.round(polyArea(g) * 0.95 * 10) / 10;
      units.push({ kind: 'shop', idx: ui, rects: g, area, roomList: [{ name: 'Торговый зал', type: 'shop', area, rects: g }] });
      addDoors(u.doors);
    });
    const segs = walls(cells, doors, kind);
    // окна и вид для каждого помещения (inner — окно комнаты на свою лоджию, на фасаде его не видно)
    const wins = [];
    segs.forEach(s => s.ops.forEach(o => {
      if (o.type !== 'win') return;
      const n = o.n || (s.dir === 'h' ? [0, s.out] : [s.out, 0]);
      const rc = o.inner ? (OUT.has(cells[s.a].type) ? cells[s.b] : cells[s.a]) : cells[s.a];
      const m = (o.s0 + o.s1) / 2;
      wins.push({ x: s.dir === 'h' ? m : s.at, z: s.dir === 'h' ? s.at : m, nx: n[0], nz: n[1], w: o.s1 - o.s0, y0: o.y0, y1: o.y1, unit: rc.unit, type: rc.type, inner: !!o.inner });
    }));
    units.forEach(u => {
      const sides = [...new Set(wins.filter(w => w.unit === u.idx && !w.inner).map(w => SIDE(w.nx, w.nz)))];
      u.view = sides.length ? sides.join(', ') : '';
      u.view = u.view && u.view[0].toUpperCase() + u.view.slice(1);
      const xs = u.rects.flatMap(q => [q[0], q[2]]), zs = u.rects.flatMap(q => [q[1], q[3]]);
      u.box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
      u.c = [(u.box[0] + u.box[2]) / 2, (u.box[1] + u.box[3]) / 2];
      // вход: дверь между помещением и общей зоной / улицей
      const entry = segs.find(s => s.ops.some(o => o.type !== 'win' && o.type !== 'lift') &&
        ((cells[s.a].unit === u.idx && (s.b < 0 || cells[s.b].unit === 'c')) || (s.b >= 0 && cells[s.b].unit === u.idx && cells[s.a].unit === 'c')));
      if (entry) {
        const o = entry.ops.find(q => q.type !== 'win' && q.type !== 'lift'), m = (o.s0 + o.s1) / 2;
        const inA = cells[entry.a].unit === u.idx, sg = inA ? -entry.out : entry.out;
        u.entry = entry.dir === 'h' ? { x: m, z: entry.at, nx: 0, nz: sg } : { x: entry.at, z: m, nx: sg, nz: 0 };
      }
    });
    // стенки вентшахт внутри комнат
    if (isRes(kind)) APTS_OF[kind].forEach((ap, ui) => ap.ducts.forEach(([dir, at, s0, s1]) => {
      const m = (s0 + s1) / 2, [gx, gz] = dir === 'v' ? ptG(t, at, m) : ptG(t, m, at), ci = cells.findIndex(c => c.unit === ui && gx > c.r[0] && gx < c.r[2] && gz > c.r[1] && gz < c.r[3]);
      const [a0, a1] = dir === 'v' ? [s0 - ZC, s1 - ZC] : [s0 - W / 2 + t.ox, s1 - W / 2 + t.ox];
      segs.push({ dir, at: dir === 'v' ? gx : gz, s0: a0, s1: a1, a: ci, b: ci, out: 1, cls: 'part', th: TH.part, duct: true, ops: [] });
    }));
    // сантехника на 2D-планах: контуры [r — прямоугольник, e — овал; x0, z0, x1, z1]
    const marks = [], DIRV = { d: [0, 1], u: [0, -1], r: [1, 0], l: [-1, 0] };
    units.forEach(u => (u.fix || []).forEach(([k, x, z, dir, len]) => {
      const [nx, nz] = DIRV[dir], box = (tp, a0, a1, d0, d1) => {      // a — вдоль стены, d — от стены
        const xs = [x + nx * d0 - nz * a0, x + nx * d1 - nz * a1], zs = [z + nz * d0 + nx * a0, z + nz * d1 + nx * a1];
        marks.push([tp, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), u.idx]);
      };
      if (k === 'tub') { box('r', -0.36, 0.36, 0, len); box('e', -0.29, 0.29, 0.08, len - 0.08); }
      if (k === 'sink') { const d = len < 0.55 ? 0.34 : 0.44; box('r', -len / 2, len / 2, 0, d); box('e', -len * 0.33, len * 0.33, d * 0.25, d * 0.88); }
      if (k === 'toilet') { box('r', -0.18, 0.18, 0, 0.16); box('e', -0.18, 0.18, 0.16, 0.64); }
    }));
    return { kind, tower: t.id, marks, cells, segs, wins, units, H: isRes(kind) ? CEIL : COM_CEIL };
  }
  const LAYOUTS = {};
  TOWERS.forEach(t => { ['res', 'res2', 'com1'].forEach(k => { LAYOUTS[t.id + k] = layout(t, k); }); });
  const getLayout = (tid, f) => LAYOUTS[tid + kindAt(tid, f)];

  /* ---------- Квартиры и помещения ---------- */
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const KINDS = { 1: { label: '1-комн.', long: '1-комнатная' }, 2: { label: '2-комн.', long: '2-комнатная' } };
  const STATUS = { free: 'Свободна', reserved: 'Забронирована', sold: 'Продана' };
  const STATUS_SHOP = { free: 'Свободно', reserved: 'Забронировано', sold: 'Продано' };
  const STATUS_PARK = { free: 'Свободно', reserved: 'Забронировано', sold: 'Продано' };
  // цены — заготовка (сомони за м²), рассрочка 36 месяцев; настоящие цены задаются в CRM
  // tiers — диапазоны этажей со своей ценой за м² и первым взносом; low/high — прежний формат, для старых клиентов
  const PRICE = { base: 7500, months: 36, low: { ppm: 7300, down: 30000 }, high: { ppm: 6300, down: 20000 },
    tiers: [{ from: 2, to: 7, ppm: 7300, down: 30000 }, { from: 8, to: 13, ppm: 6300, down: 20000 }] };
  const offer = f => { const t = PRICE.tiers; return t.find(x => f >= x.from && f <= x.to) || (f < t[0].from ? t[0] : t[t.length - 1]); };
  const PER_FLOOR = APTS.length;
  const NUM_POS = [0, 5, 4, 3, 2, 1];                             // idx помещения на этаже → место в нумерации застройщика

  // статусы приходят только из CRM (serve.js → /api/state); пока данных нет — всё свободно, без выдуманных продаж
  const units = [], status = 'free';
  TOWERS.forEach(t => {
    // коммерция
    for (let f = 1; f <= COM_FLOORS; f++) getLayout(t.id, f).units.forEach(u => {
      const use = USES[USE_PLAN[t.id][f][u.idx]];
      units.push({ ...u, tower: t.id, floor: f, status, use: use.label, fit: use.fit, id: `${t.id}-${f}-${u.idx}`, code: `${t.letter}-К${f}.${u.idx + 1}`, title: use.label });
    });
    // квартиры
    for (let f = RES_FROM; f <= FLOORS; f++) getLayout(t.id, f).units.forEach(u => {
      const o = offer(f), price = Math.round(u.area * o.ppm);
      // номера как у застройщика («Статус квартир»): по кругу от угловой 67,5 м² у лифтов слева — вниз по левой стороне,
      // по фасаду и вверх по правой: 67,5 → 65,8 → 55 → 55 → 65,8 → 67,5; в каждом блоке своя нумерация
      const num = (f - RES_FROM) * PER_FLOOR + NUM_POS[u.idx] + 1;
      units.push({
        ...u, tower: t.id, floor: f, status, id: `${t.id}-${f}-${u.idx}`, num, code: `${t.letter}-${num}`,
        title: KINDS[u.rooms].label, ppm: o.ppm, price, down: o.down, monthly: Math.round((price - o.down) / PRICE.months), basePrice: Math.round(u.area * PRICE.base),
      });
    });
  });
  const apartments = units.filter(u => u.kind === 'apt');
  const byFloor = (tid, f) => units.filter(a => a.tower === tid && a.floor === f);

  const stats = {};
  function calcStats() {
    const fr = apartments.filter(a => a.status === 'free');
    Object.assign(stats, {
      total: apartments.length,
      free: fr.length,
      priceFrom: fr.length ? Math.min(...fr.map(a => a.price)) : 0,
      ppmFrom: Math.min(...PRICE.tiers.map(t => t.ppm)),
      downFrom: Math.min(...PRICE.tiers.map(t => t.down)),
      areaMin: Math.min(...apartments.map(a => a.area)),
      areaMax: Math.max(...apartments.map(a => a.area)),
      shops: units.filter(u => u.kind === 'shop').length,
      bays: units.filter(u => u.kind === 'park').length,
    });
  }
  calcStats();
  // данные из админки: статусы, индивидуальные цены, цены за м² и условия акции
  function applyState(s) {
    if (!s) return;
    if (s.prices) {
      ['base', 'months'].forEach(k => { if (+s.prices[k] > 0) PRICE[k] = +s.prices[k]; });
      ['low', 'high'].forEach(k => { if (s.prices[k]) ['ppm', 'down'].forEach(q => { if (+s.prices[k][q] > 0) PRICE[k][q] = +s.prices[k][q]; }); });
      const t = Array.isArray(s.prices.tiers) ? s.prices.tiers.filter(x => +x.from > 0 && +x.to >= +x.from && +x.ppm > 0) : [];
      PRICE.tiers = t.length ? t.map(x => ({ from: +x.from, to: +x.to, ppm: +x.ppm, down: Math.max(0, +x.down || 0) })).sort((a, b) => a.from - b.from)
        : [{ from: RES_FROM, to: 7, ...PRICE.low }, { from: 8, to: FLOORS, ...PRICE.high }];
    }
    units.forEach(u => {
      const o = (s.units || {})[u.id];
      if (o && STATUS[o.status]) u.status = o.status;
      u.customPrice = o && +o.price > 0 ? +o.price : null;
      if (u.kind === 'apt') {
        const of = offer(u.floor);
        u.ppm = u.customPrice ? Math.round(u.customPrice / u.area) : of.ppm;
        u.down = of.down;
        u.price = u.customPrice || Math.round(u.area * of.ppm);
        u.monthly = Math.max(0, Math.round((u.price - u.down) / PRICE.months));
        u.basePrice = Math.round(u.area * PRICE.base);
      } else u.price = u.customPrice;
    });
    calcStats();
  }

  // пешеходные маршруты (сайт js/people.js и Unreal AHSPeople): тротуары, двор, проходы вдоль торцов дома, дети вокруг деревьев площадки
  const WALK_PATHS = (() => {
    const END = (TOWERS[TOWERS.length - 1].box[2] + 68) / 2;       // середина сквера у правого торца дома
    // вокруг — остальные дома комплекса (Unreal: Scripts/HamidSokhtmon/complex.json): слева угловой дом через въезд, во дворе дом x −6…11
    const paths = [
      { pts: [[-112, 15.6], [66, 15.6]], n: 48, width: 5 },
      { pts: [[-78, -13.1], [66, -13.1]], n: 18, width: 2.4 },
      { pts: [[-110.5, -192], [-110.5, 14]], n: 24, width: 4 }, { pts: [[14, -190], [14, -60]], n: 8, width: 2 },
      { pts: [[-300, 37.4], [300, 37.4]], n: 30, width: 2.6 },
      { pts: [[-84, -29.2], [-17, -29.2]], n: 8, width: 1.6 }, { pts: [[-84, -48.6], [-17, -48.6]], n: 8, width: 1.6 },
      { pts: [[-73, -104.2], [-17, -104.2]], n: 5, width: 1 }, { pts: [[-73, -157.4], [-17, -157.4]], n: 5, width: 1 },
      { pts: [[67, -55], [67, 35]], n: 8, width: 1.6 }, { pts: [[END, -13], [END, 14]], n: 4, width: 1.6 }, { pts: [[-42.4, -13], [-42.4, 14]], n: 3, width: 0.8 },
      { pts: [[-46, 47], [46, 47]], n: 12, width: 3 },
      { pts: [[14, -55], [66, -55]], n: 4, width: 2 },
    ];
    for (let i = 0; i < 6; i++) {                           // дети бегают вокруг деревьев на площадке
      const cx = -78 + i * 10.5, pts = [];
      for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; pts.push([cx + Math.cos(a) * 3.6, -39 + Math.sin(a) * 3.6]); }
      paths.push({ pts, loop: true, n: 2 + (i % 2), width: 0.8, kids: true });
    }
    return paths;
  })();

  window.RES = {
    ID: 'vahdat',               // короткое имя объекта в общей CRM застройщика
    // где стоит ЖК (центр участка): улица Вахдат, 14 мкр, Бохтар — пока по OpenStreetMap, уточнить по участку
    GEO: { lat: 37.8416, lon: 68.7653, approx: true },
    NAME: 'ЖК «Вахдат»', DEV: 'Вахдат', CITY: 'г. Бохтар · ул. Вахдат',
    ADDRESS: '',                                                   // контакты отдела продаж — когда будут; пусто — на сайте не показываются
    PHONES: [], WHATSAPP: '', INSTAGRAM: '',
    FH, CEIL, COM, COM_CEIL, PARK, PARK_CEIL, FLOORS, COM_FLOORS, RES_FROM, ATTIC, TOP, ZC, TH, PER_FLOOR, HAS_PARK: false,
    TOWERS, KINDS, STATUS, STATUS_SHOP, STATUS_PARK, PRICE, USES,
    floorY, floorKind, kindAt, isRes, ceilH, tower, toG, ptG, rng, polyArea, inRects,
    LAYOUTS, getLayout, units, apartments, byFloor, applyState, offer,
    stats, WALK_PATHS,
  };
})();
