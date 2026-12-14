/* =========================================================
   ЛОГИКА САЙТА
   1. Хранилище (только на телефоне)
   2. Переводы
   3. Подбор: как считается совпадение
   4. Экраны: главная, тест, подборка, карточка, заявки, путь, ещё
   5. Запуск
   ========================================================= */
{
const KEY = 'youthera_v2'; // v2: сайт для выпускников 18+
const $ = (s) => document.querySelector(s);
const view = $('#view');

/* ---------- 1. Хранилище ---------- */
function load() {
  const empty = { lang: 'ru', theme: '', profile: null, apps: [], log: [], did: newDid(), tests: [], run: null };
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && typeof d === 'object') return Object.assign(empty, d, { apps: Array.isArray(d.apps) ? d.apps : [], log: Array.isArray(d.log) ? d.log : [], tests: Array.isArray(d.tests) ? d.tests : [] });
  } catch (e) {}
  return empty;
}
// Анонимный код устройства для отчёта: случайный, ни с чем не связан
function newDid() { return 'D' + Math.random().toString(36).slice(2, 8).toUpperCase(); }
let S = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
}
/* Журнал действий (цифровой след). Хранится только на телефоне.
   Имя и номер телефона в журнал НЕ пишутся. Храним последние 1000 действий. */
function logEv(a, d) {
  const e = { ts: Date.now(), a, d: d == null ? '' : String(d).slice(0, 60) };
  S.log.push(e);
  if (S.log.length > 1000) S.log.splice(0, S.log.length - 1000);
  save();
  testHook(e); // режим проверки: засчитывает задачу по действию
}

/* ---------- 2. Переводы ---------- */
function t(key, vars) {
  let s = T[S.lang][key];
  if (s === undefined) s = T.ru[key];
  if (s === undefined) return key;
  if (typeof s === 'string' && vars) {
    for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  }
  return s;
}
const L = (obj) => (obj ? obj[S.lang] || obj.ru : '');
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => Math.round(n).toLocaleString('ru-RU').replace(/,/g, ' ');
function today() {
  const d = new Date();
  return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + d.getFullYear();
}
const town = () => L(CONFIG.town);
const townIn = () => L(CONFIG.townIn);

/* ---------- 3. Подбор ----------
   Баллы для каждой возможности:
   +3 за каждый совпавший интерес (не больше двух)
   +0..2 если формат помогает цели (таблица GOAL_TYPES)
   +1 если подходит по опыту, иначе −2 (нужен опыт, а у человека его нет)
   +1 если подходит график, иначе −1
   Процент = баллы / максимум, возможный для этого профиля, не больше 99. */
const GOAL_TYPES = {
  job:    { job: 2, intern: 1 },
  intern: { intern: 2, job: 1 },
  part:   { task: 2, job: 1 }
};

function score(o, p) {
  if (!p) return { s: 0, max: 0, pct: 0, why: [], parts: [] };
  const parts = []; // { txt, pts } — расшифровка для экрана «Как посчитано»
  const hit = o.tags.filter((d) => p.dirs.includes(d)).slice(0, 2);
  hit.forEach((d) => parts.push({ txt: t('calcDir', { d: L(DIRS[d]) }), pts: 3, why: t('whyDir', { d: L(DIRS[d]) }) }));
  const goal = t('a2')[p.goal];
  const g = (GOAL_TYPES[p.goal] || {})[o.type] || 0;
  parts.push({ txt: t(g ? 'calcGoal' : 'calcGoalNo', { g: goal }), pts: g, why: g ? t('whyGoal', { g: goal }) : '' });
  const expOk = o.exp === 'none' || p.exp === 'some';
  parts.push({ txt: t(expOk ? 'calcExp' : 'calcExpNo'), pts: expOk ? 1 : -2, why: expOk ? t(o.exp === 'none' ? 'whyNoExp' : 'whyExp') : '' });
  const schOk = o.sched.includes(p.sched);
  const st = t('a4')[p.sched].toLowerCase();
  parts.push({ txt: t(schOk ? 'calcTime' : 'calcTimeNo', { t: st }), pts: schOk ? 1 : -1, why: schOk ? t('whyTime', { t: st }) : '' });
  const s = parts.reduce((sum, x) => sum + x.pts, 0);
  // максимум для этого профиля: интересы (до двух по 3) + цель 2 + опыт 1 + график 1
  const max = 3 * Math.min(2, p.dirs.length) + 2 + 1 + 1;
  const pct = Math.max(0, Math.min(99, Math.round((s / max) * 100)));
  return { s, max, pct, why: parts.filter((x) => x.why).map((x) => x.why), parts };
}

// Быстрый фильтр «Без опыта» на карте и в списке
let noExp = false;
const noExpChip = () => `<button type="button" class="chip x${noExp ? ' on' : ''}" data-x="noexp" aria-pressed="${noExp}">${esc(t('noExp'))} · ${OPPS.filter((o) => o.exp === 'none').length}</button>`;
function toggleNoExp(box, where) {
  noExp = !noExp;
  logEv('filter', where + ':noexp=' + (noExp ? 'on' : 'off'));
  const b = box.querySelector('[data-x="noexp"]');
  b.classList.toggle('on', noExp); b.setAttribute('aria-pressed', String(noExp));
}
function ranked() {
  return OPPS.filter((o) => !noExp || o.exp === 'none').map((o) => ({ o, r: score(o, S.profile) }))
    .sort((a, b) => b.r.s - a.r.s);
}

