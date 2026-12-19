// ==UserScript==
// @name         أداة تحضير الطلاب الذكية - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      63.6
// @description  تحضير الطلاب آلياً من منصة مدرستي: جدول أسبوعي (5 أعمدة)، تنفيذ في الخلفية، استيراد الطلاب، استبعاد الغائبين، ودعم نافذة سبب التأخير، مع فحص لحظي لحالة التحضير الفعلية (حفظ / إرسال للموافقة / عودة).
// @author       عبد الرحمن الثقفي
// @match        *://*.madrasati.sa/*
// @updateURL    https://althagafi993.github.io/smart-attendance/smart-attendance.user.js
// @downloadURL  https://althagafi993.github.io/smart-attendance/smart-attendance.user.js
// @match        *://madrasati.sa/*
// @run-at       document-idle
// @noframes
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  if (window.top !== window.self) return;

  const HOST_ID = 'sa-v63-host';
  document.querySelectorAll('[id^="sa-v"]:not(#' + HOST_ID + ')').forEach(el => el.remove()); // واجهات الإصدارات القديمة
  if (document.getElementById(HOST_ID)) return;
  // تنظيف حالات الإصدارات القديمة المخزنة (كانت سبب ظهور «محضرة» بشكل خاطئ)
  try { Object.keys(localStorage).filter(k => /^sa(?!63_)\d+_/.test(k)).forEach(k => localStorage.removeItem(k)); } catch (e) {}
  try { Object.keys(sessionStorage).filter(k => /^sa(?!63_)\d+_/.test(k)).forEach(k => sessionStorage.removeItem(k)); } catch (e) {}

  /* ───────────── أدوات عامة ───────────── */
  const WEEK_DAYS = [
    { key: 'الأحد',    match: ['الأحد', 'الاحد'],       offset: 0 },
    { key: 'الاثنين',  match: ['الاثنين', 'الإثنين'],   offset: 1 },
    { key: 'الثلاثاء', match: ['الثلاثاء'],              offset: 2 },
    { key: 'الأربعاء', match: ['الأربعاء', 'الاربعاء'], offset: 3 },
    { key: 'الخميس',   match: ['الخميس'],                offset: 4 }
  ];
  const SUBJECTS = [
    'الرياضيات', 'لغتي', 'لغتي الخالدة', 'الكفايات اللغوية', 'الدراسات الأدبية', 'القرآن الكريم وتفسيره',
    'الدراسات الإسلامية', 'التوحيد', 'الفقه', 'الحديث', 'العلوم', 'الفيزياء', 'الكيمياء', 'الأحياء',
    'علم البيئة', 'علوم الأرض والفضاء', 'الدراسات الاجتماعية', 'التاريخ', 'الجغرافيا', 'التربية الوطنية',
    'اللغة الإنجليزية', 'المهارات الرقمية', 'تقنية رقمية', 'علم البيانات', 'الذكاء الاصطناعي', 'التربية الفنية',
    'التربية البدنية والدفاع عن النفس', 'المهارات الحياتية والأسرية', 'التفكير الناقد', 'المعرفة المالية',
    'إدارة الأعمال', 'المبادئ القانونية', 'اللياقة والثقافة الصحية'
  ].sort((a, b) => b.length - a.length); // الأطول أولاً لتفادي مطابقة جزئية

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
  const arn = s => String(s || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  const compact = s => String(s || '').replace(/\s+/g, '');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const label = el => norm(el.innerText || el.textContent || el.value || el.getAttribute('title') || el.getAttribute('aria-label'));
  const countDays = t => WEEK_DAYS.filter(d => d.match.some(m => t.includes(m))).length;

  async function waitFor(fn, ms, step = 250) {
    const end = Date.now() + ms;
    while (Date.now() < end) { const v = fn(); if (v) return v; await sleep(step); }
    return fn() || null;
  }

  // تخزين مع مدة صلاحية (يحل مشكلة بقاء الحالة القديمة إلى الأبد)
  const store = {
    set(k, v, ttl = 6 * 3600e3) { try { localStorage.setItem('sa63_' + k, JSON.stringify({ v, e: Date.now() + ttl })); } catch (e) {} },
    get(k, d = null) {
      try {
        const o = JSON.parse(localStorage.getItem('sa63_' + k));
        if (o && o.e > Date.now()) return o.v;
        localStorage.removeItem('sa63_' + k);
      } catch (e) {}
      return d;
    },
    del(k) { try { localStorage.removeItem('sa63_' + k); } catch (e) {} }
  };
  const lock = {
    get() { try { return sessionStorage.getItem('sa63_lock'); } catch (e) { return null; } },
    set(v) { try { sessionStorage.setItem('sa63_lock', v); } catch (e) {} }
  };

  // نص الصفحة بدون الأداة نفسها (كان النص الداخلي يُربك الكشف)
  let ptCache = { t: 0, v: '' };
  function pageText() {
    const now = Date.now();
    if (now - ptCache.t < 600) return ptCache.v;
    let v = '';
    if (document.body) for (const ch of document.body.children) {
      if (ch.id === HOST_ID || ['SCRIPT', 'STYLE'].includes(ch.tagName)) continue;
      v += ' ' + (ch.innerText || '');
    }
    ptCache = { t: now, v };
    return v;
  }

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false;
    const r = el.getBoundingClientRect();
    return r.width > 4 && r.height > 4;
  }

  // يبحث بالأولوية: تطابق تام ثم تطابق قريب الطول (لا يلتقط عناصر كبيرة)
  function findBtn(keys, root = document, allowDisabled = false) {
    const els = [...root.querySelectorAll('button, a, input[type="submit"], input[type="button"], [role="button"]')].filter(el => isVisible(el) && (allowDisabled || (!el.disabled && el.getAttribute('aria-disabled') !== 'true')));
    const nk = keys.map(k => arn(compact(k)));
    for (const k of nk) { const e = els.find(el => arn(compact(label(el))) === k); if (e) return e; }
    for (const k of nk) { const e = els.find(el => { const t = arn(compact(label(el))); return t.includes(k) && t.length < k.length + 12; }); if (e) return e; }
    return null;
  }

  function setNative(el, val) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : (el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype);
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, val);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /* ───────────── التواريخ ───────────── */
  let HF = null;
  function hijri(d) {
    try {
      const p = (HF || (HF = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { year: 'numeric', month: '2-digit', day: '2-digit' }))).formatToParts(d);
      const g = t => (p.find(x => x.type === t) || {}).value || '';
      if (g('year') && g('month') && g('day')) return `${g('year')}/${g('month')}/${g('day')}`;
    } catch (e) {}
    return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
  }
  const defaultOffset = () => ([5, 6].includes(new Date().getDay()) ? 1 : 0);
  function weekDates(off) {
    const now = new Date(), sun = new Date(now);
    sun.setHours(12, 0, 0, 0);
    sun.setDate(now.getDate() - now.getDay() + off * 7);
    const m = {};
    WEEK_DAYS.forEach(d => { const t = new Date(sun); t.setDate(sun.getDate() + d.offset); m[d.key] = hijri(t); });
    return m;
  }
  // تواريخ أيام الأسبوع تُشتق من تاريخ بداية الأسبوع الظاهر في مدرستي (لا من تاريخ الجهاز)
  let dateCache = { start: '', map: null };
  function gregorianOf(h) {
    const base = new Date(); base.setHours(12, 0, 0, 0);
    for (let i = 0; i <= 220; i++) for (const sg of [1, -1]) {
      const d = new Date(base); d.setDate(base.getDate() + sg * i);
      if (hijri(d) === h) return d;
    }
    return null;
  }
  function addHijriApprox(h, n) {
    let [y, m, d] = h.split('/').map(Number);
    d += n;
    if (d > 30) { d -= 30; m++; if (m > 12) { m = 1; y++; } }
    return `${y}/${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}`;
  }
  function datesFromStart(start) {
    if (dateCache.start === start && dateCache.map) return dateCache.map;
    const g = gregorianOf(start), m = {};
    WEEK_DAYS.forEach(d => {
      if (g) { const t = new Date(g); t.setDate(g.getDate() + d.offset); m[d.key] = hijri(t); }
      else m[d.key] = addHijriApprox(start, d.offset);
    });
    dateCache = { start, map: m };
    return m;
  }
  function shownDates() {
    const p = platformWeek();
    if (p) { store.set('pw', p.start, 12 * 3600e3); return datesFromStart(p.start); }
    const st = store.get('pw');
    return st ? datesFromStart(st) : weekDates(weekOffset);
  }
  const shortDate = f => { const p = String(f || '').split('/'); return p.length === 3 ? `${+p[2]}/${+p[1]}` : ''; };
  function platformWeek() {
    const m = pageText().match(/(14\d{2}\/\d{2}\/\d{2})\s*[-–—]\s*(14\d{2}\/\d{2}\/\d{2})/);
    if (!m) return null;
    const [a, b] = [m[1], m[2]].sort();
    return { start: a, end: b, label: `${a}  ←  ${b}` };
  }

  /* ───────────── الحالة ───────────── */
  const K = { slots: 'slots', week: 'week', phase: 'phase', slotId: 'slot_id', ver: 'verified', learned: 'learned_save', url: 'sched_url', wk: 'attend_week', nav: 'did_nav', reason: 'last_reason' };
  let weekOffset = store.get(K.week, defaultOffset());
  let slots = store.get(K.slots, []);
  let students = [];
  let currentSlot = null;
  let busy = false, aligned = false, mounted = false, mode = '', lastKey = '', tick = 0;
  // مراحل الاعتماد: review (مراجعة) ← confirm (تأكيد) ← sending (إرسال). لا يُرسل شيء إلا بعد ضغطتين من المعلم
  let stage = 'review', readyAt = 0, confirmAt = 0;

  const getPhase = () => store.get(K.phase);                       // { p, t }
  const setPhase = (p, ttl = 180e3) => p ? store.set(K.phase, { p, t: Date.now() }, ttl) : store.del(K.phase);
  const weekId = () => (platformWeek() || { start: store.get('pw') || weekDates(weekOffset)['الأحد'] }).start;

  // بعد إعادة تحميل الصفحة لا نستطيع استعادة قائمة الطلاب، فنبدأ من جديد
  if (['ready', 'submitting', 'late'].includes((getPhase() || {}).p)) setPhase(null);

  /* ───────────── كشف الصفحات ───────────── */
  const findScheduleLink = () =>
    [...document.querySelectorAll('a, button')].find(el => {
      if (!isVisible(el)) return false;
      const t = compact(label(el));
      return t.length < 30 && (t.includes('الجدولالمدرسي') || t.includes('الجدولالدراسي'));
    }) || null;
  const isTimetable = () => countDays(pageText()) >= 3 || /\/teacher\/schedule/i.test(location.href);
  const isAttendance = () => { const t = pageText(); return (t.includes('حاضر') && t.includes('غائب')) || t.includes('رصد الغياب') || statusButtons().length > 0; };
  const dashboardReady = () => Boolean(findScheduleLink()) || isTimetable();

  /* ───────────── قراءة الجدول ───────────── */
  function eachScheduleCell(cb) {
    document.querySelectorAll('table').forEach(tbl => {
      if (countDays(tbl.innerText || '') < 2) return;
      const rows = [...tbl.querySelectorAll('tr')];
      const headers = rows[0] ? [...rows[0].children].map(h => norm(h.innerText)) : [];
      rows.forEach((tr, r) => {
        if (r === 0) return;
        const cells = [...tr.children];
        if (cells.length < 2) return;
        const rowLabel = norm(cells[0].innerText);
        const rowIsDay = countDays(rowLabel) > 0;
        cells.forEach((cell, c) => {
          if (c === 0) return;
          const raw = norm(cell.innerText);
          if (raw.length < 3 || ['-', 'لا يوجد', 'فارغ'].includes(raw)) return; // إخفاء الحصص الفارغة
          const dayText = rowIsDay ? rowLabel : (headers[c] || '');
          const periodNum = rowIsDay ? (headers[c] || `الحصة ${c}`) : rowLabel;
          const day = WEEK_DAYS.find(d => d.match.some(m => dayText.includes(m)));
          if (!day) return;
          cb({ cell, raw, dayName: day.key, periodNum, periodOrder: periodOrderOf(periodNum) });
        });
      });
    });
  }
  function periodOrderOf(t) {
    const n = (t || '').match(/\d+/);
    if (n && +n[0] >= 1 && +n[0] <= 12) return +n[0];
    const words = ['الأولى|الاولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة'];
    const i = words.findIndex(w => new RegExp(w).test(t || ''));
    return i >= 0 ? i + 1 : 99;
  }
  // تقدير أولي فقط من خلية الجدول؛ الحالة الحقيقية تُؤكَّد بالفحص اللحظي داخل الحصة
  const NEG_RE = /غير\s*(?:محضر|مرصود|مسجل)|لم\s*(?:يتم|تحضر|ترصد|يحضر|يرصد)|بانتظار|قيد\s*الانتظار/;
  function cellAttended(cell) {
    const t = String(cell.innerText || '').replace(/[\u064B-\u0652\u0640]/g, '');
    if (NEG_RE.test(t) || cell.querySelector('.fa-user-times, .fa-user-xmark, .fa-times-circle, .text-danger')) return false;
    return /تم رصد|تم تحضير الطلاب|محضرة/.test(t) || Boolean(cell.querySelector('.fa-user-check, .fa-check-circle'));
  }

  function scrapeSchedule() {
    if (!isTimetable()) return [];
    const wk = weekId(), ver = store.get(K.ver, {}), out = [];
    eachScheduleCell(({ cell, raw, dayName, periodNum, periodOrder }) => {
      const g = raw.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)/);
      const subj = SUBJECTS.find(s => raw.includes(s)) || raw.slice(0, 28);
      const id = `${dayName}_${periodOrder}_${subj}`.replace(/\s+/g, '_');
      out.push({
        id, dayName, periodNum, periodOrder, subjectName: subj,
        gradeName: g ? g[1].trim() : '—', sectionCode: g ? g[2].trim() : '—',
        studentsAttended: ver[wk + '|' + id] === undefined ? cellAttended(cell) : ver[wk + '|' + id] === 1,
        verified: ver[wk + '|' + id] !== undefined
      });
    });
    if (out.length) { slots = out; store.set(K.slots, slots, 12 * 3600e3); render(false); }
    return out;
  }
  function findLiveCell(slot) {
    let found = null;
    eachScheduleCell(c => {
      if (!found && c.dayName === slot.dayName && c.periodOrder === slot.periodOrder && c.raw.includes(slot.subjectName.slice(0, 6))) found = c.cell;
    });
    return found;
  }

  /* ───────────── التنقل بين الأسابيع ───────────── */
  function clickWeekArrow(dir) {
    const keys = dir === 'prev' ? ['الأسبوع السابق', 'الاسبوع السابق', 'السابق', 'previous', 'prev'] : ['الأسبوع التالي', 'الاسبوع التالي', 'التالي', 'next'];
    const icons = dir === 'prev' ? '.fa-chevron-right, .fa-angle-right, .fa-arrow-right' : '.fa-chevron-left, .fa-angle-left, .fa-arrow-left';
    let t = [...document.querySelectorAll('a, button, [role="button"]')].find(el => {
      if (!isVisible(el)) return false;
      const c = `${label(el)} ${el.getAttribute('aria-label') || ''} ${el.title || ''}`.toLowerCase();
      return keys.some(k => c.includes(k.toLowerCase()));
    });
    if (!t) { const i = [...document.querySelectorAll(icons)].find(isVisible); if (i) t = i.closest('a, button') || i; }
    if (!t) { toast('افتح الجدول المدرسي أولاً للتنقل بين الأسابيع', 'warn'); return; }
    t.click();
    setTimeout(() => { scrapeSchedule(); render(true); }, 1500);
  }
  function alignWeek() {
    if (aligned || !isTimetable()) return;
    const p = platformWeek();
    if (!p) return;
    aligned = true;
  }
  function autoOpenSchedule() {
    if (isTimetable() || isAttendance() || getPhase() || store.get(K.nav)) return;
    const l = findScheduleLink();
    if (l) { store.set(K.nav, 1, 6 * 3600e3); toast('تم فتح «الجدول المدرسي» تلقائياً...'); l.click(); }
  }

  /* ───────────── الطلاب على صفحة المنصة ───────────── */
  function getStudentRowsByTables() {
    const out = [], seen = new Set();
    document.querySelectorAll('table').forEach(tbl => {
      if (countDays(tbl.innerText || '') >= 2) return; // جدول الحصص وليس الطلاب
      tbl.querySelectorAll('tr').forEach(tr => {
        const cells = [...tr.querySelectorAll(':scope > td')];
        if (cells.length < 2) return;
        const name = cells.map(c => norm(c.innerText)).find(t =>
          /^[\u0600-\u06FF\s]{6,}$/.test(t) && t.split(' ').length >= 2 && !/حاضر|غائب|متأخر|حضور|غياب|ملاحظ/.test(t));
        if (name && !seen.has(tr)) { seen.add(tr); out.push({ name, tr }); }
      });
    });
    return out;
  }
  const NAME_RE = /^[\u0600-\u06FF\s]{6,}$/;
  const STATUS_WORDS = /حاضر|غائب|متأخر|حضور|غياب|ملاحظ|النجوم|تحفيز|الطالب$/;
  function statusButtons() {
    return [...document.querySelectorAll('button, label, a, [role="button"], [role="radio"]')]
      .filter(el => isVisible(el) && compact(label(el)) === 'حاضر');
  }
  function getStudentRowsByAnchors() {
    const btns = statusButtons();
    if (!btns.length) return [];
    const out = [], seen = new Set();
    btns.forEach(b => {
      let node = b, best = null;
      for (let i = 0; i < 8 && node.parentElement; i++) {
        node = node.parentElement;
        if (btns.filter(x => node.contains(x)).length !== 1) break;
        best = node;
      }
      if (!best || seen.has(best)) return;
      const parts = [...best.querySelectorAll('*')].filter(e => !e.children.length).map(e => norm(e.textContent))
        .concat(String(best.innerText || '').split(/\n+/).map(norm));
      const name = parts.find(t => NAME_RE.test(t) && t.split(' ').length >= 2 && !STATUS_WORDS.test(t));
      if (name) { seen.add(best); out.push({ name, tr: best }); }
    });
    return out;
  }
  function getStudentRows() {
    const a = getStudentRowsByTables();
    return a.length ? a : getStudentRowsByAnchors();
  }
  const isSelected = el => el.checked || el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-checked') === 'true' ||
    /\b(active|selected|checked)\b/.test(el.className || '');

  function findStatusCtrl(tr, present) {
    const keys = present ? ['حاضر', 'حضور'] : ['غائب', 'غياب'];
    return [...tr.querySelectorAll('button, label, a, [role="button"], [role="radio"], input[type="radio"], input[type="checkbox"]')].find(el => {
      let t = compact(label(el));
      if (el.matches('input')) {
        const lb = (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.closest('label');
        t += compact((el.value || '') + (el.getAttribute('aria-label') || '') + (el.title || '') + (lb ? lb.innerText : ''));
      }
      return t.length <= 10 && keys.some(k => t.includes(k));
    }) || null;
  }
  function isFilled(el) {
    try {
      const m = (getComputedStyle(el).backgroundColor || '').match(/rgba?\(([^)]+)\)/);
      if (!m) return false;
      const [r, g, bl, al = 1] = m[1].split(',').map(Number);
      return al > 0.2 && !(r > 235 && g > 235 && bl > 235);
    } catch (e) { return false; }
  }
  // حالة الطالب الفعلية في مدرستي: present | absent | none | unknown
  function platformStatus(tr) {
    try { return platformStatusRaw(tr); } catch (e) { console.warn('[تحضير] platformStatus', e); return 'none'; }
  }
  function platformStatusRaw(tr) {
    const sel = [...tr.querySelectorAll('select')].find(x => [...x.options].some(o => /حاضر|غائب/.test(compact(o.text))));
    if (sel) {
      const o = sel.options[sel.selectedIndex], t = compact(o ? o.text : '');
      return /غائب|غياب/.test(t) ? 'absent' : /حاضر|حضور/.test(t) ? 'present' : 'none';
    }
    const p = findStatusCtrl(tr, true), q = findStatusCtrl(tr, false);
    if (!p && !q) return 'unknown';
    const sp = p && isSelected(p), sq = q && isSelected(q);
    if (sp && !sq) return 'present';
    if (sq && !sp) return 'absent';
    const fp = p && isFilled(p), fq = q && isFilled(q);
    if (fp && !fq) return 'present';
    if (fq && !fp) return 'absent';
    return 'none';
  }
  // يضبط الحالة ولا ينقر إن كانت مطابقة أصلاً (النقر على زر محدد قد يلغي تحديده)
  async function setRowStatus(tr, present) {
    const want = present ? 'present' : 'absent';
    for (let i = 0; i < 3; i++) {
      const cur = platformStatus(tr);
      if (cur === want) return true;
      if (cur === 'unknown') return false;
      if (cur === 'none' && present) return true; // الافتراضي في مدرستي «حاضر»
      const sel = [...tr.querySelectorAll('select')].find(x => [...x.options].some(o => /حاضر|غائب/.test(compact(o.text))));
      if (sel) {
        const o = [...sel.options].find(o => (present ? ['حاضر', 'حضور'] : ['غائب', 'غياب']).some(k => compact(o.text).includes(k)));
        if (!o) return false;
        setNative(sel, o.value);
      } else {
        const c = findStatusCtrl(tr, present);
        if (!c) return false;
        strongClick(c);
      }
      await sleep(250);
      if (cur === 'none') return true; // لا يمكن التحقق لونياً
    }
    return platformStatus(tr) === want;
  }
  const rowMap = () => new Map(getStudentRows().map(r => [compact(r.name), r.tr]));

  async function applyStudents() {
    const map = rowMap(), failed = [], missing = [];
    for (const s of students) {
      const tr = map.get(compact(s.name));
      if (!tr) { (s.present ? missing : failed).push(s.name); continue; }
      if (!(await setRowStatus(tr, s.present))) failed.push(s.name);
    }
    if (failed.length) {
      toast(`تعذّر ضبط حالة: ${failed.slice(0, 3).join('، ')}${failed.length > 3 ? '…' : ''} — لم يُرسل شيء`, 'error');
      return false;
    }
    if (missing.length) toast(`تنبيه: لم أجد ${missing.length} طالب في الصفحة (سيبقون كما في مدرستي)`, 'warn');
    return true;
  }

  /* ───────────── نافذة سبب التأخير ───────────── */
  const LATE_KEYS = ['سبب التحضير المتأخر', 'سبب التأخير', 'سبب التأخر', 'التحضير المتأخر', 'مبرر التأخر', 'سبب الرصد المتأخر', 'الرصد المتأخر'];
  // كشف مرن لنص نافذة السبب بعد توحيد الهمزات والتشكيل: «سبب الرصد المتأخر» / «سبب التأخير» / «تأخر الإرسال» ...
  const LATE_RE = /سبب[^\n]{0,15}(?:متاخر|تاخر|تاخير)|(?:الرصد|التحضير|الارسال|الغياب)\s*(?:ال)?متاخر|(?:تاخر|تاخير)\s*(?:ال)?(?:رصد|ارسال|تحضير)/;
  const isLateText = t => LATE_RE.test(arn(String(t || '')));
  const DLG_SEL = '.modal, [role="dialog"], [role="alertdialog"], [aria-modal="true"], .swal2-popup, .cdk-overlay-pane, mat-dialog-container, [class*="modal" i], [class*="dialog" i], [class*="popup" i]';
  function findLateModal() {
    // 1) نافذة معروفة تحوي نص السبب (نختار الأصغر حجماً)
    const dlgs = [...document.querySelectorAll(DLG_SEL)]
      .filter(el => isVisible(el) && isLateText(el.innerText) && (el.innerText || '').length < 1500);
    if (dlgs.length) return dlgs.sort((a, b) => (a.innerText || '').length - (b.innerText || '').length)[0];
    // 2) من حقل الإدخال نفسه: نصعد لأصغر حاوية فيها نص السبب + زر
    for (const f of document.querySelectorAll('textarea, input[type="text"], input:not([type])')) {
      if (!isVisible(f)) continue;
      let el = f.parentElement;
      for (let i = 0; el && el !== document.body && el !== document.documentElement && i < 12; i++, el = el.parentElement) {
        if ((el.innerText || '').length > 1500) break;
        if (isLateText(el.innerText) && el.querySelector('button, [role="button"]')) return el;
      }
    }
    // 3) احتياط قديم
    if (LATE_KEYS.some(k => pageText().includes(k)) || isLateText(pageText())) {
      const f = [...document.querySelectorAll('textarea, input[type="text"]')].find(isVisible);
      if (f) return f.closest('form, .modal, [role="dialog"]') || f.parentElement.parentElement;
    }
    return null;
  }
  const lateField = m => m && [...m.querySelectorAll('textarea, input[type="text"], input:not([type]), select')].find(isVisible);

  /* ───────────── العامل الخلفي ───────────── */
  const BACK_KEYS = ['عودة', 'العودة', 'رجوع'];
  const SEND_KEYS = ['إرسال للموافقة', 'ارسال للموافقة', 'إرسال للاعتماد', 'ارسال للاعتماد'];
  const SAVE_KEYS = ['حفظ الغياب', 'حفظ التحضير', 'اعتماد التحضير', 'رصد الغياب', 'حفظ'];
  const PROBE_MSG = '2/3 — 🔍 جاري الفحص اللحظي لحالة التحضير في مدرستي (حفظ / إرسال للموافقة / عودة)...';
  let probe = { s: null, n: 0 }, probeLate = false, workerRunning = false, lateActive = false;

  // تثبيت الحالة الحقيقية للحصة (تتفوق على تقدير الجدول)
  function setVerified(slot, attended) {
    if (!slot) return;
    const m = store.get(K.ver, {});
    m[(store.get(K.wk) || weekId()) + '|' + slot.id] = attended ? 1 : 0;
    store.set(K.ver, m, 12 * 3600e3);
    slot.studentsAttended = !!attended;
    slot.verified = true;
    store.set(K.slots, slots, 12 * 3600e3);
    render(true);
  }

  // قراءة حالة صفحة الحصة:
  //   حفظ أو إرسال للموافقة → غير محضرة (يمكن التحضير) | عودة فقط → محضرة | نافذة سبب التأخير → يمكن التحضير بعد إدخال السبب
  function probeState() {
    if (isTimetable()) return null;
    if (findLateModal()) return 'late';
    if (findBtn(SEND_KEYS) || findBtn(SAVE_KEYS)) return 'open';
    if (findBtn(BACK_KEYS)) return 'done';
    return null;
  }

  let returning = false;
  async function leaveToSchedule() {
    if (returning) return;
    returning = true;
    try {
      await sleep(600);
      for (let i = 0; i < 6 && !isTimetable(); i++) {
        const b = findBtn(BACK_KEYS), l = findScheduleLink();
        if (i % 2 === 0 && b) strongClick(b);
        else if (l) strongClick(l);
        else if (b) strongClick(b);
        else if (i === 3) history.back();
        await waitFor(isTimetable, 2500);
      }
      const url = store.get(K.url);
      if (!isTimetable() && url && url !== location.href) location.href = url;
    } finally { returning = false; }
  }

  // رسالة الانتظار ثم استيراد/وضع السبب المناسب للتأخير
  async function lateFlow(errMsg) {
    lateActive = true;
    setPhase('late');
    showOverlay('latewait');
    await waitFor(() => {
      const f = lateField(findLateModal());
      if (!f) return false;
      return f.tagName === 'SELECT' ? [...f.options].some(o => o.value) : true;
    }, 4000, 300);
    await sleep(700);
    if (!findLateModal()) { lateActive = false; afterLate(); return; }
    showOverlay('late', errMsg);
  }

  function afterLate() {
    if (probeLate) {
      probeLate = false;
      setPhase('loading_students');
      showOverlay('loading', '3/3 — تم إرسال السبب — جاري استيراد الطلاب...');
    } else finish();
  }

  async function worker() {
    if (workerRunning) return;
    workerRunning = true;
    try { await workerStep(); }
    catch (e) {
      console.error('[تحضير] خطأ في العامل', e);
      const ph = getPhase();
      if (ph && ['opening_slot', 'probing', 'loading_students'].includes(ph.p)) {
        setPhase(null);
        try { showOverlay('importfail', 'حدث خطأ برمجي أثناء المعالجة: ' + ((e && e.message) || e)); } catch (e2) { console.error(e2); }
      }
    } finally { workerRunning = false; }
  }

  async function workerStep() {
    const ph = getPhase();
    if (!ph || busy) return;
    if (!['opening_slot', 'probing', 'loading_students'].includes(ph.p)) return;
    const age = Date.now() - ph.t;
    if (!currentSlot) currentSlot = slots.find(s => s.id === store.get(K.slotId)) || null;
    if (!$('ov') || $('ov').style.display !== 'flex') showOverlay('loading', ph.p === 'probing' ? PROBE_MSG : undefined);

    if (ph.p === 'opening_slot') {
      if (age > 40000) { setPhase(null); closeOverlay(); toast('انتهت المهلة قبل فتح الحصة، حاول مرة أخرى', 'error'); return; }
      if (age < 1500 || isTimetable()) return;
      const b = isAttendance() ? null : findBtn(['الحضور والتحفيز']);
      if (b) b.click();
      if (b || isAttendance()) { probe = { s: null, n: 0 }; setPhase('probing'); showOverlay('loading', PROBE_MSG); }
      return;
    }

    if (ph.p === 'probing') {
      const st = probeState();
      probe = st === probe.s ? { s: st, n: probe.n + 1 } : { s: st, n: 1 };

      if (st === 'late') {
        probeLate = true;
        setVerified(currentSlot, false);
        toast('الحصة غير محضرة فعلياً — مطلوب سبب التأخير', 'warn');
        await lateFlow();
        return;
      }
      if (st === 'open') {
        setVerified(currentSlot, false);
        setPhase('loading_students');
        showOverlay('loading', '3/3 — الحصة غير محضرة فعلياً ✓ — جاري استيراد الطلاب...');
        toast('تم التحقق: الحصة غير محضرة ويمكن تحضيرها');
        return;
      }
      if (st === 'done' && probe.n >= 3) { // ثبات 3 ثوانٍ لتجنب قراءة صفحة لم تكتمل
        setVerified(currentSlot, true);
        setPhase(null);
        closeOverlay();
        toast('✓ تم التحقق: هذه الحصة محضرة فعلاً في مدرستي — جاري العودة', 'success');
        leaveToSchedule();
        return;
      }
      if (!st && age > 15000) {
        if (getStudentRows().length) {
          setVerified(currentSlot, false);
          setPhase('loading_students');
          toast('لم أجد زر حفظ أو إرسال لكن قائمة الطلاب ظاهرة — سأتابع', 'warn');
        } else {
          setPhase(null); closeOverlay();
          toast('تعذّر تحديد حالة التحضير من الصفحة، حاول مرة أخرى', 'error');
        }
      }
      return;
    }

    // loading_students
    const rows = getStudentRows();
    const info = `${pageDiag()}، صفوف مقروءة: ${rows.length}`;
    if (info !== lastLoadHint) { lastLoadHint = info; showOverlay('loading', '3/3 — جاري قراءة جدول الطلاب في مدرستي... (' + info + ')'); }
    if (!rows.length) {
      if (age > 6000 && !retriedOpen) { retriedOpen = true; const bt = findBtn(['الحضور والتحفيز']); if (bt) strongClick(bt); }
      if (age > 18000) { setPhase(null); showOverlay('importfail', 'لم أستطع قراءة قائمة الطلاب من الصفحة.'); }
      return;
    }
    if (rows.length !== lastRowCount) { lastRowCount = rows.length; stableTicks = 0; return; } // ننتظر ثبات العدد
    if (++stableTicks < 1) return;
    importRows();
  }

  function platformCounts() {
    const t = pageText();
    const g = w => { const m = t.match(new RegExp('(\\d+)\\s*' + w)) || t.match(new RegExp(w + '\\s*:?\\s*(\\d+)')); return m ? +m[1] : null; };
    return { p: g('حاضر'), a: g('غائب') };
  }
  function importRows() {
    const rows = getStudentRows();
    students = rows.map((r, i) => ({ index: i + 1, name: r.name, present: platformStatus(r.tr) !== 'absent' }));
    lastLoadHint = ''; retriedOpen = false; lastRowCount = -1; stableTicks = 0;
    setPhase('ready', 1800e3);
    showOverlay('ready');
    const c = platformCounts(), tot = c.p !== null && c.a !== null ? c.p + c.a : null;
    if (tot !== null && tot !== students.length) toast(`تنبيه: مدرستي تعرض ${tot} طالباً والأداة قرأت ${students.length}`, 'warn');
    else toast(`تم استيراد ${students.length} طالب ✓`, 'success');
  }
  // استيراد مباشر من أي صفحة تحضير مفتوحة (لا يعتمد على مسار الخلفية)
  function matchSlotFromPage() {
    const t = pageText();
    const dm = t.match(/(الأحد|الاحد|الاثنين|الإثنين|الثلاثاء|الأربعاء|الاربعاء|الخميس)\s*[،,]?\s*(?:14\d\d|\d{4})/);
    const day = WEEK_DAYS.find(d => d.match.some(m => (dm ? dm[1] : t).includes(m)));
    const pm = t.match(/الحصة\s+(?:الأولى|الاولى|الثانية|الثالثة|الرابعة|الخامسة|السادسة|السابعة|الثامنة|\d+)/);
    const order = pm ? periodOrderOf(pm[0]) : 99;
    let sl = day && slots.find(x => x.dayName === day.key && x.periodOrder === order);
    if (!sl) sl = { id: `manual_${day ? day.key : 'x'}_${order}`, dayName: day ? day.key : '—', periodNum: pm ? pm[0] : 'حصة', periodOrder: order, subjectName: 'الحصة المفتوحة', gradeName: '—', sectionCode: '—', studentsAttended: false };
    return sl;
  }
  function importNow() {
    if (busy) return;
    try {
      if (!getStudentRows().length) { showOverlay('importfail', 'لا توجد قائمة طلاب ظاهرة في هذه الصفحة. افتح صفحة «الحضور والتحفيز» لحصة ثم اضغط استيراد.'); return; }
      currentSlot = matchSlotFromPage();
      store.set(K.slotId, currentSlot.id, 600e3);
      store.set(K.wk, weekId(), 900e3);
      importRows();
    } catch (e) {
      console.error('[تحضير] importNow', e);
      showOverlay('importfail', 'حدث خطأ برمجي أثناء الاستيراد: ' + ((e && e.message) || e));
    }
  }
  const ovOpen = () => Boolean($('ov')) && $('ov').style.display === 'flex';
  function syncImportBtn() {
    const show = !getPhase() && !busy && !ovOpen() && isAttendance() && getStudentRows().length > 0;
    [['miniImport', 'inline-block'], ['pagebar', 'flex']].forEach(([id, d]) => { const el = $(id); if (el) el.style.display = show ? d : 'none'; });
  }

  let lastLoadHint = '', retriedOpen = false, lastRowCount = -1, stableTicks = 0;
  function pageDiag() {
    return `جداول: ${document.querySelectorAll('table').length}، أزرار «حاضر»: ${statusButtons().length}، صفحة التحضير: ${isAttendance() ? 'نعم' : 'لا'}`;
  }

  function finish() {
    lateActive = false;
    setVerified(currentSlot, true);
    setPhase(null);
    closeOverlay();
    toast('✓ تم تحضير الطلاب في منصة مدرستي بنجاح');
    leaveToSchedule();
  }

  // نقرة كاملة بأحداث الفأرة لتستجيب أطر الواجهات الحديثة
  function strongClick(el) {
    if (!el) return;
    try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
    const o = { bubbles: true, cancelable: true, view: window };
    try {
      ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach(t =>
        el.dispatchEvent(t.startsWith('pointer') && window.PointerEvent ? new PointerEvent(t, o) : new MouseEvent(t.replace('pointer', 'mouse'), o)));
    } catch (e) {}
    el.click();
  }

  const CONFIRM_KEYS = ['نعم', 'تأكيد', 'تأكيد الإرسال', 'موافق', 'حسنا', 'متابعة', 'إرسال', 'أرسل', 'OK'];
  function findConfirmDialog() {
    return [...document.querySelectorAll('.swal2-popup, .modal.show, .modal.in, [role="dialog"], [role="alertdialog"], .cdk-overlay-pane, mat-dialog-container')]
      .find(el => isVisible(el) && !isLateText(el.innerText) && !LATE_KEYS.some(k => (el.innerText || '').includes(k)) && !el.querySelector('textarea') && findBtn(CONFIRM_KEYS, el)) || null;
  }
  function findSaveBtn() {
    const learned = store.get(K.learned);
    return findBtn([...(learned ? [learned] : []), ...SAVE_KEYS, 'تحضير الطلاب']) || findBtn(SEND_KEYS);
  }

  const ERR_RE = /يرجى|الرجاء|يجب|خطأ|فشل|تعذر|لا يمكن|غير مسموح|مطلوب|غير صالح/;
  const OK_RE = /بنجاح|تم\s+(?:ال)?(?:حفظ|ارسال|إرسال|رصد|تحضير)/;
  let lastErr = '';
  function platformMessages() {
    const out = new Set();
    document.querySelectorAll('.toast, .Toastify__toast, .swal2-popup, [role="alert"], .alert, .snackbar, .mat-mdc-snack-bar-container, .mat-snack-bar-container, .ant-message-notice, .notification, .noty_body, .iziToast').forEach(el => {
      if (!isVisible(el)) return;
      const t = norm(el.innerText);
      if (t && t.length < 200) out.add(t);
    });
    return [...out];
  }
  const describeBtn = b => b ? `${b.tagName.toLowerCase()}${b.disabled ? ' (معطّل)' : ''} «${norm(label(b))}»` : '';

  // بعد الضغط: ننتظر دليلاً حقيقياً (رسالة من مدرستي / نافذة سبب / تأكيد / اختفاء الزر / «عودة» / الجدول)
  async function awaitSubmitResult(btn, ms, before) {
    const end = Date.now() + ms;
    let gone = 0, confirmed = 0;
    while (Date.now() < end) {
      await sleep(400);
      if (findLateModal()) return 'late';
      const cd = findConfirmDialog();
      if (cd && confirmed < 3) { strongClick(findBtn(CONFIRM_KEYS, cd)); confirmed++; await sleep(600); continue; }
      const fresh = platformMessages().filter(m => !before.has(m));
      const err = fresh.find(m => ERR_RE.test(m));
      if (err) { lastErr = err; return 'err'; }
      if (fresh.some(m => OK_RE.test(m))) return 'done';
      if (isTimetable()) return 'done';
      const st = probeState();
      if (st === 'done') return 'done';
      gone = isVisible(btn) ? 0 : gone + 1;
      if (gone >= 4 && !cd && st !== 'open') return 'done';
    }
    return 'none';
  }

  // أساليب ضغط متدرجة (إن لم يستجب الأسلوب الأول نجرب التالي)
  const PRESS = [
    b => strongClick(b),
    b => { b.focus(); ['keydown', 'keyup'].forEach(t => b.dispatchEvent(new KeyboardEvent(t, { key: 'Enter', code: 'Enter', bubbles: true }))); b.click(); },
    b => { const i = b.querySelector('span, i, svg'); (i || b).click(); }
  ];
  async function pressAndWatch(btn) {
    const before = new Set(platformMessages());
    for (let i = 0; i < PRESS.length; i++) {
      PRESS[i](btn);
      const r = await awaitSubmitResult(btn, i === PRESS.length - 1 ? 7000 : 5500, before);
      if (r !== 'none') return r;
      if (!btn.isConnected || !isVisible(btn)) break;
    }
    return 'none';
  }

  let diagBtns = [];
  function collectButtons() {
    const seen = new Set(), out = [];
    document.querySelectorAll('button, a, input[type="submit"], input[type="button"], [role="button"]').forEach(el => {
      if (!isVisible(el)) return;
      const t = label(el);
      if (!t || t.length > 30 || seen.has(t)) return;
      seen.add(t); out.push(el);
    });
    return out.slice(0, 16);
  }
  function showDiag(msg) {
    diagBtns = collectButtons();
    showOverlay('diag', msg);
  }

  async function handleSubmitResult(btn) {
    const res = await pressAndWatch(btn);
    if (res === 'late') { await lateFlow(); toast('ظهرت نافذة «سبب التأخير» — أدخل السبب لإتمام التحضير', 'warn'); }
    else if (res === 'done') finish();
    else if (res === 'err') showDiag(`ردّت مدرستي برسالة: «${lastErr}»`);
    else {
      const msgs = platformMessages();
      showDiag(`لم تستجب مدرستي بعد الضغط على ${describeBtn(btn)}.${msgs.length ? ' رسائل الصفحة: ' + msgs.join(' | ') : ''} اختر الزر الصحيح من الأزرار الظاهرة وسأتذكره:`);
    }
  }

  async function submitPicked(i) {
    if (busy) return;
    const el = diagBtns[i];
    if (!el || !el.isConnected) { toast('الزر لم يعد موجوداً في الصفحة', 'warn'); return; }
    busy = true;
    try {
      store.set(K.learned, norm(label(el)), 90 * 24 * 3600e3);
      showOverlay('loading', 'جاري الضغط على «' + norm(label(el)) + '» في مدرستي...');
      await handleSubmitResult(el);
    } finally { busy = false; }
  }

  async function submit(reason) {
    if (busy) return;
    busy = true;
    try {
      if (!reason) {
        showOverlay('loading', 'جاري مطابقة حضور وغياب الطلاب مع مدرستي...');
        if (!(await applyStudents())) { showOverlay('ready'); return; }
        await sleep(500); // ليفعّل التطبيق زر الإرسال بعد تغيّر الحالات
        let btn = findSaveBtn() || await waitFor(findSaveBtn, 5000);
        if (!btn) {
          const dis = findBtn([...SAVE_KEYS, ...SEND_KEYS], document, true);
          const msgs = platformMessages();
          showDiag(dis ? `الزر «${norm(label(dis))}» معطّل في مدرستي.${msgs.length ? ' رسائل الصفحة: ' + msgs.join(' | ') : ''} اختر زراً آخر إن لزم:`
                       : 'لم أجد زر الإرسال للموافقة أو الحفظ. اختر الزر الصحيح من الأزرار الظاهرة:');
          return;
        }
        setPhase('submitting');
        showOverlay('loading', 'جاري الضغط على «' + norm(label(btn)) + '» والتأكد من استجابة مدرستي...');
        await handleSubmitResult(btn);
      } else {
        const m = findLateModal();
        if (!m) { lateActive = false; afterLate(); return; }
        const f = lateField(m);
        let val = reason;
        const setReason = () => {
          if (f && f.tagName === 'SELECT') {
            const o = [...f.options].find(o => o.value && compact(o.text) === compact(reason)) || [...f.options].find(o => o.value);
            if (o) setNative(f, o.value);
          } else if (f) {
            const max = +f.maxLength > 0 ? +f.maxLength : 160;
            val = reason.slice(0, max);
            try { f.focus(); } catch (e) {}
            setNative(f, val);
            f.dispatchEvent(new Event('blur', { bubbles: true }));
          }
        };
        setReason();
        await sleep(450); // ليتحقق التطبيق من الحقل ويفعّل زر الإرسال
        if (f && f.tagName !== 'SELECT' && f.value !== val) { setReason(); await sleep(350); }
        const SEND_IN_MODAL = [...SEND_KEYS, 'إرسال', 'تأكيد', 'حفظ', 'اعتماد', 'موافق'];
        let ok = findBtn(SEND_IN_MODAL, m) || await waitFor(() => findBtn(SEND_IN_MODAL, m), 3500);
        if (!ok) {
          const dis = findBtn(SEND_IN_MODAL, m, true);
          toast(dis ? 'زر الإرسال في نافذة السبب معطّل — تحقق من السبب' : 'لم أجد زر الإرسال في نافذة السبب', 'error');
          showOverlay('late', 'لم يُفعَّل زر «إرسال للموافقة» في مدرستي. عدّل السبب وحاول مرة أخرى.');
          return;
        }
        store.set(K.reason, reason, 30 * 24 * 3600e3);
        const before = new Set(platformMessages());
        strongClick(ok);
        const closed = await waitFor(() => !findLateModal(), 6000);
        if (!closed) {
          // النافذة ما زالت مفتوحة: غالباً رفضت مدرستي السبب (حقل مطلوب / قصير)
          const mm = findLateModal() || m;
          const errEl = [...mm.querySelectorAll('*')].find(e => e.children.length === 0 && isVisible(e) && ERR_RE.test(norm(e.textContent)) && norm(e.textContent).length < 120);
          const em = errEl ? norm(errEl.textContent) : 'لم تُغلق نافذة السبب — تأكد من كتابة السبب';
          toast('لم تُقبل نافذة السبب: ' + em, 'warn');
          showOverlay('late', em);
          return;
        }
        if (probeLate) { lateActive = false; afterLate(); return; }
        const r = await awaitSubmitResult(ok, 6000, before);
        if (r === 'err') { lateActive = false; showDiag(`ردّت مدرستي برسالة: «${lastErr}»`); }
        else if (r === 'late') { await lateFlow('ما زالت مدرستي تطلب سبب التأخير — أعد كتابته.'); }
        else { lateActive = false; afterLate(); }
      }
    } finally { busy = false; }
  }

  /* ───────────── الواجهة (Shadow DOM لعزلها عن تنسيقات المنصة) ───────────── */
  let host, root;
  const $ = id => root && root.getElementById(id);

  const CSS = `
  :host{all:initial}
  *{box-sizing:border-box;font-family:"Segoe UI",Tahoma,sans-serif}
  .app{direction:rtl;width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden;border-radius:16px;box-shadow:0 12px 32px rgba(0,0,0,.34)}
  .mini{display:flex;align-items:center;gap:10px;padding:9px 14px;color:#fff;cursor:pointer;background:linear-gradient(135deg,#059669,#065f46);border:2px solid #fff;border-radius:16px}
  .mini b{font-size:13.5px;display:block}.mini small{font-size:10.5px}
  .full{display:none;flex-direction:column;height:100%;background:#fff;border:2px solid #059669;border-radius:16px;position:relative;overflow:hidden}
  .hd{background:linear-gradient(135deg,#059669,#065f46);color:#fff;padding:11px 18px;display:flex;justify-content:space-between;align-items:center}
  .hd b{font-size:16px;display:block}.hd small{font-size:11px;opacity:.95}
  button{cursor:pointer;border:0;font-weight:bold}
  .x{background:#fff;color:#065f46;width:36px;height:36px;border-radius:10px;font-size:20px}
  .bar{height:4px;background:#ecfdf5}.bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#10b981,#065f46);transition:width .35s}
  .body{display:flex;flex-direction:column;gap:9px;padding:10px 14px;overflow-y:auto;flex:1}
  .nav{display:flex;justify-content:center;align-items:center;gap:14px;background:#ecfdf5;border:1.5px solid #6ee7b7;border-radius:12px;padding:7px}
  .nav button{background:#fff;border:1.5px solid #059669;color:#065f46;width:34px;height:34px;border-radius:9px;font-size:17px}
  .nav span{font-weight:bold;font-size:13.5px;color:#065f46}
  .row{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
  .pill{padding:4px 11px;border-radius:99px;font-size:11.5px;font-weight:bold;margin-inline-end:6px;display:inline-block}
  .p1{background:#fff;color:#065f46;border:1px solid #059669}.p2{background:#059669;color:#fff}.p3{background:#dc2626;color:#fff}
  .btn{background:linear-gradient(135deg,#059669,#065f46);color:#fff;padding:9px 18px;border-radius:10px;font-size:13px}
  .btn.gray{background:#f1f5f9;color:#1e293b}.btn.sm{padding:7px 14px;font-size:12px;border-radius:8px}
  .grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px}
  @media(max-width:960px){.grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
  @media(max-width:680px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
  @media(max-width:440px){.grid{grid-template-columns:1fr}}
  .col{background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:13px;padding:8px;display:flex;flex-direction:column;gap:7px}
  .day{background:linear-gradient(135deg,#059669,#065f46);color:#fff;border-radius:9px;padding:6px;text-align:center;font-size:12px;font-weight:bold}
  .card{border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px;border:2px solid}
  .card.ok{background:#ecfdf5;border-color:#059669;color:#065f46}.card.no{background:#fef2f2;border-color:#dc2626;color:#991b1b}
  .card .t{display:flex;justify-content:space-between;align-items:center;font-size:10.5px;font-weight:bold}
  .card .t em{font-style:normal;color:#fff;padding:2px 8px;border-radius:99px;font-size:10px}
  .ok em{background:#059669}.no em{background:#dc2626}
  .card h4{margin:0;font-size:13.5px}.card p{margin:0;font-size:11px;color:#1e293b}
  .card button{color:#fff;padding:8px 6px;border-radius:8px;font-size:11.5px;background:#dc2626}
  .card.ok button{background:#047857}
  .card .done{background:#059669;color:#fff;border-radius:8px;padding:7px;text-align:center;font-size:11px;font-weight:bold}
  .empty{grid-column:1/-1;text-align:center;color:#065f46;padding:26px;border:1.5px dashed #059669;border-radius:14px;background:#ecfdf5;font-weight:bold}
  .ov{display:none;position:absolute;inset:0;background:rgba(15,23,42,.55);z-index:20;align-items:center;justify-content:center;padding:16px}
  .dlg{background:#fff;width:min(680px,96%);border-radius:16px;overflow:hidden;box-shadow:0 20px 45px rgba(0,0,0,.35)}
  .dh{background:linear-gradient(135deg,#059669,#065f46);color:#fff;padding:12px 16px;font-weight:bold;font-size:14.5px}
  .db{padding:14px 16px}.df{padding:12px 16px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;gap:8px}
  .list{border:1px solid #e2e8f0;border-radius:12px;max-height:50vh;overflow-y:auto}
  .st{display:flex;align-items:center;gap:10px;padding:9px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;cursor:pointer;user-select:none}
  .st .chk{width:24px;height:24px;border-radius:7px;display:grid;place-items:center;background:#059669;color:#fff;font-weight:bold}
  .st .nm{flex:1;font-weight:600;color:#1e293b}.st .tag{font-size:11.5px;font-weight:bold;padding:2px 10px;border-radius:99px;background:#ecfdf5;color:#065f46;border:1px solid #6ee7b7}
  .st.ab{background:#fef2f2}.st.ab .chk{background:#dc2626}.st.ab .tag{background:#fef2f2;color:#991b1b;border-color:#fca5a5}.st.ab .nm{color:#991b1b;text-decoration:line-through}
  .warn{background:#fffbeb;border:1.5px solid #fcd34d;border-radius:12px;padding:12px;color:#92400e;margin-bottom:12px;font-size:13px;font-weight:bold}
  .in{width:100%;box-sizing:border-box;padding:11px 14px;border:1.5px solid #059669;border-radius:10px;font-size:13.5px;font-family:inherit;direction:rtl}textarea.in{resize:vertical;min-height:72px}
  .spin{display:inline-block;animation:sp 1.2s linear infinite;font-size:22px}@keyframes sp{to{transform:rotate(360deg)}}
  .msg{text-align:center;padding:30px 16px;color:#065f46;font-weight:bold;font-size:14px}
  .toast{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);padding:10px 22px;border-radius:99px;color:#fff;font-size:13px;font-weight:bold;box-shadow:0 8px 24px rgba(0,0,0,.32);transition:opacity .25s;opacity:0;pointer-events:none;direction:rtl;white-space:nowrap;max-width:94vw;overflow:hidden;text-overflow:ellipsis}
  `;

  function toast(msg, type = 'success') {
    const t = $('toast');
    if (!t) return;
    t.style.background = type === 'warn' ? '#d97706' : type === 'error' ? '#dc2626' : '#065f46';
    t.textContent = msg;
    t.style.opacity = '1';
    clearTimeout(t._h);
    t._h = setTimeout(() => { t.style.opacity = '0'; }, 4500);
  }

  function applyMode(m) {
    if (!host || m === mode) return;
    mode = m;
    const base = 'all:initial;position:fixed;z-index:2147483647;';
    host.style.cssText = m === 'full' ? base + 'inset:1dvh 1vw;display:block;' : base + 'bottom:14px;left:14px;display:block;';
    $('mini').style.display = m === 'full' ? 'none' : 'flex';
    $('full').style.display = m === 'full' ? 'flex' : 'none';
  }
  function syncMode() {
    const l = lock.get();
    applyMode(l ? l : (getPhase() || dashboardReady() ? 'full' : 'minimized'));
  }

  function render(force) {
    const wrap = $('wrap'), stats = $('stats');
    if (!wrap || !stats) return;
    const real = platformWeek();
    const sd = shownDates();
    const range = real ? real.label : `${sd['الأحد']}  ←  ${sd['الخميس']}`;
    const key = range + '|' + slots.map(s => s.id + s.studentsAttended + (s.verified ? 'v' : '')).join(',');
    if (!force && key === lastKey) return;
    lastKey = key;
    $('range').textContent = range;
    const total = slots.length, done = slots.filter(s => s.studentsAttended).length, pct = total ? Math.round(done / total * 100) : 0;
    $('prog').style.width = pct + '%';
    stats.innerHTML = `<span class="pill p1">الكل: ${total}</span><span class="pill p2">✓ محضرة: ${done} (${pct}%)</span><span class="pill p3">غير محضرة: ${total - done}</span>`;
    if (!total) { wrap.innerHTML = '<div class="empty">جاري استيراد الجدول المدرسي... (أو اضغط «تحديث الجدول»)</div>'; return; }
    const dates = shownDates();
    wrap.innerHTML = WEEK_DAYS.map(d => {
      const cards = slots.filter(s => s.dayName === d.key).sort((a, b) => a.periodOrder - b.periodOrder).map(s => {
        const tag = s.studentsAttended ? (s.verified ? '✓ محضرة (مؤكدة)' : '✓ محضرة (تقديرية)') : (s.verified ? 'غير محضرة (مؤكدة)' : 'غير محضرة');
        const head = `<div class="t"><span>${esc(s.periodNum)} (${shortDate(dates[d.key])})</span><em>${tag}</em></div>`;
        const info = `<h4>${esc(s.subjectName)}</h4><p>${esc(s.gradeName)} • فصل ${esc(s.sectionCode)}</p>`;
        return s.studentsAttended
          ? `<div class="card ok">${head}${info}<div class="done">${s.verified ? '✓ تم تحضير الطلاب' : 'حسب الجدول — تحقق لحظياً'}</div><button data-a="attend" data-id="${esc(s.id)}">${s.verified ? '🔄 إعادة التحقق' : '🔍 تحقق لحظياً'}</button></div>`
          : `<div class="card no">${head}${info}<button data-a="attend" data-id="${esc(s.id)}">تحضير الطلاب الآن</button></div>`;
      }).join('');
      return `<div class="col"><div class="day">${d.key} ${dates[d.key]}</div>${cards || '<div style="text-align:center;font-size:11px;color:#475569">—</div>'}</div>`;
    }).join('');
  }

  function showOverlay(m, msg) {
    const ov = $('ov'), db = $('db'), df = $('df');
    if (!ov) return;
    $('dh').textContent = currentSlot ? `تحضير: ${currentSlot.subjectName} — ${currentSlot.dayName} (${currentSlot.periodNum})` : 'تحضير الطلاب';
    const close = '<button class="btn gray" data-a="close">إغلاق</button>';
    if (m === 'loading') {
      db.innerHTML = `<div class="msg"><span class="spin">⏳</span><br>${esc(msg || 'جاري فتح الحصة و«الحضور والتحفيز» وفحص حالتها واستيراد الطلاب في الخلفية...')}</div>`;
      df.innerHTML = close;
    } else if (m === 'latewait') {
      db.innerHTML = '<div class="msg"><span class="spin">⏳</span><br>انتظر قليلاً حتى يتم استيراد أو وضع السبب المناسب للتأخير...</div>';
      df.innerHTML = close;
    } else if (m === 'confirm') {
      const map = rowMap(); let pc = 0, ac = 0; const bad = [], absent = [];
      students.forEach(st => {
        const tr = map.get(compact(st.name)), cur = tr ? platformStatus(tr) : 'unknown', want = st.present ? 'present' : 'absent';
        if (cur === want || (cur === 'none' && st.present)) { if (st.present) pc++; else { ac++; absent.push(st.name); } } else bad.push(st.name);
      });
      db.innerHTML = `<div style="margin-bottom:8px"><span class="pill p2">حاضر: ${pc}</span><span class="pill p3">غائب: ${ac}</span></div>`
        + (absent.length ? `<div class="warn" style="background:#fef2f2;border-color:#fca5a5;color:#991b1b">الغائبون: ${absent.map(esc).join('، ')}</div>` : '<div class="msg" style="padding:10px">لا يوجد غائبون — جميع الطلاب حاضرون.</div>')
        + (bad.length ? `<div class="warn">⚠️ لم تتطابق حالة ${bad.length} طالب مع صفحة مدرستي (${bad.slice(0, 4).map(esc).join('، ')}) — ارجع للتعديل.</div>`
                      : '<p style="font-size:12px;color:#065f46;font-weight:bold;margin:6px 0 0">✓ تمت مطابقة الحالات مع صفحة مدرستي. لم يُحفظ ولم يُرسل شيء بعد.</p>');
      df.innerHTML = (bad.length ? '' : '<button class="btn" data-a="submit">② تأكيد وإرسال إلى مدرستي الآن</button>') + '<button class="btn gray" data-a="back">↩ تعديل</button>' + close;
      stage = 'confirm'; confirmAt = Date.now();
    } else if (m === 'importfail') {
      let btns = ''; try { btns = collectButtons().map(el => norm(label(el))).slice(0, 14).join(' • '); } catch (e) {}
      db.innerHTML = `<div class="warn">⚠️ ${esc(msg || '')}</div><p style="font-size:12px;color:#475569;margin:0 0 6px">${esc(pageDiag())}</p><p style="font-size:11.5px;color:#475569;margin:0">الأزرار الظاهرة: ${esc(btns || '—')}</p>`;
      df.innerHTML = '<button class="btn" data-a="importnow">📥 استيراد مباشر من الصفحة</button><button class="btn gray" data-a="retry">↻ إعادة المحاولة</button>' + close;
    } else if (m === 'diag') {
      db.innerHTML = `<div class="warn">⚠️ ${esc(msg || '')}</div><div>${diagBtns.map((el, i) => `<button class="btn sm gray" style="margin:3px" data-a="pick" data-i="${i}">${esc(norm(label(el)))}</button>`).join('') || '<div class="msg">لا توجد أزرار ظاهرة.</div>'}</div>`;
      df.innerHTML = '<button class="btn" data-a="resubmit">↻ إعادة المحاولة</button>' + close;
    } else if (m === 'late') {
      const f = lateField(findLateModal());
      const last = store.get(K.reason, '');
      let input, note = '';
      if (f && f.tagName === 'SELECT') {
        const opts = [...f.options].filter(o => o.value);
        const cur = f.options[f.selectedIndex];
        input = `<select class="in" id="late">${opts.map(o => `<option${cur && cur.value === o.value ? ' selected' : ''}>${esc(o.text)}</option>`).join('')}</select>`;
        note = `<p style="font-size:11.5px;color:#475569;margin:8px 0 0">تم استيراد ${opts.length} سبب من مدرستي — اختر المناسب.</p>`;
      } else {
        const pre = (f && f.value) || last;
        const max = f && +f.maxLength > 0 ? +f.maxLength : 160;
        const chips = ['عذر تقني', 'انقطاع الإنترنت', 'نسيان الرصد في وقته', 'مهمة مدرسية'].map(t => `<button class="btn sm gray" style="margin:3px" data-a="chip" data-t="${esc(t)}">${esc(t)}</button>`).join('');
        input = `<textarea class="in" id="late" rows="3" maxlength="${max}" placeholder="اكتب سبب الرصد المتأخر (حتى ${max} حرفاً)">${esc(pre)}</textarea><div style="margin-top:6px">${chips}</div>`;
        if (pre) note = `<p style="font-size:11.5px;color:#475569;margin:8px 0 0">تم وضع ${f && f.value ? 'السبب الموجود في مدرستي' : 'آخر سبب استخدمته'} — عدّله إن لزم.</p>`;
      }
      const err = msg ? `<div class="warn" style="background:#fef2f2;border-color:#fca5a5;color:#991b1b">${esc(msg)}</div>` : '';
      db.innerHTML = `<div class="warn">⚠️ ظهرت نافذة «سبب الرصد المتأخر» في مدرستي. أدخل السبب ثم اضغط «إرسال للموافقة»:</div>${err}${input}${note}`;
      df.innerHTML = '<button class="btn" data-a="late">✓ إرسال للموافقة مع السبب</button>' + close;
    } else {
      const rows = students.map((s, i) => `<div class="st ${s.present ? '' : 'ab'}" data-a="toggle" data-i="${i}"><span class="chk">${s.present ? '✓' : '✕'}</span><span class="nm">${s.index}. ${esc(s.name)}</span><span class="tag">${s.present ? 'حاضر' : 'غائب'}</span></div>`).join('');
      db.innerHTML = students.length
        ? `<div class="row" style="margin-bottom:8px"><div id="cnt"></div><button class="btn sm" data-a="all">تحديد الكل حاضر</button></div><div class="list">${rows}</div><p style="font-size:11.5px;color:#475569;margin:8px 0 0">اضغط على اسم الطالب الغائب لإزالة علامة الصح عنه. <b>لن يُحفظ أو يُرسل شيء في مدرستي قبل تأكيدك في الخطوة التالية.</b></p>`
        : '<div class="msg" style="color:#92400e">لم يتم العثور على قائمة طلاب في صفحة مدرستي.</div>';
      df.innerHTML = (students.length ? '<button class="btn" data-a="apply">① مراجعة وتطبيق الحضور والغياب في مدرستي</button>' : '') + close;
      updateCount();
      stage = 'review'; readyAt = Date.now();
    }
    ov.style.display = 'flex';
  }
  function paintStudent(i) {
    const s = students[i], el = root && root.querySelector(`.st[data-i="${i}"]`);
    if (!s || !el) return;
    el.classList.toggle('ab', !s.present);
    el.querySelector('.chk').textContent = s.present ? '✓' : '✕';
    el.querySelector('.tag').textContent = s.present ? 'حاضر' : 'غائب';
  }
  async function applyStage() {
    if (busy || stage !== 'review' || Date.now() - readyAt < 1200) return;
    busy = true;
    try {
      showOverlay('loading', 'جاري تطبيق الحضور والغياب في صفحة مدرستي (بدون حفظ أو إرسال)...');
      const ok = await applyStudents();
      await sleep(300);
      if (!ok) { showOverlay('ready'); return; }
      showOverlay('confirm');
    } finally { busy = false; }
  }
  async function toggleStudent(i) {
    const s = students[i];
    if (!s || busy) return;
    s.present = !s.present; paintStudent(i); updateCount();
    const tr = rowMap().get(compact(s.name));
    const ok = tr ? await setRowStatus(tr, s.present) : false;
    if (!ok) { s.present = !s.present; paintStudent(i); updateCount(); toast(`تعذّر تغيير حالة «${s.name}» في مدرستي`, 'error'); }
  }
  async function setAllPresent() {
    if (busy) return;
    const map = rowMap();
    for (let i = 0; i < students.length; i++) {
      const s = students[i];
      if (s.present && platformStatus(map.get(compact(s.name)) || document.createElement('tr')) !== 'absent') continue;
      s.present = true;
      const tr = map.get(compact(s.name));
      if (tr) await setRowStatus(tr, true);
      paintStudent(i);
    }
    updateCount();
  }
  // المنصة هي مصدر الحقيقة: أي اختلاف في حالة طالب ينعكس على الأداة
  function pullFromPlatform() {
    if (!students.length || !isAttendance() || !$('ov') || $('ov').style.display !== 'flex') return;
    const map = rowMap();
    let changed = false;
    students.forEach((s, i) => {
      const tr = map.get(compact(s.name));
      if (!tr) return;
      const st = platformStatus(tr);
      if ((st === 'present' || st === 'absent') && (st === 'present') !== s.present) { s.present = st === 'present'; paintStudent(i); changed = true; }
    });
    if (changed) updateCount();
  }
  function updateCount() {
    const c = $('cnt');
    if (!c) return;
    const p = students.filter(s => s.present).length;
    c.innerHTML = `<span class="pill p2">حاضر: ${p}</span><span class="pill p3">غائب: ${students.length - p}</span>`;
  }
  function closeOverlay() { const ov = $('ov'); if (ov) ov.style.display = 'none'; }

  function onClick(e) {
    const t = e.target.closest('[data-a]');
    if (!t) return;
    const a = t.dataset.a;
    if (['apply', 'submit', 'resubmit', 'late', 'pick'].includes(a) && !e.isTrusted) return; // لا إرسال إلا بنقرة المعلم الحقيقية
    if (a === 'expand') { lock.set('full'); applyMode('full'); }
    else if (a === 'min') { lock.set('minimized'); applyMode('minimized'); }
    else if (a === 'close') { probeLate = false; lateActive = false; setPhase(null); closeOverlay(); }
    else if (a === 'prev' || a === 'next') {
      weekOffset += a === 'next' ? 1 : -1;
      store.set(K.week, weekOffset);
      slots = []; store.del(K.slots); render(true);
      clickWeekArrow(a);
    }
    else if (a === 'sync') {
      if (!isTimetable()) { const l = findScheduleLink(); if (l) { toast('جاري فتح الجدول المدرسي...'); l.click(); return; } }
      const n = scrapeSchedule().length;
      toast(n ? `تم استيراد ${n} حصة ✓` : 'افتح الجدول المدرسي أولاً', n ? 'success' : 'warn');
    }
    else if (a === 'attend') {
      if ($('ov') && $('ov').style.display === 'flex') return;
      const s = slots.find(x => x.id === t.dataset.id);
      if (!s) return;
      currentSlot = s;
      store.set(K.slotId, s.id, 600e3);
      store.set(K.wk, weekId(), 900e3); // أسبوع الحصة كما في الجدول لحفظ الحالة المؤكدة تحت مفتاحه
      probeLate = false;
      const cell = findLiveCell(s);
      if (!cell) { toast('افتح نفس الأسبوع في منصة مدرستي أولاً (زر «تحديث الجدول»)', 'warn'); return; }
      setPhase('opening_slot');
      showOverlay('loading', '1/3 — جاري فتح الحصة...');
      (cell.querySelector('a, button, [onclick]') || cell).click();
    }
    else if (a === 'toggle') toggleStudent(+t.dataset.i);
    else if (a === 'all') setAllPresent();
    else if (a === 'apply') applyStage();
    else if (a === 'back') showOverlay('ready');
    else if (a === 'submit') {
      if (stage !== 'confirm' || Date.now() - confirmAt < 1200) { toast('راجع الطلاب أولاً، ثم «مراجعة وتطبيق»، ثم «تأكيد وإرسال»', 'warn'); return; }
      stage = 'sending'; submit('');
    }
    else if (a === 'resubmit') { stage = 'sending'; submit(''); }
    else if (a === 'pick') submitPicked(+t.dataset.i);
    else if (a === 'chip') { const i = $('late'); if (i) { i.value = t.dataset.t || ''; try { i.focus(); } catch (e) {} } }
    else if (a === 'importnow') importNow();
    else if (a === 'retry') { lastLoadHint = ''; retriedOpen = false; setPhase('loading_students'); showOverlay('loading', '3/3 — جاري إعادة استيراد الطلاب...'); }
    else if (a === 'late') {
      const v = ($('late') || {}).value;
      if (!v || !v.trim()) { toast('الرجاء إدخال سبب التأخير أولاً', 'warn'); return; }
      submit(v.trim());
    }
  }

  function mount() {
    if (document.getElementById(HOST_ID)) return;
    const parent = document.body || document.documentElement;
    if (!parent) return;
    host = document.createElement('div');
    host.id = HOST_ID;
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${CSS}</style>
      <div class="app">
        <div class="mini" id="mini" data-a="expand"><div><b>تحضير الطلاب — 63.6</b><small>تصميم: عبد الرحمن الثقفي</small></div><button class="btn sm" id="miniImport" style="display:none;background:#fde68a;color:#78350f" data-a="importnow">📥 استيراد الطلاب</button><button class="btn sm" style="background:#fff;color:#065f46" data-a="expand">+ فتح</button></div>
        <div class="full" id="full">
          <div class="hd"><div><b>أداة تحضير الطلاب الذكية — 63.6</b><small>تصميم: عبد الرحمن الثقفي</small></div><button class="x" data-a="min">—</button></div>
          <div class="bar"><i id="prog"></i></div>
          <div class="body">
            <div class="row" id="pagebar" style="display:none;background:#fffbeb;border:1.5px solid #fcd34d;border-radius:12px;padding:8px 12px;color:#92400e;font-weight:bold;font-size:13px"><span>📄 صفحة تحضير مفتوحة في مدرستي — يمكنك استيراد طلابها مباشرة</span><button class="btn sm" data-a="importnow">📥 استيراد الطلاب من هذه الصفحة</button></div>
            <div class="nav"><button data-a="prev" title="الأسبوع السابق">→</button><span id="range">—</span><button data-a="next" title="الأسبوع التالي">←</button></div>
            <div class="row"><div id="stats"></div><button class="btn sm" data-a="sync">🔄 تحديث الجدول</button></div>
            <div class="grid" id="wrap"></div>
          </div>
          <div class="ov" id="ov"><div class="dlg"><div class="dh" id="dh"></div><div class="db" id="db"></div><div class="df" id="df"></div></div></div>
        </div>
      </div><div class="toast" id="toast"></div>`;
    root.addEventListener('click', onClick);
    parent.appendChild(host);
    mode = '';
    mounted = true;
    syncMode();
    render(true);
    toast('✓ تم تشغيل أداة تحضير الطلاب — 63.6');
  }

  /* ───────────── التشغيل ───────────── */
  mount();
  setInterval(() => {
    try {
      tick++;
      if (!document.getElementById(HOST_ID)) { mounted = false; mount(); }
      if (!mounted) return;
      const safe = f => { try { f(); } catch (e) { console.warn('[تحضير]', e); } };
      safe(syncMode);
      safe(autoOpenSchedule);
      safe(() => { if (isTimetable()) { store.set(K.url, location.href, 24 * 3600e3); alignWeek(); if (tick % 3 === 0 || !slots.length) scrapeSchedule(); } });
      safe(worker);
      // شبكة أمان: إن ظهرت نافذة سبب التأخير أثناء الإرسال ولم تُعالَج، نعرضها على الواجهة فوراً
      safe(() => { if (!lateActive && !returning && (getPhase() || {}).p === 'submitting' && findLateModal()) lateFlow(); });
      safe(() => { if ((getPhase() || {}).p === 'ready' && !busy && tick % 2 === 0) pullFromPlatform(); });
      if (tick % 2 === 0) safe(syncImportBtn);
    } catch (e) { console.warn('[تحضير]', e); }
  }, 1000);
})();
