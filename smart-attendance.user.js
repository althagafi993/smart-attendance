// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      53.4
// @description  الإصدار 53.4: حل جذري لتعارض تاريخ الأسبوع (منع فتح حصة الأسبوع الماضي) + استوديو إعداد الدرس الآلي (استخراج المسار والدروس والإثراءات والواجبات من داخل المنصة).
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

  if (window.__SA_52_LOADED__) return;
  window.__SA_52_LOADED__ = true;

  const IS_TOP = (window.top === window.self);
  if (IS_TOP) console.log('[SmartAttendance 53.4] Script started on:', location.href);

  const C_GREEN_DARK  = '#0a6847';
  const C_GREEN_MAIN  = '#0d7a52';
  const C_GREEN_SOFT  = '#ecfdf5';
  const C_GREEN_BDR   = '#86efac';
  const C_WHITE       = '#ffffff';
  const C_RED_MAIN    = '#dc2626';
  const C_RED_DARK    = '#991b1b';
  const C_RED_SOFT    = '#fef2f2';
  const C_RED_BDR     = '#fca5a5';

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

  function safeJsonParse(raw, fallback) {
    try {
      if (!raw || typeof raw !== 'string') return fallback;
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : fallback;
    } catch (e) { return fallback; }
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
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}/${m}/${d}`;
  }

  function getSundayOfWeekOffset(weekOffset) {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const sunday = new Date(now);
    sunday.setHours(12, 0, 0, 0);
    sunday.setDate(now.getDate() - dayOfWeek + (weekOffset * 7));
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
    const d = parseInt(p[2], 10), m = parseInt(p[1], 10);
    return (isNaN(d) || isNaN(m)) ? '' : `${d}/${m}`;
  }

  function getWeekRangeLabel(weekOffset) {
    const dates = getWeekDatesMap(weekOffset);
    return `${dates['الخميس']} - ${dates['الأحد']}`;
  }

  function detectCurrentSchoolKey() {
    try {
      const parts = [];
      const urlObj = new URL(location.href);
      const schoolParam = urlObj.searchParams.get('schoolId') || urlObj.searchParams.get('SchoolId') || urlObj.searchParams.get('sid') || '';
      if (schoolParam) parts.push(`id:${schoolParam}`);
      parts.push(`h:${urlObj.hostname.toLowerCase()}`);
      return parts.join('|').slice(0, 120);
    } catch (e) { return `h:${location.hostname}`; }
  }

  function getWeekCacheKey(weekOffset) {
    const dates = getWeekDatesMap(weekOffset);
    return `${detectCurrentSchoolKey()}::week_${dates['الأحد'].replace(/\//g, '-')}`;
  }

  function normalizeDayName(raw) {
    if (!raw) return 'الأحد';
    const found = WEEK_DAYS.find(d => d.match.some(m => raw.includes(m)));
    return found ? found.key : 'الأحد';
  }

  function extractPeriodOrder(periodText) {
    if (!periodText) return 99;
    const d0 = periodText.match(/\d+/);
    if (d0 && Number(d0[0]) >= 1 && Number(d0[0]) <= 12) return Number(d0[0]);
    const map = [
      { n: 1, k: ['الأولى', 'الاولى'] }, { n: 2, k: ['الثانية'] },
      { n: 3, k: ['الثالثة'] }, { n: 4, k: ['الرابعة'] },
      { n: 5, k: ['الخامسة'] }, { n: 6, k: ['السادسة'] },
      { n: 7, k: ['السابعة'] }, { n: 8, k: ['الثامنة'] }
    ];
    for (const item of map) {
      if (item.k.some(word => periodText.includes(word))) return item.n;
    }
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
    return rect.width > 10 && rect.height > 10;
  }

  function triggerFullClick(el) {
    if (!el) return;
    try {
      const linkEl = el.tagName === 'A' ? el : el.closest('a');
      const rawHref = linkEl ? (linkEl.getAttribute('href') || '').trim() : '';
      if (linkEl && rawHref && rawHref !== '#' && !rawHref.toLowerCase().startsWith('javascript:')) {
        window.location.href = linkEl.href;
        return;
      }
      ['mousedown', 'mouseup', 'click'].forEach(evType => {
        el.dispatchEvent(new MouseEvent(evType, { bubbles: true, cancelable: true, view: window }));
      });
      if (typeof el.click === 'function') el.click();
    } catch (e) { try { el.click(); } catch (err) {} }
  }

  function injectResponsiveStyles() {
    if (document.getElementById('sa-v51-responsive-styles')) return;
    const style = document.createElement('style');
    style.id = 'sa-v51-responsive-styles';
    style.textContent = `
      #sa-week-columns-wrap {
        display: grid !important; grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
        gap: 8px !important; width: 100% !important; box-sizing: border-box !important;
      }
      #sa-week-columns-wrap.sa-daily-mode { grid-template-columns: 1fr !important; }
      @media (max-width: 960px) { #sa-week-columns-wrap:not(.sa-daily-mode) { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; } }
      @media (max-width: 680px) { #sa-week-columns-wrap:not(.sa-daily-mode) { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; } }
      @media (max-width: 440px) { #sa-week-columns-wrap:not(.sa-daily-mode) { grid-template-columns: 1fr !important; } }
      .sa-day-column { min-width: 0 !important; width: 100% !important; box-sizing: border-box !important; }

      .sa-tools-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(125px, 1fr)); gap: 7px; width: 100%; }
      .sa-tool-tile { border-radius: 11px; padding: 10px 6px; font-weight: bold; font-size: 12px; cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; text-align: center; }
      .sa-tool-tile.sa-tile-green { background: ${C_GREEN_MAIN}; color: ${C_WHITE}; border: 1.5px solid ${C_GREEN_DARK}; }
      .sa-tool-tile.sa-tile-white { background: ${C_WHITE}; color: ${C_GREEN_DARK}; border: 1.5px solid ${C_GREEN_MAIN}; }
      .sa-tools-section-title { font-size: 12px; font-weight: bold; color: ${C_GREEN_DARK}; background: ${C_GREEN_SOFT}; border-right: 4px solid ${C_GREEN_MAIN}; padding: 5px 10px; border-radius: 6px; margin-top: 4px; }
      .sa-prep-pill { background: ${C_WHITE}; color: ${C_GREEN_DARK}; border: 1.5px solid ${C_GREEN_MAIN}; border-radius: 8px; padding: 5px 9px; font-size: 11.5px; font-weight: bold; cursor: pointer; }
      .sa-prep-pill:hover, .sa-prep-pill:active { background: ${C_GREEN_MAIN}; color: ${C_WHITE}; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // =========================================================================
  // 1. استوديو إعداد الدرس الآلي (يستخرج القوائم المنسدلة والدروس والإثراءات)
  // =========================================================================
  function isLessonSetupPage() {
    const txt = document.body ? (document.body.innerText || '') : '';
    return txt.includes('إعداد الدرس') && (txt.includes('ربط الدرس بالمحتوى') || txt.includes('نمط التعليم') || txt.includes('المسار التعليمي للحصة') || txt.includes('إضافة إثراء'));
  }

  function clickOptionByLabel(keywords) {
    const candidates = Array.from(document.querySelectorAll('label, div, span, li, button')).filter(el => {
      if (el.closest('#sa-v51-app') || el.closest('#sa-lesson-studio')) return false;
      const t = (el.innerText || '').trim();
      return t.length > 0 && t.length <= 80 && keywords.some(k => t.includes(k));
    });
    if (candidates.length > 0) {
      const target = candidates[candidates.length - 1];
      const radio = target.querySelector('input[type="radio"]') || target.parentElement?.querySelector('input[type="radio"]');
      if (radio) { radio.click(); radio.dispatchEvent(new Event('change', { bubbles: true })); }
      target.click();
      return true;
    }
    return false;
  }

  function clickNextLessonSetupButton() {
    const btns = Array.from(document.querySelectorAll('button, a, input[type="submit"], input[type="button"]')).filter(el => {
      if (el.closest('#sa-v51-app') || el.closest('#sa-lesson-studio')) return false;
      return isElementVisible(el);
    });
    const nextBtn = btns.find(b => {
      const t = getControlLabel(b);
      return t === 'التالي' || t.includes('التالي') || t.includes('حفظ وإنهاء') || t.includes('حفظ ومتابعة');
    });
    if (nextBtn) { nextBtn.click(); return true; }
    return false;
  }

  function extractLessonSelectsHtml() {
    const selects = Array.from(document.querySelectorAll('select')).filter(s => !s.closest('#sa-v51-app') && !s.closest('#sa-lesson-studio') && isElementVisible(s));
    if (selects.length === 0) return '<div style="font-size:11.5px;color:#475569;">لا توجد قوائم دروس في هذه الخطوة (يمكنك استعراض الإثراءات والواجبات أدناه).</div>';
    return selects.map((sel, i) => {
      const opts = Array.from(sel.options).map(o => `<option value="${o.value}" ${o.selected ? 'selected' : ''}>${o.text}</option>`).join('');
      return `
        <select class="sa-mirror-select" data-orig-idx="${i}" style="width:100%;padding:6px;border:1.5px solid ${C_GREEN_BDR};border-radius:7px;font-size:12px;color:${C_GREEN_DARK};background:${C_WHITE};margin-top:4px;">
          ${opts}
        </select>
      `;
    }).join('');
  }

  function extractStep2ContentSummary() {
    const txt = document.body ? (document.body.innerText || '') : '';
    const hasEnrich = txt.includes('إثراء') || txt.includes('الإثراءات');
    const hasAssign = txt.includes('واجب') || txt.includes('الواجبات');
    const hasExam = txt.includes('اختبار') || txt.includes('الاختبارات');
    const hasAct = txt.includes('نشاط') || txt.includes('الأنشطة');
    const badges = [];
    if (hasEnrich) badges.push('💡 إثراءات');
    if (hasAssign) badges.push('📝 واجبات');
    if (hasExam) badges.push('📋 اختبارات');
    if (hasAct) badges.push('✅ أنشطة');
    return badges.length > 0 ? badges.map(b => `<span style="background:${C_GREEN_SOFT};border:1px solid ${C_GREEN_MAIN};color:${C_GREEN_DARK};padding:2px 7px;border-radius:99px;font-size:11px;font-weight:bold;">${b}</span>`).join(' ') : '';
  }

  function updateLessonStudioBar() {
    const existing = document.getElementById('sa-lesson-studio');
    if (!isLessonSetupPage()) {
      if (existing) existing.remove();
      return;
    }
    const contentBadges = extractStep2ContentSummary();
    if (existing) {
      const bBox = document.getElementById('sa-studio-badges');
      if (bBox) bBox.innerHTML = contentBadges;
      return;
    }

    const bar = document.createElement('div');
    bar.id = 'sa-lesson-studio';
    bar.style.cssText = `position:fixed;bottom:72px;left:50%;transform:translateX(-50%);z-index:2147483646;background:${C_WHITE};border:2px solid ${C_GREEN_MAIN};border-radius:14px;padding:12px 14px;box-shadow:0 12px 32px rgba(10,104,71,0.24);direction:rtl;font-family:Segoe UI,Tahoma,sans-serif;display:flex;flex-direction:column;gap:8px;max-width:95vw;width:580px;box-sizing:border-box;`;
    bar.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <div style="font-size:13.5px;font-weight:bold;color:${C_GREEN_DARK};">📘 استوديو إعداد الدرس الآلي (من داخل المنصة)</div>
        <button type="button" id="sa-studio-close" style="background:${C_WHITE};color:${C_GREEN_DARK};border:1px solid ${C_GREEN_MAIN};border-radius:6px;padding:2px 8px;font-size:11px;font-weight:bold;cursor:pointer;">إخفاء ✕</button>
      </div>
      <div id="sa-studio-selects">${extractLessonSelectsHtml()}</div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
        <span style="font-size:11px;font-weight:bold;color:${C_GREEN_DARK};">نوع الحصة:</span>
        <button type="button" class="sa-prep-pill" id="sa-p-type-lesson">درس</button>
        <button type="button" class="sa-prep-pill" id="sa-p-type-rev">مراجعة</button>
        <button type="button" class="sa-prep-pill" id="sa-p-type-exam">اختبار</button>
        <span style="border-right:1.5px solid ${C_GREEN_BDR};height:16px;margin:0 2px;"></span>
        <span style="font-size:11px;font-weight:bold;color:${C_GREEN_DARK};">النمط:</span>
        <button type="button" class="sa-prep-pill" id="sa-p-mode-sync">متزامن</button>
        <button type="button" class="sa-prep-pill" id="sa-p-mode-async">غير متزامن</button>
        <button type="button" class="sa-prep-pill" id="sa-p-mode-std">معياري</button>
      </div>
      <div id="sa-studio-badges" style="display:flex;gap:5px;flex-wrap:wrap;">${contentBadges}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
        <button type="button" id="sa-p-refresh-selects" style="background:${C_WHITE};color:${C_GREEN_DARK};border:1.5px solid ${C_GREEN_MAIN};border-radius:8px;padding:7px;font-weight:bold;font-size:12px;cursor:pointer;">🔄 تحديث قائمة الدروس</button>
        <button type="button" id="sa-p-next-step" style="background:${C_GREEN_MAIN};color:${C_WHITE};border:none;border-radius:8px;padding:7px;font-weight:bold;font-size:12.5px;cursor:pointer;">التالي / حفظ الخطوة ⏭</button>
      </div>
    `;
    (document.body || document.documentElement).appendChild(bar);

    const bindMirrors = () => {
      const origSelects = Array.from(document.querySelectorAll('select')).filter(s => !s.closest('#sa-v51-app') && !s.closest('#sa-lesson-studio') && isElementVisible(s));
      bar.querySelectorAll('.sa-mirror-select').forEach(mSel => {
        mSel.onchange = () => {
          const orig = origSelects[Number(mSel.getAttribute('data-orig-idx'))];
          if (orig) { orig.value = mSel.value; orig.dispatchEvent(new Event('change', { bubbles: true })); setTimeout(() => { document.getElementById('sa-studio-selects').innerHTML = extractLessonSelectsHtml(); bindMirrors(); }, 700); }
        };
      });
    };
    bindMirrors();

    document.getElementById('sa-studio-close').onclick = () => bar.remove();
    document.getElementById('sa-p-refresh-selects').onclick = () => {
      document.getElementById('sa-studio-selects').innerHTML = extractLessonSelectsHtml();
      bindMirrors();
    };
    document.getElementById('sa-p-type-lesson').onclick = () => clickOptionByLabel(['درس']);
    document.getElementById('sa-p-type-rev').onclick = () => clickOptionByLabel(['مراجعة']);
    document.getElementById('sa-p-type-exam').onclick = () => clickOptionByLabel(['اختبار']);
    document.getElementById('sa-p-mode-sync').onclick = () => clickOptionByLabel(['افتراضي متزامن']);
    document.getElementById('sa-p-mode-async').onclick = () => clickOptionByLabel(['افتراضي غير متزامن']);
    document.getElementById('sa-p-mode-std').onclick = () => clickOptionByLabel(['معياري']);
    document.getElementById('sa-p-next-step').onclick = () => {
      if (!clickNextLessonSetupButton()) showErrorPopup('لم يتم العثور على زر «التالي» أو «حفظ». تأكد من استكمال الحقول المطلوبة أولاً.');
    };
  }

  // =========================================================================
  // 2. إدارة الحالة والتخزين
  // =========================================================================
  if (!IS_TOP) return;
  if (window.smartAttendanceV51) return;
  window.smartAttendanceV51 = true;

  function setStageState(key, val) {
    try { if (val === null || val === undefined) sessionStorage.removeItem(key); else sessionStorage.setItem(key, val); } catch (e) {}
    try { if (val === null || val === undefined) localStorage.removeItem(key); else localStorage.setItem(key, val); } catch (e) {}
  }

  function getStageState(key) {
    try { const s = sessionStorage.getItem(key); if (s !== null) return s; } catch (e) {}
    try { const l = localStorage.getItem(key); if (l !== null) return l; } catch (e) {}
    return null;
  }

  const APP_PHASE_KEY = 'sa_v51_app_phase';
  const WEEKS_CACHE_KEY = 'sa_v51_weeks_cache_map_v3';
  const WEEK_OFFSET_KEY = 'sa_v51_week_offset';
  const VIEW_MODE_KEY = 'sa_v51_view_mode';
  const SELECTED_DAY_IDX_KEY = 'sa_v51_selected_day_idx';
  const MANUAL_LOCK_KEY = 'sa_v51_manual_lock';
  const CURRENT_SLOT_ID_KEY = 'sa_v51_current_slot_id';

  let weeksCacheMap = safeJsonParse(getStageState(WEEKS_CACHE_KEY), {});
  let currentWeekOffset = Number(getStageState(WEEK_OFFSET_KEY) || '0');
  let viewMode = getStageState(VIEW_MODE_KEY) || 'weekly';
  let selectedDayIdx = Number(getStageState(SELECTED_DAY_IDX_KEY) || String(Math.min(4, Math.max(0, new Date().getDay()))));
  let scheduleFilter = 'all';
  let lastScheduleRenderKey = '';
  let lastToggleTs = 0;
  let currentUiMode = 'minimized';

  function getAppPhase() { return getStageState(APP_PHASE_KEY) || 'IDLE_LOGIN'; }
  function setAppPhase(phase) { setStageState(APP_PHASE_KEY, phase); }
  function setManualLock(val) { setStageState(MANUAL_LOCK_KEY, val); }
  function getManualLock() { return getStageState(MANUAL_LOCK_KEY); }

  function getCachedScheduleForOffset(offset) {
    const k = getWeekCacheKey(offset);
    return Array.isArray(weeksCacheMap[k]) ? weeksCacheMap[k] : [];
  }

  function saveScheduleForOffset(offset, list) {
    const k = getWeekCacheKey(offset);
    weeksCacheMap[k] = list;
    setStageState(WEEKS_CACHE_KEY, JSON.stringify(weeksCacheMap));
  }

  function updateSyncStatusText(msg) {
    const el = document.getElementById('sa-sync-status-msg');
    if (el) { el.textContent = msg; el.style.display = msg ? 'block' : 'none'; }
  }

  function detectTimetablePageOnPage() {
    const pathOnly = location.href.toLowerCase().split('?')[0];
    if (pathOnly.includes('parent') || pathOnly.includes('children')) return false;
    const pageText = document.body ? (document.body.innerText || '') : '';
    const daysCount = ['الأحد', 'الاحد', 'الاثنين', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الاربعاء', 'الخميس'].filter(d => pageText.includes(d)).length;
    return daysCount >= 3 || pathOnly.includes('schedule') || pathOnly.includes('timetable');
  }

  // ✅ فحص مطابقة تاريخ الصفحة الحالية مع تاريخ الأسبوع المختار داخل الأداة
  function isCurrentPageMatchingWeekOffset(offset) {
    const dates = getWeekDatesMap(offset);
    const pageText = document.body ? (document.body.innerText || '') : '';
    return pageText.includes(dates['الأحد']) || pageText.includes(dates['الخميس']);
  }

  function findClickableTargetInCell(cell) {
    if (!cell) return null;
    const directLink = cell.querySelector('a[href], a[onclick], button, [onclick], [data-href]');
    if (directLink) return directLink;
    return cell.firstElementChild || cell;
  }

  function openSlotSafe(slot) {
    if (!slot) return;
    if (slot.href && !slot.href.endsWith('#') && !slot.href.toLowerCase().startsWith('javascript:')) {
      window.location.href = slot.href;
      return;
    }
    const liveCell = document.querySelector(`[data-sa-slot-key="${slot.id}"]`);
    if (liveCell) {
      triggerFullClick(findClickableTargetInCell(liveCell));
    } else {
      showErrorPopup('انتقل أولاً لنفس الأسبوع داخل صفحة «الجدول الدراسي» في منصة مدرستي، ثم اضغط «سحب / تحديث الجدول» حتى لا تفتح حصة أسبوع آخر.');
    }
  }

  function scrapeFullScheduleFromPage(forceRender) {
    if (!detectTimetablePageOnPage()) return [];
    // ⚠️ منع سحب حصص أسبوع ووضعها داخل أسبوع آخر إذا كان التاريخ غير مطابق
    if (!isCurrentPageMatchingWeekOffset(currentWeekOffset)) {
      updateSyncStatusText('⚠️ تنبيه: الأسبوع المعروض داخل الأداة يختلف عن الأسبوع المفتوح في المنصة. اضغط سهم الأسبوع داخل جدول مدرستي ثم اضغط «سحب / تحديث».');
      return [];
    }
    const tables = Array.from(document.querySelectorAll('table')).filter(t => !t.closest('#sa-v51-app'));
    const daysKeywords = ['الأحد', 'الاحد', 'الإثنين', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الاربعاء', 'الخميس'];
    const extracted = [];
    for (const tbl of tables) {
      if (daysKeywords.filter(d => (tbl.innerText || '').includes(d)).length < 2) continue;
      const headerCells = Array.from(tbl.querySelectorAll('thead th, thead td, tr:first-child th, tr:first-child td'));
      const headers = headerCells.map(h => (h.innerText || '').trim().replace(/\s+/g, ' '));
      const rows = Array.from(tbl.querySelectorAll('tbody tr, tr'));
      rows.forEach((tr, rIdx) => {
        if (rIdx === 0 && tr.querySelectorAll('th').length > 1) return;
        const cells = Array.from(tr.querySelectorAll('th, td'));
        if (cells.length < 2) return;
        const rowLabel = (cells[0].innerText || '').trim().replace(/\s+/g, ' ');
        const isRowDay = daysKeywords.some(d => rowLabel.includes(d));
        cells.forEach((cell, cIdx) => {
          if (cIdx === 0) return;
          const rawTxt = (cell.innerText || '').trim().replace(/\s+/g, ' ');
          if (!rawTxt || rawTxt.length < 3 || rawTxt === '-' || rawTxt === '—' || rawTxt === 'لا يوجد') return;
          if (daysKeywords.some(d => rawTxt === d)) return;
          const colLabel = headers[cIdx] || `الحصة ${cIdx}`;
          const dayName = normalizeDayName(isRowDay ? rowLabel : colLabel);
          const periodNum = isRowDay ? colLabel : rowLabel;
          const periodOrder = extractPeriodOrder(periodNum);
          const gMatch = rawTxt.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)/);
          const gradeName = gMatch ? gMatch[1].trim() : '';
          const sectionCode = gMatch ? gMatch[2].trim() : '';
          const isUnprepared = rawTxt.includes('لم يتم رصد') || rawTxt.includes('غير محضر') || rawTxt.includes('لم يرصد') || Boolean(cell.querySelector('.text-danger, .bg-danger, .badge-danger, [style*="red"], [style*="dc2626"], [style*="ef4444"]'));
          const isPrepared = !isUnprepared && (rawTxt.includes('تم رصد') || rawTxt.includes('محضرة') || rawTxt.includes('تم التحضير') || Boolean(cell.querySelector('.text-success, .bg-success, .badge-success, [style*="green"], [style*="10b981"]')));
          let subjectName = ALL_SAUDI_SUBJECTS.find(s => rawTxt.includes(s)) || rawTxt.slice(0, 30);
          const slotId = `${getWeekCacheKey(currentWeekOffset)}_${dayName}_${periodOrder}_${subjectName}_${gradeName}_${sectionCode}`.replace(/\s+/g, '_');
          cell.setAttribute('data-sa-slot-key', slotId);
          const clickEl = findClickableTargetInCell(cell);
          const rawHref = (clickEl && clickEl.tagName === 'A') ? (clickEl.getAttribute('href') || '') : '';
          const safeHref = (rawHref && !rawHref.startsWith('#') && !rawHref.toLowerCase().startsWith('javascript:')) ? clickEl.href : '';
          extracted.push({ id: slotId, dayName, periodNum, periodOrder, subjectName, gradeName: gradeName || '—', sectionCode: sectionCode || '—', prepared: isPrepared, href: safeHref });
        });
      });
    }
    if (extracted.length > 0) {
      updateSyncStatusText('');
      saveScheduleForOffset(currentWeekOffset, extracted);
      renderScheduleDashboard(true);
    }
    return extracted;
  }

  function clickMadrasatiWeekArrow(direction) {
    const isPrev = direction === 'prev';
    const keywords = isPrev ? ['الأسبوع السابق', 'الاسبوع السابق', 'السابق'] : ['الأسبوع التالي', 'الاسبوع التالي', 'التالي'];
    const candidates = Array.from(document.querySelectorAll('a, button, span[onclick], div[onclick]')).filter(el => !el.closest('#sa-v51-app') && isElementVisible(el));
    const target = candidates.find(el => keywords.some(k => `${getControlLabel(el)} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''}`.includes(k)));
    if (target) {
      target.click();
      setTimeout(() => scrapeFullScheduleFromPage(true), 1600);
      return true;
    }
    return false;
  }

  function shiftWeek(delta) {
    currentWeekOffset += delta;
    setStageState(WEEK_OFFSET_KEY, String(currentWeekOffset));
    renderScheduleDashboard(true);
    if (detectTimetablePageOnPage()) {
      if (!clickMadrasatiWeekArrow(delta < 0 ? 'prev' : 'next')) {
        updateSyncStatusText('⚠️ تم تبديل الأسبوع داخل الأداة. لتجنب فتح حصة خاطئة، اضغط سهم الأسبوع داخل جدول مدرستي ثم اضغط «سحب / تحديث».');
      }
    }
  }

  function shiftDay(delta) {
    let nextIdx = selectedDayIdx + delta;
    if (nextIdx > 4) { selectedDayIdx = 0; setStageState(SELECTED_DAY_IDX_KEY, '0'); shiftWeek(1); return; }
    if (nextIdx < 0) { selectedDayIdx = 4; setStageState(SELECTED_DAY_IDX_KEY, '4'); shiftWeek(-1); return; }
    selectedDayIdx = nextIdx;
    setStageState(SELECTED_DAY_IDX_KEY, String(selectedDayIdx));
    renderScheduleDashboard(true);
  }

  function showErrorPopup(msg) {
    const existing = document.getElementById('sa-err-modal'); if (existing) existing.remove();
    const overlay = document.createElement('div');
    overlay.id = 'sa-err-modal';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl;font-family:Tahoma,sans-serif;';
    overlay.innerHTML = `<div style="background:${C_WHITE};border:3px solid ${C_RED_MAIN};border-radius:16px;padding:20px;max-width:340px;width:100%;text-align:center;"><div style="font-size:32px;">⚠️</div><div style="font-size:13.5px;color:${C_RED_DARK};line-height:1.6;margin:10px 0 14px;">${msg}</div><button id="sa-err-close" type="button" style="background:${C_RED_MAIN};color:${C_WHITE};border:none;padding:9px 22px;border-radius:9px;font-weight:bold;cursor:pointer;width:100%;">حسناً</button></div>`;
    document.body.appendChild(overlay);
    document.getElementById('sa-err-close').onclick = () => overlay.remove();
  }

  function switchTab(tabName) {
    const map = {
      schedule: { btn: document.getElementById('sa-tab-schedule-btn'), pane: document.getElementById('sa-pane-schedule') },
      attendance: { btn: document.getElementById('sa-tab-att-btn'), pane: document.getElementById('sa-pane-attendance') },
      tools: { btn: document.getElementById('sa-tab-tools-btn'), pane: document.getElementById('sa-pane-tools') }
    };
    if (!map.schedule.btn || !map.attendance.btn || !map.tools.btn) return;
    Object.keys(map).forEach(k => {
      const active = (k === tabName);
      map[k].pane.style.display = active ? 'flex' : 'none';
      map[k].btn.style.background = active ? C_GREEN_MAIN : C_WHITE;
      map[k].btn.style.color = active ? C_WHITE : C_GREEN_DARK;
      map[k].btn.style.border = `1.5px solid ${C_GREEN_MAIN}`;
    });
    if (tabName === 'schedule') { setAppPhase('SCHEDULE_VIEW'); renderScheduleDashboard(true); }
    else if (tabName === 'tools') { setAppPhase('TOOLS_BROWSING'); }
  }

  function renderScheduleDashboard(force) {
    const columnsWrap = document.getElementById('sa-week-columns-wrap');
    const stats = document.getElementById('sa-schedule-stats');
    const rangeLabelEl = document.getElementById('sa-period-range-text');
    const rangeTitleEl = document.getElementById('sa-period-title-text');
    const todayBtn = document.getElementById('sa-go-current-week-btn');
    if (!columnsWrap || !stats) return;

    const weekList = getCachedScheduleForOffset(currentWeekOffset);
    const renderKey = `${currentWeekOffset}|${viewMode}|${selectedDayIdx}|${scheduleFilter}|${weekList.map(s => `${s.id}:${s.prepared ? 1 : 0}`).join(',')}`;
    if (!force && renderKey === lastScheduleRenderKey) return;
    lastScheduleRenderKey = renderKey;

    if (viewMode === 'daily') columnsWrap.classList.add('sa-daily-mode');
    else columnsWrap.classList.remove('sa-daily-mode');

    const datesMap = getWeekDatesMap(currentWeekOffset);
    const activeDayObj = WEEK_DAYS[selectedDayIdx] || WEEK_DAYS[0];
    if (rangeTitleEl && rangeLabelEl) {
      rangeTitleEl.textContent = viewMode === 'daily' ? `اليوم (${activeDayObj.key})` : 'الفترة';
      rangeLabelEl.textContent = viewMode === 'daily' ? datesMap[activeDayObj.key] : getWeekRangeLabel(currentWeekOffset);
    }
    if (todayBtn) todayBtn.style.display = (currentWeekOffset !== 0) ? 'inline-flex' : 'none';

    const total = weekList.length;
    const preparedCount = weekList.filter(s => s.prepared).length;
    stats.innerHTML = `
      <span style="background:${C_WHITE};color:${C_GREEN_DARK};border:1px solid ${C_GREEN_MAIN};padding:3px 9px;border-radius:7px;font-weight:bold;font-size:11.5px;">الكل: ${total}</span>
      <span style="background:${C_GREEN_MAIN};color:${C_WHITE};padding:3px 9px;border-radius:7px;font-weight:bold;font-size:11.5px;">مكتملة: ${preparedCount}</span>
      <span style="background:${C_RED_MAIN};color:${C_WHITE};padding:3px 9px;border-radius:7px;font-weight:bold;font-size:11.5px;">تحتاج إجراء: ${total - preparedCount}</span>
    `;

    const listToShow = scheduleFilter === 'unprepared' ? weekList.filter(s => !s.prepared) : weekList;
    const daysToRender = viewMode === 'daily' ? [activeDayObj] : WEEK_DAYS;

    if (total === 0) {
      columnsWrap.innerHTML = `<div style="grid-column:1 / -1;text-align:center;color:${C_GREEN_DARK};padding:22px;background:${C_WHITE};border:1.5px dashed ${C_GREEN_MAIN};border-radius:12px;font-size:13.5px;">لا توجد حصص محفوظة لهذا الأسبوع (${getWeekRangeLabel(currentWeekOffset)}).<br>انتقل لنفس الأسبوع داخل جدول منصة مدرستي ثم اضغط <b>«سحب / تحديث الجدول»</b>.</div>`;
      return;
    }

    columnsWrap.innerHTML = daysToRender.map(dayObj => {
      const daySlots = listToShow.filter(s => normalizeDayName(s.dayName) === dayObj.key).sort((a, b) => a.periodOrder - b.periodOrder);
      const headerDate = datesMap[dayObj.key] || '';
      const cardsHtml = daySlots.length === 0
        ? `<div style="text-align:center;color:${C_GREEN_DARK};font-size:11.5px;padding:12px 4px;border:1px dashed ${C_GREEN_MAIN};border-radius:9px;background:${C_WHITE};">لا توجد حصص</div>`
        : daySlots.map(slot => `
            <div style="background:${slot.prepared ? C_GREEN_SOFT : C_RED_SOFT};border:2px solid ${slot.prepared ? C_GREEN_MAIN : C_RED_MAIN};border-radius:9px;padding:7px;display:flex;flex-direction:column;gap:4px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:3px;">
                <span style="font-size:10px;font-weight:bold;color:${C_GREEN_DARK};background:${C_WHITE};padding:1px 4px;border-radius:4px;border:1px solid ${slot.prepared ? C_GREEN_MAIN : C_RED_BDR};">${slot.periodNum} (${shortSlotDate(headerDate)})</span>
                <span style="font-size:9.5px;font-weight:bold;color:${C_WHITE};background:${slot.prepared ? C_GREEN_MAIN : C_RED_MAIN};padding:1px 5px;border-radius:99px;">${slot.prepared ? 'مكتملة' : 'تحتاج إجراء'}</span>
              </div>
              <div style="font-size:12.5px;font-weight:bold;color:${slot.prepared ? C_GREEN_DARK : C_RED_DARK};">${slot.subjectName}</div>
              <div style="font-size:10.5px;color:#1e293b;font-weight:600;">${slot.gradeName} • فصل ${slot.sectionCode}</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:2px;">
                <button class="sa-slot-lesson-btn" data-slot-id="${slot.id}" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:1.5px solid ${C_GREEN_MAIN};padding:5px 2px;border-radius:6px;font-size:10px;font-weight:bold;cursor:pointer;">📘 إعداد الدرس</button>
                <button class="sa-slot-att-btn" data-slot-id="${slot.id}" type="button" style="background:${slot.prepared ? C_GREEN_MAIN : C_RED_MAIN};color:${C_WHITE};border:none;padding:5px 2px;border-radius:6px;font-size:10px;font-weight:bold;cursor:pointer;">✅ رصد الحضور</button>
              </div>
            </div>`).join('');
      return `<div class="sa-day-column" style="background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_MAIN};border-radius:11px;padding:6px;display:flex;flex-direction:column;gap:5px;"><div style="background:${C_GREEN_MAIN};color:${C_WHITE};border-radius:7px;padding:5px 4px;text-align:center;"><div style="font-weight:bold;font-size:12.5px;">${dayObj.key}</div><div style="font-size:10px;">${headerDate}</div></div><div style="display:flex;flex-direction:column;gap:5px;">${cardsHtml}</div></div>`;
    }).join('');

    columnsWrap.querySelectorAll('.sa-slot-lesson-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const slot = weekList.find(s => s.id === btn.getAttribute('data-slot-id'));
        if (!slot) return;
        setStageState(CURRENT_SLOT_ID_KEY, slot.id);
        setAppPhase('TOOLS_BROWSING');
        setManualLock('minimized');
        applyUiMode('minimized');
        openSlotSafe(slot);
      };
    });

    columnsWrap.querySelectorAll('.sa-slot-att-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const slot = weekList.find(s => s.id === btn.getAttribute('data-slot-id'));
        if (!slot) return;
        setStageState(CURRENT_SLOT_ID_KEY, slot.id);
        setAppPhase('ATTENDING_SLOT');
        setManualLock('full');
        switchTab('attendance');
        openSlotSafe(slot);
      };
    });
  }

  function applyUiMode(mode) {
    const app = document.getElementById('sa-v51-app');
    const miniCard = document.getElementById('sa-v51-mini-card');
    const fullWrap = document.getElementById('sa-v51-full-wrap');
    if (!app || !miniCard || !fullWrap) return;
    currentUiMode = mode;
    if (mode === 'minimized') {
      fullWrap.style.display = 'none'; miniCard.style.display = 'flex';
      app.style.inset = 'auto auto 12px 12px'; app.style.width = 'auto'; app.style.height = 'auto';
      app.style.background = C_GREEN_MAIN; app.style.border = `2px solid ${C_WHITE}`;
    } else {
      miniCard.style.display = 'none'; fullWrap.style.display = 'flex';
      app.style.top = '1dvh'; app.style.left = '1vw'; app.style.right = '1vw'; app.style.bottom = '1dvh';
      app.style.width = '98vw'; app.style.height = '98dvh';
      app.style.background = C_WHITE; app.style.border = `2px solid ${C_GREEN_MAIN}`;
    }
  }

  function buildAppUI() {
    injectResponsiveStyles();
    if (!document.body || document.getElementById('sa-v51-app')) return;
    const app = document.createElement('div');
    app.id = 'sa-v51-app';
    app.style.cssText = `position:fixed;bottom:12px;left:12px;z-index:2147483647;border-radius:14px;background:${C_GREEN_MAIN};border:2px solid ${C_WHITE};box-shadow:0 8px 24px rgba(0,0,0,0.32);font-family:Segoe UI,Tahoma,sans-serif;direction:rtl;display:flex;flex-direction:column;overflow:hidden;`;
    app.innerHTML = `
      <div id="sa-v51-mini-card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;color:${C_WHITE};cursor:pointer;">
        <div><div style="font-weight:bold;font-size:13.5px;">أداة التحضير الذكي 53.4</div><div style="font-size:10.5px;">تصميم: عبد الرحمن الثقفي</div></div>
        <button id="sa-expand-btn" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:none;padding:6px 12px;border-radius:8px;font-weight:bold;cursor:pointer;">+ فتح</button>
      </div>
      <div id="sa-v51-full-wrap" style="display:none;flex-direction:column;width:100%;height:100%;background:${C_WHITE};">
        <div style="background:${C_GREEN_MAIN};color:${C_WHITE};padding:8px 14px;display:flex;align-items:center;justify-content:space-between;">
          <div><div style="font-weight:bold;font-size:15.5px;">أداة التحضير الذكي الشاملة — 53.4</div><div style="font-size:11px;">تصميم: عبد الرحمن الثقفي</div></div>
          <button id="sa-min-toggle-btn" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:none;width:36px;height:36px;border-radius:9px;font-size:20px;font-weight:bold;cursor:pointer;">—</button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;padding:7px 12px 4px;background:${C_GREEN_SOFT};">
          <button id="sa-tab-schedule-btn" type="button" style="padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">جدول حصصي</button>
          <button id="sa-tab-att-btn" type="button" style="padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">رصد الحضور</button>
          <button id="sa-tab-tools-btn" type="button" style="padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">أدوات مدرستي</button>
        </div>
        <div id="sa-pane-schedule" style="display:flex;flex-direction:column;gap:7px;padding:6px 12px 10px;overflow-y:auto;flex:1;">
          <div style="background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_MAIN};border-radius:11px;padding:7px 12px;display:flex;flex-direction:column;align-items:center;gap:4px;">
            <div style="display:inline-flex;align-items:center;gap:12px;">
              <button id="sa-nav-prev-btn" type="button" style="background:${C_WHITE};border:1.5px solid ${C_GREEN_MAIN};color:${C_GREEN_DARK};width:34px;height:34px;border-radius:8px;font-size:20px;font-weight:bold;cursor:pointer;">›</button>
              <div style="text-align:center;min-width:165px;"><div id="sa-period-title-text" style="font-size:12px;font-weight:bold;color:${C_GREEN_DARK};">الفترة</div><div id="sa-period-range-text" style="font-size:13.5px;font-weight:bold;color:${C_GREEN_MAIN};direction:ltr;">—</div></div>
              <button id="sa-nav-next-btn" type="button" style="background:${C_WHITE};border:1.5px solid ${C_GREEN_MAIN};color:${C_GREEN_DARK};width:34px;height:34px;border-radius:8px;font-size:20px;font-weight:bold;cursor:pointer;">‹</button>
            </div>
            <button id="sa-go-current-week-btn" type="button" style="display:none;background:${C_WHITE};color:${C_GREEN_DARK};border:1px solid ${C_GREEN_MAIN};padding:2px 10px;border-radius:99px;font-size:11px;font-weight:bold;cursor:pointer;">↩ العودة للأسبوع الحالي</button>
          </div>
          <div id="sa-sync-status-msg" style="display:none;text-align:center;font-size:11.5px;font-weight:bold;color:${C_RED_DARK};background:${C_RED_SOFT};border:1px solid ${C_RED_BDR};padding:6px 10px;border-radius:8px;"></div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:space-between;align-items:center;">
            <div id="sa-schedule-stats" style="display:flex;gap:4px;flex-wrap:wrap;"></div>
            <div style="display:flex;gap:4px;">
              <button id="sa-view-weekly-btn" type="button" style="background:${C_GREEN_MAIN};color:${C_WHITE};border:none;padding:4px 8px;border-radius:7px;font-size:11px;font-weight:bold;cursor:pointer;">أسبوعي</button>
              <button id="sa-view-daily-btn" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:1px solid ${C_GREEN_MAIN};padding:4px 8px;border-radius:7px;font-size:11px;font-weight:bold;cursor:pointer;">يومي</button>
              <button id="sa-filter-all" type="button" style="background:${C_GREEN_MAIN};color:${C_WHITE};border:none;padding:4px 8px;border-radius:7px;font-size:11px;font-weight:bold;cursor:pointer;">الكل</button>
              <button id="sa-filter-unprep" type="button" style="background:${C_RED_MAIN};color:${C_WHITE};border:none;padding:4px 8px;border-radius:7px;font-size:11px;font-weight:bold;cursor:pointer;">تحتاج إجراء</button>
            </div>
          </div>
          <button id="sa-sync-schedule-btn" type="button" style="width:100%;background:${C_GREEN_MAIN};color:${C_WHITE};border:none;padding:8px;border-radius:9px;font-weight:bold;font-size:13px;cursor:pointer;">🔄 سحب / تحديث الجدول من منصة مدرستي</button>
          <div id="sa-week-columns-wrap"></div>
        </div>
        <div id="sa-pane-attendance" style="display:none;flex-direction:column;gap:8px;padding:12px;overflow-y:auto;flex:1;">
          <div style="background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_MAIN};border-radius:10px;padding:10px;text-align:center;font-weight:bold;color:${C_GREEN_DARK};">✅ كشف رصد حضور الطلاب</div>
          <div style="text-align:center;color:${C_GREEN_DARK};padding:20px;border:1.5px dashed ${C_GREEN_MAIN};border-radius:12px;">اضغط «✅ رصد الحضور» من بطاقة أي حصة لجلب طلابها هنا.</div>
        </div>
        <div id="sa-pane-tools" style="display:none;flex-direction:column;gap:8px;padding:12px;overflow-y:auto;flex:1;">
          <div style="background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_MAIN};border-radius:10px;padding:10px;text-align:center;font-weight:bold;color:${C_GREEN_DARK};">🧰 أدوات منصة مدرستي (تصفح حر بدون عودة للجدول)</div>
        </div>
      </div>
    `;
    document.body.appendChild(app);

    const expandFn = (e) => { if (e) e.stopPropagation(); const n = Date.now(); if (n - lastToggleTs < 300) return; lastToggleTs = n; setManualLock('full'); applyUiMode('full'); switchTab(getAppPhase() === 'TOOLS_BROWSING' ? 'tools' : 'schedule'); };
    const minFn = (e) => { if (e) e.stopPropagation(); const n = Date.now(); if (n - lastToggleTs < 300) return; lastToggleTs = n; setManualLock('minimized'); applyUiMode('minimized'); };
    document.getElementById('sa-v51-mini-card').onclick = expandFn;
    document.getElementById('sa-expand-btn').onclick = expandFn;
    document.getElementById('sa-min-toggle-btn').onclick = minFn;

    document.getElementById('sa-tab-schedule-btn').onclick = () => switchTab('schedule');
    document.getElementById('sa-tab-att-btn').onclick = () => switchTab('attendance');
    document.getElementById('sa-tab-tools-btn').onclick = () => switchTab('tools');

    document.getElementById('sa-nav-prev-btn').onclick = () => { if (viewMode === 'daily') shiftDay(-1); else shiftWeek(-1); };
    document.getElementById('sa-nav-next-btn').onclick = () => { if (viewMode === 'daily') shiftDay(1); else shiftWeek(1); };
    document.getElementById('sa-go-current-week-btn').onclick = () => { currentWeekOffset = 0; setStageState(WEEK_OFFSET_KEY, '0'); updateSyncStatusText(''); renderScheduleDashboard(true); };
    document.getElementById('sa-view-weekly-btn').onclick = () => { viewMode = 'weekly'; renderScheduleDashboard(true); };
    document.getElementById('sa-view-daily-btn').onclick = () => { viewMode = 'daily'; renderScheduleDashboard(true); };
    document.getElementById('sa-filter-all').onclick = () => { scheduleFilter = 'all'; renderScheduleDashboard(true); };
    document.getElementById('sa-filter-unprep').onclick = () => { scheduleFilter = 'unprepared'; renderScheduleDashboard(true); };
    document.getElementById('sa-sync-schedule-btn').onclick = () => scrapeFullScheduleFromPage(true);

    if (getManualLock() === 'full') applyUiMode('full');
    renderScheduleDashboard(true);
  }

  buildAppUI();
  setInterval(() => {
    buildAppUI();
    updateLessonStudioBar();
  }, 500);
})();