/* ---------- Общие куски разметки ---------- */
function payText(o, full) {
  if (!o.pay && !o.payTo) return t('payNA');
  let s = o.pay && o.pay === o.payTo ? money(o.pay) + ' ₸' : o.pay && o.payTo ? money(o.pay) + ' – ' + money(o.payTo) + ' ₸' : o.pay ? t('pay', { sum: money(o.pay) }) : t('payUpTo', { sum: money(o.payTo) });
  if (o.per === 'shift') s += ' ' + t('perShift');
  if (full && o.net !== null && o.net !== undefined) s += ', ' + t(o.net ? 'payNet' : 'payGross');
  return s;
}
// Зарплата на руки по правилам 2026 (CONFIG.tax): ОПВ, ВОСМС, ИПН после вычета 30 МРП
function deductions(gross) {
  const x = CONFIG.tax;
  const opv = Math.round(gross * x.opv);
  const vosms = Math.round(Math.min(gross, x.mzp * x.vosmsCapMzp) * x.vosms);
  const base = Math.max(0, gross - opv - vosms - x.mrp * x.deductMrp);
  const ipn = Math.round(base * x.ipn);
  return { opv, vosms, ipn, net: gross - opv - vosms - ipn };
}
const toNet = (v, isNet) => (isNet ? v : deductions(v).net);
const median = (a) => { const v = a.slice().sort((x, y) => x - y); const n = v.length; return n % 2 ? v[(n - 1) / 2] : Math.round((v[n / 2 - 1] + v[n / 2]) / 2); };
// Блок «Сколько остаётся на руки» в карточке вакансии (только помесячная оплата)
function takeHome(o) {
  if (o.per !== 'month' || !(o.pay || o.payTo)) return '';
  const v = o.pay || o.payTo;
  const days = o.sched.includes('full') ? 22 : 15;
  const bus = o.perks.includes('transport') ? 0 : CONFIG.tax.bus * 2 * days;
  const rows = [];
  let left;
  if (o.net) {
    rows.push([t('thNetPay'), money(v)]);
    left = v - bus;
  } else {
    const d = deductions(v);
    rows.push([t('thGross'), money(v)], [t('thOpv'), '−' + money(d.opv)], [t('thVosms'), '−' + money(d.vosms)], [t('thIpn'), d.ipn ? '−' + money(d.ipn) : '0']);
    left = d.net - bus;
  }
  rows.push([bus ? t('thBus', { days }) : t('thBusFree'), bus ? '−' + money(bus) : '0']);
  const bound = o.pay ? (o.payTo && o.payTo !== o.pay ? 'thFrom' : '') : 'thUpTo';
  return `<div class="th" id="takehome">
    <h3>${esc(t('thHead'))}</h3>
    <table class="thtab"><tbody>${rows.map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])} ₸</td></tr>`).join('')}</tbody>
    <tfoot><tr><td>${esc(t('thLeft'))}</td><td>≈ ${esc(money(Math.round(left / 100) * 100))} ₸</td></tr></tfoot></table>
    ${bound ? `<p class="muted small">${esc(t(bound))}</p>` : ''}
    ${o.net === null || o.net === undefined ? `<p class="muted small">${esc(t('thUnknown'))}</p>` : ''}
    <p class="muted small">${esc(t('thNote', { y: CONFIG.tax.year, ded: money(CONFIG.tax.mrp * CONFIG.tax.deductMrp), bus: CONFIG.tax.bus }))}</p>
  </div>`;
}
// Описание: своё (если задано в data.js) или собранное из данных вакансии
function descText(o) {
  if (o.desc) return L(o.desc);
  return t('descHh', { site: srcSite(o) || 'hh.kz', exp: t('expVal')[o.exp].toLowerCase(), sched: o.sched.map((k) => t('a4')[k].toLowerCase()).join(', ') });
}
function card(o, r) {
  const pct = S.profile ? `<span class="pct">${esc(t('match', { p: r.pct }))}</span>` : '';
  const why = r.why.length ? `<p class="why">${esc(r.why.slice(0, 2).join(' · '))}</p>` : '';
  const sent = S.apps.some((a) => a.opp === o.id) ? `<span class="tag ok">${esc(t('st').sent)}</span>` : '';
  return `<a class="card" href="#opp-${esc(o.id)}">
    <span class="row">${badge(TYPES[o.type].group, 18)}<span class="tag">${esc(L(TYPES[o.type]))}</span>${pct}${sent}</span>
    <strong>${esc(L(o.title))}</strong>
    <span class="org">${esc(L(o.org))} · ${esc(L(DISTRICTS[o.dist]))} · ${esc(payText(o))}</span>
    ${why}</a>`;
}
function waLink(phone, text) {
  const p = String(phone || '').replace(/\D/g, '');
  return 'https://wa.me/' + p + '?text=' + encodeURIComponent(text);
}
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2600);
}
function copy(text) {
  const fallback = () => {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove();
    toast(ok ? t('copied') : t('copyFail'));
  };
  try {
    navigator.clipboard.writeText(text).then(() => toast(t('copied')), fallback);
  } catch (e) { fallback(); }
}
function newCode() {
  let c;
  do { c = 'Y' + String(Math.floor(1000 + Math.random() * 9000)); }
  while (S.apps.some((a) => a.code === c));
  return c;
}

/* ---------- 4. Экраны ---------- */

// Значки форматов: вакансия — портфель, стажировка — шапка выпускника, подработка — молния
const GLYPH = {
  job: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
  intern: '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2.5 9 2.5 12 0v-5"/>',
  trial: '<path d="M3 21V10l5 3V10l5 3V5h4l1 16zM3 21h18"/>',
  task: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'
};
const glyphDefs = () => `<defs>${Object.keys(GLYPH).map((g) => `<g id="gl-${g}">${GLYPH[g]}</g>`).join('')}</defs>`;
// Маленький значок для чипов и карточек
function badge(g, size) {
  return `<svg class="badge" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="${GROUPS[g].color}"/><g transform="translate(5.4 5.4) scale(.55)" class="gly">${GLYPH[g]}</g></svg>`;
}

/* Карта (главный экран) */
let mapGroup = 'all';
let mapDist = null;
let mapSel = null;
const FULL = { x: 0, y: 0, w: MAPBG.w, h: MAPBG.h };

// Точки внутри района раскладываются по спирали, чтобы не накладывались
function positions() {
  const pos = {};
  const count = {};
  OPPS.forEach((o) => {
    const d = DISTRICTS[o.dist] || DISTRICTS.center;
    const i = count[o.dist] = (count[o.dist] || 0) + 1;
    const ang = i * 2.4;
    const rad = 15 * Math.sqrt(i - 1);
    pos[o.id] = { x: d.x + Math.cos(ang) * rad, y: d.y + Math.sin(ang) * rad * 0.8 };
  });
  return pos;
}
function mapBox() {
  if (!mapDist) return FULL;
  const d = DISTRICTS[mapDist];
  const w = 180, h = Math.round(180 * FULL.h / FULL.w);
  return { x: Math.max(0, Math.min(FULL.w - w, d.x - w / 2)), y: Math.max(0, Math.min(FULL.h - h, d.y - h / 2)), w, h };
}
function svgMap() {
  const box = mapBox();
  const k = box.w / 400; // при приближении точки остаются того же размера на экране
  const pos = positions();
  const all = ranked();
  const rank = {};
  if (S.profile) all.filter(({ r }) => r.s >= 3).slice(0, 3).forEach(({ o }, i) => { rank[o.id] = i + 1; });
  // Сколько точек в каждом районе: от этого зависит, где поставить подпись
  const cnt = {};
  OPPS.forEach((o) => { cnt[o.dist] = (cnt[o.dist] || 0) + 1; });
  const fs = 10.5 * k * (mapDist ? 1.5 : 1);
  const labels = []; // подписи рисуются поверх точек, но не перехватывают нажатия
  const zones = Object.keys(DISTRICTS).map((key) => {
    const d = DISTRICTS[key];
    const on = mapDist === key ? ' on' : '';
    const spread = 15 * Math.sqrt(Math.max(0, (cnt[key] || 1) - 1));
    const name = L(d);
    const w = name.length * fs * 0.6 + 12 * k;
    let lx = d.x, ly = d.y - Math.min(spread, 16) - 26 * k, anchor = 'middle';
    if (d.lp === 'r') { lx = d.x + spread + 12 * k; ly = d.y - 8 * k; anchor = 'start'; }
    if (ly < fs + 4) ly = d.y + spread + fs + 6 * k; // у верхнего края подпись уходит под точки
    const rx = anchor === 'start' ? lx - 6 * k : lx - w / 2;
    labels.push(`<text class="lbl${on}" x="${lx}" y="${ly}" text-anchor="${anchor}" style="font-size:${fs}px;stroke-width:${3.5 * k}px">${esc(name)}</text>`);
    return `<g class="zone${on}" data-d="${key}" role="button" aria-label="${esc(name)}">
      <rect class="hit" x="${rx}" y="${ly - fs - 6 * k}" width="${w}" height="${fs + 14 * k}" rx="${6 * k}"/></g>`;
  }).join('');
  const marks = all.filter(({ o }) => (mapGroup === 'all' || TYPES[o.type].group === mapGroup))
    .reverse() // лучшие рисуются последними, поверх остальных
    .map(({ o, r }) => {
      const p = pos[o.id];
      const n = rank[o.id];
      const g = TYPES[o.type].group;
      const dim = S.profile && r.s < 3 ? ' dim' : '';
      const sel = mapSel === o.id ? ' sel' : '';
      const sc = k * (sel ? 1.3 : n ? 1.15 : 0.95);
      return `<g class="mk${dim}${sel}" data-id="${esc(o.id)}" role="button" tabindex="0" aria-label="${esc(L(o.title))}" transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${sc.toFixed(3)})">
        <circle class="hit" cx="0" cy="-12" r="17"/>
        <ellipse class="shadow" cx="0" cy="0" rx="4.5" ry="1.6"/>
        <path class="pin" d="M0 0C-2 -4.5 -9.5 -8 -9.5 -15.5A9.5 9.5 0 1 1 9.5 -15.5C9.5 -8 2 -4.5 0 0Z" fill="${GROUPS[g].color}"/>
        <use href="#gl-${g}" class="gly" transform="translate(-6 -21.5) scale(.5)"/>
        ${n ? `<g class="rank"><circle cx="8" cy="-24" r="6.5"/><text x="8" y="-20.8">${n}</text></g>` : ''}</g>`;
    }).join('');
  return `<svg id="map" class="map" viewBox="${box.x} ${box.y} ${box.w} ${box.h}" role="img" aria-label="${esc(t('mapTitle', { townIn: townIn() }))}">
    ${glyphDefs()}${basemap()}${zones}${marks}<g class="labels">${labels.join('')}</g></svg>`;
}
// Подложка: улицы, жилые и промышленные зоны, вода и железная дорога из OpenStreetMap (mapbg.js)
let baseCache = '';
function basemap() {
  if (baseCache) return baseCache;
  const B = MAPBG;
  const ns = ' vector-effect="non-scaling-stroke"';
  baseCache = `<rect class="steppe" x="-60" y="-60" width="${B.w + 120}" height="${B.h + 120}"/>
    <g class="urb"><path d="${B.minor}"/><path d="${B.major}" style="stroke-width:10"/></g>
    <path class="res" d="${B.res}"/><path class="ind" d="${B.ind}"/>
    <path class="water" d="${B.water}"/><path class="river" d="${B.river}"${ns}/>
    <path class="rail" d="${B.rail}"${ns}/>
    <g class="roads"><path class="case minor" d="${B.minor}"${ns}/><path class="case major" d="${B.major}"${ns}/><path class="minor" d="${B.minor}"${ns}/><path class="major" d="${B.major}"${ns}/></g>`;
  return baseCache;
}
function vMap() {
  const p = S.profile;
  const chips = noExpChip() + ['all'].concat(Object.keys(GROUPS)).map((g) => `<button type="button" class="chip${mapGroup === g ? ' on' : ''}" data-g="${g}">${g === 'all' ? '' : badge(g, 18)}${esc(g === 'all' ? t('all') : L(GROUPS[g]))}</button>`).join('');
  const nDist = new Set(OPPS.map((o) => o.dist)).size;
  const nComp = new Set(OPPS.map((o) => o.company).filter(Boolean)).size;
  return `<section class="maphead"><div class="wrap">
      <span class="pill">${esc(t('testData', { date: CONFIG.dataDate }))}</span>
      <h1>${esc(t('mapTitle', { townIn: townIn() }))}</h1>
      <p class="lead">${esc(t(p ? 'mapSubP' : 'mapSubN'))}</p>
      <div class="btns">${p ? `<a href="#quiz" class="btn ghost dark" id="retake">${esc(t('listRetake'))}</a><a class="btn" href="#list">${esc(t('navList'))}</a>` : `<a class="btn" href="#quiz">${esc(t('heroGo'))}</a>`}</div>
    </div></section>
    <section class="wrap mapwrap">
      <div class="chips scroll" id="groups">${chips}</div>
      <div class="mapcard">
        <div id="mapbox">${svgMap()}</div>
        <button type="button" class="btn small-btn" id="reset" ${mapDist ? '' : 'hidden'}>${esc(t('mapAll'))}</button>
      </div>
      <p class="muted small">${esc(t('mapScheme'))}</p>
      <div class="stats"><div><b>${OPPS.length}</b><span>${esc(t('statOpps'))}</span></div><div><b>${nDist}</b><span>${esc(t('statDist'))}</span></div><div><b>${nComp}</b><span>${esc(t('statComp'))}</span></div></div>
      <div id="panel"></div>
    </section>`;
}
function mapPanel() {
  const all = ranked().filter(({ o }) => (mapGroup === 'all' || TYPES[o.type].group === mapGroup));
  let html = '';
  if (mapSel) {
    const it = all.find(({ o }) => o.id === mapSel);
    if (it) {
      html = `<div class="sheet"><div class="cards one">${card(it.o, it.r)}</div>
        <div class="btns"><a class="btn" href="#opp-${esc(it.o.id)}">${esc(t('mapMore'))}</a><button type="button" class="btn ghost dark" id="unsel">${esc(t('mapClose'))}</button></div></div>`;
    }
  }
  if (!html && mapDist) {
    const list = all.filter(({ o }) => o.dist === mapDist);
    html = `<h2>${esc(t('mapDist', { d: L(DISTRICTS[mapDist]), n: list.length }))}</h2>` +
      (list.length ? `<div class="cards">${list.map(({ o, r }) => card(o, r)).join('')}</div>` : `<p class="muted">${esc(t('mapNone'))}</p>`);
  }
  if (!html) {
    if (S.profile) {
      const best = all.filter(({ r }) => r.s >= 3).slice(0, 3);
      html = `<h2>${esc(t('mapBest'))}</h2>` + (best.length ? `<div class="cards">${best.map(({ o, r }) => card(o, r)).join('')}</div>` : `<p class="muted">${esc(t('mapNone'))}</p>`);
    } else {
      const steps = t('heroSteps').split('|').map((s, i) => `<li><b>${i + 1}</b>${esc(s)}</li>`).join('');
      html = `<h2>${esc(t('mapStart'))}</h2><ol class="steps">${steps}</ol>`;
    }
    html += `<p><a class="btn ghost dark" href="#list">${esc(t('mapOpenList'))}</a></p><p class="soft">${esc(t('leaveOk'))}</p><p class="links"><a class="link" href="#about">${esc(t('abTitle'))} →</a><a class="link" href="#report">${esc(t('repTitle'))} →</a></p>`;
  }
  $('#panel').innerHTML = html;
  const un = $('#unsel');
  if (un) un.addEventListener('click', () => { mapSel = null; drawMap(); });
}
function drawMap() {
  $('#mapbox').innerHTML = svgMap();
  $('#reset').hidden = !mapDist;
  mapPanel();
}
function bindMap() {
  mapPanel();
  $('#mapbox').addEventListener('click', (e) => {
    const m = e.target.closest('.mk');
    const z = e.target.closest('.zone');
    if (m) {
      mapSel = m.dataset.id;
      logEv('point', mapSel);
      const o = OPPS.find((x) => x.id === mapSel);
      if (o) mapDist = o.dist;
    } else if (z) {
      mapDist = z.dataset.d;
      logEv('district', mapDist);
      mapSel = null;
    } else return;
    drawMap();
    $('#panel').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  $('#mapbox').addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.mk')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  });
  $('#reset').addEventListener('click', () => { mapDist = null; mapSel = null; drawMap(); });
  $('#groups').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    if (b.dataset.x) { toggleNoExp($('#groups'), 'map'); if (mapSel && noExp && OPPS.find((x) => x.id === mapSel).exp !== 'none') mapSel = null; drawMap(); return; }
    mapGroup = b.dataset.g;
    logEv('filter', 'map:' + mapGroup);
    document.querySelectorAll('#groups .chip[data-g]').forEach((c) => c.classList.toggle('on', c === b));
    if (mapSel && mapGroup !== 'all' && TYPES[OPPS.find((x) => x.id === mapSel).type].group !== mapGroup) mapSel = null;
    drawMap();
  });
  const rt = $('#retake');
  if (rt) rt.addEventListener('click', () => startQuiz());
}

/* Тест */
const QUIZ = [
  { k: 'dirs', q: 'q1', multi: 3, vals: Object.keys(DIRS) },
  { k: 'goal', q: 'q2', a: 'a2', vals: ['job', 'intern', 'part'] },
  { k: 'exp', q: 'q3', a: 'a3', vals: ['none', 'some'] },
  { k: 'sched', q: 'q4', a: 'a4', vals: ['full', 'shift', 'part'] },
  // Дальше вопросы для мини-резюме: их можно пропустить, на подбор они не влияют
  { k: 'edu', q: 'q5', a: 'a5', vals: ['school', 'college', 'uni', 'course'], cv: true },
  { k: 'spec', q: 'q6', text: 60, ph: 'q6ph', cv: true },
  { k: 'skills', q: 'q7', a: 'a7', multi: 4, vals: ['pc', 'office', 'people', 'tech', 'hands', 'sell', 'drive', 'care'], cv: true },
  { k: 'traits', q: 'q8', a: 'a8', multi: 3, vals: ['fast', 'resp', 'team', 'punct', 'calm', 'init'], cv: true },
  { k: 'langs', q: 'q9', a: 'a9', multi: 3, vals: ['kk', 'ru', 'en'], cv: true },
  { k: 'extra', q: 'q10', text: 120, ph: 'q10ph', cv: true }
];
const PROFILE0 = { dirs: [], goal: null, exp: null, sched: null, edu: null, spec: '', skills: [], traits: [], langs: [], extra: '' };
let qi = 0;
let draft = null;
function startQuiz() {
  qi = 0;
  draft = Object.assign(JSON.parse(JSON.stringify(PROFILE0)), S.profile ? JSON.parse(JSON.stringify(S.profile)) : {});
}
function vQuiz() {
  if (!draft) startQuiz();
  const q = QUIZ[qi];
  const label = (v) => (q.k === 'dirs' ? L(DIRS[v]) : t(q.a)[v]);
  const on = (v) => (q.multi ? (draft[q.k] || []).includes(v) : draft[q.k] === v);
  const opts = q.text
    ? `<input id="qtext" maxlength="${q.text}" autocomplete="off" placeholder="${esc(t(q.ph))}" value="${esc(draft[q.k] || '')}"><p class="muted small">${esc(t('q6note'))}</p>`
    : `<div class="opts${q.multi ? ' grid2' : ''}" id="opts">${q.vals.map((v) => `<button type="button" class="opt${on(v) ? ' on' : ''}" data-v="${esc(v)}" aria-pressed="${on(v)}">${esc(label(v))}</button>`).join('')}</div>`;
  const filled = q.text ? true : q.multi ? draft[q.k].length > 0 : draft[q.k] !== null;
  const canNext = q.cv || filled;
  const last = qi === QUIZ.length - 1;
  return `<section class="wrap quiz">
    <div class="bar"><i style="width:${((qi + 1) / QUIZ.length) * 100}%"></i></div>
    <p class="muted">${esc(t('qStep', { i: qi + 1, n: QUIZ.length }))}${q.cv ? ' · ' + esc(t('qCv')) : ''}</p>
    <h2>${esc(t(q.q))}</h2>
    ${opts}
    <div class="btns">
      ${qi > 0 ? `<button type="button" class="btn ghost dark" id="qback">${esc(t('qBack'))}</button>` : ''}
      ${q.cv && !last ? `<button type="button" class="btn ghost dark" id="qskip">${esc(t('qSkip'))}</button>` : ''}
      <button type="button" class="btn" id="qnext" ${canNext ? '' : 'disabled'}>${esc(last ? t('qDone') : t('qNext'))}</button>
    </div>
  </section>`;
}
function bindQuiz() {
  const q = QUIZ[qi];
  const box = $('#opts');
  if (box) box.addEventListener('click', (e) => {
    const b = e.target.closest('.opt');
    if (!b) return;
    const v = b.dataset.v;
    if (q.multi) {
      const arr = draft[q.k];
      const i = arr.indexOf(v);
      if (i >= 0) arr.splice(i, 1);
      else if (arr.length < q.multi) arr.push(v);
      else { arr.shift(); arr.push(v); }
      render();
    } else {
      draft[q.k] = v;
      logEv('quiz', q.k + '=' + v);
      nextQ();
    }
  });
  const tx = $('#qtext');
  if (tx) {
    tx.addEventListener('input', () => { draft[q.k] = tx.value; });
    tx.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); nextQ(); } });
  }
  $('#qnext').addEventListener('click', nextQ);
  const back = $('#qback');
  if (back) back.addEventListener('click', () => { qi--; render(); });
  const skip = $('#qskip');
  if (skip) skip.addEventListener('click', () => { logEv('quiz_skip', q.k); qi++; render(); });
}
function nextQ() {
  const q = QUIZ[qi];
  const ok = q.cv || (q.multi ? draft[q.k].length > 0 : draft[q.k] !== null);
  if (!ok) return;
  if (q.multi) logEv('quiz', q.k + '=' + draft[q.k].join(','));
  if (q.text) { draft[q.k] = String(draft[q.k] || '').trim().slice(0, q.text); logEv('quiz', q.k + (draft[q.k] ? '=filled' : '=empty')); } // текст в журнал не пишем
  if (qi < QUIZ.length - 1) { qi++; render(); return; }
  logEv('quiz_done', '');
  S.profile = draft;
  draft = null;
  save();
  mapDist = null; mapSel = null; mapGroup = 'all';
  location.hash = 'map';
}

/* Подборка */
let filter = 'all';
let query = '';
function vList() {
  const p = S.profile;
  const types = ['all'].concat(Object.keys(TYPES));
  const chips = noExpChip() + types.map((k) => `<button type="button" class="chip${filter === k ? ' on' : ''}" data-f="${k}">${esc(k === 'all' ? t('all') : L(TYPES[k]))}</button>`).join('');
  const head = p
    ? `<div class="head"><h2>${esc(t('listTitle'))}</h2><a href="#quiz" class="link" id="retake">${esc(t('listRetake'))}</a></div>`
    : `<h2>${esc(t('listAllTitle'))}</h2><div class="note"><p>${esc(t('listNoProfile'))}</p><a class="btn" href="#quiz">${esc(t('heroGo'))}</a></div>`;
  return `<section class="wrap">
    ${head}
    <input id="q" class="search" type="search" placeholder="${esc(t('search'))}" value="${esc(query)}" autocomplete="off">
    <div class="chips scroll" id="chips">${chips}</div>
    <div id="results"></div>
  </section>`;
}
function listResults() {
  const q = query.trim().toLowerCase();
  const all = ranked();
  const shown = all.filter(({ o, r }) =>
    (filter === 'all' || o.type === filter) &&
    (!q || (L(o.title) + ' ' + L(o.org) + ' ' + descText(o) + ' ' + (o.addr || '') + ' ' + o.tags.map((d) => L(DIRS[d])).join(' ')).toLowerCase().includes(q)));
  let html = '';
  if (!shown.length) html = `<p class="muted pad">${esc(t('nothing'))}</p>`;
  else if (S.profile) {
    const good = shown.filter(({ r }) => r.s >= 3);
    const rest = shown.filter(({ r }) => r.s < 3);
    html = `<div class="cards">${good.map(({ o, r }) => card(o, r)).join('')}</div>`;
    if (rest.length) html += `<h3>${esc(t('listOther'))}</h3><div class="cards">${rest.map(({ o, r }) => card(o, r)).join('')}</div>`;
  } else {
    html = `<div class="cards">${shown.map(({ o, r }) => card(o, r)).join('')}</div>`;
  }
  $('#results').innerHTML = html;
}
function bindList() {
  listResults();
  $('#q').addEventListener('input', (e) => {
    query = e.target.value;
    listResults();
    clearTimeout(bindList.timer); // в журнал пишем запрос, когда человек перестал печатать
    bindList.timer = setTimeout(() => { if (query.trim()) logEv('search', query.trim()); }, 1200);
  });
  $('#chips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    if (b.dataset.x) { toggleNoExp($('#chips'), 'list'); listResults(); return; }
    filter = b.dataset.f;
    logEv('filter', 'list:' + filter);
    document.querySelectorAll('#chips .chip[data-f]').forEach((c) => c.classList.toggle('on', c === b));
    listResults();
  });
  const rt = $('#retake');
  if (rt) rt.addEventListener('click', () => startQuiz());
}

/* Карточка возможности и запись */
// Демо-номер: +7 700 000 XX XX, постоянный для вакансии (по её коду). Не настоящий: отправка на него отключена.
function fakePhone(o) {
  if (!CONFIG.fakePhones) return '';
  let h = 0;
  for (const ch of o.id) h = (h * 31 + ch.charCodeAt(0)) % 10000;
  return '7700000' + String(h).padStart(4, '0');
}
const fmtPhone = (d) => `+${d[0]} ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7, 9)} ${d.slice(9)}`;
const hrPhone = (o) => o.phone || fakePhone(o);
const isHh = (o) => (o.src || '').includes('hh.kz');
// Название сайта-источника для подписей: hh.kz, zarplata.kz, knopka.kz
const srcSite = (o) => { try { return new URL(o.src).hostname.replace(/^www\./, '').replace(/^karaganda\./, ''); } catch (e) { return ''; } };
let hhAsked = null; // карточка, где спросили «Получилось откликнуться на hh.kz?»
let form = { name: '', when: 'any', phone: '', code: '', opp: '' };
function vOpp(id) {
  const o = OPPS.find((x) => x.id === id);
  if (!o) return null;
  if (form.opp !== id) form = { name: form.name, when: form.when, phone: hrPhone(o), code: newCode(), opp: id, cvAdd: form.cvAdd };
  const r = score(o, S.profile);
  const prev = S.apps.find((a) => a.opp === o.id);
  const perks = o.perks.map((k) => `<li>${esc(L(PERKS[k]))}</li>`).join('');
  const why = r.parts.length ? `<h3>${esc(t('calcTitle'))}</h3>
    <table class="calc"><tbody>${r.parts.map((x) => `<tr class="${x.pts > 0 ? 'plus' : x.pts < 0 ? 'minus' : ''}"><td>${esc(x.txt)}</td><td>${x.pts > 0 ? '+' : ''}${x.pts}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td colspan="2">${esc(t('calcTotal', { s: r.s, max: r.max, p: r.pct }))}</td></tr></tfoot></table>` : '';
  const whenOpts = Object.keys(t('whenOpt')).map((k) => `<button type="button" class="chip${form.when === k ? ' on' : ''}" data-w="${k}">${esc(t('whenOpt')[k])}</button>`).join('');
  return `<section class="wrap detail">
    <a href="${esc(backTo)}" class="link back" id="back">${esc(t('back'))}</a>
    <span class="row"><span class="tag t-${esc(o.type)}">${esc(L(TYPES[o.type]))}</span>${S.profile ? `<span class="pct">${esc(t('match', { p: r.pct }))}</span>` : ''}</span>
    <h2>${esc(L(o.title))}</h2>
    <p class="org big">${esc(L(o.org))}</p>
    <p>${esc(descText(o))}</p>
    <dl class="facts">
      <div><dt>${esc(t('district'))}</dt><dd><a href="#map" id="onmap">${esc(L(DISTRICTS[o.dist]))}</a>${o.addr ? `<br><span class="muted small">${esc(o.addr)}</span>` : ''}</dd></div>
      <div><dt>${esc(t('expLbl'))}</dt><dd>${esc(t('expVal')[o.exp])}</dd></div>
      <div><dt>${esc(t('paid'))}</dt><dd>${esc(payText(o, true))}</dd></div>
      <div><dt>${esc(t('when'))}</dt><dd>${esc(o.sched.map((k) => t('a4')[k]).join(', '))}</dd></div>
    </dl>
    ${takeHome(o)}
    ${why}
    ${perks ? `<h3>${esc(t('perksTitle'))}</h3><ul class="ticks">${perks}</ul>` : ''}
    ${isHh(o) ? `<p class="note small" id="hhacc">${esc(t('hhNeedAcc'))}</p>` : ''}
    ${o.src ? `<a class="btn src" id="src" target="_blank" rel="noopener" href="${esc(o.src)}">${esc(t('srcHh', { site: srcSite(o) }))}</a><p class="muted small">${esc(t(isHh(o) ? 'srcNote' : 'srcNoteOther', { site: srcSite(o), date: CONFIG.dataDate, pub: o.pub || CONFIG.dataDate }))}</p>` : ''}
    ${o.src && !prev ? `<div class="note hhconf" id="hhconf"${hhAsked === o.id ? '' : ' hidden'}><p>${esc(t('hhAsk', { site: srcSite(o) }))}</p>
      <div class="btns"><button type="button" class="btn" id="hhyes">${esc(t('hhYes'))}</button><button type="button" class="btn ghost dark" id="hhno">${esc(t('hhNo'))}</button></div></div>` : ''}
    ${o.src ? `<p class="small hhalt">${esc(t(isHh(o) ? 'hhAlt' : 'srcAlt'))} <button type="button" class="link" id="toapply">${esc(t('hhAltWa'))}</button></p>` : ''}
    ${CONFIG.aiUrl ? `<button type="button" class="btn ghost dark ai-prep" id="aiprep"><svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>${esc(t('aiPrep'))}</button>` : ''}
    ${o.company && o.src ? `<p class="links"><a class="link" target="_blank" rel="noopener" href="https://2gis.kz/karaganda/search/${encodeURIComponent(o.company)}">${esc(t('gisLink'))}</a></p>` : ''}

    ${vCv(o)}
    <div class="apply" id="apply">
      <h3>${esc(t('applyTitle'))}</h3>
      ${prev ? `<p class="note ok">${esc(t('applyAgain', { code: prev.code }))} <a href="#apps" class="link">${esc(t('goApps'))}</a></p>` : ''}
      <div class="hr">
        <span class="lbl">${esc(t('hrTitle'))}</span>
        ${o.phone ? `<a class="hrnum" href="tel:+${esc(o.phone)}">+${esc(o.phone)}</a>` : fakePhone(o) ? `<span class="hrnum">${esc(fmtPhone(fakePhone(o)))}</span><span class="tagtest">${esc(t('phoneTest'))}</span><span class="hrnone">${esc(t('phoneTestNote'))}</span>` : `<span class="hrnone">${esc(t('hrNone'))}</span>`}
        <label for="hrphone">${esc(t('hrInput'))}</label>
        <input id="hrphone" type="tel" inputmode="tel" maxlength="18" placeholder="+7 7__ ___ __ __" value="${esc(form.phone)}">
      </div>
      <label for="fname">${esc(t('applyName'))}</label>
      <input id="fname" maxlength="30" autocomplete="given-name" value="${esc(form.name)}">
      <p class="lbl">${esc(t('applyWhen'))}</p>
      <div class="chips" id="when">${whenOpts}</div>
      <p class="lbl">${esc(t('applyPreview'))}</p>
      <p class="msg" id="msg"></p>
      <div class="btns">
        <a class="btn wa" id="wa" href="#" target="_blank" rel="noopener">${esc(t('applyWa'))}</a>
        <button type="button" class="btn ghost dark" id="copy">${esc(t('applyCopy'))}</button>
      </div>
      <p class="muted small" id="demoNote">${esc(t('applyDemo'))}</p>
    </div>
    ${CONFIG.adminPhone ? `<p><a class="link small" id="flag" href="#" target="_blank" rel="noopener">${esc(t('report'))}</a></p>` : ''}
  </section>`;
}
function message(o) {
  const c = (S.cv || {})[o.id];
  return baseMessage(o) + (c && form.cvAdd !== false ? '\n\n' + c.text : '');
}
function baseMessage(o) {
  const p = S.profile;
  const name = form.name.trim().replace(/\s+/g, ' ');
  return t('msg', {
    name: name ? t('msgName', { name }) : '',
    exp: t('expMsg')[p ? p.exp : 'none'],
    town: town(),
    townIn: townIn(),
    title: L(o.title),
    org: o.company || L(o.org),
    when: t('whenOpt')[form.when].toLowerCase(),
    code: form.code
  });
}
function bindOpp(id) {
  const o = OPPS.find((x) => x.id === id);
  const phoneDigits = () => {
    let d = form.phone.replace(/\D/g, '');
    if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1); // 8 700... → 7 700...
    if (d.length === 10) d = '7' + d;                          // 700... → 7 700...
    return d.length === 11 ? d : '';
  };
  const update = () => {
    const text = message(o);
    $('#msg').textContent = text;
    $('#wa').href = waLink(phoneDigits(), text);
    $('#demoNote').hidden = !!phoneDigits();
  };
  update();
  bindCv(o, update);
  // «Назад» ведёт на экран, с которого открыли вакансию (history.back в окне Claude не работает)
  $('#back').addEventListener('click', (e) => { e.preventDefault(); goingBack = true; location.hash = backTo; });
  const src = $('#src');
  // Переход на hh.kz — ещё не отклик: на hh нужен аккаунт. Отклик засчитываем, когда человек сам подтвердит.
  if (src) src.addEventListener('click', () => {
    logEv(isHh(o) ? 'open_hh' : 'open_src', id);
    hhAsked = id;
    const c = $('#hhconf');
    if (c) setTimeout(() => { c.hidden = false; }, 600);
  });
  const hy = $('#hhyes');
  if (hy) hy.addEventListener('click', () => { hhAsked = null; record(o, isHh(o) ? 'apply_hh' : 'apply_src'); });
  const hn = $('#hhno');
  if (hn) hn.addEventListener('click', () => { hhAsked = null; $('#hhconf').hidden = true; });
  const ta = $('#toapply');
  if (ta) ta.addEventListener('click', () => { $('#apply').scrollIntoView({ behavior: 'smooth' }); $('#hrphone').focus({ preventScroll: true }); });
  $('#onmap').addEventListener('click', () => { mapDist = o.dist; mapSel = o.id; mapGroup = 'all'; });
  if ($('#flag')) $('#flag').href = waLink(CONFIG.adminPhone, t('reportMsg', { title: L(o.title), org: L(o.org), id: o.id }));
  $('#fname').addEventListener('input', (e) => { form.name = e.target.value; update(); });
  $('#when').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    form.when = b.dataset.w;
    document.querySelectorAll('#when .chip').forEach((c) => c.classList.toggle('on', c === b));
    update();
  });
  $('#hrphone').addEventListener('input', (e) => { form.phone = e.target.value; update(); });
  $('#wa').addEventListener('click', (e) => {
    // На демо-номер ничего не отправляем: засчитываем отклик и говорим, что это демо
    if (fakePhone(o) && phoneDigits() === fakePhone(o)) { e.preventDefault(); record(o, 'apply_demo'); setTimeout(() => toast(t('applyDemoSent')), 450); return; }
    record(o, 'apply_wa');
  });
  $('#copy').addEventListener('click', () => {
    copy(message(o));
    record(o, 'apply_copy');
  });
}
function record(o, how) {
  logEv(how, o.id + ' ' + form.code);
  if (!S.apps.some((a) => a.code === form.code)) {
    S.apps.unshift({ code: form.code, opp: o.id, date: today(), status: 'sent', liked: null });
    save();
    updateBadge();
  }
  // новый код для следующей заявки, экран обновляем после перехода в WhatsApp
  form.code = newCode();
  setTimeout(() => {
    if (location.hash === '#opp-' + o.id) render();
    toast(t('applySent'));
  }, 400);
}

