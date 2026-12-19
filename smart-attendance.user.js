// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      54.9
// @description  الإصدار 54.9: إصلاح جذري لتجمد الأزرار عبر Event Delegation + إعادة التبويبات الأربعة كاملة + توافق لحظي 100% مع جدول منصة مدرستي + جلب ورصد حقيقي لحضور الطلاب.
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

  if (window.__SA_54_9_LOADED__) return;
  window.__SA_54_9_LOADED__ = true;

  const IS_TOP = (window.top === window.self);
  if (!IS_TOP) return;
  console.log('[SmartAttendance 54.9] Started on:', location.href);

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

  const NAME_BLACKLIST = [
    'اسم الطالب', 'حالة الحضور', 'الحضور والغياب', 'حاضر', 'حضور', 'غائب', 'غياب', 'متأخر', 'غائب بعذر',
    'الإجراءات', 'رصد الغياب', 'رصد الحضور', 'حفظ', 'طباعة الدرس', 'الحضور والتحفيز', 'مشاهدة تفاصيل الدرس',
    'الرقم الأكاديمي', 'رقم الهوية', 'الصف', 'الفصل', 'ملاحظات', 'الدرجة', 'السلوك', 'المشاركة',
    'اختر الحالة', 'لم يرصد', 'تم الرصد', 'تحديد الكل', 'عرض الكل', 'نقاط التحفيز', 'إضافة ملاحظة'
  ];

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

  function safeJsonParse(raw, fallback) {
    try {
      if (!raw || typeof raw !== 'string') return fallback;
      const parsed = JSON.parse(raw);
      return parsed !== null && typeof parsed === 'object' ? parsed : fallback;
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
    t.__hideTimer = setTimeout(() => { t.style.opacity = '0'; }, 3200);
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
    return `${dates['الخميس']} - ${dates['الأحد']}`;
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

  const LIVE_SLOTS_KEY        = 'sa_v549_live_slots';
  const WEEK_OFFSET_KEY       = 'sa_v51_week_offset';
  const MANUAL_LOCK_KEY       = 'sa_v51_manual_lock';
  const CURRENT_SLOT_ID_KEY   = 'sa_v51_current_slot_id';
  const AUTO_RUN_FLAG_KEY     = 'sa_v54_auto_run_pipeline';
  const AUTO_RUN_TS_KEY       = 'sa_v54_auto_run_ts';
  const AUTO_TARGET_META_KEY  = 'sa_v54_target_slot_meta';
  const SLOT_PROGRESS_KEY     = 'sa_v54_slot_progress';
  const CURRICULUM_PLAN_KEY   = 'sa_v54_curriculum_plan';

  let currentWeekOffset = Number(getStageState(WEEK_OFFSET_KEY) || '0');
  let liveSlots = safeJsonParse(getStageState(LIVE_SLOTS_KEY), []);
  if (!Array.isArray(liveSlots)) liveSlots = [];
  let activeStudentsList = [];
  let activeTab = 'schedule';
  let lastScheduleRenderKey = '';
  let isPipelineRunning = false;

  function getManualUiState() {
    return getStageState(MANUAL_LOCK_KEY) === 'minimized' ? 'minimized' : 'full';
  }

  function setSlotProgress(slotId, step, total, label, isDone = false, isError = false) {
    const map = safeJsonParse(getStageState(SLOT_PROGRESS_KEY), {});
    map[slotId] = { step, total, label, isDone, isError, ts: Date.now() };
    setStageState(SLOT_PROGRESS_KEY, JSON.stringify(map));
    if (isDone) {
      const target = liveSlots.find(s => s.id === slotId);
      if (target) {
        target.prepared = true;
        setStageState(LIVE_SLOTS_KEY, JSON.stringify(liveSlots));
      }
      showToast('تم تحضير الحصة وحفظها فعلياً في مدرستي ✓');
    }
    renderScheduleDashboard(true);
  }

  function getSlotProgress(slotId) {
    const map = safeJsonParse(getStageState(SLOT_PROGRESS_KEY), {});
    return map[slotId] || null;
  }

  function clearAllPendingProgress() {
    setStageState(SLOT_PROGRESS_KEY, '{}');
    setStageState(AUTO_RUN_FLAG_KEY, null);
    setStageState(AUTO_RUN_TS_KEY, null);
    isPipelineRunning = false;
    renderScheduleDashboard(true);
    showToast('تم تصفير جميع الحالات المعلقة');
  }

  function findActionBtnByKeywords(keywords, rootDoc = document) {
    return Array.from(rootDoc.querySelectorAll('button, a, input[type="submit"], input[type="button"]')).find(el => {
      if (el.closest('#sa-v51-app') || !isElementVisible(el)) return false;
      const t = getControlLabel(el);
      return keywords.some(k => t === k || t.includes(k));
    }) || null;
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
      if (activeTab === 'schedule') renderScheduleDashboard(false);
      if (activeTab === 'tools') renderToolsDashboard();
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
      showToast(direction === 'prev' ? 'جاري الانتقال للأسبوع السابق في مدرستي...' : 'جاري الانتقال للأسبوع التالي في مدرستي...');
      setTimeout(() => scrapeLiveScheduleFromMadrasati(), 1400);
      return true;
    }
    showToast('لم يُعثر على زر تنقل الأسبوع في الصفحة الحالية', 'warn');
    return false;
  }

  function isLessonSetupPage() {
    const urlLow = location.href.toLowerCase();
    const txt = document.body ? (document.body.innerText || '') : '';
    return (
      urlLow.includes('multilessondetails') || urlLow.includes('lesson/edit') ||
      urlLow.includes('lessons/create') || txt.includes('المسار التعليمي للحصة') ||
      txt.includes('اختر الإثراء') || txt.includes('استراتيجيات التعلم')
    );
  }

  async function startRealLessonPreparation(slot) {
    if (!slot) return;
    const liveCell = findLiveCellForSlot(slot);
    if (!liveCell) {
      setSlotProgress(slot.id, 0, 5, 'افتح نفس الأسبوع في مدرستي', false, true);
      showToast('الحصة غير ظاهرة في جدول مدرستي الحالي', 'error');
      return;
    }

    setStageState(CURRENT_SLOT_ID_KEY, slot.id);
    setStageState(AUTO_TARGET_META_KEY, JSON.stringify({ subjectName: slot.subjectName, gradeName: slot.gradeName }));
    setStageState(AUTO_RUN_FLAG_KEY, '1');
    setStageState(AUTO_RUN_TS_KEY, String(Date.now()));
    setSlotProgress(slot.id, 1, 5, 'تم فتح الحصة بالجدول...');

    const clickable = liveCell.querySelector('a, button, div[onclick], span[onclick], .fc-content, .card') || liveCell;
    clickable.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    clickable.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    clickable.click();

    await sleep(600);
    const setupBtn = findActionBtnByKeywords(['إعداد الدرس', 'اعداد الدرس', 'تعديل الدرس']);
    if (setupBtn) {
      setSlotProgress(slot.id, 1, 5, 'تم ضغط «إعداد الدرس»...');
      setupBtn.click();
    }
  }

  async function smartSelectDropdown(sel, preferredKeywords = []) {
    if (!sel) return false;
    const opts = Array.from(sel.options || []).filter((o, i) => {
      const val = (o.value || '').trim();
      const txt = (o.text || '').trim();
      if (i === 0 && (txt === 'اختر' || txt.includes('اختر ') || !val || val === '0' || val === '-1')) return false;
      return !o.disabled && val !== '' && val !== '0' && val !== '-1' && txt !== 'اختر';
    });
    if (opts.length === 0) return false;
    const targetOpt = opts.find(o => preferredKeywords.some(k => k && k.length >= 3 && (o.text || '').includes(k))) || opts[0];
    sel.value = targetOpt.value;
    targetOpt.selected = true;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    try { if (window.jQuery) window.jQuery(sel).val(targetOpt.value).trigger('change'); } catch (e) {}
    return true;
  }

  async function autoPickEnrichmentDirect() {
    let directPickBtn = findActionBtnByKeywords(['اختر الإثراء', 'اختيار الإثراء', 'اختر اثراء']);
    if (directPickBtn) { directPickBtn.click(); await sleep(850); return true; }
    const openBankBtn = findActionBtnByKeywords(['إضافة إثراء', 'اختيار إثراء', 'بنك الإثراءات', 'إثراء من البنك']);
    if (openBankBtn) {
      openBankBtn.click();
      await sleep(1000);
      const searchBtn = findActionBtnByKeywords(['بحث']);
      if (searchBtn) { searchBtn.click(); await sleep(1000); }
      directPickBtn = findActionBtnByKeywords(['اختر الإثراء', 'اختيار الإثراء', 'اختر اثراء']);
      if (directPickBtn) { directPickBtn.click(); await sleep(850); return true; }
    }
    return false;
  }

  async function runAutonomousLessonPipeline() {
    if (isPipelineRunning) return;
    isPipelineRunning = true;
    const slotId = getStageState(CURRENT_SLOT_ID_KEY) || '';
    const meta = safeJsonParse(getStageState(AUTO_TARGET_META_KEY), {});
    const preferredKeywords = [meta.subjectName || '', meta.gradeName || ''].filter(Boolean);

    try {
      if (findActionBtnByKeywords(['اختر الإثراء', 'اختيار الإثراء'])) {
        setSlotProgress(slotId, 4, 5, 'اختيار الإثراء...');
        await autoPickEnrichmentDirect();
        await sleep(500);
        const saveNow = findActionBtnByKeywords(['حفظ وإنهاء', 'حفظ ومتابعة', 'حفظ الدرس', 'حفظ']);
        if (saveNow) {
          saveNow.click();
          await sleep(1000);
          setSlotProgress(slotId, 5, 5, '✓ محضرة', true);
          setStageState(AUTO_RUN_FLAG_KEY, null);
        }
        return;
      }

      const selects = Array.from(document.querySelectorAll('select')).filter(x => !x.closest('#sa-v51-app'));
      if (selects.length > 0) {
        setSlotProgress(slotId, 2, 5, 'اختيار المسار والدرس...');
        for (const s of selects) {
          if (!s.value || s.value === '0' || s.value === '-1') {
            await smartSelectDropdown(s, preferredKeywords);
            await sleep(600);
          }
        }
      }

      const nextBtn = findActionBtnByKeywords(['التالي']);
      if (nextBtn) {
        setSlotProgress(slotId, 3, 5, 'الانتقال للخطوة التالية...');
        nextBtn.click();
        await sleep(1500);
      }

      setSlotProgress(slotId, 4, 5, 'إضافة الإثراء...');
      await autoPickEnrichmentDirect();
      await sleep(500);

      const saveBtn = findActionBtnByKeywords(['حفظ وإنهاء', 'حفظ ومتابعة', 'حفظ الدرس', 'حفظ']);
      if (saveBtn) {
        saveBtn.click();
        await sleep(1000);
        const err = (document.body?.innerText || '').includes('يتعين عليك إضافة');
        if (err) setSlotProgress(slotId, 4, 5, 'يطلب إثراءً/واجباً', false, true);
        else { setSlotProgress(slotId, 5, 5, '✓ محضرة', true); setStageState(AUTO_RUN_FLAG_KEY, null); }
      }
    } catch (e) {
      if (slotId) setSlotProgress(slotId, 0, 5, 'خطأ في التنفيذ', false, true);
    } finally {
      isPipelineRunning = false;
    }
  }

  function scrapeStudentsFromPage() {
    const found = [];
    const seen = new Set();
    document.querySelectorAll('table tbody tr, table tr').forEach((tr, idx) => {
      if (tr.closest('#sa-v51-app')) return;
      const cells = Array.from(tr.querySelectorAll('td'));
      if (cells.length < 2) return;
      const radios = tr.querySelectorAll('input[type="radio"]');
      const selects = tr.querySelectorAll('select');
      if (radios.length === 0 && selects.length === 0) return;

      let candidateName = '';
      for (const td of cells) {
        const txt = (td.innerText || '').trim().replace(/\s+/g, ' ');
        if (!txt || txt.length < 4 || /^\d+$/.test(txt)) continue;
        if (NAME_BLACKLIST.some(b => txt === b || (txt.length < 18 && txt.includes(b)))) continue;
        candidateName = txt;
        break;
      }
      if (!candidateName || seen.has(candidateName)) return;
      seen.add(candidateName);

      let status = 'حاضر';
      radios.forEach(r => {
        if (r.checked) {
          const lbl = (r.closest('label')?.innerText || r.parentElement?.innerText || '').trim();
          if (lbl.includes('غائب بعذر')) status = 'غائب بعذر';
          else if (lbl.includes('غائب')) status = 'غائب';
          else if (lbl.includes('متأخر')) status = 'متأخر';
        }
      });
      found.push({ id: `st_${idx}`, name: candidateName, status, rowRef: tr });
    });
    activeStudentsList = found;
    renderAttendanceList();
    return found;
  }

  function applyStudentsToMadrasatiPage() {
    let applied = 0;
    activeStudentsList.forEach(st => {
      const tr = st.rowRef;
      if (!tr) return;
      const radios = Array.from(tr.querySelectorAll('input[type="radio"]'));
      const matched = radios.find(r => (r.closest('label')?.innerText || r.parentElement?.innerText || '').trim().includes(st.status));
      if (matched) {
        matched.checked = true;
        matched.dispatchEvent(new Event('change', { bubbles: true }));
        matched.click();
        applied++;
      } else {
        const sel = tr.querySelector('select');
        if (sel) {
          const opt = Array.from(sel.options).find(o => (o.text || '').includes(st.status));
          if (opt) { sel.value = opt.value; sel.dispatchEvent(new Event('change', { bubbles: true })); applied++; }
        }
      }
    });
    const saveBtn = findActionBtnByKeywords(['حفظ', 'رصد', 'اعتماد']);
    if (saveBtn) {
      saveBtn.click();
      showToast(`تم حفظ تحضير ${applied} طالب بنجاح ✓`);
    } else {
      showToast(`تم تطبيق حالة ${applied} طالب`, 'warn');
    }
  }

  function renderAttendanceList() {
    const wrap = document.getElementById('sa-students-list-wrap');
    const countEl = document.getElementById('sa-students-count-badge');
    if (!wrap) return;
    if (countEl) countEl.textContent = `العدد: ${activeStudentsList.length}`;
    if (activeStudentsList.length === 0) {
      wrap.innerHTML = `<div style="text-align:center;color:${C_GREEN_DARK};padding:22px;background:${C_GREEN_SOFT};border:1.5px dashed ${C_GREEN_MAIN};border-radius:12px;font-size:13px;font-weight:bold;">لم يتم رصد جدول طلاب في الصفحة الحالية.<br><span style="font-weight:normal;font-size:12px;">اضغط «تحضير الطلاب» على أي حصة ثم اضغط «🔄 جلب الطلاب».</span></div>`;
      return;
    }
    const statuses = ['حاضر', 'غائب', 'متأخر', 'غائب بعذر'];
    wrap.innerHTML = activeStudentsList.map((st, idx) => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;background:${C_WHITE};border:1.5px solid ${st.status === 'حاضر' ? C_GREEN_BDR : C_RED_MAIN};border-radius:10px;padding:7px 10px;">
        <div style="font-size:12.5px;font-weight:bold;color:${C_SLATE_DARK};">${idx + 1}. ${st.name}</div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;">
          ${statuses.map(s => {
            const active = st.status === s;
            const bg = active ? (s === 'حاضر' ? C_GREEN_MAIN : (s === 'متأخر' ? C_AMBER_MAIN : C_RED_MAIN)) : C_WHITE;
            const col = active ? C_WHITE : C_SLATE_DARK;
            return `<button type="button" data-action="set-student-status" data-st-idx="${idx}" data-status="${s}" style="background:${bg};color:${col};border:1.5px solid ${active ? bg : '#cbd5e1'};border-radius:7px;padding:4px 8px;font-size:11px;font-weight:bold;cursor:pointer;">${s}</button>`;
          }).join('')}
        </div>
      </div>`).join('');
  }

  function renderToolsDashboard() {
    const progWrap = document.getElementById('sa-tools-progress-card');
    if (!progWrap) return;
    const total = liveSlots.length, done = liveSlots.filter(s => s.prepared).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    progWrap.innerHTML = `<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:bold;color:${C_GREEN_DARK};margin-bottom:6px;"><span>مؤشر الإنجاز الأسبوعي</span><span>${pct}% (${done}/${total})</span></div><div style="width:100%;height:11px;background:${C_GREEN_SOFT};border:1px solid ${C_GREEN_MAIN};border-radius:99px;overflow:hidden;"><div style="width:${pct}%;height:100%;background:linear-gradient(90deg,${C_GREEN_LIGHT},${C_GREEN_DARK});transition:width 0.35s ease;"></div></div>`;
  }

  function renderCurriculumPlan() {
    const box = document.getElementById('sa-curriculum-box');
    if (box) box.value = getStageState(CURRICULUM_PLAN_KEY) || 'الوحدة 1: الإحداثيات القطبية والأعداد المركبة\n- التهيئة\n- الإحداثيات القطبية\n- الصورة القطبية والصورة الديكارتية للمعادلات\n- الأعداد المركبة ونظرية ديموافر';
  }

  function injectResponsiveStyles() {
    if (document.getElementById('sa-v51-responsive-styles')) return;
    const style = document.createElement('style');
    style.id = 'sa-v51-responsive-styles';
    style.textContent = `
      #sa-week-columns-wrap { display:grid !important; grid-template-columns:repeat(5,minmax(0,1fr)) !important; gap:9px !important; width:100% !important; box-sizing:border-box !important; }
      @media (max-width:960px) { #sa-week-columns-wrap { grid-template-columns:repeat(3,minmax(0,1fr)) !important; } }
      @media (max-width:680px) { #sa-week-columns-wrap { grid-template-columns:repeat(2,minmax(0,1fr)) !important; } }
      @media (max-width:440px) { #sa-week-columns-wrap { grid-template-columns:1fr !important; } }
      .sa-tools-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(130px,1fr)); gap:8px; width:100%; }
      .sa-tool-tile { border-radius:12px; padding:12px 8px; font-weight:bold; font-size:12.5px; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:6px; text-align:center; }
      .sa-tool-tile.sa-tile-green { background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK}); color:${C_WHITE}; border:none; }
      .sa-tool-tile.sa-tile-white { background:${C_WHITE}; color:${C_GREEN_DARK}; border:1.5px solid ${C_GREEN_MAIN}; }
    `;
    (document
