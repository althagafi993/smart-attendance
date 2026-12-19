// ==UserScript==
// @name         أداة تحضير الطلاب الذكية - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      62.0
// @description  تحضير الطلاب آلياً من منصة مدرستي: جدول أسبوعي (5 أعمدة)، تنفيذ في الخلفية، فحص لحظي عبر «الحضور والتحفيز»، استيراد الطلاب، استبعاد الغائبين، ودعم نافذة سبب التأخير.
// @author       عبد الرحمن الثقفي
// @match        *://*.madrasati.sa/*
// @match        *://madrasati.sa/*
// @updateURL    https://althagafi993.github.io/smart-attendance/smart-attendance.user.js
// @downloadURL  https://althagafi993.github.io/smart-attendance/smart-attendance.user.js
// @run-at       document-idle
// @noframes
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  if (window.top !== window.self) return;

  const HOST_ID = 'sa-v62-host';
  document.querySelectorAll('[id^="sa-v"]:not(#' + HOST_ID + ')').forEach(el => el.remove()); // واجهات الإصدارات القديمة
  if (document.getElementById(HOST_ID)) return;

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
  const compact = s => String(s || '').replace(/\s+/g, '');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&', '<': '<', '>': '>', '"': '"', "'": ''' }[c]));
  const label = el => norm(el.innerText || el.textContent || el.value || el.getAttribute('title') || el.getAttribute('aria-label'));
  const countDays = t => WEEK_DAYS.filter(d => d.match.some(m => t.includes(m))).length;

  async function waitFor(fn, ms, step = 250) {
    const end = Date.now() + ms;
    while (Date.now() < end) { const v = fn(); if (v) return v; await sleep(step); }
    return fn() || null;
  }

  // تخزين مع مدة صلاحية (يحل مشكلة بقاء الحالة القديمة إلى الأبد)
  const store = {
    set(k, v, ttl = 6 * 3600e3) { try { localStorage.setItem('sa62_' + k, JSON.stringify({ v, e: Date.now() + ttl })); } catch (e) {} },
    get(k, d = null) {
      try {
        const o = JSON.parse(localStorage.getItem('sa62_' + k));
        if (o && o.e > Date.now()) return o.v;
        localStorage.removeItem('sa62_' + k);
      } catch (e) {}
      return d;
    },
    del(k) { try { localStorage.removeItem('sa62_' + k); } catch (e) {} }
  };
  const lock = {
    get() { try { return sessionStorage.getItem('sa62_lock'); } catch (e) { return null; } },
    set(v) { try { sessionStorage.setItem('sa62_lock', v); } catch (e) {} }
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
  function findBtn(keys, root = document) {
    const els = [...root.querySelectorAll('button, a, input[type="submit"], input[type="button"], [role="button"]')].filter(isVisible);
    const nk = keys.map(compact);
    for (const k of nk) { const e = els.find(el => compact(label(el)) === k); if (e) return e; }
    for (const k of nk) { const e = els.find(el => { const t = compact(label(el)); return t.includes(k) && t.length < k.length + 12; }); if (e) return e; }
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
  function hijri(d) {
    try {
      const p = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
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
  const shortDate = f => { const p = String(f || '').split('/'); return p.length === 3 ? `${+p[2]}/${+p[1]}` : ''; };
  function platformWeek() {
    const m = pageText().match(/(14\d{2}\/\d{2}\/\d{2})\s*[-–—]\s*(14\d{2}\/\d{2}\/\d{2})/);
    if (!m) return null;
    const [a, b] = [m[1], m[2]].sort();
    return { start: a, end: b, label: `${a}  ←  ${b}` };
  }

  /* ───────────── الحالة ───────────── */
  const K = { slots: 'slots', week: 'week', phase: 'phase', slotId: 'slot_id', done: 'done', nav: 'did_nav' };
  let weekOffset = store.get(K.week, defaultOffset());
  let slots = store.get(K.slots, []);
  let students = [];
  let currentSlot = null;
  let busy = false, aligned = false, mounted = false, mode = '', lastKey = '', tick = 0;

  const getPhase = () => store.get(K.phase);                       // { p, t }
  const setPhase = p => p ? store.set(K.phase, { p, t: Date.now() }, 180e3) : store.del(K.phase);
  const doneSet = () => new Set(store.get(K.done, []));
  const weekId = () => (platformWeek() || { start: weekDates(weekOffset)['الأحد'] }).start;

  // بعد إعادة تحميل الصفحة لا نستطيع استعادة قائمة الطلاب، فنبدأ من جديد
  if (['ready', 'submitting'].includes((getPhase() || {}).p)) setPhase(null);

  /* ───────────── كشف الصفحات ───────────── */
  const findScheduleLink = () =>
    [...document.querySelectorAll('a, button')].find(el => {
      if (!isVisible(el)) return false;
      const t = compact(label(el));
      return t.length < 30 && (t.includes('الجدولالمدرسي') || t.includes('الجدولالدراسي'));
    }) || null;
  const isTimetable = () => countDays(pageText()) >= 3 || /\/teacher\/schedule/i.test(location.href);
  const isAttendance = () => { const t = pageText(); return (t.includes('حاضر') && t.includes('غائب')) || t.includes('رصد الغياب'); };
  const dashboardReady = () => Boolean(findScheduleLink()) || isTimetable();

  /* ───────────── أزرار حالة التحضير الفعلية ───────────── */
  const SAVE_OR_SEND_KEYS = ['حفظ الغياب', 'حفظ التحضير', 'اعتماد التحضير', 'إرسال للموافقة', 'ارسال للموافقة', 'إرسال الموافقة', 'ارسال الموافقة', 'رصد الغياب', 'تحضير الطلاب', 'حفظ'];
  const findSaveOrSendBtn = () => findBtn(SAVE_OR_SEND_KEYS);
  const findBackOnlyBtn = () => findBtn(['عودة', 'رجوع', 'العودة']);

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

  // لا نعتمد على كلاسات عامة مثل .text-success لأنها تُعطي نتائج خاطئة (تُعلّم الحصص غير المحضرة كمحضرة)
  const cellAttended = cell => /تم رصد الغياب|تم تحضير الطلاب/.test(cell.innerText || '');

  function scrapeSchedule() {
    if (!isTimetable()) return [];
    const wk = weekId(), done = doneSet(), out = [];
    eachScheduleCell(({ cell, raw, dayName, periodNum, periodOrder }) => {
      const g = raw.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)/);
      const subj = SUBJECTS.find(s => raw.includes(s)) || raw.slice(0, 28);
      const id = `${dayName}_${periodOrder}_${subj}`.replace(/\s+/g, '_');
      out.push({
        id, dayName, periodNum, periodOrder, subjectName: subj,
        gradeName: g ? g[1].trim() : '—', sectionCode: g ? g[2].trim() : '—',
        studentsAttended: cellAttended(cell) || done.has(wk + '|' + id)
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
    if (p.start !== weekDates(weekOffset)['الأحد'] && weekOffset === 1) clickWeekArrow('next');
  }
  function autoOpenSchedule() {
    if (isTimetable() || isAttendance() || getPhase() || store.get(K.nav)) return;
    const l = findScheduleLink();
    if (l) { store.set(K.nav, 1, 6 * 3600e3); toast('تم فتح «الجدول المدرسي» تلقائياً...'); l.click(); }
  }

  /* ───────────── الطلاب على صفحة المنصة ───────────── */
  function getStudentRows() {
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
  const isSelected = el => el.checked || el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-checked') === 'true' ||
    /\b(active|selected|checked)\b/.test(el.className || '');

  function setRowStatus(tr, present) {
    const keys = present ? ['حاضر', 'حضور'] : ['غائب', 'غياب'];
    const sel = tr.querySelector('select');
    if (sel) {
      const o = [...sel.options].find(o => keys.some(k => compact(o.text).includes(k)));
      if (o) { setNative(sel, o.value); return true; }
    }
    const ctrl = [...tr.querySelectorAll('button, label, a, [role="button"], [role="radio"], input[type="radio"], input[type="checkbox"]')].find(el => {
      let t = compact(label(el));
      if (el.matches('input')) {
        const lb = (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.closest('label');
        t += compact((el.value || '') + (el.getAttribute('aria-label') || '') + (el.title || '') + (lb ? lb.innerText : ''));
      }
      return t.length <= 10 && keys.some(k => t.includes(k));
    });
    if (!ctrl) return false;
    if (!isSelected(ctrl)) ctrl.click();
    return true;
  }
  function applyStudents() {
    const map = new Map(getStudentRows().map(r => [compact(r.name), r.tr]));
    const failed = [];
    students.forEach(s => {
      const tr = map.get(compact(s.name));
      const ok = tr ? setRowStatus(tr, s.present) : false;
      if (!ok && !s.present) failed.push(s.name);
    });
    if (failed.length) {
      toast(`تعذّر تسجيل غياب: ${failed.slice(0, 3).join('، ')}${failed.length > 3 ? '…' : ''} — لم يُحفظ شيء`, 'error');
      return false;
    }
    return true;
  }

  /* ───────────── نافذة سبب التأخير ───────────── */
  const LATE_KEYS = ['سبب التحضير المتأخر', 'سبب التأخير', 'سبب التأخر', 'التحضير المتأخر', 'مبرر التأخر'];
  function findLateModal() {
    const dlg = [...document.querySelectorAll('.modal, [role="dialog"], .swal2-popup, .cdk-overlay-pane, mat-dialog-container')]
      .find(el => isVisible(el) && LATE_KEYS.some(k => (el.innerText || '').includes(k)));
    if (dlg) return dlg;
    if (LATE_KEYS.some(k => pageText().includes(k))) {
      const f = [...document.querySelectorAll('textarea, input[type="text"]')].find(isVisible);
      if (f) return f.closest('form, .modal, [role="dialog"]') || f.parentElement.parentElement;
    }
    return null;
  }
  const lateField = m => m && [...m.querySelectorAll('textarea, input[type="text"], input:not([type]), select')].find(isVisible);

  /* ───────────── العامل الخلفي ───────────── */
  async function worker() {
    const ph = getPhase();
    if (!ph || busy) return;
    const age = Date.now() - ph.t;
    if (!currentSlot) currentSlot = slots.find(s => s.id === store.get(K.slotId)) || null;
    if (!$('ov') || $('ov').style.display !== 'flex') showOverlay('loading');

    if (!['opening_slot', 'loading_students'].includes(ph.p)) return;
    if (age > 40000) { setPhase(null); closeOverlay(); toast('انتهت المهلة قبل تحميل الحصة، حاول مرة أخرى', 'error'); return; }

    if (ph.p === 'opening_slot') {
      if (age < 1500 || isTimetable()) return;
      const b = isAttendance() ? null : findBtn(['الحضور والتحفيز']);
      if (b) { b.click(); }
      if (b || isAttendance()) setPhase('loading_students');
      return;
    }
    // loading_students: فحص لحظي لأزرار الحفظ / إرسال للموافقة / عودة
    if (!isAttendance()) return;
    const rows = getStudentRows();
    const saveOrSend = findSaveOrSendBtn();
    const backOnly = !saveOrSend && findBackOnlyBtn();

    if (!rows.length && !saveOrSend && !backOnly && age < 12000) return;
    await sleep(500);

    // إذا وُجد زر «عودة» فقط ولا يوجد زر «حفظ» أو «إرسال للموافقة» => الحصة محضرة فعلياً
    if (!findSaveOrSendBtn() && findBackOnlyBtn()) {
      markSlotAttended(true);
      setPhase(null);
      closeOverlay();
      render(true);
      toast('✓ هذه الحصة محضرة فعلياً في منصة مدرستي (تم تحديث الحالة)');
      setTimeout(() => { const b = findBackOnlyBtn(); if (b) b.click(); else { const l = findScheduleLink(); if (l) l.click(); } }, 700);
      return;
    }

    // يوجد «حفظ» أو «إرسال للموافقة» => الحصة غير محضرة ويمكن تحضيرها الآن
    students = getStudentRows().map((r, i) => ({ index: i + 1, name: r.name, present: true }));
    setPhase('ready');
    showOverlay('ready');
    toast(students.length ? `الحصة غير محضرة — تم استيراد ${students.length} طالب ✓` : 'لم أستطع قراءة قائمة الطلاب من الصفحة', students.length ? 'success' : 'warn');
  }

  function markSlotAttended(attended) {
    if (!currentSlot) return;
    currentSlot.studentsAttended = attended;
    const d = doneSet();
    const key = weekId() + '|' + currentSlot.id;
    if (attended) d.add(key); else d.delete(key);
    store.set(K.done, [...d], 12 * 3600e3);
    store.set(K.slots, slots, 12 * 3600e3);
  }

  function finish() {
    markSlotAttended(true);
    setPhase(null);
    closeOverlay();
    render(true);
    toast('✓ تم تحضير الطلاب في منصة مدرستي بنجاح');
    setTimeout(() => { const l = findScheduleLink(); if (l) l.click(); }, 800); // العودة للجدول
  }

  async function submit(reason) {
    if (busy) return;
    busy = true;
    try {
      if (!reason) {
        if (!applyStudents()) return;
        const save = findSaveOrSendBtn();
        if (!save) { toast('لم أجد زر الحفظ أو إرسال الموافقة في صفحة مدرستي', 'error'); return; }
        setPhase('submitting');
        toast('جاري الإرسال... يرجى الانتظار للتحقق من نافذة سبب التأخير');
        save.click();
        const m = await waitFor(findLateModal, 3200);
        if (m) { showOverlay('late'); toast('ظهرت نافذة «سبب التأخير» — أدخل السبب لإتمام التحضير', 'warn'); return; }
        finish();
      } else {
        const m = findLateModal();
        if (!m) { finish(); return; }
        const f = lateField(m);
        if (f && f.tagName === 'SELECT') {
          const o = [...f.options].find(o => o.value && compact(o.text) === compact(reason)) || [...f.options].find(o => o.value);
          if (o) setNative(f, o.value);
        } else if (f) setNative(f, reason);
        const ok = findBtn(['إرسال', 'تأكيد', 'حفظ', 'اعتماد', 'موافق'], m);
        if (!ok) { toast('لم أجد زر الإرسال في نافذة السبب', 'error'); return; }
        ok.click();
        const closed = await waitFor(() => !findLateModal(), 4000);
        if (closed) finish(); else toast('لم تُغلق نافذة السبب — تأكد من تعبئة الحقول المطلوبة في مدرستي', 'warn');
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
  .in{width:100%;padding:11px 14px;border:1.5px solid #059669;border-radius:10px;font-size:13.5px}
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
    const range = real ? real.label : `${weekDates(weekOffset)['الأحد']}  ←  ${weekDates(weekOffset)['الخميس']}`;
    const key = range + '|' + slots.map(s => s.id + s.studentsAttended).join(',');
    if (!force && key === lastKey) return;
    lastKey = key;
    $('range').textContent = range;
    const total = slots.length, done = slots.filter(s => s.studentsAttended).length, pct = total ? Math.round(done / total * 100) : 0;
    $('prog').style.width = pct + '%';
    stats.innerHTML = `<span class="pill p1">الكل: ${total}</span><span class="pill p2">✓ محضرة: ${done} (${pct}%)</span><span class="pill p3">غير محضرة: ${total - done}</span>`;
    if (!total) { wrap.innerHTML = '<div class="empty">جاري استيراد الجدول المدرسي... (أو اضغط «تحديث الجدول»)</div>'; return; }
    const dates = weekDates(weekOffset);
    wrap.innerHTML = WEEK_DAYS.map(d => {
      const cards = slots.filter(s => s.dayName === d.key).sort((a, b) => a.periodOrder - b.periodOrder).map(s => {
        const head = `<div class="t"><span>${esc(s.periodNum)} (${shortDate(dates[d.key])})</span><em>${s.studentsAttended ? '✓ محضرة' : 'غير محضرة'}</em></div>`;
        const info = `<h4>${esc(s.subjectName)}</h4><p>${esc(s.gradeName)} • فصل ${esc(s.sectionCode)}</p>`;
        return s.studentsAttended
          ? `<div class="card ok">${head}${info}<div class="done">✓ تم تحضير الطلاب</div></div>`
          : `<div class="card no">${head}${info}<button data-a="attend" data-id="${esc(s.id)}">تحضير الطلاب الآن</button></div>`;
      }).join('');
      return `<div class="col"><div class="day">${d.key} ${dates[d.key]}</div>${cards || '<div style="text-align:center;font-size:11px;color:#475569">—</div>'}</div>`;
    }).join('');
  }

  function showOverlay(m) {
    const ov = $('ov'), db = $('db'), df = $('df');
    if (!ov) return;
    $('dh').textContent = currentSlot ? `تحضير: ${currentSlot.subjectName} — ${currentSlot.dayName} (${currentSlot.periodNum})` : 'تحضير الطلاب';
    const close = '<button class="btn gray" data-a="close">إغلاق</button>';
    if (m === 'loading') {
      db.innerHTML = '<div class="msg">جاري فتح الحصة و«الحضور والتحفيز» وفحص حالة التحضير واستيراد الطلاب...</div>';
      df.innerHTML = close;
    } else if (m === 'late') {
      const f = lateField(findLateModal());
      const input = f && f.tagName === 'SELECT'
        ? `<select class="in" id="late">${[...f.options].filter(o => o.value).map(o => `<option>${esc(o.text)}</option>`).join('')}</select>`
        : '<input class="in" id="late" type="text" placeholder="مثال: عذر تقني / انقطاع الإنترنت / مهمة مدرسية...">';
      db.innerHTML = `<div class="warn">⚠️ ظهرت نافذة «سبب التحضير المتأخر» في مدرستي. أدخل السبب لإتمام التحضير:</div>${input}`;
      df.innerHTML = '<button class="btn" data-a="late">✓ إرسال السبب وإتمام التحضير</button>' + close;
    } else {
      const rows = students.map((s, i) => `<div class="st ${s.present ? '' : 'ab'}" data-a="toggle" data-i="${i}"><span class="chk">${s.present ? '✓' : '✕'}</span><span class="nm">${s.index}. ${esc(s.name)}</span><span class="tag">${s.present ? 'حاضر' : 'غائب'}</span></div>`).join('');
      db.innerHTML = students.length
        ? `<div class="row" style="margin-bottom:8px"><div id="cnt"></div><button class="btn sm" data-a="all">تحديد الكل حاضر</button></div><div class="list">${rows}</div><p style="font-size:11.5px;color:#475569;margin:8px 0 0">اضغط على اسم الطالب الغائب لإزالة علامة الصح عنه.</p>`
        : '<div class="msg" style="color:#92400e">لم يتم العثور على قائمة طلاب في صفحة مدرستي.</div>';
      df.innerHTML = (students.length ? '<button class="btn" data-a="submit">✓ تحضير الطلاب في منصة مدرستي الآن</button>' : '') + close;
      updateCount();
    }
    ov.style.display = 'flex';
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
    if (a === 'expand') { lock.set('full'); applyMode('full'); }
    else if (a === 'min') { lock.set('minimized'); applyMode('minimized'); }
    else if (a === 'close') { setPhase(null); closeOverlay(); }
    else if (a === 'prev' || a === 'next') {
      weekOffset += a === 'next' ? 1 : -1;
      store.set(K.week, weekOffset);
      clickWeekArrow(a);
    }
    else if (a === 'sync') {
      if (!isTimetable()) { const l = findScheduleLink(); if (l) { toast('جاري فتح الجدول المدرسي...'); l.click(); return; } }
      const n = scrapeSchedule().length;
      toast(n ? `تم استيراد ${n} حصة ✓` : 'افتح الجدول المدرسي أولاً', n ? 'success' : 'warn');
    }
    else if (a === 'attend') {
      const s = slots.find(x => x.id === t.dataset.id);
      if (!s) return;
      currentSlot = s;
      store.set(K.slotId, s.id, 600e3);
      const cell = findLiveCell(s);
      if (!cell) { toast('افتح نفس الأسبوع في منصة مدرستي أولاً (زر «تحديث الجدول»)', 'warn'); return; }
      setPhase('opening_slot');
      showOverlay('loading');
      (cell.querySelector('a, button, [onclick]') || cell).click();
    }
    else if (a === 'toggle') {
      const s = students[+t.dataset.i];
      if (!s) return;
      s.present = !s.present;
      t.classList.toggle('ab', !s.present);
      t.querySelector('.chk').textContent = s.present ? '✓' : '✕';
      t.querySelector('.tag').textContent = s.present ? 'حاضر' : 'غائب';
      updateCount();
    }
    else if (a === 'all') { students.forEach(s => (s.present = true)); showOverlay('ready'); }
    else if (a === 'submit') submit('');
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
        <div class="mini" id="mini" data-a="expand"><div><b>تحضير الطلاب — 62.0</b><small>تصميم: عبد الرحمن الثقفي</small></div><button class="btn sm" style="background:#fff;color:#065f46" data-a="expand">+ فتح</button></div>
        <div class="full" id="full">
          <div class="hd"><div><b>أداة تحضير الطلاب الذكية — 62.0</b><small>تصميم: عبد الرحمن الثقفي</small></div><button class="x" data-a="min">—</button></div>
          <div class="bar"><i id="prog"></i></div>
          <div class="body">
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
    toast('✓ تم تشغيل أداة تحضير الطلاب — 62.0');
  }

  /* ───────────── التشغيل ───────────── */
  mount();
  setInterval(() => {
    try {
      tick++;
      if (!document.getElementById(HOST_ID)) { mounted = false; mount(); }
      if (!mounted) return;
      syncMode();
      autoOpenSchedule();
      if (isTimetable()) { alignWeek(); if (tick % 3 === 0 || !slots.length) scrapeSchedule(); }
      worker();
    } catch (e) { console.warn('[تحضير]', e); }
  }, 1000);
})();