/* Мои заявки */
function vApps() {
  if (!S.apps.length) return `<section class="wrap"><h2>${esc(t('appsTitle'))}</h2><p class="note">${esc(t('appsEmpty'))}</p><a class="btn" href="#list">${esc(t('navList'))}</a></section>`;
  const items = S.apps.map((a, i) => {
    const o = OPPS.find((x) => x.id === a.opp);
    const title = o ? L(o.title) : a.opp;
    const org = o ? L(o.org) : '';
    const st = Object.keys(t('st')).map((k) => `<button type="button" class="chip${a.status === k ? ' on' : ''}" data-i="${i}" data-s="${k}">${esc(t('st')[k])}</button>`).join('');
    const like = a.status === 'done'
      ? `<p class="lbl">${esc(t('liked'))}</p><div class="chips">
          <button type="button" class="chip${a.liked === true ? ' on' : ''}" data-i="${i}" data-l="1">${esc(t('yes'))}</button>
          <button type="button" class="chip${a.liked === false ? ' on' : ''}" data-i="${i}" data-l="0">${esc(t('no'))}</button></div>`
      : '';
    return `<article class="app">
      <a href="#opp-${esc(a.opp)}"><strong>${esc(title)}</strong></a>
      <span class="org">${esc(org)} · ${esc(a.code)} · ${esc(t('sentOn', { d: a.date }))}</span>
      <div class="chips">${st}</div>${like}
      <button type="button" class="link small" data-del="${i}">${esc(t('remove'))}</button>
    </article>`;
  }).join('');
  return `<section class="wrap"><h2>${esc(t('appsTitle'))}</h2><p class="muted">${esc(t('appsHint'))}</p><div id="apps">${items}</div></section>`;
}
function bindApps() {
  const box = $('#apps');
  if (!box) return;
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const a = S.apps[Number(b.dataset.i ?? b.dataset.del)];
    if (!a) return;
    if (b.dataset.del !== undefined) S.apps.splice(Number(b.dataset.del), 1);
    else if (b.dataset.s) { a.status = b.dataset.s; if (a.status !== 'done') a.liked = null; logEv('status', a.code + ':' + a.status); }
    else if (b.dataset.l) { a.liked = b.dataset.l === '1'; logEv('status', a.code + ':offer=' + (a.liked ? 'yes' : 'no')); }
    save();
    updateBadge();
    render();
  });
}

