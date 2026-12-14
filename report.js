/* =========================================================
   ОТЧЁТ: подсчёт статистики и сборка файла Word (.docx)
   без сторонних библиотек.
   .docx — это zip-архив с XML-файлами внутри. Ниже:
   1. crc32 и zipStore — собирают zip (без сжатия)
   2. docx — превращает список блоков (заголовки, абзацы, таблицы) в .docx
   3. calcStats — считает статистику по журналу действий
   ========================================================= */

/* ---------- 1. Zip без сжатия ---------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
// files: [{ name: 'word/document.xml', text: '...' }] → Uint8Array
function zipStore(files) {
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  const d = new Date();
  const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  files.forEach((f) => {
    const name = enc.encode(f.name);
    const data = enc.encode(f.text);
    const crc = crc32(data);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x0800, true);
    head.setUint16(8, 0, true); head.setUint16(10, dosTime, true); head.setUint16(12, dosDate, true);
    head.setUint32(14, crc, true); head.setUint32(18, data.length, true); head.setUint32(22, data.length, true);
    head.setUint16(26, name.length, true); head.setUint16(28, 0, true);
    parts.push(new Uint8Array(head.buffer), name, data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true);
    cen.setUint16(8, 0x0800, true); cen.setUint16(10, 0, true); cen.setUint16(12, dosTime, true);
    cen.setUint16(14, dosDate, true); cen.setUint32(16, crc, true); cen.setUint32(20, data.length, true);
    cen.setUint32(24, data.length, true); cen.setUint16(28, name.length, true);
    cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + data.length;
  });
  const cenSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cenSize, true); end.setUint32(16, offset, true);
  const all = parts.concat(central, [new Uint8Array(end.buffer)]);
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let pos = 0;
  all.forEach((p) => { out.set(p, pos); pos += p.length; });
  return out;
}

/* ---------- 2. Word (.docx) ---------- */
const xmlEsc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
function run(text, o = {}) {
  const pr = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>' + (o.b ? '<w:b/>' : '') +
    (o.color ? `<w:color w:val="${o.color}"/>` : '') + `<w:sz w:val="${o.size || 21}"/>`;
  return `<w:r><w:rPr>${pr}</w:rPr><w:t xml:space="preserve">${xmlEsc(text)}</w:t></w:r>`;
}
function para(text, o = {}) {
  return `<w:p><w:pPr><w:spacing w:before="${o.before || 0}" w:after="${o.after == null ? 120 : o.after}"/></w:pPr>${run(text, o)}</w:p>`;
}
function table(head, rows, widths) {
  const total = 9638; // ширина текста страницы A4 с полями 2 см, в twips
  const w = widths || head.map(() => 1 / head.length);
  const cols = w.map((x) => Math.round(x * total));
  const border = (side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="C9D3E1"/>`;
  const cell = (text, i, isHead) => `<w:tc><w:tcPr><w:tcW w:w="${cols[i]}" w:type="dxa"/>${isHead ? '<w:shd w:val="clear" w:color="auto" w:fill="E6F0FA"/>' : ''}</w:tcPr>` +
    `<w:p><w:pPr><w:spacing w:before="40" w:after="40"/></w:pPr>${run(text, { b: isHead, size: 19 })}</w:p></w:tc>`;
  const tr = (cells, isHead) => `<w:tr>${isHead ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${cells.map((c, i) => cell(c, i, isHead)).join('')}</w:tr>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders>` +
    `<w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
    `<w:tblGrid>${cols.map((c) => `<w:gridCol w:w="${c}"/>`).join('')}</w:tblGrid>` +
    tr(head, true) + rows.map((r) => tr(r, false)).join('') + '</w:tbl>' + para('', { after: 120 });
}
// blocks: [{ h1 }, { h2 }, { p }, { muted }, { table: { head, rows, widths } }] → Uint8Array (.docx)
function makeDocx(blocks) {
  const body = blocks.map((b) => {
    if (b.h1) return para(b.h1, { b: true, size: 36, color: '0062B8', after: 80 });
    if (b.h2) return para(b.h2, { b: true, size: 26, before: 240, after: 100 });
    if (b.muted) return para(b.muted, { size: 18, color: '5B6678' });
    if (b.table) return table(b.table.head, b.table.rows, b.table.widths);
    return para(b.p || '');
  }).join('');
  const doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>';
  return zipStore([
    { name: '[Content_Types].xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>' },
    { name: '_rels/.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
    { name: 'word/document.xml', text: doc }
  ]);
}

/* ---------- 3. Статистика ----------
   datasets: [{ device, log: [{ ts, a, d }], apps: [...] }]
   Сессия = действия без перерыва дольше 30 минут. */
function calcStats(datasets) {
  const s = { devices: datasets.length, events: 0, sessions: 0, first: null, last: null, byAction: {}, byDay: {}, cards: {}, opened: 0, toHh: 0, applied: 0, sent: 0, invited: 0, done: 0, offers: 0, trail: [] };
  const dayKey = (ts) => { const d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  s.perDevice = [];
  s.tests = [];
  datasets.forEach((ds) => {
    const before = { events: s.events, sessions: s.sessions, applied: s.applied, invited: s.invited };
    const log = (ds.log || []).filter((e) => e && typeof e.ts === 'number' && typeof e.a === 'string').sort((x, y) => x.ts - y.ts);
    let prev = 0;
    // Воронка считает уникальные вакансии на устройстве: повторный клик, копирование + WhatsApp
    // по одной вакансии = один отклик. Поэтому доля не бывает больше 100%.
    const openedHere = new Set(); const toHhHere = new Set(); const appliedHere = new Set();
    log.forEach((e) => {
      s.events++;
      if (!prev || e.ts - prev > 30 * 60 * 1000) s.sessions++;
      prev = e.ts;
      if (s.first === null || e.ts < s.first) s.first = e.ts;
      if (s.last === null || e.ts > s.last) s.last = e.ts;
      s.byAction[e.a] = (s.byAction[e.a] || 0) + 1;
      const day = dayKey(e.ts);
      s.byDay[day] = (s.byDay[day] || 0) + 1;
      if (e.a === 'card') { s.cards[e.d] = (s.cards[e.d] || 0) + 1; openedHere.add(e.d); }
      const vid = String(e.d || '').split(' ')[0];
      if (e.a === 'open_hh' || e.a === 'open_src') toHhHere.add(vid);
      if (e.a === 'apply_wa' || e.a === 'apply_copy' || e.a === 'apply_hh' || e.a === 'apply_src' || e.a === 'apply_demo') { appliedHere.add(vid); openedHere.add(vid); }
      s.trail.push(Object.assign({ device: ds.device }, e));
    });
    toHhHere.forEach((v) => openedHere.add(v));
    s.opened += openedHere.size; s.toHh += toHhHere.size; s.applied += appliedHere.size;
    (ds.apps || []).forEach((a) => {
      s.sent++;
      if (a.status === 'confirmed' || a.status === 'done') s.invited++;
      if (a.status === 'done') s.done++;
      if (a.liked === true) s.offers++;
    });
    (ds.tests || []).forEach((x) => { if (x && Array.isArray(x.tasks)) s.tests.push(Object.assign({ device: ds.device }, x)); });
    s.perDevice.push({ device: ds.device, events: s.events - before.events, sessions: s.sessions - before.sessions, applied: s.applied - before.applied, invited: s.invited - before.invited });
  });
  s.trail.sort((x, y) => y.ts - x.ts);
  const sus = s.tests.filter((x) => typeof x.sus === 'number');
  s.susAvg = sus.length ? Math.round(sus.reduce((a, x) => a + x.sus, 0) / sus.length * 10) / 10 : '—';
  return s;
}
