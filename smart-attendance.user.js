// ==UserScript==
// @name         أداة تحضير الطلاب الذكية - منصة مدرستي (الإصدار 60)
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      60.0
// @description  الإصدار 60.0: مخصص بالكامل لتحضير الطلاب فقط — 5 قوائم يومية (الأحد إلى الخميس) مع إخفاء الحصص الفارغة، تنفيذ لحظي في الخلفية عبر زر «الحضور والتحفيز»، واستيراد الطلاب داخل الأداة مع دعم نافذة سبب التأخير.
// @author       عبد الرحمن الثقفي
// @match        *://*.madrasati.sa/*
// @match        *://madrasati.sa/*
// @match        *://schools.madrasati.sa/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  if (window.top !== window.self) return;

  // تنظيف أي واجهات من إصدارات سابقة
  ['sa-v51-app', 'sa-v56-app', 'sa-v564-app', 'sa-v565-app'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.remove();
  });

  const APP_ID = 'sa-v60-app';
  if (document.getElementById(APP_ID)) return;

  const C_GREEN_DARK  = '#065f46';
  const C_GREEN_MAIN  = '#059669';
  const C_GREEN_LIGHT = '#10b981';
  const C_GREEN_SOFT  = '#ecfdf5';
  const C_GREEN_BDR   = '#6ee7b7';
  const C_WHITE       = '#ffffff';
  const C_RED_MAIN    = '#dc2626';
  const C_RED_DARK    = '#991b1b';
  const C_RED_SOFT    = '#fef2f2';
  const C_RED_BDR     = '#fca5a5';
  const C_AMBER_MAIN  = '#d97706';
  const C_SLATE_DARK  = '#1e293b';
  const C_SLATE_MUTED = '#475569';

  const ALL_SAUDI_SUBJECTS = [
    "الرياضيات", "الرياضيات 1", "الرياضيات 2", "الرياضيات 3",
    "لغتي", "لغتي الخالدة", "الكفايات اللغوية", "الدراسات الأدبية", "الدراسات البلاغية والنقدية",
    "القرآن الكريم وتفسيره", "الدراسات الإسلامية", "التوحيد", "الفقه", "الحديث",
    "العلوم", "الفيزياء", "الكيمياء", "الأحياء", "علم البيئة", "علوم الأرض والفضاء",
    "الدراسات الاجتماعية", "التاريخ", "الجغرافيا", "التربية الوطنية",
    "اللغة الإنجليزية", "المهارات الرقمية", "تقنية رقمية", "علم البيانات", "الذكاء الاصطناعي",
    "التربية الفنية", "التربية البدنية والدفاع عن النفس", "المهارات الحياتية والأسرية",
    "التفكير الناقد", "المعرفة المالية", "إدارة الأعمال", "المبادئ القانونية", "اللياقة والثقافة الصحية"
  ];

  const WEEK_DAYS = [
    { key: 'الأحد', match: ['الأحد', 'الاحد'], offset: 0 },
    { key: 'الاثنين', match: ['الاثنين', 'الإثنين'], offset: 1 },
    { key: 'الثلاثاء', match: ['الثلاثاء'], offset: 2 },
    { key: 'الأربعاء', match: ['الأربعاء', 'الاربعاء'], offset: 3 },
    { key: 'الخميس', match: ['الخميس'], offset: 4 }
  ];

  const sleep = (ms) => new Promise(res => setTimeout(res, ms));
  const compactArabic = (str) => String(str || '').replace(/\s+/g, '').trim();

  function safeJsonParse(raw, fallback) {
    try {
      if (!raw || typeof raw !== 'string') return fallback;
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : fallback;
    } catch (e) { return fallback; }
  }

  function setStageState(key, val) {
    try { if (val === null || val === undefined) sessionStorage.removeItem(key); else sessionStorage.setItem(key, val); } catch (e) {}
    try { if (val === null || val === undefined) localStorage.removeItem(key); else localStorage.setItem(key, val); } catch (e) {}
  }

  function getStageState(key) {
    try { const s = sessionStorage.getItem(key); if (s !== null) return s; } catch (e) {}
    try { const l = localStorage.getItem(key); if (l !== null) return l; } catch (e) {}
    return null;
  }

  function showToast(msg, type = 'success') {
    const parent = document.body || document.documentElement;
    if (!parent) return;
    let t = document.getElementById('sa-v60-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'sa-v60-toast';
      t.style.cssText = `position:fixed!important;bottom:22px!important;left:50%!important;transform:translateX(-50%)!important;z-index:2147483647!important;padding:10px 22px!important;border-radius:99px!important;font-family:Segoe UI,Tahoma,sans-serif!important;font-size:13px!important;font-weight:bold!important;color:${C_WHITE}!important;box-shadow:0 8px 24px rgba(0,0,0,0.32)!important;direction:rtl!important;transition:opacity 0.25s ease!important;pointer-events:none!important;`;
      parent.appendChild(t);
    }
    t.style.background = type === 'warn' ? C_AMBER_MAIN : (type === 'error' ? C_RED_MAIN : C_GREEN_DARK);
    t.textContent = msg;
    t.style.opacity = '1';
    clearTimeout(t.__hideTimer);
    t.__hideTimer = setTimeout(() => { t.style.opacity = '0'; }, 4000);
  }

  function getDefaultWeekOffsetForNextWorkday() {
    const day = new Date().getDay();
    return (day === 5 || day === 6) ? 1 : 0;
  }

  function formatHijriDate(dateObj) {
    try {
      const formatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
        year: 'numeric', month: '2-digit', day: '2-digit'
      });
      const parts = formatter.formatToParts(dateObj);
      const y = parts.find(p => p.type === 'year')?.value || '';
      const m = parts.find(p => p.type === 'month')?.value || '';
      const d = parts.find(p => p.type === 'day')?.value || '';
      if (y && m && d) return `${y}/${m}/${d}`;
    } catch (e) {}
    return `${dateObj.getFullYear()}/${String(dateObj.getMonth() + 1).padStart(2, '0')}/${String(dateObj.getDate()).padStart(2, '0')}`;
  }

  function getSundayOfWeekOffset(weekOffset) {
    const now = new Date();
    const sunday = new Date(now);
    sunday.setHours(12, 0, 0, 0);
    sunday.setDate(now.getDate() - now.getDay() + (weekOffset * 7));
    return sunday;
  }

  function getWeekDatesMap(weekOffset) {
    const sunday = getSundayOfWeekOffset(weekOffset);
    const map = {};
    WEEK_DAYS.forEach(d => {
      const target = new Date(sunday);
      target.setDate(sunday.getDate() + d.offset);
      map[d.key] = formatHijriDate(target);
    });
    return map;
  }

  function shortSlotDate(full) {
    const p = String(full || '').split('/');
    if (p.length !== 3) return '';
    return `${parseInt(p[2], 10)}/${parseInt(p[1], 10)}`;
  }

  function getWeekRangeLabel(weekOffset) {
    const dates = getWeekDatesMap(weekOffset);
    return `${dates['الأحد']}  ←  ${dates['الخميس']}`;
  }

  function syncRealWeekDateFromMadrasati() {
    const bodyTxt = document.body ? (document.body.innerText || '') : '';
    const m = bodyTxt.match(/(14\d{2}\/\d{2}\/\d{2})\s*[-–—]\s*(14\d{2}\/\d{2}\/\d{2})/);
    if (m) {
      const [d1, d2] = [m[1], m[2]].sort();
      return { rawStart: d1, rawEnd: d2, label: `${d1}  ←  ${d2}` };
    }
    return null;
  }

  function normalizeDayName(raw) {
    const found = WEEK_DAYS.find(d => d.match.some(m => (raw || '').includes(m)));
    return found ? found.key : 'الأحد';
  }

  function extractPeriodOrder(periodText) {
    const d0 = (periodText || '').match(/\d+/);
    if (d0 && Number(d0[0]) >= 1 && Number(d0[0]) <= 12) return Number(d0[0]);
    const map = [
      { n: 1, k: ['الأولى', 'الاولى'] }, { n: 2, k: ['الثانية'] },
      { n: 3, k: ['الثالثة'] }, { n: 4, k: ['الرابعة'] },
      { n: 5, k: ['الخامسة'] }, { n: 6, k: ['السادسة'] },
      { n: 7, k: ['السابعة'] }, { n: 8, k: ['الثامنة'] }
    ];
    for (const item of map) if (item.k.some(w => (periodText || '').includes(w))) return item.n;
    return 99;
  }

  function getControlLabel(el) {
    if (!el) return '';
    return (el.innerText || el.textContent || el.value || el.getAttribute('title') || el.getAttribute('aria-label') || '')
      .replace(/\s+/g, ' ').trim();
  }

  function isElementVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 6 && rect.height > 6;
  }

  function findScheduleIconOrLink() {
    return Array.from(document.querySelectorAll('a, button')).find(el => {
      if (el.closest('#' + APP_ID) || !isElementVisible(el)) return false;
      const t = compactArabic(getControlLabel(el));
      return t.includes('الجدولالمدرسي') || t.includes('الجدولالدراسي');
    }) || null;
  }

  function isTimetablePageActive() {
    const bodyTxt = document.body ? (document.body.innerText || '') : '';
    const daysFound = ['الأحد', 'الاحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'].filter(d => bodyTxt.includes(d)).length;
    return (daysFound >= 3) || location.href.toLowerCase().includes('/teacher/schedule');
  }

  function isTeacherDashboardReady() {
    return Boolean(findScheduleIconOrLink()) || isTimetablePageActive();
  }

  function isAttendancePageActive() {
    const txt = document.body ? (document.body.innerText || '') : '';
    return (
      txt.includes('الحضور والتحفيز') ||
      txt.includes('رصد الغياب') ||
      txt.includes('تحضير الطلاب') ||
      (txt.includes('حاضر') && txt.includes('غائب'))
    );
  }

  function findLateAttendancePromptElement() {
    const txt = document.body ? (document.body.innerText || '') : '';
    const hasKeywords = (
      txt.includes('سبب التحضير المتأخر') ||
      txt.includes('سبب التأخير') ||
      txt.includes('التحضير المتأخر') ||
      txt.includes('مبرر التأخر')
    );
    if (!hasKeywords) return null;

    const modalOrField = Array.from(document.querySelectorAll('.modal, [role="dialog"], textarea, input[type="text"], select'))
      .find(el => !el.closest('#' + APP_ID) && isElementVisible(el));
    return modalOrField || true;
  }

  function findBtn(keywords, rootDoc = document) {
    const normKeys = keywords.map(compactArabic);
    return Array.from(rootDoc.querySelectorAll('button, a, input[type="submit"], input[type="button"]')).find(el => {
      if (el.closest && el.closest('#' + APP_ID)) return false;
      if (!isElementVisible(el)) return false;
      const t = compactArabic(getControlLabel(el));
      return normKeys.some(k => t === k || t.includes(k));
    }) || null;
  }

  // مفاتيح تخزين الإصدار 60 المستقلة تماماً
  const LIVE_SLOTS_KEY      = 'sa_v60_live_slots';
  const WEEK_OFFSET_KEY     = 'sa_v60_week_offset';
  const MANUAL_LOCK_KEY     = 'sa_v60_manual_lock';
  const CURRENT_SLOT_ID_KEY = 'sa_v60_current_slot_id';
  const AUTO_NAV_KEY        = 'sa_v60_did_auto_nav_sched';
  const BG_PHASE_KEY        = 'sa_v60_bg_phase'; // idle | opening_slot | clicking_att | students_ready | submitting

  const savedOffsetRaw = getStageState(WEEK_OFFSET_KEY);
  let currentWeekOffset = (savedOffsetRaw !== null) ? Number(savedOffsetRaw) : getDefaultWeekOffsetForNextWorkday();
  let liveSlots = safeJsonParse(getStageState(LIVE_SLOTS_KEY), []);
  if (!Array.isArray(liveSlots)) liveSlots = [];
  let importedStudents = [];
  let activeSlotForModal = null;
  let lastScheduleRenderKey = '';
  let didAutoSyncWeekOnce = false;
  let bgWorkerBusy = false;

  function autoOpenSchoolScheduleLink() {
    if (isTimetablePageActive() || isAttendancePageActive()) return;
    if (getStageState(AUTO_NAV_KEY) === '1') return;
    const schedLink = findScheduleIconOrLink();
    if (schedLink) {
      setStageState(AUTO_NAV_KEY, '1');
      applyUiMode('full');
      showToast('تم فتح «الجدول المدرسي» تلقائياً...');
      schedLink.click();
    }
  }

  function detectStudentsAttendanceStatus(cell) {
    const html = (cell.innerHTML || '').toLowerCase();
    const txt = (cell.innerText || '').trim();
    return (
      txt.includes('تم رصد') ||
      txt.includes('تم تحضير الطلاب') ||
      txt.includes('محضرة') ||
      Boolean(cell.querySelector('.fa-user-check, .fa-check-circle, .text-success, .border-success, .bg-success')) ||
      html.includes('fa-user-check') ||
      html.includes('check-circle')
    );
  }

  function findLiveCellForSlot(slot) {
    if (!slot) return null;
    const daysKeywords = ['الأحد', 'الاحد', 'الإثنين', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الاربعاء', 'الخميس'];
    for (const tbl of document.querySelectorAll('table')) {
      if (tbl.closest('#' + APP_ID)) continue;
      if (daysKeywords.filter(d => (tbl.innerText || '').includes(d)).length < 2) continue;

      const headers = Array.from(tbl.querySelectorAll('thead th, thead td, tr:first-child th, tr:first-child td'))
        .map(h => (h.innerText || '').trim().replace(/\s+/g, ' '));

      for (const tr of tbl.querySelectorAll('tbody tr, tr')) {
        const cells = Array.from(tr.querySelectorAll('th, td'));
        if (cells.length < 2) continue;
        const rowLabel = (cells[0].innerText || '').trim().replace(/\s+/g, ' ');
        const isRowDay = daysKeywords.some(d => rowLabel.includes(d));

        for (let cIdx = 1; cIdx < cells.length; cIdx++) {
          const cell = cells[cIdx];
          const rawTxt = (cell.innerText || '').trim().replace(/\s+/g, ' ');
          if (!rawTxt || rawTxt.length < 3) continue;
          const dName = normalizeDayName(isRowDay ? rowLabel : (headers[cIdx] || ''));
          const pOrder = extractPeriodOrder(isRowDay ? (headers[cIdx] || `الحصة ${cIdx}`) : rowLabel);
          if (dName === slot.dayName && pOrder === slot.periodOrder && rawTxt.includes(slot.subjectName.slice(0, 6))) {
            return cell;
          }
        }
      }
    }
    return null;
  }

  function scrapeLiveScheduleFromMadrasati() {
    if (!isTimetablePageActive()) return [];
    const daysKeywords = ['الأحد', 'الاحد', 'الإثنين', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الاربعاء', 'الخميس'];
    const extracted = [];

    document.querySelectorAll('table').forEach(tbl => {
      if (tbl.closest('#' + APP_ID)) continue;
      if (daysKeywords.filter(d => (tbl.innerText || '').includes(d)).length < 2) return;

      const headers = Array.from(tbl.querySelectorAll('thead th, thead td, tr:first-child th, tr:first-child td'))
        .map(h => (h.innerText || '').trim().replace(/\s+/g, ' '));

      tbl.querySelectorAll('tbody tr, tr').forEach((tr, rIdx) => {
        if (rIdx === 0 && tr.querySelectorAll('th').length > 1) return;
        const cells = Array.from(tr.querySelectorAll('th, td'));
        if (cells.length < 2) return;
        const rowLabel = (cells[0].innerText || '').trim().replace(/\s+/g, ' ');
        const isRowDay = daysKeywords.some(d => rowLabel.includes(d));

        cells.forEach((cell, cIdx) => {
          if (cIdx === 0) return;
          const rawTxt = (cell.innerText || '').trim().replace(/\s+/g, ' ');
          // ✅ إخفاء الحصص الفارغة تماماً
          if (!rawTxt || rawTxt.length < 3 || rawTxt === '-' || rawTxt === 'لا يوجد' || rawTxt === 'فارغ') return;

          const dayName = normalizeDayName(isRowDay ? rowLabel : (headers[cIdx] || ''));
          const periodNum = isRowDay ? (headers[cIdx] || `الحصة ${cIdx}`) : rowLabel;
          const periodOrder = extractPeriodOrder(periodNum);
          const gMatch = rawTxt.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)/);
          const subj = ALL_SAUDI_SUBJECTS.find(s => rawTxt.includes(s)) || rawTxt.slice(0, 28);
          const studentsAttended = detectStudentsAttendanceStatus(cell);

          const slotId = `${dayName}_${periodOrder}_${subj}`.replace(/\s+/g, '_');
          extracted.push({
            id: slotId, dayName, periodNum, periodOrder, subjectName: subj,
            gradeName: gMatch ? gMatch[1].trim() : '—',
            sectionCode: gMatch ? gMatch[2].trim() : '—',
            studentsAttended
          });
        });
      });
    });

    if (extracted.length > 0) {
      liveSlots = extracted;
      setStageState(LIVE_SLOTS_KEY, JSON.stringify(liveSlots));
      renderScheduleDashboard(false);
    }
    return extracted;
  }

  // استيراد بيانات الطلاب من صفحة «الحضور والتحفيز» في الخلفية
  function scrapeStudentsFromBackgroundPage() {
    const rows = Array.from(document.querySelectorAll('table tbody tr')).filter(tr => !tr.closest('#' + APP_ID));
    const list = [];
    rows.forEach((tr, idx) => {
      const cells = Array.from(tr.querySelectorAll('td'));
      if (cells.length < 2) return;
      const nameCandidate = cells.map(c => (c.innerText || '').trim()).find(t => t.split(/\s+/).length >= 2 && t.length > 6 && !t.includes('حاضر'));
      if (!nameCandidate) return;
      list.push({ index: idx + 1, name: nameCandidate.replace(/\s+/g, ' ').trim(), status: 'حاضر' });
    });
    return list;
  }

  // إدارة نافذة استعراض الطلاب داخل الأداة (الواجهة تبقى ثابتة وجميلة)
  function openStudentsOverlay(slot, students, mode = 'ready') {
    activeSlotForModal = slot;
    const overlay = document.getElementById('sa-v60-students-overlay');
    const titleEl = document.getElementById('sa-v60-modal-title');
    const bodyEl  = document.getElementById('sa-v60-modal-body');
    const footEl  = document.getElementById('sa-v60-modal-footer');
    if (!overlay || !titleEl || !bodyEl || !footEl) return;

    titleEl.textContent = slot ? `تحضير طلاب: ${slot.subjectName} — ${slot.dayName} (${slot.periodNum})` : 'تحضير الطلاب';

    if (mode === 'loading') {
      bodyEl.innerHTML = `<div style="text-align:center;padding:34px 16px;color:${C_GREEN_DARK};font-weight:bold;font-size:14px;">جاري مزامنة الحصة وفتح «الحضور والتحفيز» واستيراد الطلاب في الخلفية...</div>`;
      footEl.innerHTML = `<button data-action="close-modal" type="button" style="background:#f1f5f9;color:${C_SLATE_DARK};border:none;padding:9px 18px;border-radius:10px;font-weight:bold;cursor:pointer;">إغلاق</button>`;
    } else if (mode === 'late_reason') {
      bodyEl.innerHTML = `
        <div style="background:#fffbeb;border:1.5px solid #fcd34d;border-radius:12px;padding:14px;color:#92400e;margin-bottom:12px;font-size:13px;font-weight:bold;">
          ⚠️ ظهرت نافذة «سبب التحضير المتأخر» في منصة مدرستي. اكتب أو اختر السبب لإكمال التحضير فوراً:
        </div>
        <input id="sa-v60-late-input" type="text" placeholder="مثال: عذر تقني / انقطاع الإنترنت / مهمة مدرسية..." style="width:100%;padding:11px 14px;border:1.5px solid ${C_GREEN_MAIN};border-radius:10px;font-size:13.5px;box-sizing:border-box;direction:rtl;" />
      `;
      footEl.innerHTML = `
        <button data-action="submit-late-reason" type="button" style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};border:none;padding:10px 20px;border-radius:10px;font-weight:bold;font-size:13px;cursor:pointer;">✓ إرسال السبب وإتمام التحضير</button>
        <button data-action="close-modal" type="button" style="background:#f1f5f9;color:${C_SLATE_DARK};border:none;padding:10px 16px;border-radius:10px;font-weight:bold;cursor:pointer;">إلغاء</button>
      `;
    } else {
      const rowsHtml = students.length > 0
        ? students.map(st => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;">
              <span style="color:${C_SLATE_DARK};font-weight:600;">${st.index}. ${st.name}</span>
              <span style="background:${C_GREEN_SOFT};color:${C_GREEN_DARK};border:1px solid ${C_GREEN_BDR};padding:2px 10px;border-radius:99px;font-size:11.5px;font-weight:bold;">${st.status}</span>
            </div>`).join('')
        : `<div style="text-align:center;padding:24px;color:${C_SLATE_MUTED};font-size:13px;">جاهز لإتمام التحضير على منصة مدرستي.</div>`;

      bodyEl.innerHTML = `<div style="border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;max-height:52dvh;overflow-y:auto;">${rowsHtml}</div>`;
      footEl.innerHTML = `
        <button data-action="confirm-attend-now" type="button" style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};border:none;padding:11px 22px;border-radius:10px;font-weight:bold;font-size:13.5px;cursor:pointer;">✓ تحضير الطلاب في منصة مدرستي الآن</button>
        <button data-action="close-modal" type="button" style="background:#f1f5f9;color:${C_SLATE_DARK};border:none;padding:11px 16px;border-radius:10px;font-weight:bold;cursor:pointer;">إغلاق</button>
      `;
    }

    overlay.style.setProperty('display', 'flex', 'important');
  }

  function closeStudentsOverlay() {
    const overlay = document.getElementById('sa-v60-students-overlay');
    if (overlay) overlay.style.setProperty('display', 'none', 'important');
    setStageState(BG_PHASE_KEY, 'idle');
  }

  // تشغيل الخطوات في الخلفية بشكل آلي لحظي
  async function runBackgroundAttendanceWorker() {
    if (bgWorkerBusy) return;
    const phase = getStageState(BG_PHASE_KEY) || 'idle';
    if (phase === 'idle') return;

    const slotId = getStageState(CURRENT_SLOT_ID_KEY);
    const slot = liveSlots.find(s => s.id === slotId) || activeSlotForModal;

    if (phase === 'opening_slot' || phase === 'clicking_att') {
      bgWorkerBusy = true;
      try {
        // الضغط على زر «الحضور والتحفيز» أو «رصد الغياب» في الخلفية
        const attBtn = findBtn(['الحضور والتحفيز', 'رصد الغياب', 'تحضير الطلاب', 'تسجيل الحضور']);
        if (attBtn) {
          setStageState(BG_PHASE_KEY, 'loading_students');
          attBtn.click();
          await sleep(1200);
        } else if (isAttendancePageActive()) {
          setStageState(BG_PHASE_KEY, 'loading_students');
        }
      } finally {
        bgWorkerBusy = false;
      }
      return;
    }

    if (phase === 'loading_students') {
      if (isAttendancePageActive()) {
        importedStudents = scrapeStudentsFromBackgroundPage();
        setStageState(BG_PHASE_KEY, 'students_ready');
        openStudentsOverlay(slot, importedStudents, 'ready');
        showToast(importedStudents.length > 0 ? `تم استيراد ${importedStudents.length} طالب ✓` : 'صفحة التحضير جاهزة ✓');
      }
    }
  }

  // تنفيذ حفظ التحضير + التحقق من نافذة سبب التأخير
  async function executeAttendanceSubmission(lateReasonText = '') {
    const slotId = getStageState(CURRENT_SLOT_ID_KEY);
    const slot = liveSlots.find(s => s.id === slotId) || activeSlotForModal;

    // إذا تم تزويد سبب التأخير، نملؤه في الحقل الخلفي إن وجد
    if (lateReasonText) {
      const reasonInput = Array.from(document.querySelectorAll('textarea, input[type="text"]'))
        .find(el => !el.closest('#' + APP_ID) && isElementVisible(el));
      if (reasonInput) {
        reasonInput.value = lateReasonText;
        reasonInput.dispatchEvent(new Event('input', { bubbles: true }));
        reasonInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }

    const saveBtn = findBtn(['حفظ الغياب', 'حفظ التحضير', 'اعتماد التحضير', 'حفظ']);
    if (saveBtn) {
      saveBtn.click();
      await sleep(1100);
    }

    // الانتظار قليلاً والتحقق هل ظهرت نافذة سبب التأخير أم لا
    if (!lateReasonText && findLateAttendancePromptElement()) {
      openStudentsOverlay(slot, importedStudents, 'late_reason');
      showToast('ظهرت نافذة «سبب التأخير» — أدخل السبب لإتمام التحضير', 'warn');
      return;
    }

    if (slot) {
      slot.studentsAttended = true;
      setStageState(LIVE_SLOTS_KEY, JSON.stringify(liveSlots));
    }
    setStageState(BG_PHASE_KEY, 'idle');
    closeStudentsOverlay();
    renderScheduleDashboard(true);
    showToast('✓ تم تحضير الطلاب وحفظهم في منصة مدرستي بنجاح');
  }

  function clickMadrasatiWeekArrow(direction) {
    const keywords = direction === 'prev'
      ? ['الأسبوع السابق', 'الاسبوع السابق', 'السابق', 'prev', 'previous']
      : ['الأسبوع التالي', 'الاسبوع التالي', 'التالي', 'next'];
    const iconSelectors = direction === 'prev'
      ? '.fa-chevron-right, .fa-angle-right, .fa-arrow-right, .mdi-chevron-right'
      : '.fa-chevron-left, .fa-angle-left, .fa-arrow-left, .mdi-chevron-left';

    let target = Array.from(document.querySelectorAll('a, button, span[onclick], div[onclick]')).find(el => {
      if (el.closest('#' + APP_ID) || !isElementVisible(el)) return false;
      const combined = `${getControlLabel(el)} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''}`.toLowerCase();
      return keywords.some(k => combined.includes(k.toLowerCase()));
    });

    if (!target) {
      const iconEl = Array.from(document.querySelectorAll(iconSelectors)).find(el => !el.closest('#' + APP_ID) && isElementVisible(el));
      if (iconEl) target = iconEl.closest('a, button') || iconEl;
    }

    if (target) {
      target.click();
      showToast(direction === 'prev' ? 'مزامنة الأسبوع السابق...' : 'مزامنة الأسبوع التالي...');
      setTimeout(() => { scrapeLiveScheduleFromMadrasati(); renderScheduleDashboard(true); }, 1500);
      return true;
    }
    showToast('افتح الجدول المدرسي أولاً للتنقل بين الأسابيع', 'warn');
    return false;
  }

  function autoAlignMadrasatiToTargetWeek() {
    if (didAutoSyncWeekOnce || !isTimetablePageActive()) return;
    const targetDates = getWeekDatesMap(currentWeekOffset);
    const madrasatiDates = syncRealWeekDateFromMadrasati();
    if (madrasatiDates && madrasatiDates.rawStart !== targetDates['الأحد']) {
      didAutoSyncWeekOnce = true;
      if (currentWeekOffset === 1) clickMadrasatiWeekArrow('next');
    } else if (madrasatiDates) {
      didAutoSyncWeekOnce = true;
    }
  }

  function injectResponsiveStyles() {
    if (document.getElementById('sa-v60-styles')) return;
    const style = document.createElement('style');
    style.id = 'sa-v60-styles';
    style.textContent = `
      #sa-v60-week-wrap { display:grid !important; grid-template-columns:repeat(5,minmax(0,1fr)) !important; gap:10px !important; width:100% !important; box-sizing:border-box !important; }
      @media (max-width:960px) { #sa-v60-week-wrap { grid-template-columns:repeat(3,minmax(0,1fr)) !important; } }
      @media (max-width:680px) { #sa-v60-week-wrap { grid-template-columns:repeat(2,minmax(0,1fr)) !important; } }
      @media (max-width:440px) { #sa-v60-week-wrap { grid-template-columns:1fr !important; } }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function renderScheduleDashboard(force) {
    const columnsWrap = document.getElementById('sa-v60-week-wrap');
    const stats = document.getElementById('sa-v60-stats');
    const rangeLabelEl = document.getElementById('sa-v60-range');
    const topProgEl = document.getElementById('sa-v60-progress');
    if (!columnsWrap || !stats) return;

    const realInfo = syncRealWeekDateFromMadrasati();
    const realWeekRange = realInfo ? realInfo.label : getWeekRangeLabel(currentWeekOffset);
    const renderKey = `${realWeekRange}|${liveSlots.map(s => s.id + s.studentsAttended).join(',')}`;
    if (!force && renderKey === lastScheduleRenderKey) return;
    lastScheduleRenderKey = renderKey;

    if (rangeLabelEl) rangeLabelEl.textContent = realWeekRange;
    const total = liveSlots.length;
    const done = liveSlots.filter(s => s.studentsAttended).length;
    const pctDone = total > 0 ? Math.round((done / total) * 100) : 0;
    if (topProgEl) topProgEl.style.width = `${pctDone}%`;

    stats.innerHTML = `<span style="background:${C_WHITE};color:${C_GREEN_DARK};border:1px solid ${C_GREEN_MAIN};padding:4px 11px;border-radius:99px;font-size:11.5px;font-weight:bold;">الكل: ${total}</span> <span style="background:${C_GREEN_MAIN};color:${C_WHITE};padding:4px 11px;border-radius:99px;font-size:11.5px;font-weight:bold;">✓ محضرة: ${done} (${pctDone}%)</span> <span style="background:${C_RED_MAIN};color:${C_WHITE};padding:4px 11px;border-radius:99px;font-size:11.5px;font-weight:bold;">غير محضرة: ${total - done}</span>`;

    if (total === 0) {
      columnsWrap.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:${C_GREEN_DARK};padding:26px;border:1.5px dashed ${C_GREEN_MAIN};border-radius:14px;background:${C_GREEN_SOFT};font-weight:bold;">جاري استيراد الجدول المدرسي...</div>`;
      return;
    }

    const datesMap = getWeekDatesMap(currentWeekOffset);
    columnsWrap.innerHTML = WEEK_DAYS.map(dayObj => {
      const daySlots = liveSlots.filter(s => s.dayName === dayObj.key).sort((a, b) => a.periodOrder - b.periodOrder);
      const cardsHtml = daySlots.map(slot => {
        if (slot.studentsAttended) {
          return `
          <div style="background:${C_GREEN_SOFT};border:2px solid ${C_GREEN_MAIN};border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:10.5px;font-weight:bold;color:${C_GREEN_DARK};">${slot.periodNum} (${shortSlotDate(datesMap[dayObj.key])})</span>
              <span style="font-size:10px;font-weight:bold;color:${C_WHITE};background:${C_GREEN_MAIN};padding:2px 8px;border-radius:99px;">✓ محضرة</span>
            </div>
            <div style="font-size:13.5px;font-weight:bold;color:${C_GREEN_DARK};">${slot.subjectName}</div>
            <div style="font-size:11px;color:${C_GREEN_DARK};">${slot.gradeName} • فصل ${slot.sectionCode}</div>
            <div style="background:${C_GREEN_MAIN};color:${C_WHITE};border-radius:8px;padding:7px 8px;text-align:center;font-size:11px;font-weight:bold;">✓ تم تحضير الطلاب</div>
          </div>`;
        }
        return `
        <div style="background:${C_RED_SOFT};border:2px solid ${C_RED_MAIN};border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:10.5px;font-weight:bold;color:${C_RED_DARK};">${slot.periodNum} (${shortSlotDate(datesMap[dayObj.key])})</span>
            <span style="font-size:10px;font-weight:bold;color:${C_WHITE};background:${C_RED_MAIN};padding:2px 8px;border-radius:99px;">غير محضرة</span>
          </div>
          <div style="font-size:13.5px;font-weight:bold;color:${C_RED_DARK};">${slot.subjectName}</div>
          <div style="font-size:11px;color:${C_SLATE_DARK};">${slot.gradeName} • فصل ${slot.sectionCode}</div>
          <button data-action="attend-slot" data-slot-id="${slot.id}" type="button" style="background:${C_RED_MAIN};color:${C_WHITE};border:none;padding:8px 6px;border-radius:8px;font-size:11.5px;font-weight:bold;cursor:pointer;">تحضير الطلاب الآن</button>
        </div>`;
      }).join('');

      return `<div style="background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:13px;padding:8px;display:flex;flex-direction:column;gap:7px;">
        <div style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};border-radius:9px;padding:6px;text-align:center;font-size:12px;font-weight:bold;">${dayObj.key} ${datesMap[dayObj.key]}</div>
        ${cardsHtml || `<div style="text-align:center;font-size:11px;color:${C_SLATE_MUTED};padding:8px;">—</div>`}
      </div>`;
    }).join('');
  }

  function applyUiMode(mode) {
    const app = document.getElementById(APP_ID);
    const mini = document.getElementById('sa-v60-mini');
    const full = document.getElementById('sa-v60-full');
    if (!app || !mini || !full) return;
    if (mode === 'minimized') {
      full.style.setProperty('display', 'none', 'important');
      mini.style.setProperty('display', 'flex', 'important');
      app.style.setProperty('top', 'auto', 'important');
      app.style.setProperty('right', 'auto', 'important');
      app.style.setProperty('bottom', '14px', 'important');
      app.style.setProperty('left', '14px', 'important');
      app.style.setProperty('width', 'auto', 'important');
      app.style.setProperty('height', 'auto', 'important');
      app.style.setProperty('background', `linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK})`, 'important');
      app.style.setProperty('border', `2px solid ${C_WHITE}`, 'important');
    } else {
      mini.style.setProperty('display', 'none', 'important');
      full.style.setProperty('display', 'flex', 'important');
      app.style.setProperty('top', '1dvh', 'important');
      app.style.setProperty('left', '1vw', 'important');
      app.style.setProperty('right', '1vw', 'important');
      app.style.setProperty('bottom', '1dvh', 'important');
      app.style.setProperty('width', '98vw', 'important');
      app.style.setProperty('height', '98dvh', 'important');
      app.style.setProperty('background', C_WHITE, 'important');
      app.style.setProperty('border', `2px solid ${C_GREEN_MAIN}`, 'important');
    }
  }

  function buildAppUI() {
    const parent = document.body || document.documentElement;
    if (!parent) return;
    injectResponsiveStyles();
    if (document.getElementById(APP_ID)) return;

    const manualLock = getStageState(MANUAL_LOCK_KEY);
    const startFull = manualLock ? (manualLock === 'full') : isTeacherDashboardReady();

    const app = document.createElement('div');
    app.id = APP_ID;
    app.style.cssText = `position:fixed!important;z-index:2147483647!important;display:flex!important;flex-direction:column!important;visibility:visible!important;opacity:1!important;border-radius:16px!important;box-shadow:0 12px 32px rgba(0,0,0,0.34)!important;font-family:Segoe UI,Tahoma,sans-serif!important;direction:rtl!important;overflow:hidden!important;`;

    app.innerHTML = `
      <div id="sa-v60-mini" data-action="expand-app" style="display:flex;align-items:center;gap:10px;padding:9px 14px;color:${C_WHITE};cursor:pointer;">
        <div><div style="font-weight:bold;font-size:13.5px;">تحضير الطلاب — 60.0</div><div style="font-size:10.5px;">تصميم: عبد الرحمن الثقفي</div></div>
        <button data-action="expand-app" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:none;padding:6px 12px;border-radius:8px;font-weight:bold;cursor:pointer;">+ فتح</button>
      </div>
      <div id="sa-v60-full" style="display:none;flex-direction:column;width:100%;height:100%;background:${C_WHITE};position:relative;">
        <div style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};padding:11px 18px;display:flex;justify-content:space-between;align-items:center;">
          <div><div style="font-weight:bold;font-size:16px;">أداة تحضير الطلاب الذكية — الإصدار 60.0</div><div style="font-size:11px;opacity:0.95;">تصميم: عبد الرحمن الثقفي</div></div>
          <button data-action="minimize-app" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:none;width:36px;height:36px;border-radius:10px;font-size:20px;font-weight:bold;cursor:pointer;">—</button>
        </div>
        <div style="width:100%;height:4px;background:${C_GREEN_SOFT};"><div id="sa-v60-progress" style="width:0%;height:100%;background:linear-gradient(90deg,${C_GREEN_LIGHT},${C_GREEN_DARK});transition:width 0.35s ease;"></div></div>
        <div style="display:flex;flex-direction:column;gap:9px;padding:10px 14px;overflow-y:auto;flex:1;">
          <div style="display:flex;justify-content:center;align-items:center;gap:14px;background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_BDR};border-radius:12px;padding:7px;direction:rtl;">
            <button data-action="nav-prev" title="الأسبوع السابق" type="button" style="background:${C_WHITE};border:1.5px solid ${C_GREEN_MAIN};color:${C_GREEN_DARK};width:34px;height:34px;border-radius:9px;font-size:17px;font-weight:bold;cursor:pointer;">→</button>
            <div id="sa-v60-range" style="font-weight:bold;font-size:13.5px;color:${C_GREEN_DARK};direction:rtl;">—</div>
            <button data-action="nav-next" title="الأسبوع التالي" type="button" style="background:${C_WHITE};border:1.5px solid ${C_GREEN_MAIN};color:${C_GREEN_DARK};width:34px;height:34px;border-radius:9px;font-size:17px;font-weight:bold;cursor:pointer;">←</button>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div id="sa-v60-stats" style="display:flex;gap:6px;flex-wrap:wrap;"></div>
            <button data-action="sync-schedule" type="button" style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};border:none;padding:7px 14px;border-radius:8px;font-weight:bold;font-size:12px;cursor:pointer;">🔄 تحديث الجدول</button>
          </div>
          <div id="sa-v60-week-wrap"></div>
        </div>

        <!-- نافذة استيراد الطلاب وإتمام التحضير داخل الأداة (الخلفية تعمل آلياً) -->
        <div id="sa-v60-students-overlay" style="display:none;position:absolute;inset:0;background:rgba(15,23,42,0.55);z-index:20;align-items:center;justify-content:center;padding:16px;">
          <div style="background:${C_WHITE};width:min(680px,96%);border-radius:16px;overflow:hidden;box-shadow:0 20px 45px rgba(0,0,0,0.35);display:flex;flex-direction:column;">
            <div style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};padding:12px 16px;font-weight:bold;font-size:14.5px;" id="sa-v60-modal-title">تحضير الطلاب</div>
            <div id="sa-v60-modal-body" style="padding:14px 16px;"></div>
            <div id="sa-v60-modal-footer" style="padding:12px 16px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;gap:8px;"></div>
          </div>
        </div>
      </div>
    `;
    parent.appendChild(app);
    applyUiMode(startFull ? 'full' : 'minimized');
    showToast('✓ تم تشغيل أداة تحضير الطلاب — الإصدار 60.0');

    app.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
      const action = target.getAttribute('data-action');
      if (action === 'expand-app') { setStageState(MANUAL_LOCK_KEY, 'full'); applyUiMode('full'); }
      else if (action === 'minimize-app') { setStageState(MANUAL_LOCK_KEY, 'minimized'); applyUiMode('minimized'); }
      else if (action === 'close-modal') { closeStudentsOverlay(); }
      else if (action === 'nav-prev') { currentWeekOffset--; setStageState(WEEK_OFFSET_KEY, String(currentWeekOffset)); clickMadrasatiWeekArrow('prev'); }
      else if (action === 'nav-next') { currentWeekOffset++; setStageState(WEEK_OFFSET_KEY, String(currentWeekOffset)); clickMadrasatiWeekArrow('next'); }
      else if (action === 'sync-schedule') {
        const list = scrapeLiveScheduleFromMadrasati();
        showToast(list.length > 0 ? `تم استيراد ${list.length} حصة بنجاح ✓` : 'افتح الجدول المدرسي أولاً', list.length > 0 ? 'success' : 'warn');
      }
      else if (action === 'attend-slot') {
        const slot = liveSlots.find(s => s.id === target.getAttribute('data-slot-id'));
        if (!slot) return;
        setStageState(CURRENT_SLOT_ID_KEY, slot.id);
        setStageState(BG_PHASE_KEY, 'opening_slot');
        openStudentsOverlay(slot, [], 'loading');

        const liveCell = findLiveCellForSlot(slot);
        if (liveCell) {
          (liveCell.querySelector('a, button, div[onclick]') || liveCell).click();
        } else {
          closeStudentsOverlay();
          showToast('افتح نفس الأسبوع في منصة مدرستي أولاً', 'warn');
        }
      }
      else if (action === 'confirm-attend-now') {
        executeAttendanceSubmission('');
      }
      else if (action === 'submit-late-reason') {
        const val = (document.getElementById('sa-v60-late-input')?.value || '').trim();
        if (!val) { showToast('الرجاء كتابة سبب التأخير أولاً', 'warn'); return; }
        executeAttendanceSubmission(val);
      }
    });

    renderScheduleDashboard(true);
  }

  buildAppUI();
  setInterval(() => {
    try {
      buildAppUI();
      if (isTeacherDashboardReady() && getStageState(MANUAL_LOCK_KEY) !== 'minimized') {
        applyUiMode('full');
      }
      autoOpenSchoolScheduleLink();
      if (isTimetablePageActive()) {
        autoAlignMadrasatiToTargetWeek();
        scrapeLiveScheduleFromMadrasati();
      }
      runBackgroundAttendanceWorker();
    } catch (e) {}
  }, 900);
})();