/* Мой путь + сравнение «здесь или в большом городе» */
let pathDir = null;
function vPath() {
  const p = S.profile;
  if (!p) return `<section class="wrap"><h2>${esc(t('pathTitle', { town: town() }))}</h2><p class="note">${esc(t('pathNoProfile'))}</p><a class="btn" href="#quiz">${esc(t('heroGo'))}</a></section>`;
  if (!p.dirs.includes(pathDir)) pathDir = p.dirs[0];
  const tabs = p.dirs.map((d) => `<button type="button" class="chip${d === pathDir ? ' on' : ''}" data-d="${d}">${esc(L(DIRS[d]))}</button>`).join('');
  const steps = [1, 2, 3].map((st) => {
    const cands = OPPS.filter((o) => TYPES[o.type].stage === st && o.tags.includes(pathDir))
      .map((o) => ({ o, r: score(o, p) }))
      .sort((a, b) => b.r.s - a.r.s);
    const best = cands[0];
    let body;
    if (!best) body = `<p class="muted">${esc(t('stageNone'))}</p>`;
    else body = `<a href="#opp-${esc(best.o.id)}" class="plink">${esc(L(best.o.title))}</a><p class="muted small">${esc(L(best.o.org))}</p>`;
    return `<li><b>${st}</b><div><span class="lbl">${esc(t('stage')[st])}</span>${body}</div></li>`;
  }).join('');
  return `<section class="wrap">
    <h2>${esc(t('pathTitle', { town: town() }))}</h2>
    <p class="muted">${esc(t('pathText'))}</p>
    <div class="chips" id="pdirs">${tabs}</div>
    <ol class="path">${steps}</ol>
    ${ladder(pathDir)}
    ${compare(pathDir)}
  </section>`;
}
// Лестница карьеры: старт (вакансии без опыта с сайта) → опыт 1–3 года → от 3 лет (LADDER, hh.kz). Суммы на руки.
function ladder(dir) {
  const r1k = (v) => Math.round(v / 1000) * 1000;
  const span = (x) => [toNet(x.pay || x.payTo, x.net), toNet(x.payTo || x.pay, x.net)];
  const startOpps = OPPS.filter((o) => o.tags.includes(dir) && o.exp === 'none' && o.per === 'month' && (o.pay || o.payTo));
  const items = LADDER[dir] || [];
  const rungs = [
    { k: 1, spans: startOpps.map(span), list: [] },
    { k: 2, list: items.filter((i) => i.lvl === 2) },
    { k: 3, list: items.filter((i) => i.lvl === 3) }
  ].map((r) => {
    const sp = r.spans || r.list.map(span);
    return { ...r, lo: sp.length ? r1k(Math.min(...sp.map((x) => x[0]))) : 0, hi: sp.length ? r1k(Math.max(...sp.map((x) => x[1]))) : 0, n: sp.length };
  });
  const base = startOpps.length ? median(startOpps.map((o) => toNet(o.pay || o.payTo, o.net))) : 0;
  const top = Math.max(...rungs.map((r) => r.hi), 1);
  const html = rungs.slice().reverse().map((r) => {
    const g = base && r.k > 1 && r.hi ? r.hi / base : 0;
    const grow = g >= 1.1 ? `<span class="lgrow">${esc(t('ladUpTo', { x: g.toFixed(1).replace('.', t('decSep')) }))}</span>` : '';
    const sumTxt = r.lo === r.hi ? '≈ ' + money(r.lo) : money(r.lo) + ' – ' + money(r.hi);
    const sum = r.hi ? `<p class="lsum"><b>${esc(sumTxt)} ₸</b> ${esc(t('payNet'))}</p><div class="lbar"><i style="width:${Math.max(8, Math.round((r.hi / top) * 100))}%"></i></div>` : `<p class="muted small">${esc(t('ladNone'))}</p>`;
    const ex = r.k === 1 ? (r.n ? `<p class="muted small">${esc(t('ladStartN', { n: r.n, mid: money(r1k(base)) }))}</p>` : '')
      : r.list.map((i) => `<a class="lex" target="_blank" rel="noopener" href="${esc(i.src)}">${esc(L(i.title))} — ${esc(i.company)} · ${esc(payText(i, true))}</a>`).join('');
    return `<li class="lr${r.k}"><div class="lhead"><b>${esc(t('ladStep')[r.k])}</b>${grow}</div>${sum}${ex}</li>`;
  }).join('');
  return `<div class="cmp ladder" id="ladder">
    <h3>${esc(t('ladTitle', { dir: L(DIRS[dir]), town: town() }))}</h3>
    <p class="muted">${esc(t('ladText'))}</p>
    <ol class="lad">${html}</ol>
    <p class="muted small">${esc(t('ladNote', { date: CONFIG.dataDate }))}</p>
  </div>`;
}
// Сколько платят по направлению — только по реальным вакансиям сайта (нижняя граница «от»)
function compare(dir) {
  const list = OPPS.filter((o) => o.tags.includes(dir) && o.per === 'month' && (o.pay || o.payTo))
    .map((o) => ({ o, v: o.pay || o.payTo }))
    .sort((a, b) => b.v - a.v);
  if (list.length < 2) return `<div class="cmp"><h3>${esc(t('salTitle', { dir: L(DIRS[dir]), town: town() }))}</h3><p class="muted">${esc(t('salFew'))}</p></div>`;
  const vals = list.map((x) => x.v).sort((a, b) => a - b);
  const mid = vals.length % 2 ? vals[(vals.length - 1) / 2] : Math.round((vals[vals.length / 2 - 1] + vals[vals.length / 2]) / 2);
  const max = vals[vals.length - 1];
  const rows = list.slice(0, 5).map(({ o, v }) => `
    <div class="crow">
      <a class="clbl" href="#opp-${esc(o.id)}">${esc(L(o.title))} — ${esc(o.company || L(o.org))}</a>
      <div class="cbar"><i class="h" style="width:${Math.max(8, Math.round((v / max) * 100))}%"></i><span>${esc(payText(o))}</span></div>
    </div>`).join('');
  return `<div class="cmp">
    <h3>${esc(t('salTitle', { dir: L(DIRS[dir]), town: town() }))}</h3>
    <p class="crow strong"><span class="clbl">${esc(t('salMid', { mid: money(mid), min: money(vals[0]), max: money(max), n: vals.length }))}</span></p>
    ${rows}
    <p class="muted small">${esc(t('salNote', { date: CONFIG.dataDate }))}</p>
  </div>`;
}
function bindPath() {
  const box = $('#pdirs');
  if (!box) return;
  box.addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    pathDir = b.dataset.d;
    render();
  });
}

