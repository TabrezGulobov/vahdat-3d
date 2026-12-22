/* Интерфейс сайта — как в 3D-приложении: слева блоки, фильтры и этажи, справа квартиры и карточка, сверху время, погода и облёт.
   Статусы, цены и условия рассрочки — из CRM (/api/state), заявка на просмотр уходит в CRM (/api/lead). */
import { makeStage } from './stage.js';
import { WEATHER, TIMES, SEASONS } from './sky.js';

const R = window.RES, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const dec = (v, d = 1) => v.toFixed(d).replace('.', ',').replace(/,0+$/, '');
const num = v => Math.round(v).toLocaleString('ru-RU').replace(/[\u00a0\u202f]/g, '\u00a0'), som = v => num(v) + '\u00a0сом.';
const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);
const ST = u => (u.kind === 'shop' ? R.STATUS_SHOP : R.STATUS)[u.status];
const touch = matchMedia('(pointer: coarse)').matches, low = () => innerHeight <= 500, narrow = () => innerWidth < 900 || low();
const icon = (n, s = 20) => `<svg width="${s}" height="${s}" aria-hidden="true"><use href="#${n}"/></svg>`;
let S = null, block = 'B', hintT = 0, leadOpen = false, leadMsg = null, prev = '';

function on(type, v) {
  if (type === 'tagAt') { const t = TAG.find(({ el }) => { const r = el.getBoundingClientRect(); return el.style.visibility !== 'hidden' && v.clientX >= r.left && v.clientX <= r.right && v.clientY >= r.top && v.clientY <= r.bottom; }); return t && t.u; }
  if (type === 'moved') { $('#fitBtn').hidden = !v; return; }
  if (type === 'inset') { if (S) insets(); } else if (type === 'state') draw(); else if (type === 'frame') tags();
  else if (type === 'pickFloor') { block = v.tower; S.goFloor(v.tower, v.floor); } else if (type === 'pickUnit') S.goUnit(v);
  else if (type === 'band') markFloor(v); else if (type === 'hover') hot(v);
  else if (type === 'room') $$('#rooms button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === v));
  else if (type === 'arrived') { document.body.classList.remove('diving'); hint(touch ? 'Нажмите на пол, чтобы подойти. Ведите пальцем, чтобы осмотреться' : 'Нажмите на пол, чтобы подойти. Тяните мышью, чтобы осмотреться'); }
  else if (type === 'sky') envPill();
}
function hint(t, ms = 6000) { const el = $('#hint'); if (t) el.textContent = t; el.classList.toggle('on', !!t); clearTimeout(hintT); if (t && ms) hintT = setTimeout(() => el.classList.remove('on'), ms); }

/* ---------- Левая панель ---------- */
function drawLeft() {
  const { st } = S, old = $('.floors'), sc = old && old.clientWidth ? [old.scrollTop, old.scrollLeft] : null, apts = R.apartments.filter(a => S.fits(a)), free = apts.filter(a => a.status === 'free'), min = free.length ? Math.min(...free.map(a => a.price)) : 0;
  const rows = []; for (let f = R.FLOORS; f >= 1; f--) {
    const us = [...R.byFloor(block, f)].sort((a, b) => (a.num || 0) - (b.num || 0)), n = us.filter(u => u.status === 'free' && S.fits(u)).length, cur = st.tower === block && st.floor === f;
    rows.push(`${f === 1 ? '<li class="sep"></li>' : ''}<li style="--f:${f}"><button class="fl" data-f="${f}" aria-current="${cur}" aria-label="${f} этаж${R.LIVE ? ', свободно ' + n : ''}"><b>${f}</b>${f === 1 ? '<em>магазины</em>' : `<span class="ds">${us.map(u => `<i class="dot ${!S.fits(u) ? 'dim' : R.LIVE ? u.status : 'none'}"></i>`).join('')}</span>`}${R.LIVE ? `<small class="${n ? '' : 'no'}">${n ? n + ' своб.' : 'нет'}</small>` : ''}</button></li>`);
  }
  $('#left').innerHTML = `<div class="brand"><button id="home" aria-label="Весь дом"><svg><use href="#logo"/></svg></button><div><h1>${esc(R.NAME)}</h1><p class="muted">3 блока, 13 этажей, Бохтар</p></div></div>
    ${R.LIVE ? `<div class="freenow"><b>${free.length}</b><span>${plural(free.length, 'квартира свободна', 'квартиры свободны', 'квартир свободно')}</span></div>${min ? `<p class="muted">от ${som(min)}, рассрочка ${R.PRICE.months} мес.</p>` : ''}` : ''}
    <div class="cap">Блок</div><div class="seg" role="group" aria-label="Блок">${R.TOWERS.map(t => `<button data-b="${t.id}" aria-pressed="${t.id === block}">Блок ${t.letter}</button>`).join('')}</div>
    <div class="filters"><div class="cap">Квартиры</div><div class="seg w" role="group" aria-label="Комнат">${[[0, 'Все'], [1, '1-комн.'], [2, '2-комн.']].map(([n, l]) => `<button data-r="${n}" aria-pressed="${st.rooms === n}">${l}</button>`).join('')}</div>${R.LIVE ? `<label class="check"><input type="checkbox" id="only" ${st.onlyFree ? 'checked' : ''}>Только свободные</label>` : ''}</div>
    <div class="cap">Этажи</div><ul class="floors">${rows.join('')}</ul>`;
  const l = $('.floors'), c = l.querySelector('[aria-current="true"]'); if (sc) [l.scrollTop, l.scrollLeft] = sc;
  if (narrow() && (c || !sc)) { const li = (c || l.querySelector('[data-f="7"]')).parentElement; l.scrollLeft = li.offsetLeft - (l.clientWidth - li.offsetWidth) / 2; }
}
function markFloor(k) { if (k && k.tower !== block && S.st.mode === 'house') { block = k.tower; drawLeft(); } $$('.fl').forEach(b => b.classList.toggle('hot', !!k && +b.dataset.f === k.floor)); }
const L = $('#left');
L.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; if (b.id === 'home') { if (S.st.mode !== 'house') S.goHouse(); return; }
  if (b.dataset.b) { block = b.dataset.b; if (S.st.mode === 'house') drawLeft(); else S.goFloor(block, S.st.floor); } else if (b.dataset.r) { S.st.rooms = +b.dataset.r; filtered(); } else if (b.dataset.f) S.goFloor(block, +b.dataset.f);
});
L.addEventListener('change', e => { if (e.target.id === 'only') { S.st.onlyFree = e.target.checked; filtered(); } });
L.addEventListener('pointerover', e => { const b = e.target.closest('[data-f]'); if (e.pointerType !== 'touch') S.showBand(b && block, b && +b.dataset.f); }); L.addEventListener('pointerleave', () => S && S.showBand(null));
function filtered() { S.paint(); drawLeft(); drawTags(); drawRight(true); S.invalidate(); }

