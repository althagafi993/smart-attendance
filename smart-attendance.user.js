// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      55.7
// @description  الإصدار 55.7: اختيار ذكي وسريع عبر «+ إضافة واجب» ← «⊕ اختيار الواجب» (تجنباً لنموذج إنشاء الإثراء المعقد) ثم العودة وضغط «حفظ و إنهاء» مرة واحدة فقط.
// @author       عبد الرحمن الثقفي
// @match        https://*.madrasati.sa/*
// @match        https://madrasati.sa/*
// @homepageURL  https://althagafi993.github.io/smart-attendance/
// @updateURL    https://althagafi993.github.io/smart-attendance/smart-attendance.user.js
// @downloadURL  https://althagafi993.github.io/smart-attendance/smart-attendance.user.js
// @run-at       document-idle
// @allFrames    true
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  if (window.__SA_55_7_LOADED__) return;
  window.__SA_55_7_LOADED__ = true;

  const IS_TOP = (window.top === window.self);
  if (!IS_TOP) return;

  const C_GREEN_DARK  = '#065f46';
  const C_GREEN_MAIN  = '#0d7a52';
  const C_GREEN_LIGHT = '#10b981';
  const C_GREEN_SOFT  = '#ecfdf5';
  const C_GREEN_BDR   = '#a7f3d0';
  const C_WHITE       = '#ffffff';
  const C_RED_MAIN    = '#dc2626';
  const C_RED_DARK    = '#991b1b';
  const C_RED_SOFT    = '#fef2f2';
  const C_AMBER_MAIN  = '#d97706';
  const C_SLATE_DARK  = '#1e293b';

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

  function showToast(msg, type = 'success') {
    let t = document.getElementById('sa-toast-banner');
    if (!t) {
      t = document.createElement('div');
      t.id = 'sa-toast-banner';
      t.style.cssText = `position:fixed;bottom:22px;left:50%;transform:translateX(-50%);z-index:2147483647;padding:9px 18px;border-radius:99px;font-family:Segoe UI,Tahoma,sans-serif;font-size:12.5px;font-weight:bold;color:${C_WHITE};box-shadow:0 8px 24px rgba(0,0,0,0.28);direction:rtl;transition:opacity 0.25s ease;pointer-events:none;`;
      (document.body || document.documentElement).appendChild(t);
    }
    t.style.background = type === 'error' ? C_RED_MAIN : (type === 'warn' ? C_AMBER_MAIN : C_GREEN_DARK);
    t.textContent = msg;
    t.style.opacity = '1';
    clearTimeout(t.__hideTimer);
    t.__hideTimer = setTimeout(() => { t.style.opacity = '0'; }, 3500);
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

  function setStageState(key, val) {
    try { if (val === null || val === undefined) sessionStorage.removeItem(key); else sessionStorage.setItem(key, val); } catch (e) {}
    try { if (val === null || val === undefined) localStorage.removeItem(key); else localStorage.setItem(key, val); } catch (e) {}
  }

  function getStageState(key) {
    try { const s = sessionStorage.getItem(key); if (s !== null) return s; } catch (e) {}
    try { const l = localStorage.getItem(key); if (l !== null) return l; } catch (e) {}
    return null;
  }

  function findScheduleIconOrLink() {
    return Array.from(document.querySelectorAll('a, button')).find(el => {
      if (el.closest('#sa-v51-app') || !isElementVisible(el)) return false;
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

  function isLessonLinkPage() {
    const txt = document.body ? (document.body.innerText || '') : '';
    return txt.includes('ربط الدرس بالمحتوى') || txt.includes('المسار التعليمي للحصة');
  }

  // ✅ صفحة «البحث في الواجبات» كما في لقطة الشاشة
  function isHomeworkPickerPage() {
    const txt = document.body ? (document.body.innerText || '') : '';
    return txt.includes('البحث في الواجبات') || txt.includes('اختيار الواجب');
  }

  function isFinalSaveStepPage() {
    const txt = document.body ? (document.body.innerText || '') : '';
    return txt.includes('تكليفات الحصة') || txt.includes('تعليمات المعلم') || txt.includes('معاينة شاشة الطالب');
  }

  function hasMissingTaskError() {
    const txt = document.body ? (document.body.innerText || '') : '';
    return txt.includes('يتعين عليك إضافة اثراء أو واجب') || txt.includes('لم يكتمل إعداد الدرس');
  }

  const LIVE_SLOTS_KEY        = 'sa_v557_live_slots';
  const WEEK_OFFSET_KEY       = 'sa_v557_week_offset';
  const MANUAL_LOCK_KEY       = 'sa_v557_manual_lock';
  const CURRENT_SLOT_ID_KEY   = 'sa_v557_current_slot_id';
  const SLOT_PROGRESS_KEY     = 'sa_v557_slot_progress';
  const AUTO_NAV_KEY          = 'sa_v557_did_auto_nav_sched';
  const DID_PICK_HW_KEY       = 'sa_v557_did_pick_hw';

  const savedOffsetRaw = getStageState(WEEK_OFFSET_KEY);
  let currentWeekOffset = (savedOffsetRaw !== null) ? Number(savedOffsetRaw) : getDefaultWeekOffsetForNextWorkday();
  let liveSlots = safeJsonParse(getStageState(LIVE_SLOTS_KEY), []);
  if (!Array.isArray(liveSlots)) liveSlots = [];
  let lastScheduleRenderKey = '';
  let didAutoSyncWeekOnce = false;
  let isLessonAutomationBusy = false;
  let didClickFinalSave = false;

  function findBtn(keywords, rootDoc = document) {
    const normKeys = keywords.map(compactArabic);
    return Array.from(rootDoc.querySelectorAll('button, a, input[type="submit"], input[type="button"]')).find(el => {
      if (el.closest && el.closest('#sa-v51-app')) return false;
      if (!isElementVisible(el)) return false;
      const t = compactArabic(getControlLabel(el));
      return normKeys.some(k => t === k || t.includes(k));
    }) || null;
  }

  function findRadioByLabel(keywords, rootDoc = document) {
    const normKeys = keywords.map(compactArabic);
    const labels = Array.from(rootDoc.querySelectorAll('label'));
    for (const lbl of labels) {
      const txt = compactArabic(lbl.innerText || lbl.textContent || '');
      if (normKeys.some(k => txt.includes(k))) {
        const input = lbl.querySelector('input[type="radio"]') || (lbl.getAttribute('for') ? rootDoc.getElementById(lbl.getAttribute('for')) : null);
        if (input) return { input, label: lbl };
      }
    }
    return null;
  }

  function setSlotProgress(slotId, step, total, label, isDone = false, isError = false, isWorking = false) {
    const map = safeJsonParse(getStageState(SLOT_PROGRESS_KEY), {});
    map[slotId] = { step, total, label, isDone, isError, isWorking, ts: Date.now() };
    setStageState(SLOT_PROGRESS_KEY, JSON.stringify(map));

    if (isDone) {
      const target = liveSlots.find(s => s.id === slotId);
      if (target) {
        target.prepared = true;
        setStageState(LIVE_SLOTS_KEY, JSON.stringify(liveSlots));
      }
      setStageState(DID_PICK_HW_KEY, null);
      showToast('تم اختيار الواجب والضغط على «حفظ و إنهاء» بنجاح ✓');
    }
    renderScheduleDashboard(true);
  }

  function getSlotProgress(slotId) {
    const map = safeJsonParse(getStageState(SLOT_PROGRESS_KEY), {});
    return map[slotId] || null;
  }

  // ✅ اختيار أول واجب جاهز مباشرةً عبر زر «اختيار الواجب»
  async function handleHomeworkPickerPage() {
    if (isLessonAutomationBusy || !isHomeworkPickerPage()) return;
    isLessonAutomationBusy = true;
    const slotId = getStageState(CURRENT_SLOT_ID_KEY) || '';
    try {
      const pickHwBtn = findBtn(['اختيار الواجب']);
      if (pickHwBtn) {
        setStageState(DID_PICK_HW_KEY, '1');
        if (slotId) setSlotProgress(slotId, 4, 5, 'اختيار أول واجب جاهز', false, false, true);
        showToast('تم اختيار الواجب الجاهز من بنك الأسئلة ✓');
        pickHwBtn.click();
        await sleep(1400);
      }
    } finally {
      isLessonAutomationBusy = false;
    }
  }

  // ✅ في صفحة «تكليفات الحصة» / «تعليمات المعلم»: ابدأ بـ«+ إضافة واجب» أولاً، وبعد العودة اضغط «حفظ و إنهاء» مرة واحدة
  async function handleFinalSaveStepWithHomework() {
    if (isLessonAutomationBusy || !isFinalSaveStepPage() || isHomeworkPickerPage() || didClickFinalSave) return;
    isLessonAutomationBusy = true;
    const slotId = getStageState(CURRENT_SLOT_ID_KEY) || '';

    try {
      const pickedHwAlready = getStageState(DID_PICK_HW_KEY) === '1';
      const needsTask = (document.body?.innerText || '').includes('يتعين عليك إضافة إثراء أو واجب') || hasMissingTaskError();

      if (needsTask && !pickedHwAlready) {
        const addHwBtn = findBtn(['+ إضافة واجب', 'إضافة واجب']);
        if (addHwBtn) {
          if (slotId) setSlotProgress(slotId, 4, 5, 'فتح بنك الواجبات', false, false, true);
          showToast('جاري فتح قائمة الواجبات الجاهزة...');
          addHwBtn.click();
          await sleep(1400);
          return;
        }
      }

      const saveFinishBtn = findBtn(['حفظ وإنهاء', 'حفظ و إنهاء']);
      if (saveFinishBtn && !didClickFinalSave) {
        didClickFinalSave = true;
        if (slotId) setSlotProgress(slotId, 5, 5, 'ضغط «حفظ و إنهاء»', false, false, true);
        await sleep(500);
        saveFinishBtn.click();
        await sleep(1400);

        if (hasMissingTaskError()) {
          if (slotId) setSlotProgress(slotId, 4, 5, 'أضف واجباً يدوياً ثم احفظ', false, true, false);
          showToast('لم يُضف واجب بعد — اختر واجباً يدوياً ثم اضغط «حفظ و إنهاء»', 'warn');
        } else {
          if (slotId) setSlotProgress(slotId, 5, 5, '✓ محضر', true, false, false);
        }
      }
    } finally {
      isLessonAutomationBusy = false;
    }
  }

  async function automateLessonLinkPage() {
    if (isLessonAutomationBusy || !isLessonLinkPage()) return;
    isLessonAutomationBusy = true;
    const slotId = getStageState(CURRENT_SLOT_ID_KEY) || '';

    try {
      const pageTxt = document.body ? (document.body.innerText || '') : '';
      const gradeMatch = pageTxt.match(/((?:الأول|أول|الثاني|ثاني|الثالث|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))/);
      const gradeHint = gradeMatch ? gradeMatch[1].replace(/^ال/, '') : '';

      const selects = Array.from(document.querySelectorAll('select')).filter(s => !s.closest('#sa-v51-app'));
      for (const sel of selects) {
        if (!sel.value || sel.value === '0' || sel.value === '-1' || (sel.options[sel.selectedIndex]?.text || '').trim() === 'اختر') {
          const opts = Array.from(sel.options).filter(o => o.value && o.value !== '0' && o.value !== '-1' && !o.disabled && (o.text || '').trim() !== 'اختر');
          const matched = (gradeHint && opts.find(o => (o.text || '').includes(gradeHint))) || opts[0];
          if (matched) {
            if (slotId) setSlotProgress(slotId, 2, 5, 'اختيار المسار التعليمي', false, false, true);
            sel.value = matched.value;
            matched.selected = true;
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            sel.dispatchEvent(new Event('input', { bubbles: true }));
            try { if (window.jQuery) window.jQuery(sel).val(matched.value).trigger('change'); } catch (e) {}
            await sleep(900);
          }
        }
      }

      const lessonType = findRadioByLabel(['درس']);
      if (lessonType && !lessonType.input.checked) {
        lessonType.input.checked = true;
        lessonType.input.click();
        lessonType.label.click();
        await sleep(500);
      }

      const asyncMode = findRadioByLabel(['افتراضي غير متزامن', 'غير متزامن']);
      if (asyncMode && !asyncMode.input.checked) {
        if (slotId) setSlotProgress(slotId, 3, 5, 'افتراضي غير متزامن', false, false, true);
        asyncMode.input.checked = true;
        asyncMode.input.click();
        asyncMode.label.click();
        await sleep(600);
      }

      const createNewBtn = findBtn(['إنشاء جديد', 'انشاء جديد']);
      if (createNewBtn) { createNewBtn.click(); await sleep(900); }

      const nextBtn = findBtn(['التالي']);
      if (nextBtn) {
        if (slotId) setSlotProgress(slotId, 4, 5, 'الانتقال لتكليفات الحصة', false, false, true);
        nextBtn.click();
        await sleep(1400);
      }
    } finally {
      isLessonAutomationBusy = false;
    }
  }

  function autoOpenSchoolScheduleLink() {
    if (isTimetablePageActive() || isLessonLinkPage() || isFinalSaveStepPage() || isHomeworkPickerPage()) return;
    if (getStageState(AUTO_NAV_KEY) === '1') return;

    const schedLink = findScheduleIconOrLink();
    if (schedLink) {
      setStageState(AUTO_NAV_KEY, '1');
      applyUiMode('full');
      showToast('تم فتح «الجدول المدرسي» تلقائياً...');
      schedLink.click();
    }
  }

  function detectCellRealStatus(cell) {
    const html = (cell.innerHTML || '').toLowerCase();
    const txt = (cell.innerText || '').trim();
    const hasCheckIcon = Boolean(
      cell.querySelector('.fa-check, .fa-check-circle, .mdi-check, .text-success, .border-success, .bg-success') ||
      html.includes('fa-check') || html.includes('check-circle')
    );
    const hasHourglass = Boolean(
      cell.querySelector('.fa-hourglass, .fa-clock, .text-primary, .border-primary') ||
      html.includes('hourglass')
    );
    const prepared = (hasCheckIcon && !hasHourglass) || txt.includes('محضرة') || txt.includes('تم رصد');
    const studentsAttended = txt.includes('تم رصد') || txt.includes('تم تحضير الطلاب');
    return { prepared, studentsAttended };
  }

  function findLiveCellForSlot(slot) {
    if (!slot) return null;
    const daysKeywords = ['الأحد', 'الاحد', 'الإثنين', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الاربعاء', 'الخميس'];
    for (const tbl of document.querySelectorAll('table')) {
      if (tbl.closest('#sa-v51-app')) continue;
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
      if (tbl.closest('#sa-v51-app')) return;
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
          if (!rawTxt || rawTxt.length < 3 || rawTxt === '-' || rawTxt === 'لا يوجد') return;

          const dayName = normalizeDayName(isRowDay ? rowLabel : (headers[cIdx] || ''));
          const periodNum = isRowDay ? (headers[cIdx] || `الحصة ${cIdx}`) : rowLabel;
          const periodOrder = extractPeriodOrder(periodNum);
          const gMatch = rawTxt.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)/);
          const subj = ALL_SAUDI_SUBJECTS.find(s => rawTxt.includes(s)) || rawTxt.slice(0, 28);
          const status = detectCellRealStatus(cell);

          const slotId = `${dayName}_${periodOrder}_${subj}`.replace(/\s+/g, '_');
          extracted.push({
            id: slotId, dayName, periodNum, periodOrder, subjectName: subj,
            gradeName: gMatch ? gMatch[1].trim() : '—',
            sectionCode: gMatch ? gMatch[2].trim() : '—',
            prepared: status.prepared,
            studentsAttended: status.studentsAttended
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

  function clickMadrasatiWeekArrow(direction) {
    const keywords = direction === 'prev'
      ? ['الأسبوع السابق', 'الاسبوع السابق', 'السابق', 'prev', 'previous']
      : ['الأسبوع التالي', 'الاسبوع التالي', 'التالي', 'next'];
    const iconSelectors = direction === 'prev'
      ? '.fa-chevron-right, .fa-angle-right, .fa-arrow-right, .mdi-chevron-right'
      : '.fa-chevron-left, .fa-angle-left, .fa-arrow-left, .mdi-chevron-left';

    let target = Array.from(document.querySelectorAll('a, button, span[onclick], div[onclick]')).find(el => {
      if (el.closest('#sa-v51-app') || !isElementVisible(el)) return false;
      const combined = `${getControlLabel(el)} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''}`.toLowerCase();
      return keywords.some(k => combined.includes(k.toLowerCase()));
    });

    if (!target) {
      const iconEl = Array.from(document.querySelectorAll(iconSelectors)).find(el => !el.closest('#sa-v51-app') && isElementVisible(el));
      if (iconEl) target = iconEl.closest('a, button') || iconEl;
    }

    if (target) {
      target.click();
      setTimeout(() => { scrapeLiveScheduleFromMadrasati(); renderScheduleDashboard(true); }, 1500);
      return true;
    }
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
    if (document.getElementById('sa-v51-responsive-styles')) return;
    const style = document.createElement('style');
    style.id = 'sa-v51-responsive-styles';
    style.textContent = `
      @keyframes saStripes { 0% { background-position: 0 0; } 100% { background-position: 28px 0; } }
      @keyframes saDots { 0%, 20% { content: ''; } 40% { content: '.'; } 60% { content: '..'; } 80%, 100% { content: '...'; } }
      .sa-bar-working { background-image: linear-gradient(45deg, rgba(255,255,255,0.28) 25%, transparent 25%, transparent 50%, rgba(255,255,255,0.28) 50%, rgba(255,255,255,0.28) 75%, transparent 75%, transparent) !important; background-size: 28px 28px !important; animation: saStripes 0.8s linear infinite !important; }
      .sa-dots::after { content: ''; animation: saDots 1.2s steps(4, end) infinite; }
      #sa-week-columns-wrap { display:grid !important; grid-template-columns:repeat(5,minmax(0,1fr)) !important; gap:9px !important; width:100% !important; box-sizing:border-box !important; }
      @media (max-width:960px) { #sa-week-columns-wrap { grid-template-columns:repeat(3,minmax(0,1fr)) !important; } }
      @media (max-width:680px) { #sa-week-columns-wrap { grid-template-columns:repeat(2,minmax(0,1fr)) !important; } }
      @media (max-width:440px) { #sa-week-columns-wrap { grid-template-columns:1fr !important; } }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function renderScheduleDashboard(force) {
    const columnsWrap = document.getElementById('sa-week-columns-wrap');
    const stats = document.getElementById('sa-schedule-stats');
    const rangeLabelEl = document.getElementById('sa-period-range-text');
    const topProgEl = document.getElementById('sa-top-week-progress');
    if (!columnsWrap || !stats) return;

    const realInfo = syncRealWeekDateFromMadrasati();
    const realWeekRange = realInfo ? realInfo.label : getWeekRangeLabel(currentWeekOffset);
    const progSnapshot = getStageState(SLOT_PROGRESS_KEY) || '';
    const renderKey = `${realWeekRange}|${liveSlots.map(s => s.id + s.prepared + s.studentsAttended).join(',')}|${progSnapshot}`;
    if (!force && renderKey === lastScheduleRenderKey) return;
    lastScheduleRenderKey = renderKey;

    if (rangeLabelEl) rangeLabelEl.textContent = realWeekRange;
    const total = liveSlots.length;
    const done = liveSlots.filter(s => s.prepared).length;
    const pctDone = total > 0 ? Math.round((done / total) * 100) : 0;
    if (topProgEl) topProgEl.style.width = `${pctDone}%`;

    stats.innerHTML = `<span style="background:${C_WHITE};color:${C_GREEN_DARK};border:1px solid ${C_GREEN_MAIN};padding:3px 9px;border-radius:99px;font-size:11px;font-weight:bold;">الكل: ${total}</span> <span style="background:${C_GREEN_MAIN};color:${C_WHITE};padding:3px 9px;border-radius:99px;font-size:11px;font-weight:bold;">محضر: ${done} (${pctDone}%)</span> <span style="background:${C_RED_MAIN};color:${C_WHITE};padding:3px 9px;border-radius:99px;font-size:11px;font-weight:bold;">غير محضر: ${total - done}</span>`;

    if (total === 0) {
      columnsWrap.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:${C_GREEN_DARK};padding:24px;border:1.5px dashed ${C_GREEN_MAIN};border-radius:14px;background:${C_GREEN_SOFT};">جاري استيراد الجدول المدرسي لحظياً<span class="sa-dots"></span></div>`;
      return;
    }

    const datesMap = getWeekDatesMap(currentWeekOffset);
    columnsWrap.innerHTML = WEEK_DAYS.map(dayObj => {
      const daySlots = liveSlots.filter(s => s.dayName === dayObj.key).sort((a, b) => a.periodOrder - b.periodOrder);
      const cardsHtml = daySlots.length === 0 ? `<div style="text-align:center;font-size:11px;color:${C_GREEN_DARK};padding:8px;">لا توجد حصص</div>` : daySlots.map(slot => {
        const prog = getSlotProgress(slot.id);
        const pct = prog ? Math.round((prog.step / prog.total) * 100) : 0;
        const progressHtml = prog ? `
          <div style="margin-top:3px;padding:4px 6px;background:${C_WHITE};border:1px solid ${prog.isError ? C_RED_MAIN : C_GREEN_MAIN};border-radius:7px;">
            <div style="display:flex;justify-content:space-between;font-size:9.5px;font-weight:bold;color:${prog.isError ? C_RED_DARK : C_GREEN_DARK};">
              <span class="${prog.isWorking ? 'sa-dots' : ''}">${prog.label}</span><span>${prog.isDone ? '5/5' : `${prog.step}/${prog.total}`}</span>
            </div>
            <div style="width:100%;height:6px;background:${C_GREEN_SOFT};border-radius:99px;overflow:hidden;margin-top:3px;">
              <div class="${prog.isWorking ? 'sa-bar-working' : ''}" style="width:${prog.isDone ? 100 : pct}%;height:100%;background:${prog.isError ? C_RED_MAIN : C_GREEN_LIGHT};transition:width 0.3s ease;"></div>
            </div>
          </div>` : '';

        return `
        <div style="background:${slot.prepared ? C_GREEN_SOFT : C_RED_SOFT};border:2px solid ${slot.prepared ? C_GREEN_MAIN : C_RED_MAIN};border-radius:11px;padding:8px;display:flex;flex-direction:column;gap:5px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:10px;font-weight:bold;color:${C_GREEN_DARK};">${slot.periodNum} (${shortSlotDate(datesMap[dayObj.key])})</span>
            <span style="font-size:9.5px;font-weight:bold;color:${C_WHITE};background:${slot.prepared ? C_GREEN_MAIN : C_RED_MAIN};padding:2px 7px;border-radius:99px;">${slot.prepared ? 'محضر ✓' : 'غير محضر'}</span>
          </div>
          <div style="font-size:13px;font-weight:bold;color:${slot.prepared ? C_GREEN_DARK : C_RED_DARK};">${slot.subjectName}</div>
          <div style="font-size:10.5px;color:${C_SLATE_DARK};">${slot.gradeName} • فصل ${slot.sectionCode}</div>
          <div style="font-size:10px;font-weight:bold;color:${slot.studentsAttended ? C_GREEN_DARK : C_AMBER_MAIN};">${slot.studentsAttended ? 'تم تحضير الطلاب ✓' : 'لم يتم تحضير الطلاب'}</div>
          <div style="display:grid;grid-template-columns:1fr;gap:5px;">
            <button data-action="prepare-slot" data-slot-id="${slot.id}" type="button" style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};border:none;padding:6px 4px;border-radius:7px;font-size:10.5px;font-weight:bold;cursor:pointer;">${slot.prepared ? '✓ محضر' : '⚡ تحضير وإنهاء'}</button>
          </div>
          ${progressHtml}
        </div>`;
      }).join('');
      return `<div style="background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_BDR};border-radius:12px;padding:7px;display:flex;flex-direction:column;gap:6px;"><div style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};border-radius:8px;padding:5px;text-align:center;font-size:12px;font-weight:bold;">${dayObj.key} ${datesMap[dayObj.key]}</div>${cardsHtml}</div>`;
    }).join('');
  }

  function applyUiMode(mode) {
    const app = document.getElementById('sa-v51-app');
    const mini = document.getElementById('sa-v51-mini-card');
    const full = document.getElementById('sa-v51-full-wrap');
    if (!app || !mini || !full) return;
    if (mode === 'minimized') {
      full.style.display = 'none'; mini.style.display = 'flex';
      app.style.inset = 'auto auto 12px 12px'; app.style.width = 'auto'; app.style.height = 'auto';
      app.style.background = `linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK})`; app.style.border = `2px solid ${C_WHITE}`;
    } else {
      mini.style.display = 'none'; full.style.display = 'flex';
      app.style.top = '1dvh'; app.style.left = '1vw'; app.style.right = '1vw'; app.style.bottom = '1dvh';
      app.style.width = '98vw'; app.style.height = '98dvh';
      app.style.background = C_WHITE; app.style.border = `2px solid ${C_GREEN_MAIN}`;
    }
  }

  function buildAppUI() {
    injectResponsiveStyles();
    if (!document.body || document.getElementById('sa-v51-app')) return;
    const manualLock = getStageState(MANUAL_LOCK_KEY);
    const startFull = manualLock ? (manualLock === 'full') : isTeacherDashboardReady();

    const app = document.createElement('div');
    app.id = 'sa-v51-app';
    app.style.cssText = startFull
      ? `position:fixed;top:1dvh;left:1vw;right:1vw;bottom:1dvh;width:98vw;height:98dvh;z-index:2147483647;border-radius:16px;background:${C_WHITE};border:2px solid ${C_GREEN_MAIN};box-shadow:0 12px 32px rgba(0,0,0,0.34);font-family:Segoe UI,Tahoma,sans-serif;direction:rtl;display:flex;flex-direction:column;overflow:hidden;`
      : `position:fixed;bottom:12px;left:12px;z-index:2147483647;border-radius:14px;background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});border:2px solid ${C_WHITE};box-shadow:0 8px 24px rgba(0,0,0,0.32);font-family:Segoe UI,Tahoma,sans-serif;direction:rtl;display:flex;flex-direction:column;overflow:hidden;`;

    app.innerHTML = `
      <div id="sa-v51-mini-card" data-action="expand-app" style="display:${startFull ? 'none' : 'flex'};align-items:center;gap:10px;padding:9px 14px;color:${C_WHITE};cursor:pointer;">
        <div><div style="font-weight:bold;font-size:13.5px;">أداة التحضير الذكي 55.7</div><div style="font-size:10.5px;">تصميم: عبد الرحمن الثقفي</div></div>
        <button data-action="expand-app" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:none;padding:6px 12px;border-radius:8px;font-weight:bold;cursor:pointer;">+ فتح</button>
      </div>
      <div id="sa-v51-full-wrap" style="display:${startFull ? 'flex' : 'none'};flex-direction:column;width:100%;height:100%;background:${C_WHITE};">
        <div style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};padding:10px 16px;display:flex;justify-content:space-between;align-items:center;">
          <div><div style="font-weight:bold;font-size:15.5px;">أداة التحضير الذكي الشاملة — 55.7</div><div style="font-size:11px;">تصميم: عبد الرحمن الثقفي</div></div>
          <button data-action="minimize-app" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:none;width:36px;height:36px;border-radius:10px;font-size:20px;font-weight:bold;cursor:pointer;">—</button>
        </div>
        <div style="width:100%;height:4px;background:${C_GREEN_SOFT};"><div id="sa-top-week-progress" style="width:0%;height:100%;background:linear-gradient(90deg,${C_GREEN_LIGHT},${C_GREEN_DARK});transition:width 0.35s ease;"></div></div>
        <div id="sa-pane-schedule" style="display:flex;flex-direction:column;gap:8px;padding:9px 12px;overflow-y:auto;flex:1;">
          <div style="display:flex;justify-content:center;align-items:center;gap:14px;background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_BDR};border-radius:12px;padding:7px;direction:rtl;">
            <button data-action="nav-prev" title="الأسبوع السابق" type="button" style="background:${C_WHITE};border:1.5px solid ${C_GREEN_MAIN};color:${C_GREEN_DARK};width:34px;height:34px;border-radius:9px;font-size:17px;font-weight:bold;cursor:pointer;">→</button>
            <div id="sa-period-range-text" style="font-weight:bold;font-size:13.5px;color:${C_GREEN_DARK};direction:rtl;">—</div>
            <button data-action="nav-next" title="الأسبوع التالي" type="button" style="background:${C_WHITE};border:1.5px solid ${C_GREEN_MAIN};color:${C_GREEN_DARK};width:34px;height:34px;border-radius:9px;font-size:17px;font-weight:bold;cursor:pointer;">←</button>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <div id="sa-schedule-stats" style="display:flex;gap:5px;flex-wrap:wrap;"></div>
            <div style="display:flex;gap:6px;">
              <button data-action="sync-schedule" type="button" style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};border:none;padding:6px 12px;border-radius:8px;font-weight:bold;font-size:12px;cursor:pointer;">🔄 سحب / تحديث</button>
              <button data-action="clear-progress" type="button" style="background:${C_WHITE};color:${C_RED_DARK};border:1.5px solid ${C_RED_MAIN};padding:6px 10px;border-radius:8px;font-weight:bold;font-size:12px;cursor:pointer;">🧹 تصفير</button>
            </div>
          </div>
          <div id="sa-week-columns-wrap"></div>
        </div>
      </div>
    `;
    document.body.appendChild(app);

    app.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
      const action = target.getAttribute('data-action');
      if (action === 'expand-app') { setStageState(MANUAL_LOCK_KEY, 'full'); applyUiMode('full'); }
      else if (action === 'minimize-app') { setStageState(MANUAL_LOCK_KEY, 'minimized'); applyUiMode('minimized'); }
      else if (action === 'nav-prev') { currentWeekOffset--; setStageState(WEEK_OFFSET_KEY, String(currentWeekOffset)); clickMadrasatiWeekArrow('prev'); }
      else if (action === 'nav-next') { currentWeekOffset++; setStageState(WEEK_OFFSET_KEY, String(currentWeekOffset)); clickMadrasatiWeekArrow('next'); }
      else if (action === 'sync-schedule') {
        const list = scrapeLiveScheduleFromMadrasati();
        showToast(list.length > 0 ? `تم استيراد ${list.length} حصة بنجاح ✓` : 'افتح الجدول المدرسي أولاً', list.length > 0 ? 'success' : 'warn');
      }
      else if (action === 'clear-progress') {
        setStageState(SLOT_PROGRESS_KEY, '{}');
        setStageState(DID_PICK_HW_KEY, null);
        didClickFinalSave = false;
        renderScheduleDashboard(true);
        showToast('تم التصفير');
      }
      else if (action === 'prepare-slot') {
        const slot = liveSlots.find(s => s.id === target.getAttribute('data-slot-id'));
        if (!slot) return;
        setStageState(DID_PICK_HW_KEY, null);
        didClickFinalSave = false;
        setStageState(CURRENT_SLOT_ID_KEY, slot.id);
        const liveCell = findLiveCellForSlot(slot);
        if (liveCell) {
          setSlotProgress(slot.id, 1, 5, 'فتح الحصة', false, false, true);
          (liveCell.querySelector('a, button, div[onclick]') || liveCell).click();
          setTimeout(() => {
            const btn = findBtn(['إعداد الدرس الآن', 'إعداد الدرس', 'اعداد الدرس']);
            if (btn) btn.click();
          }, 900);
        } else {
          showToast('افتح نفس الأسبوع في منصة مدرستي أولاً', 'warn');
        }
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
      if (isLessonLinkPage()) {
        automateLessonLinkPage();
      }
      if (isHomeworkPickerPage()) {
        handleHomeworkPickerPage();
      }
      if (isFinalSaveStepPage()) {
        handleFinalSaveStepWithHomework();
      }
    } catch (e) {}
  }, 900);
})();