/* Ещё: метрика, организации, личные данные */
let wipeArmed = false;
function stats() {
  const n = (f) => S.apps.filter(f).length;
  const types = {};
  S.apps.forEach((a) => {
    const o = OPPS.find((x) => x.id === a.opp);
    if (o) types[o.type] = (types[o.type] || 0) + 1;
  });
  return {
    s: S.apps.length,
    c: n((a) => a.status === 'confirmed' || a.status === 'done'),
    d: n((a) => a.status === 'done'),
    l: n((a) => a.liked === true),
    types: Object.keys(types).map((k) => L(TYPES[k]) + ' ' + types[k]).join(', ') || '—'
  };
}
function vMore() {
  const m = stats();
  const typeOpts = Object.keys(TYPES).map((k) => `<option value="${k}">${esc(L(TYPES[k]))}</option>`).join('');
  return `<section class="wrap more">
    <h2>${esc(t('moreTitle'))}</h2>

    <div class="box">
      <h3>${esc(t('teamTitle'))}</h3>
      <p>${esc(t('teamText'))}</p>
      <div class="btns"><a class="btn" href="#test">${esc(t('tTitle'))}</a><a class="btn ghost dark" href="#about">${esc(t('abTitle'))}</a></div>
    </div>

    <div class="box">
      <h3>${esc(t('metricTitle'))}</h3>
      <p>${esc(t('metricText'))}</p>
      <div class="kpis">
        <div><b>${m.s}</b><span>${esc(t('mSent'))}</span></div>
        <div class="hl"><b>${m.c}</b><span>${esc(t('mConf'))}</span></div>
        <div><b>${m.d}</b><span>${esc(t('mDone'))}</span></div>
        <div><b>${m.l}</b><span>${esc(t('mLiked'))}</span></div>
      </div>
      <button type="button" class="btn ghost dark" id="mcopy">${esc(t('metricCopy'))}</button>
    </div>

    ${CONFIG.adminPhone ? `<form class="box" id="org">
      <h3>${esc(t('orgTitle'))}</h3>
      <p>${esc(t('orgText'))}</p>
      <label for="o-name">${esc(t('orgName'))}</label><input id="o-name" required maxlength="80">
      <label for="o-what">${esc(t('orgWhat'))}</label><input id="o-what" required maxlength="160">
      <label for="o-type">${esc(t('orgType'))}</label><select id="o-type">${typeOpts}</select>
      <label for="o-contact">${esc(t('orgContact'))}</label><input id="o-contact" required maxlength="40" inputmode="tel">
      <button class="btn" type="submit">${esc(t('orgSend'))}</button>
    </form>` : ''}

    <div class="box">
      <h3>${esc(t('privTitle'))}</h3>
      <p>${esc(t('privText'))}</p>
      <div class="btns">
        <a class="btn ghost dark" href="#quiz" id="retake2">${esc(t('retake'))}</a>
        <button type="button" class="btn danger" id="wipe">${esc(wipeArmed ? t('wipeSure') : t('wipe'))}</button>
      </div>
    </div>
    ${vReport()}
  </section>`;
}
function bindMore() {
  $('#mcopy').addEventListener('click', () => {
    const m = stats();
    copy(t('metricReport', { date: today(), s: m.s, c: m.c, d: m.d, l: m.l, types: m.types }));
  });
  $('#retake2').addEventListener('click', () => startQuiz());
  if ($('#org')) $('#org').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = (id) => $(id).value.trim();
    const text = t('orgMsg', { org: v('#o-name'), what: v('#o-what'), type: L(TYPES[v('#o-type')]), contact: v('#o-contact') });
    const a = document.createElement('a');
    a.href = waLink(CONFIG.adminPhone, text);
    a.target = '_blank';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  });
  bindReport();
  $('#wipe').addEventListener('click', () => {
    if (!wipeArmed) { wipeArmed = true; render(); return; }
    wipeArmed = false;
    const lang = S.lang;
    try { localStorage.removeItem(KEY); } catch (e) {}
    S = { lang, theme: S.theme, profile: null, apps: [], log: [], did: newDid(), tests: [], run: null };
    drawTestBar();
    save();
    updateBadge();
    toast(t('wiped'));
    render();
  });
}

/* ---------- Отчёт и цифровой след ----------
   Данные этого телефона + загруженные JSON с других телефонов.
   Экспорт: Word (.docx, собирается в report.js) и JSON. */
let imported = []; // загруженные файлы, только в памяти
function myData() {
  return { app: 'youthera', v: 1, device: S.did, exported: Date.now(), profile: S.profile,
    apps: S.apps.map((x) => ({ code: x.code, opp: x.opp, title: oppTitle(x.opp), date: x.date, status: x.status, liked: x.liked })),
    tests: S.tests,
    // к каждому действию добавляем понятное описание: его читает скрипт report.py
    log: S.log.map((e) => ({ ts: e.ts, a: e.a, d: e.d, act: t('act')[e.a] || e.a, text: describe(e) })) };
}
// Только дата, без часов и минут: время действий в отчёте не показываем
function fmtTime(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear();
}
const oppTitle = (id) => { const o = OPPS.find((x) => x.id === id); return o ? L(o.title) + ' — ' + (o.company || L(o.org)) : id; };
// Понятное описание одного действия журнала
function describe(e) {
  const d = e.d || '';
  if (e.a === 'view') return t('views')[d] || d;
  if (e.a === 'card' || e.a === 'point') return oppTitle(d);
  if (e.a === 'apply_wa' || e.a === 'apply_copy' || e.a === 'apply_hh' || e.a === 'apply_src' || e.a === 'apply_demo') { const [id, code] = d.split(' '); return oppTitle(id) + (code ? ' · ' + code : ''); }
  if (e.a === 'open_hh' || e.a === 'open_src') return oppTitle(d);
  if (e.a === 'test') return describeTest(d);
  if (e.a === 'district') return DISTRICTS[d] ? L(DISTRICTS[d]) : d;
  if (e.a === 'filter') {
    const [where, k] = d.split(':');
    const name = k === 'all' ? t('all') : GROUPS[k] ? L(GROUPS[k]) : TYPES[k] ? L(TYPES[k]) : k;
    return (where === 'map' ? t('navMap') : t('navList')) + ': ' + name;
  }
  if (e.a === 'quiz') {
    const [k, v] = d.split('=');
    if (k === 'dirs') return (v || '').split(',').map((x) => (DIRS[x] ? L(DIRS[x]) : x)).join(', ');
    const map = { goal: 'a2', exp: 'a3', sched: 'a4', edu: 'a5', skills: 'a7', traits: 'a8', langs: 'a9' }[k];
    if (map && v) return (v || '').split(',').map((x) => t(map)[x] || x).join(', ');
    return d;
  }
  if (e.a === 'status') {
    const [code, st] = d.split(':');
    if (st && st.startsWith('offer=')) return code + ' · ' + t('liked') + ' ' + (st.endsWith('yes') ? t('yes') : t('no'));
    return code + ' · ' + (t('st')[st] || st);
  }
  if (e.a === 'lang') return d === 'kk' ? 'Қазақша' : 'Русский';
  return d;
}
function reportData() {
  const sets = [myData()].concat(imported.filter((x) => x.device !== S.did));
  return { sets, st: calcStats(sets) };
}
function vReport() {
  const { sets, st } = reportData();
  const period = st.first ? fmtTime(st.first) + ' — ' + fmtTime(st.last) : '—';
  const funnel = [['fOpened', st.opened], ['fHh', st.toHh], ['fApplied', st.applied], ['fInvited', st.invited], ['fDone', st.done], ['fOffer', st.offers]];
  const fmax = Math.max(1, ...funnel.map((f) => f[1]));
  const acts = Object.entries(st.byAction).sort((x, y) => y[1] - x[1]);
  const top = Object.entries(st.cards).sort((x, y) => y[1] - x[1]).slice(0, 5);
  const days = Object.entries(st.byDay).sort((x, y) => (x[0] < y[0] ? 1 : -1)).slice(0, 7);
  const row = (cells) => `<tr>${cells.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`;
  const tbl = (head, rows) => `<div class="scroll"><table class="rtab"><thead>${`<tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>`}</thead><tbody>${rows.map(row).join('')}</tbody></table></div>`;
  return `<div class="box report" id="report">
    <h3>${esc(t('repTitle'))}</h3>
    <p>${esc(t('repText'))}</p>
    ${imported.length ? `<p class="note ok">${esc(t('repImported', { n: imported.length }))} <button type="button" class="link" id="rclear">${esc(t('repClear'))}</button></p>` : ''}
    <div class="kpis">
      <div><b>${st.events}</b><span>${esc(t('repEvents'))}</span></div>
      <div><b>${st.sessions}</b><span>${esc(t('repSessions'))}</span></div>
      <div><b>${st.devices}</b><span>${esc(t('repDevices'))}</span></div>
      <div class="hl"><b>${st.invited}</b><span>${esc(t('fInvited'))}</span></div>
    </div>
    <p class="muted small">${esc(t('repPeriod'))}: ${esc(period)}</p>
    <h4>${esc(t('repFunnel'))}</h4>
    <div class="funnel">${funnel.map(([k, n]) => `<div class="frow"><span>${esc(t(k))}</span><div class="fbar"><i style="width:${Math.round((n / fmax) * 100)}%"></i></div><b>${n}</b></div>`).join('')}</div>
    ${st.events ? `
    <h4>${esc(t('repByAction'))}</h4>${tbl([t('thAction'), t('thCount')], acts.map(([k, n]) => [t('act')[k] || k, n]))}
    ${top.length ? `<h4>${esc(t('repTop'))}</h4>${tbl([t('thTitle'), t('thCount')], top.map(([id, n]) => [oppTitle(id), n]))}` : ''}
    <h4>${esc(t('repByDay'))}</h4>${tbl([t('thDate'), t('thCount')], days.map(([d, n]) => [d.split('-').reverse().join('.'), n]))}
    ` : `<p class="muted">${esc(t('repEmpty'))}</p>`}
    ${st.tests.length ? `<h4>${esc(t('tRepTitle'))}</h4>
      <p>${esc(t('tRepSus', { sus: st.susAvg, n: st.tests.length }))}</p>
      ${tbl([t('tThTask'), t('tThOk'), t('tThTime')], testSummary(st).map((r) => r))}` : ''}
    <div class="btns">
      <button type="button" class="btn" id="rword">${esc(t('repWord'))}</button>
      <button type="button" class="btn ghost dark" id="rjson">${esc(t('repJson'))}</button>
      <label class="btn ghost dark upl">${esc(t('repUpload'))}<input type="file" id="rfile" accept=".json,application/json" multiple></label>
      <button type="button" class="btn ghost dark" id="rcopy">${esc(t('repCopy'))}</button>
    </div>
    <p class="muted small">${esc(t('repPy'))}</p>
  </div>`;
}
// Содержимое отчёта Word: только общая статистика, без действий отдельных устройств и участников
function reportBlocks() {
  const { sets, st } = reportData();
  const multi = sets.length > 1;
  const blocks = [
    { h1: t('docTitle', { townIn: townIn() }) },
    { muted: t('docMade', { date: fmtTime(Date.now()), n: st.devices }) },
    { h2: t('repTitle') },
    { table: { head: [t('thMetric'), t('thValue')], widths: [0.6, 0.4], rows: [
      [t('repPeriod'), st.first ? fmtTime(st.first) + ' — ' + fmtTime(st.last) : '—'],
      [t('repEvents'), String(st.events)], [t('repSessions'), String(st.sessions)], [t('repDevices'), String(st.devices)]] } },
    { h2: t('repFunnel') },
    { table: { head: [t('thStep'), t('thCount'), t('thShare')], widths: [0.5, 0.25, 0.25], rows: [
      ['fOpened', st.opened], ['fHh', st.toHh], ['fApplied', st.applied], ['fInvited', st.invited], ['fDone', st.done], ['fOffer', st.offers]].map(([k, n]) => [t(k), String(n), st.opened ? Math.round(n * 100 / st.opened) + '%' : '—']) } },
    { p: t('metricText') },
    { h2: t('repByAction') },
    { table: { head: [t('thAction'), t('thCount')], widths: [0.7, 0.3], rows: Object.entries(st.byAction).sort((x, y) => y[1] - x[1]).map(([k, n]) => [t('act')[k] || k, String(n)]) } },
    { h2: t('repTop') },
    { table: { head: [t('thTitle'), t('thCount')], widths: [0.8, 0.2], rows: Object.entries(st.cards).sort((x, y) => y[1] - x[1]).slice(0, 10).map(([id, n]) => [oppTitle(id), String(n)]) } },
    { h2: t('repByDay') },
    { table: { head: [t('thDate'), t('thCount')], widths: [0.5, 0.5], rows: Object.entries(st.byDay).sort().map(([d, n]) => [d.split('-').reverse().join('.'), String(n)]) } },
    ...(st.tests.length ? [{ h2: t('tRepTitle') }, { p: t('tRepSus', { sus: st.susAvg, n: st.tests.length }) },
      { table: { head: [t('tThTask'), t('tThOk'), t('tThTime')], widths: [0.5, 0.25, 0.25], rows: testSummary(st) } }] : []),
    { muted: t('privText') }
  ];
  return blocks.filter((b) => !b.table || b.table.rows.length);
}
function reportText() {
  return reportBlocks().map((b) => b.h1 || b.h2 || b.p || b.muted || (b.table ? [b.table.head].concat(b.table.rows).map((r) => r.join(' | ')).join('\n') : '')).join('\n\n');
}
// Сохранение файла: в Claude через capability downloads, на обычном хостинге — обычной ссылкой
const dlReady = (window.claude && typeof window.claude.use === 'function')
  ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null);
