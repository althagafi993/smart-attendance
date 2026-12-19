// ==UserScript==
// @name         أداة تحضير الطلاب الذكية - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      56.5
// @description  الإصدار 56.5: إصلاح جذري للظهور الفوري داخل منصة مدرستي — مخصص بالكامل لتحضير الطلاب فقط مع شارة خضراء مميزة للحصص المحضرة.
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

  const APP_ID = 'sa-v565-app';

  const C_GREEN_DARK  = '#065f46';
  const C_GREEN_MAIN  = '#059669';
  const C_GREEN_LIGHT = '#10b981';
  const C_GREEN_SOFT  = '#ecfdf5';
  const C_GREEN_BDR   = '#6ee7b7';
  const C_WHITE       = '#ffffff';
  const C_AMBER_MAIN  = '#d97706';
  const C_AMBER_SOFT  = '#fffbeb';
  const C_AMBER_BDR   = '#fcd34d';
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

  function showToast(msg, type = 'success') {
    const parent = document.body || document.documentElement;
    if (!parent) return;
    let t = document.getElementById('sa-v565-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'sa-v565-toast';
      t.style.cssText = `position:fixed!important;bottom:22px!important;left:50%!important;transform:translateX(-50%)!important;z-index:2147483647!important;padding:10px 20px!important;border-radius:99px!important;font-family:Segoe UI,Tahoma,sans-serif!important;font-size:13px!important;font-weight:bold!important;color:${C_WHITE}!important;box-shadow:0 8px 24px rgba(0,0,0,0.3)!important;direction:rtl!important;transition:opacity 0.25s ease!important;pointer-events:none!important;`;
      parent.appendChild(t);
    }
    t.style.background = type === 'warn' ? C_AMBER_MAIN : (type === 'error' ? '#dc2626' : C_GREEN_DARK);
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
    return txt.includes('رصد الغياب') || txt.includes('تحضير الطلاب') || (txt.includes('حاضر') && txt.includes('غائب'));
  }

  function hasLateAttendancePrompt() {
    const txt = document.body ? (document.body.innerText || '') : '';
    return txt.includes('سبب التحضير المتأخر') || txt.includes('التحضير المتأخر') || txt.includes('مبرر التأخر') || txt.includes('سبب التأخير');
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

  const LIVE_SLOTS_KEY      = 'sa_v565_live_slots';
  const WEEK_OFFSET_KEY     = 'sa_v565_week_offset';
  const MANUAL_LOCK_KEY     = 'sa_v565_manual_lock';
  const CURRENT_SLOT_ID_KEY = 'sa_v565_current_slot_id';
  const AUTO_NAV_KEY        = 'sa_v565_did_auto_nav_sched';
  const ATTENDANCE_BUSY_KEY = 'sa_v565_att_busy';

  const savedOffsetRaw = getStageState(WEEK_OFFSET_KEY);
  let currentWeekOffset = (savedOffsetRaw !== null) ? Number(savedOffsetRaw) : getDefaultWeekOffsetForNextWorkday();
  let liveSlots = safeJsonParse(getStageState(LIVE_SLOTS_KEY), []);
  if (!Array.isArray(liveSlots)) liveSlots = [];
  let lastScheduleRenderKey = '';
  let didAutoSyncWeekOnce = false;
  let didNotifyLatePrompt = false;
  let didSaveAttendance = false;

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
    return txt.includes('تم رصد') ||
      txt.includes('تم تحضير الطلاب') ||
      txt.includes('محضرة') ||
      Boolean(cell.querySelector('.fa-user-check, .text-success, .border-success, .bg-success')) ||
      html.includes('fa-user-check');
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
          if (!rawTxt || rawTxt.length < 3 || rawTxt === '-' || rawTxt === 'لا يوجد') return;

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

  async function handleStudentsAttendanceFlow() {
    if (getStageState(ATTENDANCE_BUSY_KEY) !== '1') return;
    if (!isAttendancePageActive()) return;

    if (hasLateAttendancePrompt()) {
      if (!didNotifyLatePrompt) {
        didNotifyLatePrompt = true;
        applyUiMode('minimized');
        showToast('ظهرت رسالة «سبب التحضير المتأخر» — اختر السبب ثم اضغط حفظ', 'warn');
      }
      return;
    }

    if (!didSaveAttendance) {
      const saveBtn = findBtn(['حفظ الغياب', 'حفظ التحضير', 'اعتماد التحضير', 'حفظ']);
      if (saveBtn) {
        didSaveAttendance = true;
        await sleep(800);
        if (hasLateAttendancePrompt()) {
          didSaveAttendance = false;
          return;
        }
        saveBtn.click();
        await sleep(1200);

        const slotId = getStageState(CURRENT_SLOT_ID_KEY);
        const slot = liveSlots.find(s => s.id === slotId);
        if (slot) {
          slot.studentsAttended = true;
          setStageState(LIVE_SLOTS_KEY, JSON.stringify(liveSlots));
        }
        setStageState(ATTENDANCE_BUSY_KEY, null);
        showToast('✓ تم تحضير الطلاب في منصة مدرستي بنجاح');
        renderScheduleDashboard(true);
      }
    }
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
      showToast(direction === 'prev' ? 'جاري الانتقال للأسبوع السابق...' : 'جاري الانتقال للأسبوع التالي...');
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
    if (document.getElementById('sa-v565-styles')) return;
    const style = document.createElement('style');
    style.id = 'sa-v565-styles';
    style.textContent = `
      #sa-week-columns-wrap { display:grid !important; grid-template-columns:repeat(5,minmax(0,1fr)) !important; gap:10px !important; width:100% !important; box-sizing:border-box !important; }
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
    const renderKey = `${realWeekRange}|${liveSlots.map(s => s.id + s.studentsAttended).join(',')}`;
    if (!force && renderKey === lastScheduleRenderKey) return;
    lastScheduleRenderKey = renderKey;

    if (rangeLabelEl) rangeLabelEl.textContent = realWeekRange;
    const total = liveSlots.length;
    const done = liveSlots.filter(s => s.studentsAttended).length;
    const pctDone = total > 0 ? Math.round((done / total) * 100) : 0;
    if (topProgEl) topProgEl.style.width = `${pctDone}%`;

    stats.innerHTML = `<span style="background:${C_WHITE};color:${C_GREEN_DARK};border:1px solid ${C_GREEN_MAIN};padding:4px 11px;border-radius:99px;font-size:11.5px;font-weight:bold;">الكل: ${total}</span> <span style="background:${C_GREEN_MAIN};color:${C_WHITE};padding:4px 11px;border-radius:99px;font-size:11.5px;font-weight:bold;">✓ تم تحضيرهم: ${done} (${pctDone}%)</span> <span style="background:${C_AMBER_MAIN};color:${C_WHITE};padding:4px 11px;border-radius:99px;font-size:11.5px;font-weight:bold;">بانتظار التحضير: ${total - done}</span>`;

    if (total === 0) {
      columnsWrap.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:${C_GREEN_DARK};padding:26px;border:1.5px dashed ${C_GREEN_MAIN};border-radius:14px;background:${C_GREEN_SOFT};font-weight:bold;">جاري استيراد الجدول المدرسي...</div>`;
      return;
    }

    const datesMap = getWeekDatesMap(currentWeekOffset);
    columnsWrap.innerHTML = WEEK_DAYS.map(dayObj => {
      const daySlots = liveSlots.filter(s => s.dayName === dayObj.key).sort((a, b) => a.periodOrder - b.periodOrder);
      const cardsHtml = daySlots.length === 0
        ? `<div style="text-align:center;font-size:11px;color:${C_SLATE_MUTED};padding:10px;">لا توجد حصص</div>`
        : daySlots.map(slot => {
            if (slot.studentsAttended) {
              return `
              <div style="background:linear-gradient(145deg,#ecfdf5,#d1fae5);border:2px solid ${C_GREEN_MAIN};border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px;box-shadow:0 3px 10px rgba(5,150,105,0.14);">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span style="font-size:10.5px;font-weight:bold;color:${C_GREEN_DARK};">${slot.periodNum} (${shortSlotDate(datesMap[dayObj.key])})</span>
                  <span style="font-size:10px;font-weight:bold;color:${C_WHITE};background:${C_GREEN_MAIN};padding:2px 8px;border-radius:99px;">✓ مكتمل</span>
                </div>
                <div style="font-size:13.5px;font-weight:bold;color:${C_GREEN_DARK};">${slot.subjectName}</div>
                <div style="font-size:11px;color:${C_GREEN_DARK};">${slot.gradeName} • فصل ${slot.sectionCode}</div>
                <div style="background:${C_GREEN_MAIN};color:${C_WHITE};border-radius:8px;padding:7px 8px;text-align:center;font-size:11px;font-weight:bold;">✓ تم تحضير الطلاب في المنصة</div>
              </div>`;
            }
            return `
            <div style="background:${C_WHITE};border:2px solid ${C_AMBER_BDR};border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px;box-shadow:0 2px 6px rgba(0,0,0,0.04);">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="font-size:10.5px;font-weight:bold;color:${C_SLATE_MUTED};">${slot.periodNum} (${shortSlotDate(datesMap[dayObj.key])})</span>
                <span style="font-size:10px;font-weight:bold;color:${C_AMBER_MAIN};background:${C_AMBER_SOFT};border:1px solid ${C_AMBER_BDR};padding:2px 8px;border-radius:99px;">بانتظار التحضير</span>
              </div>
              <div style="font-size:13.5px;font-weight:bold;color:${C_SLATE_DARK};">${slot.subjectName}</div>
              <div style="font-size:11px;color:${C_SLATE_MUTED};">${slot.gradeName} • فصل ${slot.sectionCode}</div>
              <button data-action="attend-slot" data-slot-id="${slot.id}" type="button" style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};border:none;padding:8px 6px;border-radius:8px;font-size:11.5px;font-weight:bold;cursor:pointer;">👥 تحضير الطلاب</button>
            </div>`;
          }).join('');
      return `<div style="background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:13px;padding:8px;display:flex;flex-direction:column;gap:7px;"><div style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};border-radius:9px;padding:6px;text-align:center;font-size:12px;font-weight:bold;">${dayObj.key} ${datesMap[dayObj.key]}</div>${cardsHtml}</div>`;
    }).join('');
  }

  function applyUiMode(mode) {
    const app = document.getElementById(APP_ID);
    const mini = document.getElementById('sa-v565-mini');
    const full = document.getElementById('sa-v565-full');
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
      <div id="sa-v565-mini" data-action="expand-app" style="display:flex;align-items:center;gap:10px;padding:9px 14px;color:${C_WHITE};cursor:pointer;">
        <div><div style="font-weight:bold;font-size:13.5px;">أداة تحضير الطلاب 56.5</div><div style="font-size:10.5px;">تصميم: عبد الرحمن الثقفي</div></div>
        <button data-action="expand-app" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:none;padding:6px 12px;border-radius:8px;font-weight:bold;cursor:pointer;">+ فتح</button>
      </div>
      <div id="sa-v565-full" style="display:none;flex-direction:column;width:100%;height:100%;background:${C_WHITE};">
        <div style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};padding:11px 18px;display:flex;justify-content:space-between;align-items:center;">
          <div><div style="font-weight:bold;font-size:16px;">أداة تحضير الطلاب — 56.5</div><div style="font-size:11px;opacity:0.95;">تصميم: عبد الرحمن الثقفي</div></div>
          <button data-action="minimize-app" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:none;width:36px;height:36px;border-radius:10px;font-size:20px;font-weight:bold;cursor:pointer;">—</button>
        </div>
        <div style="width:100%;height:4px;background:${C_GREEN_SOFT};"><div id="sa-top-week-progress" style="width:0%;height:100%;background:linear-gradient(90deg,${C_GREEN_LIGHT},${C_GREEN_DARK});transition:width 0.35s ease;"></div></div>
        <div style="display:flex;flex-direction:column;gap:9px;padding:10px 14px;overflow-y:auto;flex:1;">
          <div style="display:flex;justify-content:center;align-items:center;gap:14px;background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_BDR};border-radius:12px;padding:7px;direction:rtl;">
            <button data-action="nav-prev" title="الأسبوع السابق" type="button" style="background:${C_WHITE};border:1.5px solid ${C_GREEN_MAIN};color:${C_GREEN_DARK};width:34px;height:34px;border-radius:9px;font-size:17px;font-weight:bold;cursor:pointer;">→</button>
            <div id="sa-period-range-text" style="font-weight:bold;font-size:13.5px;color:${C_GREEN_DARK};direction:rtl;">—</div>
            <button data-action="nav-next" title="الأسبوع التالي" type="button" style="background:${C_WHITE};border:1.5px solid ${C_GREEN_MAIN};color:${C_GREEN_DARK};width:34px;height:34px;border-radius:9px;font-size:17px;font-weight:bold;cursor:pointer;">←</button>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div id="sa-schedule-stats" style="display:flex;gap:6px;flex-wrap:wrap;"></div>
            <button data-action="sync-schedule" type="button" style="background:linear-gradient(135deg,${C_GREEN_MAIN},${C_GREEN_DARK});color:${C_WHITE};border:none;padding:7px 14px;border-radius:8px;font-weight:bold;font-size:12px;cursor:pointer;">🔄 تحديث الجدول</button>
          </div>
          <div id="sa-week-columns-wrap"></div>
        </div>
      </div>
    `;
    parent.appendChild(app);
    applyUiMode(startFull ? 'full' : 'minimized');
    showToast('✓ تم تشغيل أداة تحضير الطلاب 56.5');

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
      else if (action === 'attend-slot') {
        const slot = liveSlots.find(s => s.id === target.getAttribute('data-slot-id'));
        if (!slot) return;
        didNotifyLatePrompt = false;
        didSaveAttendance = false;
        setStageState(CURRENT_SLOT_ID_KEY, slot.id);
        setStageState(ATTENDANCE_BUSY_KEY, '1');

        const liveCell = findLiveCellForSlot(slot);
        if (liveCell) {
          showToast('جاري فتح الحصة لتحضير الطلاب...');
          (liveCell.querySelector('a, button, div[onclick]') || liveCell).click();
          setTimeout(() => {
            const attBtn = findBtn(['رصد الغياب', 'تحضير الطلاب', 'تسجيل الحضور']);
            if (attBtn) attBtn.click();
          }, 900);
        } else {
          setStageState(ATTENDANCE_BUSY_KEY, null);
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
      handleStudentsAttendanceFlow();
    } catch (e) {}
  }, 900);
})();
