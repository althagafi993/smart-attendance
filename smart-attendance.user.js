// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      55.3
// @description  الإصدار 55.3: كشف فوري لرسالة «ليس لديك صلاحية» + شريط تقدم متحرك (Shimmer + نقاط) + فتح تلقائي واستيراد لحظي للجدول بعد اختيار المدرسة + نافذة إلزامية لسبب التحضير المتأخر.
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

  if (window.__SA_55_3_LOADED__) return;
  window.__SA_55_3_LOADED__ = true;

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

  function isSchoolSelectionOrLoginPage() {
    const path = location.href.toLowerCase();
    return path.includes('schoollist') || path.includes('selectschool') || path.includes('login');
  }

  function isTimetablePageActive() {
    if (isSchoolSelectionOrLoginPage()) return false;
    const bodyTxt = document.body ? (document.body.innerText || '') : '';
    const daysFound = ['الأحد', 'الاحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'].filter(d => bodyTxt.includes(d)).length;
    return (daysFound >= 3) || location.href.toLowerCase().includes('/teacher/schedule');
  }

  // ✅ رصد فوري لرسالة «ليس لديك صلاحية لإتمام العملية»
  function hasNoPermissionMessage(doc = document) {
    const txt = (doc?.body?.innerText || '');
    return txt.includes('ليس لديك صلاحية') || txt.includes('غير مصرح لك') || txt.includes('إتمام العملية');
  }

  const LIVE_SLOTS_KEY        = 'sa_v553_live_slots';
  const WEEK_OFFSET_KEY       = 'sa_v553_week_offset';
  const MANUAL_LOCK_KEY       = 'sa_v553_manual_lock';
  const CURRENT_SLOT_ID_KEY   = 'sa_v553_current_slot_id';
  const SLOT_PROGRESS_KEY     = 'sa_v553_slot_progress';
  const CURRICULUM_PLAN_KEY   = 'sa_v54_curriculum_plan';

  const savedOffsetRaw = getStageState(WEEK_OFFSET_KEY);
  let currentWeekOffset = (savedOffsetRaw !== null) ? Number(savedOffsetRaw) : getDefaultWeekOffsetForNextWorkday();
  let liveSlots = safeJsonParse(getStageState(LIVE_SLOTS_KEY), []);
  if (!Array.isArray(liveSlots)) liveSlots = [];
  let activeStudentsList = [];
  let activeTab = 'schedule';
  let lastScheduleRenderKey = '';
  let didAutoSyncWeekOnce = false;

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
      showToast('تم تحضير الحصة وحفظها بنجاح ✓');
    }
    renderScheduleDashboard(true);
  }

  function getSlotProgress(slotId) {
    const map = safeJsonParse(getStageState(SLOT_PROGRESS_KEY), {});
    return map[slotId] || null;
  }

  function clearAllPendingProgress() {
    setStageState(SLOT_PROGRESS_KEY, '{}');
    renderScheduleDashboard(true);
    showToast('تم تصفير شارات التقدم المعلقة');
  }

  function findActionBtnByKeywords(keywords, rootDoc = document) {
    return Array.from(rootDoc.querySelectorAll('button, a, input[type="submit"], input[type="button"]')).find(el => {
      if (el.closest && el.closest('#sa-v51-app')) return false;
      const t = getControlLabel(el);
      return keywords.some(k => t === k || t.includes(k));
    }) || null;
  }

  async function waitForButtonInDoc(getDocFn, keywords, timeoutMs = 10000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const doc = getDocFn();
      if (doc) {
        if (hasNoPermissionMessage(doc)) return { __noPerm: true };
        const btn = findActionBtnByKeywords(keywords, doc);
        if (btn) return btn;
      }
      await sleep(400);
    }
    return null;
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
    const linkEl = cell.querySelector('a[href]');
    const rawHref = linkEl ? (linkEl.getAttribute('href') || '').trim() : '';
    const href = (rawHref && !rawHref.startsWith('#') && !rawHref.toLowerCase().startsWith('javascript:')) ? linkEl.href : '';
    return { prepared, studentsAttended, href };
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
            studentsAttended: status.studentsAttended,
            href: status.href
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
      showToast(direction === 'prev' ? 'تم الانتقال للأسبوع السابق...' : 'تم الانتقال للأسبوع التالي...');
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

  function getOrCreateWorkerIframe() {
    let f = document.getElementById('sa-bg-worker-frame');
    if (!f) {
      f = document.createElement('iframe');
      f.id = 'sa-bg-worker-frame';
      f.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;border:0;';
      document.body.appendChild(f);
    }
    return f;
  }

  // ✅ التحضير المباشر عبر النقر الحي على خلية الجدول لتفادي رسالة «ليس لديك صلاحية»
  async function runPreparationSafely(slot) {
    if (!slot) return;

    const liveCell = findLiveCellForSlot(slot);
    if (liveCell) {
      setSlotProgress(slot.id, 1, 5, 'فتح الحصة', false, false, true);
      const clickEl = liveCell.querySelector('a, button, div[onclick], span[onclick], .fc-content') || liveCell;
      clickEl.click();
      await sleep(1000);

      const setupBtn = await waitForButtonInDoc(() => document, ['إعداد الدرس', 'اعداد الدرس', 'تعديل الدرس'], 5000);
      if (setupBtn && setupBtn.__noPerm) {
        setSlotProgress(slot.id, 0, 5, 'المنصة رفضت الصلاحية', false, true, false);
        showToast('أظهرت المنصة: ليس لديك صلاحية لإتمام العملية', 'error');
        return;
      }
      if (setupBtn) {
        setSlotProgress(slot.id, 2, 5, 'إعداد الدرس', false, false, true);
        setupBtn.click();
        return;
      }
    }

    if (!slot.href) {
      setSlotProgress(slot.id, 0, 5, 'حدّث الجدول في نفس الأسبوع', false, true, false);
      showToast('الحصة غير موجودة بالجدول الحالي', 'error');
      return;
    }

    const frame = getOrCreateWorkerIframe();
    const getFrameDoc = () => {
      try { return frame.contentDocument || frame.contentWindow.document; }
      catch (e) { return null; }
    };

    setSlotProgress(slot.id, 1, 5, 'الاتصال بالمنصة', false, false, true);
    const loaded = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), 12000);
      frame.onload = () => { clearTimeout(timer); resolve(true); };
      frame.src = slot.href;
    });

    if (!loaded || !getFrameDoc()) {
      setSlotProgress(slot.id, 1, 5, 'تعذر الاتصال', false, true, false);
      return;
    }
    if (hasNoPermissionMessage(getFrameDoc())) {
      setSlotProgress(slot.id, 0, 5, 'ليس لديك صلاحية للرابط المباشر', false, true, false);
      showToast('المنصة رفضت الصلاحية — اضغط «سحب / تحديث» أولاً', 'error');
      return;
    }

    setSlotProgress(slot.id, 2, 5, 'إعداد الدرس', false, false, true);
    const setupBtn = await waitForButtonInDoc(getFrameDoc, ['إعداد الدرس', 'اعداد الدرس', 'تعديل الدرس'], 6000);
    if (setupBtn && setupBtn.__noPerm) {
      setSlotProgress(slot.id, 0, 5, 'ليس لديك صلاحية لإتمام العملية', false, true, false);
      return;
    }
    if (setupBtn) { setupBtn.click(); await sleep(2000); }

    setSlotProgress(slot.id, 3, 5, 'ضبط المسار', false, false, true);
    const activeDoc = getFrameDoc();
    if (activeDoc) {
      for (const sel of activeDoc.querySelectorAll('select')) {
        if (!sel.value || sel.value === '0' || sel.value === '-1') {
          const opt = Array.from(sel.options).find(o => o.value && o.value !== '0' && o.value !== '-1' && !o.disabled);
          if (opt) { sel.value = opt.value; opt.selected = true; sel.dispatchEvent(new Event('change', { bubbles: true })); await sleep(700); }
        }
      }
    }

    setSlotProgress(slot.id, 4, 5, 'الإثراء والحفظ', false, false, true);
    const nextBtn = await waitForButtonInDoc(getFrameDoc, ['التالي'], 5000);
    if (nextBtn && !nextBtn.__noPerm) { nextBtn.click(); await sleep(2000); }

    const enrichBtn = await waitForButtonInDoc(getFrameDoc, ['اختر الإثراء', 'اختيار الإثراء'], 4500);
    if (enrichBtn && !enrichBtn.__noPerm) { enrichBtn.click(); await sleep(1000); }

    const saveBtn = await waitForButtonInDoc(getFrameDoc, ['حفظ وإنهاء', 'حفظ ومتابعة', 'حفظ الدرس', 'حفظ'], 9000);
    if (saveBtn && !saveBtn.__noPerm) {
      saveBtn.click();
      await sleep(1400);
      setSlotProgress(slot.id, 5, 5, '✓ محضرة', true, false, false);
    } else {
      setSlotProgress(slot.id, 4, 5, 'تعذر إيجاد زر الحفظ', false, true, false);
    }
  }

  // ✅ نافذة سبب التحضير المتأخر الإلزامية (لا تُغلق إلا بعد كتابة السبب والإرسال)
  function showLateReasonModal(onSubmit) {
    if (document.getElementById('sa-late-reason-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'sa-late-reason-modal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,0.65);display:flex;align-items:center;justify-content:center;direction:rtl;font-family:Segoe UI,Tahoma,sans-serif;';
    modal.innerHTML = `
      <div style="background:${C_WHITE};border:2px solid ${C_AMBER_MAIN};border-radius:16px;padding:18px;width:92%;max-width:420px;box-shadow:0 16px 40px rgba(0,0,0,0.4);">
        <div style="font-size:15px;font-weight:bold;color:${C_AMBER_MAIN};margin-bottom:8px;">⚠️ طلب سبب التحضير المتأخر</div>
        <div style="font-size:12.5px;color:${C_SLATE_DARK};margin-bottom:10px;">المنصة تشترط كتابة سبب التحضير المتأخر قبل الحفظ:</div>
        <textarea id="sa-late-reason-input" placeholder="اكتب سبب التحضير المتأخر هنا..." style="width:100%;min-height:90px;padding:10px;border:1.5px solid ${C_GREEN_MAIN};border-radius:10px;font-size:13px;box-sizing:border-box;"></textarea>
        <button id="sa-late-reason-submit" type="button" style="margin-top:10px;width:100%;background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};border:none;padding:10px;border-radius:10px;font-weight:bold;font-size:13px;cursor:pointer;">إرسال السبب وحفظ التحضير</button>
      </div>
    `;
    document.body.appendChild(modal);
    document.getElementById('sa-late-reason-submit').onclick = () => {
      const val = (document.getElementById('sa-late-reason-input').value || '').trim();
      if (!val) {
        showToast('يجب كتابة السبب أولاً قبل الإرسال', 'warn');
        return;
      }
      modal.remove();
      if (typeof onSubmit === 'function') onSubmit(val);
    };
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
      setTimeout(() => {
        const txt = document.body ? (document.body.innerText || '') : '';
        if (txt.includes('سبب التحضير المتأخر') || txt.includes('متأخر عن موعد')) {
          showLateReasonModal((reason) => {
            const box = Array.from(document.querySelectorAll('textarea, input[type="text"]')).find(el => !el.closest('#sa-v51-app') && isElementVisible(el));
            if (box) { box.value = reason; box.dispatchEvent(new Event('input', { bubbles: true })); }
            const sendBtn = findActionBtnByKeywords(['إرسال', 'حفظ', 'تأكيد']);
            if (sendBtn) sendBtn.click();
            showToast('تم إرسال سبب التأخير وحفظ التحضير ✓');
          });
        } else {
          showToast(`تم حفظ تحضير ${applied} طالب بنجاح ✓`);
        }
      }, 900);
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

  // ✅ إضافة حركة Shimmer + نقاط انتظار متحركة لشريط التقدم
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
      .sa-tools-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(130px,1fr)); gap:8px; width:100%; }
      .sa-tool-tile { border-radius:12px; padding:12px 8px; font-weight:bold; font-size:12.5px; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:6px; text-align:center; }
      .sa-tool-tile.sa-tile-green { background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK}); color:${C_WHITE}; border:none; }
      .sa-tool-tile.sa-tile-white { background:${C_WHITE}; color:${C_GREEN_DARK}; border:1.5px solid ${C_GREEN_MAIN}; }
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

    stats.innerHTML = `<span style="background:${C_WHITE};color:${C_GREEN_DARK};border:1px solid ${C_GREEN_MAIN};padding:3px 9px;border-radius:99px;font-size:11px;font-weight:bold;">الكل: ${total}</span> <span style="background:${C_GREEN_MAIN};color:${C_WHITE};padding:3px 9px;border-radius:99px;font-size:11px;font-weight:bold;">محضرة: ${done} (${pctDone}%)</span> <span style="background:${C_RED_MAIN};color:${C_WHITE};padding:3px 9px;border-radius:99px;font-size:11px;font-weight:bold;">غير محضرة: ${total - done}</span>`;

    if (total === 0) {
      columnsWrap.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:${C_GREEN_DARK};padding:24px;border:1.5px dashed ${C_GREEN_MAIN};border-radius:14px;background:${C_GREEN_SOFT};">جاري استيراد الجدول لحظياً<span class="sa-dots"></span></div>`;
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
            <span style="font-size:9.5px;font-weight:bold;color:${C_WHITE};background:${slot.prepared ? C_GREEN_MAIN : C_RED_MAIN};padding:2px 7px;border-radius:99px;">${slot.prepared ? 'محضرة ✓' : 'غير محضرة'}</span>
          </div>
          <div style="font-size:13px;font-weight:bold;color:${slot.prepared ? C_GREEN_DARK : C_RED_DARK};">${slot.subjectName}</div>
          <div style="font-size:10.5px;color:${C_SLATE_DARK};">${slot.gradeName} • فصل ${slot.sectionCode}</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;">
            <button data-action="prepare-slot" data-slot-id="${slot.id}" type="button" style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};border:none;padding:6px 3px;border-radius:7px;font-size:10px;font-weight:bold;cursor:pointer;">${slot.prepared ? '✓ محضرة' : '⚡ تحضير وإنهاء'}</button>
            <button data-action="attend-slot" data-slot-id="${slot.id}" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:1.5px solid ${C_GREEN_MAIN};padding:6px 3px;border-radius:7px;font-size:10px;font-weight:bold;cursor:pointer;">${slot.studentsAttended ? 'تم تحضير الطلاب ✓' : 'تحضير الطلاب'}</button>
          </div>
          ${progressHtml}
        </div>`;
      }).join('');
      return `<div style="background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_BDR};border-radius:12px;padding:7px;display:flex;flex-direction:column;gap:6px;"><div style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};border-radius:8px;padding:5px;text-align:center;font-size:12px;font-weight:bold;">${dayObj.key} ${datesMap[dayObj.key]}</div>${cardsHtml}</div>`;
    }).join('');
  }

  function switchTab(tabName) {
    activeTab = tabName;
    const map = {
      schedule:   { btn: document.getElementById('sa-tab-schedule-btn'), pane: document.getElementById('sa-pane-schedule') },
      attendance: { btn: document.getElementById('sa-tab-att-btn'),      pane: document.getElementById('sa-pane-attendance') },
      curriculum: { btn: document.getElementById('sa-tab-curr-btn'),     pane: document.getElementById('sa-pane-curriculum') },
      tools:      { btn: document.getElementById('sa-tab-tools-btn'),    pane: document.getElementById('sa-pane-tools') }
    };
    if (!map.schedule.btn) return;
    Object.keys(map).forEach(k => {
      const a = k === tabName;
      map[k].pane.style.display = a ? 'flex' : 'none';
      map[k].btn.style.background = a ? `linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK})` : C_WHITE;
      map[k].btn.style.color = a ? C_WHITE : C_GREEN_DARK;
      map[k].btn.style.border = `1.5px solid ${C_GREEN_MAIN}`;
    });
    if (tabName === 'schedule') renderScheduleDashboard(true);
    else if (tabName === 'attendance') scrapeStudentsFromPage();
    else if (tabName === 'curriculum') renderCurriculumPlan();
    else if (tabName === 'tools') renderToolsDashboard();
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
    const startFull = manualLock ? (manualLock === 'full') : !isSchoolSelectionOrLoginPage();

    const app = document.createElement('div');
    app.id = 'sa-v51-app';
    app.style.cssText = startFull
      ? `position:fixed;top:1dvh;left:1vw;right:1vw;bottom:1dvh;width:98vw;height:98dvh;z-index:2147483647;border-radius:16px;background:${C_WHITE};border:2px solid ${C_GREEN_MAIN};box-shadow:0 12px 32px rgba(0,0,0,0.34);font-family:Segoe UI,Tahoma,sans-serif;direction:rtl;display:flex;flex-direction:column;overflow:hidden;`
      : `position:fixed;bottom:12px;left:12px;z-index:2147483647;border-radius:14px;background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});border:2px solid ${C_WHITE};box-shadow:0 8px 24px rgba(0,0,0,0.32);font-family:Segoe UI,Tahoma,sans-serif;direction:rtl;display:flex;flex-direction:column;overflow:hidden;`;

    app.innerHTML = `
      <div id="sa-v51-mini-card" data-action="expand-app" style="display:${startFull ? 'none' : 'flex'};align-items:center;gap:10px;padding:9px 14px;color:${C_WHITE};cursor:pointer;">
        <div><div style="font-weight:bold;font-size:13.5px;">أداة التحضير الذكي 55.3</div><div style="font-size:10.5px;">تصميم: عبد الرحمن الثقفي</div></div>
        <button data-action="expand-app" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:none;padding:6px 12px;border-radius:8px;font-weight:bold;cursor:pointer;">+ فتح</button>
      </div>
      <div id="sa-v51-full-wrap" style="display:${startFull ? 'flex' : 'none'};flex-direction:column;width:100%;height:100%;background:${C_WHITE};">
        <div style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};padding:10px 16px;display:flex;justify-content:space-between;align-items:center;">
          <div><div style="font-weight:bold;font-size:15.5px;">أداة التحضير الذكي الشاملة — 55.3</div><div style="font-size:11px;">تصميم: عبد الرحمن الثقفي</div></div>
          <button data-action="minimize-app" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:none;width:36px;height:36px;border-radius:10px;font-size:20px;font-weight:bold;cursor:pointer;">—</button>
        </div>
        <div style="width:100%;height:4px;background:${C_GREEN_SOFT};"><div id="sa-top-week-progress" style="width:0%;height:100%;background:linear-gradient(90deg,${C_GREEN_LIGHT},${C_GREEN_DARK});transition:width 0.35s ease;"></div></div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:8px 12px 5px;background:${C_GREEN_SOFT};">
          <button id="sa-tab-schedule-btn" data-action="switch-tab" data-tab="schedule" type="button" style="padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12px;cursor:pointer;">📅 جدول حصصي</button>
          <button id="sa-tab-att-btn" data-action="switch-tab" data-tab="attendance" type="button" style="padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12px;cursor:pointer;">👥 تحضير الطلاب</button>
          <button id="sa-tab-curr-btn" data-action="switch-tab" data-tab="curriculum" type="button" style="padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12px;cursor:pointer;">🗓️ توزيع المنهج</button>
          <button id="sa-tab-tools-btn" data-action="switch-tab" data-tab="tools" type="button" style="padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12px;cursor:pointer;">🛠️ أدوات مدرستي</button>
        </div>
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
        <div id="sa-pane-attendance" style="display:none;flex-direction:column;gap:8px;padding:12px;overflow-y:auto;flex:1;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_BDR};border-radius:11px;padding:8px 12px;">
            <div style="font-weight:bold;font-size:13px;color:${C_GREEN_DARK};">👥 كشف تحضير الطلاب الفعلي <span id="sa-students-count-badge" style="background:${C_GREEN_MAIN};color:${C_WHITE};padding:2px 8px;border-radius:99px;font-size:11px;margin-right:6px;">العدد: 0</span></div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button data-action="fetch-students" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:1.5px solid ${C_GREEN_MAIN};padding:5px 10px;border-radius:8px;font-size:11.5px;font-weight:bold;cursor:pointer;">🔄 جلب الطلاب</button>
              <button data-action="mark-all-present" type="button" style="background:${C_GREEN_MAIN};color:${C_WHITE};border:none;padding:5px 10px;border-radius:8px;font-size:11.5px;font-weight:bold;cursor:pointer;">✓ تحضير الجميع حاضر</button>
              <button data-action="save-attendance" type="button" style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};border:none;padding:5px 12px;border-radius:8px;font-size:11.5px;font-weight:bold;cursor:pointer;">💾 حفظ وإرسال للمنصة</button>
            </div>
          </div>
          <div id="sa-students-list-wrap" style="display:flex;flex-direction:column;gap:6px;"></div>
        </div>
        <div id="sa-pane-curriculum" style="display:none;flex-direction:column;gap:8px;padding:12px;overflow-y:auto;flex:1;">
          <div style="font-size:13px;font-weight:bold;color:${C_GREEN_DARK};">🗓️ خطة توزيع المنهج الذكية:</div>
          <textarea id="sa-curriculum-box" style="width:100%;min-height:200px;padding:12px;border:1.5px solid ${C_GREEN_MAIN};border-radius:12px;font-size:13px;line-height:1.75;box-sizing:border-box;"></textarea>
          <button data-action="save-curriculum" type="button" style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};border:none;padding:10px;border-radius:10px;font-weight:bold;cursor:pointer;">💾 حفظ خطة توزيع المنهج</button>
        </div>
        <div id="sa-pane-tools" style="display:none;flex-direction:column;gap:8px;padding:12px;overflow-y:auto;flex:1;">
          <div id="sa-tools-progress-card" style="background:${C_WHITE};border:1.5px solid ${C_GREEN_MAIN};border-radius:12px;padding:12px;"></div>
          <div class="sa-tools-grid">
            <button data-action="goto-url" data-url="/Teacher/Courses" class="sa-tool-tile sa-tile-green" type="button">📚 مقرراتي</button>
            <button data-action="goto-url" data-url="/Teacher/Schedule" class="sa-tool-tile sa-tile-white" type="button">📅 الجدول الدراسي</button>
            <button data-action="goto-url" data-url="/Teacher/Assignments" class="sa-tool-tile sa-tile-green" type="button">📝 الواجبات</button>
            <button data-action="goto-url" data-url="/Teacher/Exams" class="sa-tool-tile sa-tile-white" type="button">📋 الاختبارات</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(app);

    app.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
      const action = target.getAttribute('data-action');
      try {
        if (action === 'expand-app') { setStageState(MANUAL_LOCK_KEY, 'full'); applyUiMode('full'); }
        else if (action === 'minimize-app') { setStageState(MANUAL_LOCK_KEY, 'minimized'); applyUiMode('minimized'); }
        else if (action === 'switch-tab') { switchTab(target.getAttribute('data-tab')); }
        else if (action === 'nav-prev') {
          currentWeekOffset--; setStageState(WEEK_OFFSET_KEY, String(currentWeekOffset));
          clickMadrasatiWeekArrow('prev');
        }
        else if (action === 'nav-next') {
          currentWeekOffset++; setStageState(WEEK_OFFSET_KEY, String(currentWeekOffset));
          clickMadrasatiWeekArrow('next');
        }
        else if (action === 'sync-schedule') {
          const list = scrapeLiveScheduleFromMadrasati();
          showToast(list.length > 0 ? `تمت القراءة اللحظية: ${list.length} حصة ✓` : 'افتح جدول الحصص في منصة مدرستي أولاً', list.length > 0 ? 'success' : 'warn');
        }
        else if (action === 'clear-progress') { clearAllPendingProgress(); }
        else if (action === 'prepare-slot') {
          const slot = liveSlots.find(s => s.id === target.getAttribute('data-slot-id'));
          runPreparationSafely(slot);
        }
        else if (action === 'attend-slot') {
          const slot = liveSlots.find(s => s.id === target.getAttribute('data-slot-id'));
          if (slot) {
            setStageState(CURRENT_SLOT_ID_KEY, slot.id);
            switchTab('attendance');
            const liveCell = findLiveCellForSlot(slot);
            if (liveCell) {
              (liveCell.querySelector('a, button') || liveCell).click();
              setTimeout(async () => {
                const attBtn = await waitForButtonInDoc(() => document, ['الحضور والتحفيز', 'رصد الغياب', 'رصد الحضور'], 4000);
                if (attBtn && !attBtn.__noPerm) attBtn.click();
                setTimeout(() => scrapeStudentsFromPage(), 1200);
              }, 800);
            }
          }
        }
        else if (action === 'fetch-students') {
          const list = scrapeStudentsFromPage();
          showToast(list.length > 0 ? `تم جلب ${list.length} طالب بنجاح ✓` : 'افتح كشف حضور الحصة أولاً', list.length > 0 ? 'success' : 'warn');
        }
        else if (action === 'mark-all-present') {
          activeStudentsList.forEach(s => { s.status = 'حاضر'; });
          renderAttendanceList();
          showToast('تم تحديد جميع الطلاب «حاضر»');
        }
        else if (action === 'save-attendance') { applyStudentsToMadrasatiPage(); }
        else if (action === 'set-student-status') {
          const idx = Number(target.getAttribute('data-st-idx'));
          if (activeStudentsList[idx]) {
            activeStudentsList[idx].status = target.getAttribute('data-status');
            renderAttendanceList();
          }
        }
        else if (action === 'save-curriculum') {
          const box = document.getElementById('sa-curriculum-box');
          if (box) setStageState(CURRICULUM_PLAN_KEY, box.value);
          showToast('تم حفظ خطة توزيع المنهج بنجاح ✓');
        }
        else if (action === 'goto-url') {
          const u = target.getAttribute('data-url');
          if (u) location.href = u;
        }
      } catch (err) {
        console.error('[SmartAttendance 55.3]', err);
        showToast('حدث خطأ غير متوقع', 'error');
      }
    });

    switchTab('schedule');
  }

  buildAppUI();
  setInterval(() => {
    try {
      buildAppUI();
      if (isTimetablePageActive()) {
        autoAlignMadrasatiToTargetWeek();
        scrapeLiveScheduleFromMadrasati();
      }
    } catch (e) {}
  }, 1000);
})();