async function saveFile(filename, data, mime) {
  const dl = await Promise.race([dlReady, new Promise((r) => setTimeout(() => r(null), 1500))]);
  if (dl) {
    try { await dl.save({ filename, data }); toast(t('repSaved')); }
    catch (e) { toast(e && e.code === 'declined' ? t('repDeclined') : t('repNoDl')); }
    return;
  }
  try {
    const url = URL.createObjectURL(new Blob([data], { type: mime }));
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch (e) { toast(t('repNoDl')); }
}
const stamp = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
function bindReport() {
  $('#rword').addEventListener('click', () => {
    logEv('export', 'docx');
    saveFile('youthera-report-' + stamp() + '.docx', makeDocx(reportBlocks()), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  });
  $('#rjson').addEventListener('click', () => {
    logEv('export', 'json');
    saveFile('youthera-data-' + S.did + '-' + stamp() + '.json', JSON.stringify(myData(), null, 1), 'application/json');
  });
  $('#rcopy').addEventListener('click', () => copy(reportText()));
  $('#rfile').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    let ok = 0;
    for (const f of files) {
      try {
        const d = JSON.parse(await f.text());
        if (!d || d.app !== 'youthera' || !Array.isArray(d.log)) throw new Error('bad');
        imported = imported.filter((x) => x.device !== d.device).concat([{ device: String(d.device || f.name).slice(0, 20), log: d.log, apps: Array.isArray(d.apps) ? d.apps : [], tests: Array.isArray(d.tests) ? d.tests : [] }]);
        ok++;
      } catch (err) { toast(t('repBad', { f: f.name })); }
    }
    if (ok) { logEv('import', ok + ' file(s)'); toast(t('repDone', { n: ok })); render(); $('#report').scrollIntoView(); }
  });
  const rc = $('#rclear');
  if (rc) rc.addEventListener('click', () => { imported = []; render(); $('#report').scrollIntoView(); });
}

/* ---------- Режим проверки удобства ----------
   Для тестов с людьми из сегмента (критерий «Удобство»): три задачи с таймером.
   Задача засчитывается сама, когда в журнале появляется нужное действие.
   Потом опросник SUS из 10 вопросов. Имён и телефонов не спрашиваем. */