/* ---------- Подписи квартир на этаже ---------- */
let TAG = [];
const unitById = id => R.units.find(u => u.id === id), nameOf = u => (u.kind === 'apt' ? '№ ' + u.num : 'Помещение ' + (u.idx + 1));
function drawTags() {
  const { st } = S, box = $('#tags'); TAG = st.mode === 'floor' ? R.byFloor(st.tower, st.floor).map(u => ({ u })) : [];
  box.innerHTML = TAG.map(({ u }) => `<button class="tag ${S.fits(u) ? '' : 'off'}" data-u="${u.id}"><i class="dot ${R.LIVE ? u.status : 'none'}"></i><span><b>${nameOf(u)}</b>${dec(u.area)} м²</span></button>`).join(''); TAG.forEach((t, i) => { t.el = box.children[i]; });
}
const bigR = rs => rs.reduce((m, r) => ((r[2] - r[0]) * (r[3] - r[1]) > (m[2] - m[0]) * (m[3] - m[1]) ? r : m));
function tags() {
  TAG.forEach(({ u, el }) => { const q = bigR(u.rects), k = u.kind === 'apt' ? 0.55 : 0, p = S.toScreen(u.c[0] * k + ((q[0] + q[2]) / 2) * (1 - k), R.floorY(u.floor) + 1.6, u.c[1] * k + ((q[1] + q[3]) / 2) * (1 - k)); el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%)`; el.style.visibility = p.on ? '' : 'hidden'; });
  if (S.st.walk) me();
}
function hot(u) { TAG.forEach(t => t.el.classList.toggle('hot', t.u === u)); $$('.unit').forEach(b => b.classList.toggle('hot', !!u && b.dataset.u === u.id)); }
$('#tags').addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (b) S.goUnit(unitById(b.dataset.u)); });
[$('#tags'), $('#right')].forEach(el => { el.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const b = e.target.closest('[data-u]'); S.setHover(b ? unitById(b.dataset.u) : null); }); el.addEventListener('pointerleave', () => S && S.setHover(null)); });

/* ---------- Правая панель: этаж или квартира ---------- */
const planOf = u => window.PLAN.aptPlan(u).replace(/<text[^>]*class="ap-area">1,20<\/text>/g, '').replace(u.use ? new RegExp(`>${u.use}<`, 'g') : /$^/, '>Торговый зал<');
function drawRight(keep) {
  const { st } = S, el = $('#right'); el.hidden = !(st.mode === 'floor' || st.mode === 'unit'); if (el.hidden) return; const y = el.scrollTop, t = R.tower(st.tower);
  if (st.mode === 'floor') {
    const us = [...R.byFloor(st.tower, st.floor)].sort((a, b) => (a.num || a.idx) - (b.num || b.idx)), n = us.filter(u => u.status === 'free').length, shop = st.floor === 1;
    el.innerHTML = `<div class="rhead"><h2>Блок ${t.letter}, ${st.floor} этаж</h2><div class="updn"><button class="ic" data-a="dn" aria-label="Этаж ниже" ${st.floor === 1 ? 'disabled' : ''}>↓</button><button class="ic" data-a="up" aria-label="Этаж выше" ${st.floor === R.FLOORS ? 'disabled' : ''}>↑</button></div></div>
      <p class="muted">${us.length} ${shop ? 'помещений под магазины и кафе' : 'квартир'}${R.LIVE ? `, свободно ${n}` : ''}</p>
      <ul class="units">${us.map(u => `<li><button class="unit ${S.fits(u) ? '' : 'dim'}" data-u="${u.id}"><i class="dot ${R.LIVE ? u.status : 'none'}"></i><span><b>${u.kind === 'apt' ? `№ ${u.num}, ${R.KINDS[u.rooms].label}` : nameOf(u)}</b><small>${dec(u.area, 2)} м², окна: ${esc((u.view || 'нет').toLowerCase())}</small></span>${R.LIVE ? (u.status === 'free' ? `<span class="pr">${u.price ? som(u.price) : 'по запросу'}</span>` : `<span class="pr off">${u.status === 'sold' ? 'продано' : 'бронь'}</span>`) : ''}</button></li>`).join('')}</ul>`;
  } else {
    const u = st.unit, apt = u.kind === 'apt', open = R.LIVE && u.status !== 'sold';
    el.innerHTML = `<div class="rhead"><button class="back" data-a="floor">← К этажу</button>${R.LIVE ? `<span class="badge ${u.status}"><i class="dot ${u.status}"></i>${ST(u)}</span>` : ''}</div>
      <h2>${apt ? 'Квартира № ' + u.num : nameOf(u)}</h2><p class="muted">${apt ? R.KINDS[u.rooms].long + ', ' : ''}${dec(u.area, 2)} м², блок ${t.letter}, ${u.floor} этаж</p>
      ${open && apt ? `<p class="price">${som(u.price)}</p><p class="muted">${som(u.ppm)} за м²</p><div class="pay"><div><span>Первый взнос</span><b>${som(u.down)}</b></div><div><span>Рассрочка ${R.PRICE.months} мес.</span><b>${som(u.monthly)}/мес</b></div></div>` : ''}
      ${apt ? `<button class="btn main" data-a="walk">${icon('i-walk')}Прогулка по квартире</button>` : ''}${open ? (leadOpen ? `<form class="lead" id="lead"><b>Менеджер перезвонит и покажет ${apt ? 'квартиру' : 'помещение'}</b><input name="name" autocomplete="name" placeholder="Ваше имя" aria-label="Ваше имя" maxlength="80" required><input name="phone" type="tel" autocomplete="tel" placeholder="Телефон, +992 …" aria-label="Телефон" maxlength="24" required><button class="btn gold">Отправить заявку</button></form>` : `<button class="btn gold" data-a="lead">Записаться на просмотр</button>`) : ''}
      ${leadMsg ? `<p class="msg ${leadMsg.ok ? '' : 'err'}" role="status">${esc(leadMsg.t)}</p>` : ''}
      <div class="plan">${planOf(u)}</div>
      <div class="facts">${apt ? `<div><span>Комнат</span><b>${u.rooms}</b></div><div><span>Потолки</span><b>2,7 м</b></div><div><span>Планировка</span><b>${u.type}</b></div>` : ''}<div><span>${apt ? 'Окна' : 'Витрины'}</span><b>${esc((u.view || 'нет').replace(/ \(.*?\)/g, ''))}</b></div></div>
      ${apt ? `<details><summary>Площади комнат</summary><ul>${u.roomList.map(r => `<li><span>${esc(r.type === 'mk' ? 'Место для кондиционера' : r.name === 'С/У' ? 'Санузел' : r.name)}</span><b>${dec(r.area, 2)} м²</b></li>`).join('')}</ul></details>` : ''}<p class="muted" style="margin-top:12px">Площади по проекту. Мебель показана для примера.</p>`;
  }
  el.scrollTop = keep ? y : 0;
}
$('#right').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const { st } = S, a = b.dataset.a; if (b.dataset.u) return S.goUnit(unitById(b.dataset.u));
  if (a === 'house') S.goHouse(); else if (a === 'floor') S.goFloor(st.tower, st.floor); else if (a === 'up' || a === 'dn') S.goFloor(st.tower, st.floor + (a === 'up' ? 1 : -1)); else if (a === 'walk') { document.body.classList.add('diving'); S.enterWalk(); } else if (a === 'lead') { leadOpen = true; leadMsg = null; drawRight(true); $('#lead input').focus(); }
});
$('#right').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, u = S.st.unit, b = f.querySelector('button'), name = f.elements.name.value.trim(), phone = f.elements.phone.value.trim();
  if (!name || phone.replace(/\D/g, '').length < 9) { leadMsg = { t: 'Проверьте имя и телефон: в номере не меньше 9 цифр' }; const el = $('#right .msg'); if (el) el.textContent = leadMsg.t; else f.insertAdjacentHTML('afterend', `<p class="msg err" role="status">${leadMsg.t}</p>`); return; }
  if (R.DEMO) { leadOpen = false; leadMsg = { ok: true, t: 'Это проверочная версия сайта: заявка никуда не отправлена.' }; drawRight(true); return; }
  b.disabled = true; b.textContent = 'Отправляем…';
  try { const r = await fetch('/api/lead', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, phone, unitId: u.id, utm: new URLSearchParams(location.search).get('utm_source') || '', ref: document.referrer }) }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Не получилось отправить. Попробуйте ещё раз.'); leadOpen = false; leadMsg = { ok: true, t: `Спасибо, ${name}! Менеджер скоро позвонит.` }; drawRight(true); }
  catch (err) { b.disabled = false; b.textContent = 'Отправить заявку'; const t = /[а-я]/i.test(err.message) ? err.message : 'Нет связи. Попробуйте ещё раз.', el = $('#right .msg'); if (el) el.textContent = t; else f.insertAdjacentHTML('afterend', `<p class="msg err" role="status">${esc(t)}</p>`); }
});

/* ---------- Время, погода, время года ---------- */
const hm = h => { const m = Math.round(h * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
function envPill() { const s = S.sky.st, n = s.hour < 5.6 || s.hour > 19.3; $('#envBtn').innerHTML = `${icon(s.weather === 'clear' && n ? 'w-night' : 'w-' + s.weather)}<span>${hm(s.hour)}, ${SEASONS[s.season].toLowerCase()}</span>`; const h = $('#hour'); if (h && document.activeElement !== h) h.value = s.hour; const o = $('#hourOut'); if (o) o.textContent = hm(s.hour);
  $$('[data-wx]').forEach(b => b.setAttribute('aria-pressed', b.dataset.wx === s.weather)); $$('[data-ss]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ss === s.season)); $$('[data-h]').forEach(b => b.setAttribute('aria-pressed', Math.abs(+b.dataset.h - s.hour) < 0.35)); const p = $('#play'); if (p) { p.setAttribute('aria-pressed', s.playing); p.innerHTML = icon(s.playing ? 'i-pause' : 'i-play', 15); } }
function drawEnv() {
  const s = S.sky.st; $('#env').innerHTML = `<h2>Время и погода</h2><div class="cap">Время года</div><div class="chips four">${Object.entries(SEASONS).map(([k, l]) => `<button class="chip" data-ss="${k}">${l}</button>`).join('')}</div>
    <div class="cap">Время суток</div><div class="chips">${TIMES.map(([l, h]) => `<button class="chip" data-h="${h}">${l}</button>`).join('')}</div><div class="row"><button class="ic" id="play" aria-label="Смена суток"></button><input type="range" id="hour" min="0" max="23.95" step="0.05" value="${s.hour}" aria-label="Время суток"><output id="hourOut"></output></div>
    <div class="cap">Погода</div><div class="chips">${Object.entries(WEATHER).map(([k, w]) => `<button class="chip wx" data-wx="${k}">${icon('w-' + k, 22)}${w.label}</button>`).join('')}</div>
    <div class="cap">Направление солнца</div><div class="row" style="margin-top:0"><input type="range" id="rot" min="-180" max="180" step="2" value="${s.rot}" aria-label="Направление солнца"><output id="rotOut">${s.rot}°</output></div>`; envPill();
}
$('#envBtn').addEventListener('click', () => { const el = $('#env'), o = el.hidden; if (o) drawEnv(); el.hidden = !o; $('#envBtn').setAttribute('aria-expanded', o); });
$('#env').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.ss) { const w = S.sky.st.weather, o = { season: b.dataset.ss }; if (w === 'snow' && b.dataset.ss !== 'winter') o.weather = 'clear'; S.setSky(o); } else if (b.dataset.h) S.setSky({ hour: +b.dataset.h, playing: false }); else if (b.dataset.wx) S.setSky({ weather: b.dataset.wx }); else if (b.id === 'play') S.setSky({ playing: !S.sky.st.playing }); });
$('#env').addEventListener('input', e => { if (e.target.id === 'hour') S.setSky({ hour: +e.target.value, playing: false }); if (e.target.id === 'rot') { S.setSky({ rot: +e.target.value }); $('#rotOut').textContent = e.target.value + '°'; } });
const closeEnv = () => { $('#env').hidden = true; $('#envBtn').setAttribute('aria-expanded', false); };
$('#scene').addEventListener('pointerdown', () => { if (narrow()) closeEnv(); });
$('#backBtn').addEventListener('click', () => { closeEnv(); S.goHouse(); }); $('#fitBtn').addEventListener('click', () => S.recenter());
$('#flyBtn').addEventListener('click', () => { closeEnv(); S.tour(); }); $('#filmStop').addEventListener('click', () => S.endTour());

/* ---------- Прогулка ---------- */
function drawWalk() {
  const { st } = S, u = st.unit; $('#walk').hidden = !st.walk; if (!st.walk) return; let bath = 0; const baths = u.roomList.filter(r => r.name === 'С/У').length;
  $('#rooms').innerHTML = u.roomList.map((r, i) => (r.type === 'mk' ? '' : `<button data-i="${i}" aria-pressed="false">${esc(r.name === 'С/У' ? 'Санузел' + (baths > 1 ? ' ' + ++bath : '') : r.name)}</button>`)).join(''); on('room', S.walk.room);
  $('#mini').innerHTML = planOf(u); $('#mini svg').insertAdjacentHTML('beforeend', '<g id="me"><path d="M0 0L-17 -34A38 38 0 0 1 17 -34Z" class="fov"/><circle r="7"/></g>');
}
function me() { const g = $('#me'), u = S.st.unit; if (!g || !u) return; const [x0, z0, x1, z1] = u.box, pad = 0.6, k = 300 / Math.max(x1 - x0 + pad * 2, (z1 - z0 + pad * 2) * 1.15), p = S.walk.pose(); g.setAttribute('transform', `translate(${((p.x - x0 + pad) * k).toFixed(1)} ${((p.z - z0 + pad) * k).toFixed(1)}) rotate(${((-p.yaw * 180) / Math.PI).toFixed(1)})`); }
$('#rooms').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { S.walk.goRoom(+b.dataset.i); hint(''); b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } });
$('#exit').addEventListener('click', () => S.leaveWalk());
{ const el = $('#stick'), dot = el.firstElementChild; let id = null;
  const set = (x, y) => { S.walk.stick.x = x; S.walk.stick.y = y; dot.style.transform = `translate(${x * 34}px, ${y * 34}px)`; S.invalidate(); };
  const mv = e => { if (e.pointerId !== id) return; const r = el.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 40, y = (e.clientY - r.top - r.height / 2) / 40; const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } set(x, y); };
  el.addEventListener('pointerdown', e => { id = e.pointerId; el.setPointerCapture(id); mv(e); e.preventDefault(); }); el.addEventListener('pointermove', mv); ['pointerup', 'pointercancel'].forEach(k => el.addEventListener(k, () => { id = null; set(0, 0); })); }

/* ---------- Общее ---------- */
function back() { const { st } = S; if (st.tour) S.endTour(); else if (!$('#env').hidden) closeEnv(); else if (st.walk) S.leaveWalk(); else if (st.mode === 'unit') S.goFloor(st.tower, st.floor); else if (st.mode === 'floor') S.goHouse(); }
addEventListener('keydown', e => { if (e.key === 'Escape' && S) back(); });
function insets() { const m = S.st.mode; if (m === 'walk') return; S.setInset(low() ? (m === 'unit' ? { t: 56, b: 8, l: 8, r: 358 } : { t: 54, b: 82, l: 8, r: 8 }) : narrow() ? { t: 60, b: m === 'unit' ? innerHeight * 0.53 : 162, l: 8, r: 8 } : { l: 326, r: m === 'house' ? 20 : 396, t: 60, b: 20 }); }
function draw() {
  const { st } = S; document.body.dataset.mode = st.mode; document.body.classList.toggle('touring', st.tour); $('#film').hidden = !st.tour; if (st.tower) block = st.tower; if (!st.walk) document.body.classList.remove('diving');
  const key = st.unit && st.unit.id; if (draw.key !== key) { draw.key = key; leadOpen = false; leadMsg = null; }
  insets(); drawLeft(); drawTags(); drawRight(); drawWalk();
  if (st.mode !== prev && !st.tour) { prev = st.mode; if (st.mode !== 'walk') hint(st.mode === 'house' ? (touch ? 'Нажмите на этаж. Ведите пальцем, чтобы повернуть дом' : 'Нажмите на этаж. Тяните мышью, чтобы повернуть дом, колесом приближайте') : st.mode === 'floor' ? (touch ? 'Двигайте план пальцем, двумя приближайте и поворачивайте' : 'Тяните мышью, чтобы двигать план. Правой кнопкой поворачивайте, колесом приближайте') : ''); }
  const h = st.walk ? `#${st.unit.id}-walk` : st.mode === 'unit' ? '#' + st.unit.id : st.mode === 'floor' ? `#${st.tower}-${st.floor}` : ''; if (h !== location.hash) { const deep = q => (q ? q.split('-').length - 1 : 0); history[deep(h) > deep(location.hash) ? 'pushState' : 'replaceState'](null, '', h || location.pathname + location.search); }   // «Назад» в телефоне возвращает на шаг, а не закрывает сайт
}
// ссылка на этаж или квартиру: #A-9, #A-9-2, #A-9-2-walk
function open(ms) {
  const m = /^#([A-Z])-(\d+)(?:-(\d+))?(-walk)?$/.exec(location.hash), u = m && m[3] && unitById(`${m[1]}-${m[2]}-${m[3]}`);
  if (u && S.st.walk && S.st.unit === u && !m[4]) S.leaveWalk(); else if (u) { S.goUnit(u, ms); if (m[4]) S.enterWalk(u, true); } else if (m && R.tower(m[1]) && +m[2] >= 1 && +m[2] <= R.FLOORS) S.goFloor(m[1], +m[2], ms); else if (ms === 0) S.intro(); else S.goHouse(ms);
}
async function state() { try { const r = await fetch('state.json', { signal: AbortSignal.timeout(6000) }); if (!r.ok) return false; const s = await r.json(); if (!s || !s.units) return false; R.applyState(s); R.LIVE = true; R.DEMO = !!s.demo; return true; } catch { return false; } }
const tick = () => new Promise(r => setTimeout(r, 30));
(async () => {
  try {
    const live = state(); await tick(); S = makeStage($('#scene'), on); window.STAGE = S; await live; envPill();
    open(0); addEventListener('hashchange', () => open()); let rz = 0, wide = innerWidth; addEventListener('resize', () => { insets(); clearTimeout(rz); rz = setTimeout(() => { insets(); if (innerWidth !== wide) { wide = innerWidth; S.refit(); } }, 180); });   // клавиатура меняет только высоту — вид не сбиваем
    await tick(); document.body.classList.add('ready'); setTimeout(() => $('#load').remove(), 1000);
    // пока человек смотрит на дом, готовим этаж, чтобы первый переход был без паузы
    setTimeout(() => { if (S.st.mode === 'house') S.template('B', 'res2'); }, 5200);
    setInterval(async () => { if (!document.hidden && !S.st.walk && !S.st.tour && !leadOpen && (await state())) { drawLeft(); S.paint(); drawRight(true); if (S.st.mode === 'floor') { drawTags(); S.invalidate(); } } }, 60000);
  } catch (e) { console.error(e); $('#loadText').textContent = 'Не получилось открыть 3D. Обновите браузер или откройте сайт на другом устройстве.'; }
})();