const TASKS = ['find', 'apply', 'status'];
const TASK_DONE = {
  find: (e, run) => e.a === 'card' && run.quizDone,
  apply: (e) => e.a === 'apply_wa' || e.a === 'apply_copy' || e.a === 'apply_hh' || e.a === 'apply_src' || e.a === 'apply_demo',
  status: (e) => e.a === 'status' && /:(confirmed|done|declined)$/.test(e.d) // любой ответ работодателя, и «нет ответа» тоже
};
let tick = null;
function testHook(e) {
  const run = S.run;
  if (!run || run.phase !== 'run') return;
  if (e.a === 'quiz_done') run.quizDone = true;
  if (TASK_DONE[TASKS[run.step]](e, run)) finishTask(true);
}
function finishTask(ok) {
  const run = S.run;
  const k = TASKS[run.step];
  const sec = Math.max(1, Math.round((Date.now() - run.t0) / 1000));
  run.tasks.push({ k, ok, sec });
  run.step++;
  run.phase = run.step >= TASKS.length ? 'sus' : 'ready';
  save();
  logEv('test', run.id + ':' + k + '=' + (ok ? 'ok' : 'fail') + ':' + sec);
  toast(t(ok ? 'tOk' : 'tFail', { s: sec }));
  drawTestBar();
  if (run.phase === 'sus') location.hash = 'test';
}
const clock = (sec) => Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
function drawTestBar() {
  const bar = $('#testbar');
  const run = S.run;
  clearInterval(tick);
  tick = null;
  const on = !!(run && (run.phase === 'ready' || run.phase === 'run'));
  bar.hidden = !on;
  document.body.classList.toggle('testing', on);
  if (!on) { bar.innerHTML = ''; return; }
  const k = TASKS[run.step];
  const head = esc(t('tTask', { n: run.step + 1, of: TASKS.length, id: run.id }));
  if (run.phase === 'ready') {
    bar.innerHTML = `<div class="tb-text"><b>${head}</b><p>${esc(t('tk')[k])}</p></div><button type="button" class="btn" id="tgo">${esc(t('tGo'))}</button>`;
  } else {
    bar.innerHTML = `<div class="tb-text"><b>${head} · <span id="tclock">0:00</span></b><p>${esc(t('tk')[k])}</p></div><button type="button" class="btn ghost dark" id="tfail">${esc(t('tGiveUp'))}</button>`;
    const upd = () => { const c = $('#tclock'); if (c) c.textContent = clock(Math.round((Date.now() - run.t0) / 1000)); };
    upd();
    tick = setInterval(upd, 1000);
  }
}
$('#testbar').addEventListener('click', (e) => {
  const run = S.run;
  if (!run) return;
  if (e.target.closest('#tgo')) {
    run.phase = 'run';
    run.t0 = Date.now();
    run.quizDone = false;
    save();
    logEv('test', run.id + ':' + TASKS[run.step] + '=start');
    drawTestBar();
    if (TASKS[run.step] === 'find') { cleanSlate(); if (location.hash === '#quiz') render(); else location.hash = 'quiz'; }
  } else if (e.target.closest('#tfail')) finishTask(false);
});
// Каждый участник начинает с чистого листа: ответы теста и отклики прошлого человека
// убираются на время проверки и возвращаются после неё (тестовые отклики не попадают в метрику)
function cleanSlate() {
  qi = 0;
  draft = JSON.parse(JSON.stringify(PROFILE0)); // все 10 вопросов, включая навыки, качества и языки
  mapGroup = 'all'; mapDist = null; mapSel = null;
  filter = 'all'; query = ''; pathDir = null;
  form = { name: '', when: 'any', phone: '', code: '', opp: '' };
}
function endRun() {
  const run = S.run;
  if (run && run.stash) { S.profile = run.stash.profile; S.apps = run.stash.apps; }
  S.run = null;
  draft = null;
  save();
  updateBadge();
  drawTestBar();
}
// SUS: нечётные вопросы (оценка − 1), чётные (5 − оценка), сумма × 2,5 → от 0 до 100
function susScore(ans) {
  return ans.reduce((sum, v, i) => sum + (i % 2 === 0 ? v - 1 : 5 - v), 0) * 2.5;
}
let susAns = [];
function describeTest(d) {
  const [id, rest] = d.split(':');
  if (!rest) return id;
  if (rest.startsWith('sus=')) return id + ' · SUS ' + rest.slice(4);
  if (rest === 'begin') return id + ' · ' + t('tBegin');
  if (rest === 'stop') return id + ' · ' + t('tStopped');
  const [k, v] = rest.split('=');
  const name = (t('tkShort')[k] || k);
  if (v === 'start') return id + ' · ' + name + ': ' + t('tStarted');
  const [res, sec] = (v || '').split(':');
  return id + ' · ' + name + ': ' + (res === 'ok' ? '✓' : '✗') + ' ' + clock(+sec || 0);
}
const testCell = (x) => (x ? (x.ok ? '✓ ' : '✗ ') + clock(x.sec) : '—');
function testHead(multi) {
  return [t('tThWho')].concat(multi ? [t('thDevice')] : [], TASKS.map((k) => t('tkShort')[k]), ['SUS']);
}
function testRow(x, multi) {
  return [x.id].concat(multi ? [x.device === S.did ? t('repThis') : x.device] : [], TASKS.map((k) => testCell((x.tasks || []).find((y) => y.k === k))), [x.sus == null ? '—' : String(x.sus)]);
}
// Успешность и среднее время по каждой задаче
function testSummary(st) {
  return TASKS.map((k) => {
    const all = st.tests.map((x) => (x.tasks || []).find((y) => y.k === k)).filter(Boolean);
    const ok = all.filter((y) => y.ok);
    const avg = ok.length ? Math.round(ok.reduce((a, y) => a + y.sec, 0) / ok.length) : 0;
    return [t('tk')[k], ok.length + ' / ' + all.length, ok.length ? clock(avg) : '—'];
  });
}
function vTest() {
  const run = S.run;
  if (run && run.phase === 'sus') {
    const qs = t('susQ').map((q, i) => `<div class="susq"><p><b>${i + 1}.</b> ${esc(q)}</p><div class="chips sus" data-q="${i}">${[1, 2, 3, 4, 5].map((v) => `<button type="button" class="chip${susAns[i] === v ? ' on' : ''}" data-v="${v}">${v}</button>`).join('')}</div></div>`).join('');
    return `<section class="wrap more test">
      <h2>${esc(t('susTitle'))}</h2>
      <p>${esc(t('susText'))}</p>
      <p class="muted small">${esc(t('susScale'))}</p>
      <div class="box">${qs}
        <label for="tnote">${esc(t('susNote'))}</label>
        <textarea id="tnote" maxlength="300" rows="3" placeholder="${esc(t('susNotePh'))}"></textarea>
        <button type="button" class="btn" id="tsave" ${susAns.filter(Boolean).length === 10 ? '' : 'disabled'}>${esc(t('susSave'))}</button>
      </div>
    </section>`;
  }
  // Только общая статистика по всем проверкам, без результатов отдельных участников
  const sus = S.tests.map((x) => x.sus).filter((v) => typeof v === 'number');
  const active = run && (run.phase === 'ready' || run.phase === 'run');
  const last = S.tests[S.tests.length - 1];
  return `<section class="wrap more test">
    <h2>${esc(t('tTitle'))}</h2>
    <p>${esc(t('tText'))}</p>
    <ol class="steps">${TASKS.map((k, i) => `<li><b>${i + 1}</b>${esc(t('tk')[k])}</li>`).join('')}</ol>
    <ul class="ticks">${t('tRules').map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
    <div class="btns">
      ${active ? `<button type="button" class="btn danger" id="tstop">${esc(t('tStop', { id: run.id }))}</button>` : `<button type="button" class="btn" id="tstart">${esc(t('tStart', { id: 'T' + (S.tests.length + 1) }))}</button>`}
      <a class="btn ghost dark" href="#report">${esc(t('tToReport'))}</a>
    </div>
    ${sus.length ? `<h3>${esc(t('tRepTitle'))}</h3><p>${esc(t('tRepSus', { sus: Math.round(sus.reduce((a, b) => a + b, 0) / sus.length), n: sus.length }))}</p><div class="scroll"><table class="rtab"><thead><tr>${[t('tThTask'), t('tThOk'), t('tThTime')].map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${testSummary({ tests: S.tests }).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
  </section>`;
}
function bindTest() {
  const st = $('#tstart');
  if (st) st.addEventListener('click', () => {
    const stash = S.run && S.run.stash ? S.run.stash : { profile: S.profile, apps: S.apps };
    S.run = { id: 'T' + (S.tests.length + 1), ts: Date.now(), step: 0, phase: 'ready', tasks: [], stash };
    S.profile = null;
    S.apps = [];
    susAns = [];
    cleanSlate();
    save();
    updateBadge();
    logEv('test', S.run.id + ':begin');
    drawTestBar();
    location.hash = 'map';
  });
  const sp = $('#tstop');
  if (sp) sp.addEventListener('click', () => {
    logEv('test', S.run.id + ':stop');
    endRun();
    render();
  });
  document.querySelectorAll('.chips.sus').forEach((box) => box.addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    susAns[+box.dataset.q] = +b.dataset.v;
    box.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b));
    $('#tsave').disabled = susAns.filter(Boolean).length !== 10;
  }));
  const sv = $('#tsave');
  if (sv) sv.addEventListener('click', () => {
    if (susAns.filter(Boolean).length !== 10) return;
    const run = S.run;
    const sus = susScore(susAns.slice(0, 10));
    const note = $('#tnote').value.trim().replace(/\s+/g, ' ').slice(0, 300);
    S.tests.push({ id: run.id, ts: run.ts, tasks: run.tasks, sus, ans: susAns.slice(0, 10), note, lang: S.lang });
    susAns = [];
    endRun();
    logEv('test', run.id + ':sus=' + sus);
    render();
    window.scrollTo(0, 0);
  });
}

/* ---------- О данных и безопасности ---------- */
function vAbout() {
  const hh = OPPS.filter(isHh).length;
  const other = OPPS.filter((o) => o.src && !isHh(o)).length;
  const list = (arr) => `<ul class="ticks">${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  return `<section class="wrap more about">
    <h2>${esc(t('abTitle'))}</h2>
    <div class="box"><h3>${esc(t('abDataT'))}</h3>${list(t('abData').map((x) => x.split('{n}').join(hh).split('{date}').join(CONFIG.dataDate)).concat(other ? [t('abDataOther', { m: other, date: CONFIG.dataDate })] : []).concat(CONFIG.auto ? [t('abAuto', { date: CONFIG.dataDate })] : []))}
      <p class="links"><a class="link" target="_blank" rel="noopener" href="https://karaganda.hh.kz/vacancies/rabochie/bez_opyta_raboty">karaganda.hh.kz</a><a class="link" target="_blank" rel="noopener" href="https://zarplata.kz/">zarplata.kz</a><a class="link" target="_blank" rel="noopener" href="https://knopka.kz/">knopka.kz</a><a class="link" target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a></p></div>
    <div class="box"><h3>${esc(t('abApproxT'))}</h3>${list(t('abApprox'))}</div>
    <div class="box"><h3>${esc(t('abStoreT'))}</h3>${list(t('abStore'))}</div>
    <div class="box"><h3>${esc(t('abCheckT'))}</h3>${list(t('abCheck'))}</div>
    <div class="box"><h3>${esc(t('abSafeT'))}</h3>${list(t('abSafe'))}</div>
    <div class="box"><h3>${esc(t('abComplainT'))}</h3><p>${esc(t('abComplain'))}</p></div>
  </section>`;
}

/* Инструкция для пользователя: кнопка «?» в шапке рядом с языком и темой */
function vHelp() {
  const steps = t('hlSteps').map((x, i) => `<li><b>${i + 1}. ${esc(x[0])}</b><p>${esc(x[1])}</p></li>`).join('');
  return `<section class="wrap more help">
    <h2>${esc(t('hlTitle'))}</h2>
    <p class="muted">${esc(t('hlIntro'))}</p>
    <ol class="hsteps">${steps}</ol>
    <div class="btns"><a class="btn" href="#quiz">${esc(t('hlGo'))}</a><a class="btn ghost dark" href="#about">${esc(t('abTitle'))}</a></div>
  </section>`;
}

/* ---------- Роутер ---------- */
function staticTexts() {
  document.documentElement.lang = S.lang === 'kk' ? 'kk' : 'ru';
  document.title = t('brand') + ' · ' + town();
  $('#brand').textContent = t('brand');
  $('#lang').textContent = t('langName');
  $('#help').setAttribute('aria-label', t('hlBtn')); $('#help').title = t('hlBtn');
  $('#demo').textContent = t('testData', { date: CONFIG.dataDate });
  $('#net').textContent = t('offline');
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
}
function updateBadge() {
  const n = S.apps.filter((a) => a.status === 'sent').length;
  const b = $('#badge');
  b.hidden = !n;
  b.textContent = n;
}
function route() {
  const h = location.hash.replace('#', '') || 'map';
  if (h.startsWith('opp-')) return { name: 'opp', id: h.slice(4) };
  if (h === 'report') return { name: 'more' };
  return { name: ['map', 'quiz', 'list', 'apps', 'path', 'more', 'test', 'about', 'help'].includes(h) ? h : 'map' };
}
let lastRoute = '';
let backTo = '#map';      // последний экран, не карточка вакансии
let goingBack = false;    // нажали «Назад»: вернуть прокрутку
const scrollAt = {};      // где был экран, когда с него ушли
function render() {
  const prevY = window.scrollY;
  const r = route();
  $('#toast').classList.remove('show');
  let html;
  if (r.name === 'opp') html = vOpp(r.id);
  else html = { map: vMap, quiz: vQuiz, list: vList, apps: vApps, path: vPath, more: vMore, test: vTest, about: vAbout, help: vHelp }[r.name]();
  if (html === null) { location.hash = 'map'; return; }
  view.innerHTML = html;
  $('#demo').hidden = r.name === 'map';
  if (r.name === 'map') bindMap();
  if (r.name === 'quiz') bindQuiz();
  if (r.name === 'list') bindList();
  if (r.name === 'opp') { bindOpp(r.id); bindAiPrep(r.id); }
  if (r.name === 'apps') bindApps();
  if (r.name === 'path') bindPath();
  if (r.name === 'more') bindMore();
  if (r.name === 'test') bindTest();
  if (r.name === 'help') logEv('help', '');
  document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.r === r.name || (r.name === 'opp' && a.dataset.r === 'map') || ((r.name === 'test' || r.name === 'about') && a.dataset.r === 'more')));
  const key = location.hash;
  if (key !== lastRoute) {
    if (lastRoute && !lastRoute.startsWith('#opp-')) scrollAt[lastRoute] = prevY;
    if (r.name !== 'opp') backTo = key || '#map';
    window.scrollTo(0, goingBack ? (scrollAt[key] || 0) : 0);
    goingBack = false;
    lastRoute = key;
    if (r.name === 'opp') logEv('card', r.id);
    else logEv('view', r.name);
    if (key === '#report') { const box = $('#report'); if (box) box.scrollIntoView(); }
  }
  if (r.name !== 'more') wipeArmed = false;
  const fab = $('#aiFab');
  if (fab && !ai.open) fab.hidden = aiHideHere();
}

/* ---------- Тема: светлая / тёмная ----------
   Пока пользователь не выбрал, тема как в системе телефона. Выбор хранится на телефоне. */
function isDark() {
  const set = document.documentElement.dataset.theme;
  if (set === 'dark' || set === 'light') return set === 'dark';
  return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
}
function applyTheme() {
  if (S.theme === 'dark' || S.theme === 'light') document.documentElement.dataset.theme = S.theme;
  const dark = isDark();
  document.documentElement.classList.toggle('is-dark', dark);
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = dark ? '#0a0e15' : '#f5f7fb';
  const b = $('#theme');
  b.setAttribute('aria-label', t(dark ? 'themeLight' : 'themeDark'));
  b.title = b.getAttribute('aria-label');
}
$('#theme').addEventListener('click', () => {
  S.theme = isDark() ? 'light' : 'dark';
  logEv('theme', S.theme);
  save();
  applyTheme();
});
if (window.matchMedia) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  if (mq.addEventListener) mq.addEventListener('change', applyTheme);
}

/* ---------- Мини-резюме под вакансию ----------
   ИИ вызывается только по кнопке (экономим бесплатный лимит). Готовое резюме хранится на телефоне (S.cv),
   повторно не запрашивается. Если ИИ недоступен — резюме собирается по шаблону из ответов теста. */
const hasCv = (p) => !!(p && (p.edu || p.spec || (p.skills || []).length || (p.traits || []).length || p.extra));
function cvProfileText(p) {
  const ru = (k, v) => (T.ru[k] || {})[v] || v;
  return [
    'Образование: ' + (p.edu ? ru('a5', p.edu) : 'не указано') + (p.spec ? ', специальность: ' + p.spec : ''),
    'Опыт работы: ' + (p.exp === 'some' ? 'есть опыт или практика' : 'нет'),
    'Интересы: ' + (p.dirs || []).map((x) => DIRS[x] ? DIRS[x].ru : x).join(', '),
    'Навыки: ' + ((p.skills || []).map((x) => ru('a7', x)).join(', ') || 'не указаны'),
    'Сильные стороны: ' + ((p.traits || []).map((x) => ru('a8', x)).join(', ') || 'не указаны'),
    'Языки: ' + ((p.langs || []).map((x) => ru('a9', x)).join(', ') || 'не указаны'),
    'Опыт вне работы: ' + (p.extra || 'нет'),
    'График: ' + ru('a4', p.sched || 'full')
  ].join('\n').slice(0, 700);
}
function cvLocal(o, p) {
  const L2 = t('cvL');
  const offer = [...(p.skills || []), ...(p.traits || [])].map((k) => t('cvOffer')[k]).filter(Boolean).slice(0, 4);
  const lines = [
    `${L2.about}: ${p.edu ? t('cvEdu')[p.edu] : ''}${p.spec ? ' (' + p.spec + ')' : ''}${p.edu || p.spec ? '. ' : ''}${t('expMsg')[p.exp || 'none']}.`,
    offer.length ? `${L2.offer}: ${offer.join(', ')}.` : '',
    (p.langs || []).length ? `${L2.langs}: ${p.langs.map((x) => t('a9')[x]).join(', ')}.` : '',
    p.extra ? `${L2.extra}: ${p.extra}.` : '',
    `${L2.why}: «${L(o.title)}», ${o.company || L(o.org)}.`
  ];
  return lines.filter(Boolean).join('\n');
}
function vCv(o) {
  const p = S.profile;
  const c = (S.cv || {})[o.id];
  let body;
  if (!hasCv(p)) body = `<p>${esc(t('cvNeedQuiz'))}</p><a class="btn ghost dark" href="#quiz">${esc(t('cvQuiz'))}</a>`;
  else body = `${c ? `<p class="msg cvtext" id="cvText">${esc(c.text)}</p>${c.local ? `<p class="muted small">${esc(t('cvLocal'))}</p>` : ''}
      <label class="check"><input type="checkbox" id="cvAdd"${form.cvAdd !== false ? ' checked' : ''}> ${esc(t('cvAdd'))}</label>
      <div class="btns"><button type="button" class="btn ghost dark" id="cvCopy">${esc(t('cvCopy'))}</button><button type="button" class="btn ghost dark" id="cvGo">${esc(t('cvAgain'))}</button></div>
      <p class="muted small">${esc(t('cvNote'))}</p>`
    : `<button type="button" class="btn ai-prep" id="cvGo"><svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/></svg>${esc(t('cvBtn'))}</button>`}`;
  return `<div class="box cv" id="cv"><h3>${esc(t('cvTitle'))}</h3><p class="muted small">${esc(t('cvLead'))}</p>${body}</div>`;
}
async function makeCv(o) {
  const p = S.profile;
  const btn = $('#cvGo');
  if (btn) { btn.disabled = true; btn.lastChild.textContent = t('cvWait'); }
  logEv('cv_ask', o.id);
  let text = '', local = false;
  if (CONFIG.aiUrl && navigator.onLine !== false) {
    for (let i = 0; i < 2 && !text; i++) {
      try {
        const ctl = window.AbortController ? new AbortController() : null;
        const timer = setTimeout(() => ctl && ctl.abort(), 60000);
        const r = await fetch(CONFIG.aiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl ? ctl.signal : undefined,
          body: JSON.stringify({ mode: 'resume', id: o.id, lang: S.lang, profile: cvProfileText(p), q: 'Составь мини-резюме для отклика на эту вакансию' }) });
        const d = await r.json().catch(() => ({}));
        clearTimeout(timer);
        if (r.ok && d.answer) text = d.answer.replace(/\[([a-z]\d{2})\]/g, '').replace(/\*\*/g, '').trim();
        else if (r.status < 500) break;
      } catch (e) {}
    }
  }
  if (!text) { text = cvLocal(o, p); local = true; logEv('cv_local', o.id); } else logEv('cv_ok', o.id);
  S.cv = S.cv || {};
  S.cv[o.id] = { text, local, ts: Date.now() };
  const keys = Object.keys(S.cv);
  if (keys.length > 20) delete S.cv[keys.sort((a, b) => S.cv[a].ts - S.cv[b].ts)[0]];
  save();
  if (route().id === o.id) { const y = window.scrollY; render(); window.scrollTo(0, y); }
}
function bindCv(o, update) {
  const go = $('#cvGo');
  if (go) go.addEventListener('click', () => makeCv(o));
  const add = $('#cvAdd');
  if (add) add.addEventListener('change', () => { form.cvAdd = add.checked; update(); });
  const cp = $('#cvCopy');
  if (cp) cp.addEventListener('click', () => { copy(S.cv[o.id].text); logEv('cv_copy', o.id); });
}

/* ---------- ИИ-помощник (чат) ----------
   Вопрос уходит в Cloudflare Worker (CONFIG.aiUrl), он отвечает по вакансиям сайта.
   Переписка живёт только в памяти страницы и пропадает при закрытии. В журнал пишем только факт вопроса, без текста. */
const ai = { open: false, busy: false, msgs: [] };
function aiFormat(text) {
  let h = esc(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
  return h.replace(/\[([a-z]\d{2})\]/g, (m, id) => {
    const o = OPPS.find((x) => x.id === id);
    return o ? `<a class="ai-opp" href="#opp-${id}">${esc(L(o.title))}</a>` : '';
  });
}
function aiDraw() {
  const box = $('#aiLog');
  if (!box) return;
  const hello = `<p class="ai-m bot">${esc(t(aiCtx() ? 'aiHelloP' : 'aiHello'))}</p>`;
  const chips = ai.msgs.length ? '' : `<div class="chips ai-chips">${aiChipList().map((c, i) => `<button type="button" class="chip" data-aq="${i}">${esc(c)}</button>`).join('')}</div>`;
  box.innerHTML = hello + chips + ai.msgs.map((m) => `<p class="ai-m ${m.who}${m.err ? ' err' : ''}">${m.who === 'bot' && !m.err ? aiFormat(m.text) : esc(m.text)}</p>`).join('') +
    (ai.busy ? `<p class="ai-m bot wait">${esc(t('aiWait'))}</p>` : '');
  box.scrollTop = box.scrollHeight;
  $('#aiSend').disabled = ai.busy;
}
function aiTexts() {
  const f = $('#aiFab');
  if (!f) return;
  f.querySelector('span').textContent = t('aiFab');
  f.setAttribute('aria-label', t('aiFab'));
  $('#aiHead').textContent = t('aiTitle');
  $('#aiX').setAttribute('aria-label', t('aiClose'));
  $('#aiQ').placeholder = t('aiPh');
  $('#aiSend').setAttribute('aria-label', t('aiSend'));
  $('#aiNote').textContent = t('aiNote');
  aiDraw();
}
// На тесте и в режиме проверки кнопка чата не нужна и закрывает кнопки «Дальше» / «Пропустить»
const aiHideHere = () => ['quiz', 'test'].includes(route().name);
function aiToggle(open) {
  ai.open = open;
  $('#aiBox').hidden = !open;
  $('#aiFab').hidden = open || aiHideHere();
  document.body.classList.toggle('ai-on', open);
  if (open) { aiDraw(); logEv('ai_open'); setTimeout(() => $('#aiQ').focus(), 50); }
}
// Результаты теста для ИИ: коротко, без личных данных. Сервер принимает до 300 знаков, поэтому
// контекст сжат, а лучшие вакансии по тесту передаём кодами, например [m01].
const AI_RU = { goal: { job: 'работа', intern: 'стажировка', part: 'подработка', look: 'знакомство с компаниями' }, exp: { none: 'нет', some: 'есть' }, sched: { full: 'полный день', shift: 'смены/вахта', part: 'неполный день' } };
function aiCtx() {
  const p = S.profile;
  if (!p || !p.dirs || !p.dirs.length) return '';
  const top = OPPS.map((o) => ({ o, r: score(o, p) })).filter((x) => x.r.pct >= 50).sort((a, b) => b.r.s - a.r.s).slice(0, 5).map((x) => '[' + x.o.id + ']');
  return 'Мой тест: ' + p.dirs.map((d) => DIRS[d] ? DIRS[d].ru : d).join(', ') + '; цель ' + (AI_RU.goal[p.goal] || '-') + '; опыт ' + (AI_RU.exp[p.exp] || '-') +
    '; график ' + (AI_RU.sched[p.sched] || '-') + '.' + (top.length ? ' Лучшие по тесту: ' + top.join(' ') + '.' : '') + ' Вопрос: ';
}
const aiChipList = () => (S.profile && S.profile.dirs && S.profile.dirs.length ? [t('aiChipTest')] : []).concat(t('aiChips'));
async function aiAsk(q, vid) {
  q = String(q || '').trim().slice(0, 300);
  if (!q || ai.busy) return;
  if (!ai.open) aiToggle(true);
  ai.msgs.push({ who: 'me', text: q });
  if (navigator.onLine === false) { ai.msgs.push({ who: 'bot', err: true, text: t('aiOff') }); aiDraw(); return; }
  ai.busy = true;
  aiDraw();
  logEv('ai_ask', vid ? 'prep:' + vid : 'chat');
  // Длинный ответ (подготовка к собеседованию) может идти до минуты; при сбое сервера пробуем ещё раз.
  let fail = 'net';
  for (let i = 0; i < 2; i++) {
    const ctl = window.AbortController ? new AbortController() : null;
    const timer = setTimeout(() => ctl && ctl.abort(), 60000);
    try {
      const r = await fetch(CONFIG.aiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: vid ? q : (aiCtx() + q).slice(0, 300), lang: S.lang, id: vid || '' }), signal: ctl ? ctl.signal : undefined });
      const d = await r.json().catch(() => ({}));
      clearTimeout(timer);
      if (r.ok && d.answer) { ai.msgs.push({ who: 'bot', text: d.answer }); logEv('ai_ok', (d.ids || []).join(',')); fail = ''; break; }
      fail = r.status;
      if (r.status === 429 || r.status < 500) break;
    } catch (e) {
      clearTimeout(timer);
      fail = e && e.name === 'AbortError' ? 'timeout' : 'net';
      if (navigator.onLine === false) break;
    }
    if (i === 0) await new Promise((res) => setTimeout(res, 1500));
  }
  if (fail) {
    ai.msgs.push({ who: 'bot', err: true, text: t(fail === 429 ? 'aiBusy' : navigator.onLine === false ? 'aiOff' : 'aiErr') });
    logEv('ai_fail', fail);
  }
  ai.busy = false;
  aiDraw();
}
function aiInit() {
  if (!CONFIG.aiUrl) return;
  const fab = document.createElement('button');
  fab.id = 'aiFab'; fab.type = 'button'; fab.className = 'ai-fab';
  fab.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/><path d="M9 10.5h.01M12 10.5h.01M15 10.5h.01"/></svg><span></span>';
  const box = document.createElement('section');
  box.id = 'aiBox'; box.className = 'ai-box'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'aiHead');
  box.innerHTML = `<header class="ai-top"><b id="aiHead"></b><button type="button" class="ai-x" id="aiX">✕</button></header>
    <div class="ai-log" id="aiLog" aria-live="polite"></div>
    <p class="ai-note" id="aiNote"></p>
    <form class="ai-form" id="aiForm"><input id="aiQ" maxlength="300" autocomplete="off" enterkeyhint="send"><button class="btn" id="aiSend" type="submit"><svg viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6"/></svg></button></form>`;
  document.body.append(fab, box);
  fab.addEventListener('click', () => aiToggle(true));
  $('#aiX').addEventListener('click', () => aiToggle(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ai.open) aiToggle(false); });
  $('#aiForm').addEventListener('submit', (e) => { e.preventDefault(); const q = $('#aiQ').value; $('#aiQ').value = ''; aiAsk(q); });
  $('#aiLog').addEventListener('click', (e) => {
    const c = e.target.closest('[data-aq]');
    if (c) aiAsk(aiChipList()[+c.dataset.aq]);
    const a = e.target.closest('.ai-opp');
    if (a) { logEv('ai_link', a.getAttribute('href').slice(5)); if (window.innerWidth < 720) aiToggle(false); }
  });
  aiTexts();
}
function bindAiPrep(id) {
  const b = $('#aiprep');
  if (b) b.addEventListener('click', () => { ai.msgs = ai.msgs.slice(-10); aiAsk(t('aiPrepQ'), id); });
}

/* ---------- 5. Запуск ---------- */
$('#lang').addEventListener('click', () => {
  S.lang = S.lang === 'ru' ? 'kk' : 'ru';
  logEv('lang', S.lang);
  save();
  staticTexts();
  applyTheme();
  aiTexts();
  render();
});
window.addEventListener('hashchange', () => {
  if (location.hash === '#quiz' && route().name === 'quiz' && !draft) startQuiz();
  render();
});
const setNet = () => { $('#net').hidden = navigator.onLine !== false; };
window.addEventListener('online', setNet);
window.addEventListener('offline', setNet);

staticTexts();
applyTheme();
updateBadge();
setNet();
drawTestBar();
aiInit();
render();

/* Свежие вакансии: на GitHub Pages файл vacancies.json раз в день обновляет tools/hh_update.py
   через официальный API hh.ru. Если файла нет (например, внутри артефакта), остаётся срез из data.js. */
if (location.protocol !== 'file:') {
  fetch('vacancies.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d || !Array.isArray(d.items) || d.items.length < 5) return;
      const ok = (o) => o && o.id && TYPES[o.type] && DISTRICTS[o.dist] && Array.isArray(o.tags) && o.title && o.src;
      const fresh = d.items.filter(ok).map((o) => ({ ...o, tags: o.tags.filter((x) => DIRS[x]), sched: o.sched || ['full'], perks: o.perks || [] }));
      if (fresh.length < 5) return;
      const vid = (o) => ((o.src || '').match(/vacancy\/(\d+)/) || [])[1];
      const freshIds = new Set(fresh.map(vid));
      const applied = new Set((S.apps || []).map((a) => a.opp));
      // возможности не с hh остаются; старые вакансии остаются, только если на них уже есть отклик
      const keep = OPPS.filter((o) => !(o.src || '').includes('hh.kz') || (applied.has(o.id) && !freshIds.has(vid(o))));
      OPPS.splice(0, OPPS.length, ...keep, ...fresh);
      CONFIG.dataDate = d.date || CONFIG.dataDate;
      CONFIG.auto = true;
      render();
    })
    .catch(() => {});
}

// Офлайн-режим: работает на обычном хостинге (GitHub Pages и т.п.).
if ('serviceWorker' in navigator) {
  try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
}
}
