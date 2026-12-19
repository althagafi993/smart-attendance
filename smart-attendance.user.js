// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      53.3
// @description  الإصدار 53.3: إعادة أزرار التنقل بين الأسابيع/الأيام + الفصل الأنيق بين «إعداد الدرس» و«رصد الحضور» + وضع TOOLS_BROWSING المستقل.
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
  if (IS_TOP) console.log('[SmartAttendance 53.3] Script started on:', location.href);

  // الألوان الرسمية المعتمدة (الأخضر والأبيض فقط + الأحمر للسلبي/الخطأ/الغياب)
  const C_GREEN_DARK  = '#0a6847';
  const C_GREEN_MAIN  = '#0d7a52';
  const C_GREEN_SOFT  = '#ecfdf5';
  const C_GREEN_BDR   = '#86efac';
  const C_WHITE       = '#ffffff';
  const C_RED_MAIN    = '#dc2626';
  const C_RED_DARK    = '#991b1b';
  const C_RED_SOFT    = '#fef2f2';
  const C_RED_BDR     = '#fca5a5';

  const NAME_BLACKLIST = [
    'اسم الطالب', 'حالة الحضور', 'الحضور والغياب', 'حاضر', 'حضور', 'غائب', 'غياب', 'متأخر', 'غائب بعذر',
    'الإجراءات', 'رصد الغياب', 'رصد الحضور', 'حفظ', 'طباعة الدرس', 'الحضور والتحفيز', 'مشاهدة تفاصيل الدرس',
    'الرقم الأكاديمي', 'رقم الهوية', 'الصف', 'الفصل', 'ملاحظات', 'الدرجة', 'السلوك', 'المشاركة',
    'اختر الحالة', 'لم يرصد', 'تم الرصد', 'تحديد الكل', 'عرض الكل', 'نقاط التحفيز', 'إضافة ملاحظة',
    'الجدول الدراسي', 'المقررات والمصادر', 'الواجبات', 'الاختبارات', 'الإثراءات', 'التقارير والإحصائيات',
    'وزارة التعليم', 'منصة مدرستي', 'العودة إلى', 'الصفحة الرئيسية', 'إدارة الحصص', 'تعديل محتويات الدرس',
    'حذف الدرس', 'الخطط الدراسية', 'بنك الأسئلة', 'المسارات التعليمية', 'التواصل المجتمعي', 'غرفة المعلمين'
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

      const headerEl = document.querySelector('header, nav, .navbar, .school-name, [class*="school" i], [id*="school" i]');
      const headerText = headerEl ? (headerEl.innerText || '').replace(/\s+/g, ' ').trim() : '';
      const stageMatch = headerText.match(/(المرحلة\s*(?:الابتدائية|المتوسطة|الثانوية)|ابتدائية|متوسطة|ثانوية|مدرسة\s+[\u0600-\u06FF\s]{3,35})/);
      if (stageMatch) parts.push(`s:${stageMatch[0].trim().replace(/\s+/g, '_')}`);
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
    const digit = periodText.match(/\d+/);
    return digit ? Number(digit[0]) : 99;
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
        overflow-x: hidden !important; align-items: stretch !important;
      }
      #sa-week-columns-wrap.sa-daily-mode { grid-template-columns: 1fr !important; }
      @media (max-width: 960px) {
        #sa-week-columns-wrap:not(.sa-daily-mode) { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
      }
      @media (max-width: 680px) {
        #sa-week-columns-wrap:not(.sa-daily-mode) { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
      }
      @media (max-width: 440px) {
        #sa-week-columns-wrap:not(.sa-daily-mode) { grid-template-columns: 1fr !important; }
      }
      .sa-day-column { min-width: 0 !important; width: 100% !important; box-sizing: border-box !important; word-break: break-word !important; }

      .sa-tools-grid {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(125px, 1fr));
        gap: 7px; width: 100%; box-sizing: border-box;
      }
      .sa-tool-tile {
        border-radius: 11px; padding: 10px 6px; font-weight: bold;
        font-size: 12px; cursor: pointer; display: flex; flex-direction: column; align-items: center;
        justify-content: center; gap: 5px; text-align: center;
        transition: transform 0.12s ease; touch-action: manipulation; line-height: 1.3;
        box-shadow: 0 2px 6px rgba(10,104,71,0.08);
      }
      .sa-tool-tile:active { transform: scale(0.96); }
      .sa-tool-tile.sa-tile-green { background: ${C_GREEN_MAIN}; color: ${C_WHITE}; border: 1.5px solid ${C_GREEN_DARK}; }
      .sa-tool-tile.sa-tile-white { background: ${C_WHITE}; color: ${C_GREEN_DARK}; border: 1.5px solid ${C_GREEN_MAIN}; }
      .sa-tool-tile span.sa-ico { font-size: 18px; }
      .sa-tools-section-title {
        font-size: 12px; font-weight: bold; color: ${C_GREEN_DARK};
        background: ${C_GREEN_SOFT}; border-right: 4px solid ${C_GREEN_MAIN};
        padding: 5px 10px; border-radius: 6px; margin-top: 4px;
      }
      .sa-prep-pill {
        background: ${C_WHITE}; color: ${C_GREEN_DARK}; border: 1.5px solid ${C_GREEN_MAIN};
        border-radius: 8px; padding: 6px 10px; font-size: 12px; font-weight: bold;
        cursor: pointer; touch-action: manipulation;
      }
      .sa-prep-pill:hover, .sa-prep-pill:active { background: ${C_GREEN_MAIN}; color: ${C_WHITE}; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // =========================================================================
  // المساعد السريع لإعداد الدرس (منفصل تماماً عن رصد حضور الطلاب)
  // =========================================================================
  function isLessonSetupPage() {
    const txt = document.body ? (document.body.innerText || '') : '';
    return txt.includes('إعداد الدرس') && (txt.includes('ربط الدرس بالمحتوى') || txt.includes('نمط التعليم') || txt.includes('المسار التعليمي للحصة'));
  }

  function clickOptionByLabel(keywords) {
    const candidates = Array.from(document.querySelectorAll('label, div, span, li, button')).filter(el => {
      if (el.closest('#sa-v51-app') || el.closest('#sa-lesson-prep-bar')) return false;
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
      if (el.closest('#sa-v51-app') || el.closest('#sa-lesson-prep-bar')) return false;
      return isElementVisible(el);
    });
    const nextBtn = btns.find(b => {
      const t = getControlLabel(b);
      return t === 'التالي' || t.includes('التالي') || t.includes('حفظ وإنهاء') || t.includes('حفظ ومتابعة');
    });
    if (nextBtn) { nextBtn.click(); return true; }
    return false;
  }

  function updateLessonPrepAssistantBar() {
    const existing = document.getElementById('sa-lesson-prep-bar');
    if (!isLessonSetupPage()) {
      if (existing) existing.remove();
      return;
    }
    const weekList = getCachedScheduleForOffset(currentWeekOffset);
    const remaining = weekList.filter(s => !s.prepared);
    if (existing) {
      const cntEl = document.getElementById('sa-prep-rem-count');
      if (cntEl) cntEl.textContent = String(remaining.length);
      return;
    }
    const bar = document.createElement('div');
    bar.id = 'sa-lesson-prep-bar';
    bar.style.cssText = `position:fixed;bottom:70px;left:50%;transform:translateX(-50%);z-index:2147483646;background:${C_WHITE};border:2px solid ${C_GREEN_MAIN};border-radius:14px;padding:10px 14px;box-shadow:0 10px 28px rgba(10,104,71,0.22);direction:rtl;font-family:Segoe UI,Tahoma,sans-serif;display:flex;flex-direction:column;gap:7px;max-width:94vw;width:540px;box-sizing:border-box;`;
    bar.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <div style="font-size:13px;font-weight:bold;color:${C_GREEN_DARK};">📘 المساعد السريع — إعداد الدرس</div>
        <div style="font-size:11.5px;font-weight:bold;color:${remaining.length > 0 ? C_RED_DARK : C_GREEN_DARK};background:${remaining.length > 0 ? C_RED_SOFT : C_GREEN_SOFT};padding:2px 8px;border-radius:99px;border:1px solid ${remaining.length > 0 ? C_RED_BDR : C_GREEN_BDR};">
          المتبقي غير محضّر: <span id="sa-prep-rem-count">${remaining.length}</span>
        </div>
      </div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;">
        <button type="button" class="sa-prep-pill" id="sa-p-type-lesson">درس</button>
        <button type="button" class="sa-prep-pill" id="sa-p-type-rev">مراجعة</button>
        <button type="button" class="sa-prep-pill" id="sa-p-type-exam">اختبار</button>
        <span style="border-right:1.5px solid ${C_GREEN_BDR};margin:0 2px;"></span>
        <button type="button" class="sa-prep-pill" id="sa-p-mode-sync">افتراضي متزامن</button>
        <button type="button" class="sa-prep-pill" id="sa-p-mode-async">غير متزامن</button>
        <button type="button" class="sa-prep-pill" id="sa-p-mode-std">معياري</button>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" id="sa-p-next-step" style="flex:1;background:${C_GREEN_MAIN};color:${C_WHITE};border:none;border-radius:8px;padding:7px 10px;font-weight:bold;font-size:12.5px;cursor:pointer;">التالي / حفظ الخطوة</button>
        <button type="button" id="sa-p-next-slot" style="flex:1;background:${C_WHITE};color:${C_GREEN_DARK};border:1.5px solid ${C_GREEN_MAIN};border-radius:8px;padding:7px 10px;font-weight:bold;font-size:12.5px;cursor:pointer;">الدرس التالي غير المُعد ⏭</button>
      </div>
    `;
    (document.body || document.documentElement).appendChild(bar);

    document.getElementById('sa-p-type-lesson').onclick = () => clickOptionByLabel(['درس']);
    document.getElementById('sa-p-type-rev').onclick = () => clickOptionByLabel(['مراجعة']);
    document.getElementById('sa-p-type-exam').onclick = () => clickOptionByLabel(['اختبار']);
    document.getElementById('sa-p-mode-sync').onclick = () => clickOptionByLabel(['افتراضي متزامن']);
    document.getElementById('sa-p-mode-async').onclick = () => clickOptionByLabel(['افتراضي غير متزامن']);
    document.getElementById('sa-p-mode-std').onclick = () => clickOptionByLabel(['معياري']);
    document.getElementById('sa-p-next-step').onclick = () => {
      if (!clickNextLessonSetupButton()) showErrorPopup('لم يتم العثور على زر «التالي» أو «حفظ». تأكد من استكمال الحقول المطلوبة أولاً.');
    };
    document.getElementById('sa-p-next-slot').onclick = () => {
      const rem = getCachedScheduleForOffset(currentWeekOffset).filter(s => !s.prepared);
      if (rem.length === 0) {
        showAttendanceStatusPopup(true, 'رائع! جميع دروس هذا الأسبوع مُعدّة بالكامل.');
        return;
      }
      const next = rem[0];
      setStageState(CURRENT_SLOT_ID_KEY, next.id);
      setStageState(CLICKED_SLOT_DATA_KEY, JSON.stringify({ subjectName: next.subjectName, gradeName: next.gradeName, sectionCode: next.sectionCode, periodFromRow: next.periodNum, dayName: next.dayName, ts: Date.now() }));
      setAppPhase('TOOLS_BROWSING');
      setManualLock('minimized');
      applyUiMode('minimized');
      openSlotInBackground(next);
    };
  }

  function findAttendanceButtonInDoc(doc) {
    if (!doc) return null;
    const allowedPhrases = ['الحضور والتحفيز', 'رصد الغياب', 'رصد الحضور', 'تحضير الطلاب', 'تسجيل الحضور', 'غياب الطلاب'];
    const interactiveEls = Array.from(doc.querySelectorAll('a, button, input[type="button"], input[type="submit"], [role="button"], [role="tab"], [onclick]')).filter(el => {
      if (el.closest && (el.closest('#sa-v51-app') || el.closest('#sa-v51-result-toast') || el.closest('#sa-v51-late-banner') || el.closest('.sa-overlay-modal') || el.closest('#sa-lesson-prep-bar'))) return false;
      if (el.closest && el.closest('nav, aside, header, footer, .sidebar, .main-menu, .navbar, [role="navigation"]')) return false;
      const txt = getControlLabel(el);
      const href = (el.getAttribute && el.getAttribute('href') ? el.getAttribute('href') : '').toLowerCase();
      if (txt && txt.length <= 50) {
        if (txt.includes('تقرير') || txt.includes('تقارير') || txt.includes('إحصائيات') || txt.includes('الجدول') || txt.includes('أبنائ') || txt.includes('عذر غياب') || txt.includes('طباعة') || txt.includes('مشاهدة تفاصيل')) return false;
        if (allowedPhrases.some(p => txt === p || txt.includes(p))) return true;
      }
      if (href && (href.includes('lessonattendance') || href.includes('studentattendance') || href.includes('attendance')) && !href.includes('report') && !href.includes('parent') && !href.includes('children')) return true;
      return false;
    });
    if (interactiveEls.length > 0) {
      interactiveEls.sort((a, b) => {
        const score = (el) => {
          const t = getControlLabel(el); let s = 10;
          if (t === 'الحضور والتحفيز') s -= 6;
          else if (t.includes('الحضور والتحفيز')) s -= 4;
          if (el.tagName === 'A' || el.tagName === 'BUTTON') s -= 2;
          return s;
        };
        return score(a) - score(b);
      });
      return interactiveEls[0];
    }
    return null;
  }

  function detectLateReasonModalInDoc(doc) {
    if (!doc || !doc.body) return null;
    const keywords = ['سبب التأخير', 'سبب التحضير', 'التحضير المتأخر', 'تأخير التحضير', 'مبرر التأخير', 'سبب عدم', 'ادخل السبب', 'أدخل السبب', 'ملاحظة التأخير', 'سبب التأخر'];
    const modalSelectors = ['.modal.show', '.modal.in', '[role="dialog"]', '.swal2-container', '.sweet-alert', '.bootbox', '.ui-dialog', '.popup', '.dialog'];
    for (const sel of modalSelectors) {
      const modals = Array.from(doc.querySelectorAll(sel));
      for (const m of modals) {
        if (m.closest && (m.closest('#sa-v51-app') || m.closest('#sa-v51-result-toast') || m.closest('#sa-v51-late-banner') || m.closest('.sa-overlay-modal'))) continue;
        if (!isElementVisible(m)) continue;
        const txt = (m.innerText || '').trim();
        const hasInput = Boolean(m.querySelector('textarea, input[type="text"], input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]), select'));
        if (keywords.some(k => txt.includes(k)) || (hasInput && (txt.includes('تأخير') || txt.includes('متأخر') || txt.includes('سبب') || txt.includes('مبرر')))) return m;
      }
    }
    return null;
  }

  function findSaveButtonInDoc(doc) {
    if (!doc) return null;
    const allBtns = Array.from(doc.querySelectorAll('button, input[type="submit"], input[type="button"], a.btn, a[role="button"]')).filter(el => {
      if (el.closest && (el.closest('#sa-v51-app') || el.closest('#sa-v51-result-toast') || el.closest('#sa-v51-late-banner') || el.closest('.sa-overlay-modal') || el.closest('#sa-lesson-prep-bar'))) return false;
      if (el.closest && el.closest('nav, aside, header, footer, .sidebar')) return false;
      return true;
    });
    const keywords = ['حفظ', 'اعتماد', 'رصد', 'إرسال', 'ارسال', 'تأكيد', 'تحضير الآن', 'save'];
    const matched = allBtns.find(el => {
      const lbl = getControlLabel(el).toLowerCase();
      if (lbl.includes('إلغاء') || lbl.includes('الغاء') || lbl.includes('عودة') || lbl.includes('رجوع') || lbl.includes('طباعة')) return false;
      return keywords.some(k => lbl.includes(k));
    });
    return matched || null;
  }

  function findBackButtonInDoc(doc) {
    if (!doc) return null;
    const els = Array.from(doc.querySelectorAll('button, a, input[type="button"]')).filter(el => !el.closest('#sa-v51-app'));
    return els.find(el => {
      const lbl = (getControlLabel(el) || '').trim();
      return lbl.length > 0 && lbl.length <= 30 && (lbl.includes('عودة') || lbl.includes('العودة') || lbl.includes('رجوع'));
    }) || null;
  }

  function extractCleanName(row) {
    if (!row) return null;
    const cells = row.tagName === 'TR' ? Array.from(row.querySelectorAll('td')) : [row];
    for (const cell of cells) {
      if (cell.querySelector('select') && cell.querySelectorAll('a, span, div, p').length === 0) continue;
      const rawLines = (cell.innerText || '').split(/\n|\t/);
      for (const raw of rawLines) {
        const cleaned = raw.replace(/\d+/g, '').replace(/[^\u0600-\u06FFa-zA-Z\s]/g, '').trim().replace(/\s+/g, ' ');
        if (!cleaned || cleaned.length < 7) continue;
        if (NAME_BLACKLIST.some(b => cleaned === b || cleaned.includes(b))) continue;
        const words = cleaned.split(' ').filter(w => w.length >= 2);
        if (words.length >= 3 && words.length <= 6) return cleaned;
      }
    }
    return null;
  }

  function isStudentAttendanceRow(row) {
    if (!row || (row.closest && row.closest('#sa-v51-app'))) return false;
    if (row.closest && row.closest('nav, aside, header, footer, .sidebar, .main-menu')) return false;
    const text = (row.innerText || '').trim();
    if (!text || text.length < 6) return false;
    if ((text.includes('اسم الطالب') && (text.includes('الحضور') || text.includes('الإجراءات') || text.includes('الرقم'))) || text.includes('تحديد الكل حاضر')) return false;
    const controls = Array.from(row.querySelectorAll('button, a, label, span, div, input[type="radio"], input[type="checkbox"], select'));
    const hasPresentWord = controls.some(b => { const t = getControlLabel(b); return t === 'حاضر' || t === 'حضور'; });
    const hasAbsentWord = controls.some(b => { const t = getControlLabel(b); return t === 'غائب' || t === 'غياب' || t === 'متأخر'; });
    const hasRadioOrCheck = row.querySelectorAll('input[type="radio"], input[type="checkbox"]').length >= 1;
    const hasAttendanceSelect = Array.from(row.querySelectorAll('select')).some(sel => Array.from(sel.options).some(o => o.text.includes('حاضر') || o.text.includes('غائب')));
    if (!(hasPresentWord && hasAbsentWord) && !hasRadioOrCheck && !hasAttendanceSelect) return false;
    return Boolean(extractCleanName(row));
  }

  function collectStudentsFromDocument(doc, skipAppCheck) {
    const found = [];
    const strictRows = Array.from(doc.querySelectorAll('table tbody tr, table tr, .row, .list-group-item, .card'))
      .filter(r => (!skipAppCheck ? !r.closest('#sa-v51-app') : true) && isStudentAttendanceRow(r));
    for (const row of strictRows) {
      const name = extractCleanName(row);
      if (name && !found.some(x => x.name === name)) found.push({ name, rowEl: row });
    }
    return found;
  }

  function applyDomRowState(row, isPresent) {
    if (!row) return;
    row.style.backgroundColor = isPresent ? C_GREEN_SOFT : C_RED_SOFT;
    const targetWord = isPresent ? 'حاضر' : 'غائب';
    const textBtn = Array.from(row.querySelectorAll('button, a, label, span')).find(b => getControlLabel(b) === targetWord);
    if (textBtn) {
      textBtn.click();
      const associatedInput = textBtn.querySelector('input') || (textBtn.htmlFor ? document.getElementById(textBtn.htmlFor) : null);
      if (associatedInput && !associatedInput.checked) {
        associatedInput.checked = true;
        associatedInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return;
    }
    const sel = Array.from(row.querySelectorAll('select')).find(s => Array.from(s.options).some(o => o.text.includes('حاضر') || o.text.includes('غائب')));
    if (sel) {
      const opt = Array.from(sel.options).find(o => o.text.includes(targetWord));
      if (opt && sel.value !== opt.value) { sel.value = opt.value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    }
  }

  if (!IS_TOP) {
    if (window.saFrameAgentV51) return;
    window.saFrameAgentV51 = true;
    function scanFrameStudents(forceSend) {
      try {
        const collected = collectStudentsFromDocument(document, true);
        const list = [];
        collected.forEach((item, idx) => { item.rowEl.setAttribute('data-sa-idx', String(idx)); list.push({ idx, name: item.name }); });
        if (list.length > 0) window.top.postMessage({ type: 'SA_V51_STUDENTS', students: list, force: Boolean(forceSend) }, '*');
        window.top.postMessage({ type: 'SA_V51_LATE_MODAL_STATE', open: Boolean(detectLateReasonModalInDoc(document)) }, '*');
      } catch (e) {}
    }
    window.addEventListener('message', (ev) => {
      try {
        if (!ev.data || typeof ev.data !== 'object') return;
        if (ev.data.type === 'SA_V51_FORCE_SCAN') scanFrameStudents(true);
        else if (ev.data.type === 'SA_V51_CLICK_ATT_BTN') { const t = findAttendanceButtonInDoc(document); if (t) triggerFullClick(t); }
        else if (ev.data.type === 'SA_V51_SET_STATE') { const r = document.querySelector(`[data-sa-idx="${ev.data.idx}"]`); if (r) applyDomRowState(r, ev.data.present); }
        else if (ev.data.type === 'SA_V51_SAVE') {
          const saveBtn = findSaveButtonInDoc(document);
          if (saveBtn) { saveBtn.click(); window.top.postMessage({ type: 'SA_V51_SAVE_CLICKED', success: true }, '*'); }
          else { window.top.postMessage({ type: 'SA_V51_SAVE_CLICKED', success: false, noSave: true, hasBack: Boolean(findBackButtonInDoc(document)) }, '*'); }
        }
      } catch (e) {}
    });
    setInterval(() => scanFrameStudents(false), 450);
    return;
  }

  if (window.smartAttendanceV51) return;
  window.smartAttendanceV51 = true;

  function setStageState(key, val) {
    try { if (val === null || val === undefined) sessionStorage.removeItem(key); else sessionStorage.setItem(key, val); } catch (e) {}
    try { if (val === null || val === undefined) localStorage.removeItem(key); else localStorage.setItem(key, val); } catch (e) {}
    try {
      const store = safeJsonParse(window.name, {});
      if (val === null || val === undefined) delete store[key]; else store[key] = val;
      window.name = JSON.stringify(store);
    } catch (e) {}
  }

  function getStageState(key) {
    try { const s = sessionStorage.getItem(key); if (s !== null) return s; } catch (e) {}
    try { const l = localStorage.getItem(key); if (l !== null) return l; } catch (e) {}
    try { const store = safeJsonParse(window.name, {}); if (key in store) return store[key]; } catch (e) {}
    return null;
  }

  const APP_PHASE_KEY = 'sa_v51_app_phase';
  const WEEKS_CACHE_KEY = 'sa_v51_weeks_cache_map_v2';
  const LAST_SCHOOL_KEY = 'sa_v51_last_school_key';
  const WEEK_OFFSET_KEY = 'sa_v51_week_offset';
  const VIEW_MODE_KEY = 'sa_v51_view_mode';
  const SELECTED_DAY_IDX_KEY = 'sa_v51_selected_day_idx';
  const CLICKED_SLOT_DATA_KEY = 'sa_v51_clicked_slot_data';
  const MANUAL_LOCK_KEY = 'sa_v51_manual_lock';
  const ATTENDANCE_NAVIGATED_KEY = 'sa_v51_attendance_navigated';
  const CURRENT_SLOT_ID_KEY = 'sa_v51_current_slot_id';
  const PENDING_AUTO_OPEN_SLOT_KEY = 'sa_v51_pending_auto_open_slot';
  const AUTO_SYNC_REDIRECTED_KEY = 'sa_v51_auto_sync_redirected';

  let memoryManualLock = getStageState(MANUAL_LOCK_KEY);
  let activeStudentsList = [];
  let weeksCacheMap = safeJsonParse(getStageState(WEEKS_CACHE_KEY), {});
  let currentWeekOffset = Number(getStageState(WEEK_OFFSET_KEY) || '0');
  let viewMode = getStageState(VIEW_MODE_KEY) || 'weekly';
  let selectedDayIdx = Number(getStageState(SELECTED_DAY_IDX_KEY) || String(Math.min(4, Math.max(0, new Date().getDay()))));
  let scheduleFilter = 'all';
  let lastScheduleRenderKey = '';
  let lastToggleTs = 0;
  let currentUiMode = 'minimized';
  let isSyncingWeek = false;
  let schoolOpenTimer = null;
  let lastObservedSchoolKey = getStageState(LAST_SCHOOL_KEY) || '';

  function getAppPhase() { return getStageState(APP_PHASE_KEY) || 'IDLE_LOGIN'; }
  function setAppPhase(phase) { setStageState(APP_PHASE_KEY, phase); }

  function getCachedScheduleForOffset(offset) {
    const k = getWeekCacheKey(offset);
    return Array.isArray(weeksCacheMap[k]) ? weeksCacheMap[k] : [];
  }

  function saveScheduleForOffset(offset, list) {
    const k = getWeekCacheKey(offset);
    weeksCacheMap[k] = list;
    setStageState(WEEKS_CACHE_KEY, JSON.stringify(weeksCacheMap));
  }

  function clearCurrentWeekDisplayAndRescrape() {
    lastScheduleRenderKey = '';
    const k = getWeekCacheKey(currentWeekOffset);
    delete weeksCacheMap[k];
    setStageState(WEEKS_CACHE_KEY, JSON.stringify(weeksCacheMap));
    setStageState(AUTO_SYNC_REDIRECTED_KEY, null);
    renderScheduleDashboard(true);
    if (detectTimetablePageOnPage()) scrapeFullScheduleFromPage(true);
  }

  function detectLoginOrSchoolPickerPage() {
    const hrefLower = location.href.toLowerCase();
    const pageText = document.body ? (document.body.innerText || '') : '';
    const isAuthOrPicker = (
      hrefLower.includes('login') || hrefLower.includes('signin') ||
      hrefLower.includes('selectschool') || hrefLower.includes('changeschool') ||
      hrefLower.includes('parent') || hrefLower.includes('guardian') ||
      hrefLower.includes('children') || pageText.includes('اختر المدرسة') ||
      pageText.includes('اختيار المدرسة') || pageText.includes('تسجيل الدخول')
    );
    const isParentPortal = (
      pageText.includes('مدارس أبنائي') || pageText.includes('بيانات أبنائي') ||
      pageText.includes('تابع حضور أبنائك') || pageText.includes('تقديم عذر غياب') ||
      pageText.includes('حضور وغياب الأبناء')
    );
    return isAuthOrPicker || isParentPortal;
  }

  function isTeacherWorkspaceReady() {
    if (detectLoginOrSchoolPickerPage()) return false;
    const pageText = document.body ? (document.body.innerText || '') : '';
    const hasTeacherMenu = (
      pageText.includes('المقررات والمصادر') || pageText.includes('إدارة الحصص') ||
      pageText.includes('الجدول الأسبوعي للمعلم') || pageText.includes('قائمة الطلاب') ||
      pageText.includes('سجلات المتابعة اليومية')
    );
    return hasTeacherMenu || detectTimetablePageOnPage();
  }

  function detectTimetablePageOnPage() {
    const hrefLower = location.href.toLowerCase();
    const pathOnly = hrefLower.split('?')[0];
    if (pathOnly.includes('parent') || pathOnly.includes('children') || pathOnly.includes('guardian')) return false;
    const pageText = document.body ? (document.body.innerText || '') : '';
    const daysCount = ['الأحد', 'الاحد', 'الاثنين', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الاربعاء', 'الخميس'].filter(d => pageText.includes(d)).length;
    return daysCount >= 3 || pathOnly.includes('schedule') || pathOnly.includes('timetable');
  }

  function findTimetableContainer() {
    const daysKeywords = ['الأحد', 'الاحد', 'الإثنين', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الاربعاء', 'الخميس'];
    const tables = Array.from(document.querySelectorAll('table')).filter(t => !t.closest('#sa-v51-app'));
    for (const tbl of tables) {
      if (daysKeywords.filter(d => (tbl.innerText || '').includes(d)).length >= 2) {
        return tbl.closest('section, form, .card, .panel, .timetable, main') || tbl.parentElement?.parentElement || tbl.parentElement;
      }
    }
    return null;
  }

  function updateSyncStatusText(msg) {
    const el = document.getElementById('sa-sync-status-msg');
    if (el) { el.textContent = msg; el.style.display = msg ? 'block' : 'none'; }
  }

  function clickMadrasatiWeekArrow(direction) {
    const scope = findTimetableContainer();
    if (!scope) return false;
    const isPrev = direction === 'prev';
    const keywordMatches = isPrev ? ['الأسبوع السابق', 'الاسبوع السابق', 'السابق'] : ['الأسبوع التالي', 'الاسبوع التالي', 'التالي'];
    const isSafeWeekControl = (el) => {
      if (!el || el.closest('#sa-v51-app')) return false;
      if (el.closest('nav, aside, header, footer, .sidebar, .carousel, .slider, .banner, .swiper')) return false;
      if (!isElementVisible(el) || el.tagName === 'IMG') return false;
      return true;
    };
    const scopedCandidates = Array.from(scope.querySelectorAll('a, button, span[onclick], div[onclick]')).filter(isSafeWeekControl);
    let target = scopedCandidates.find(el => keywordMatches.some(k => `${getControlLabel(el)} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''}`.includes(k)));
    if (!target) {
      const periodEls = Array.from(scope.querySelectorAll('div, span, h3, h4, p, td, th')).filter(el => {
        if (el.closest('#sa-v51-app')) return false;
        const t = (el.innerText || '').trim();
        return t === 'الفترة' || (t.includes('144') && t.includes('-'));
      });
      for (const p of periodEls) {
        const container = p.parentElement?.parentElement || p.parentElement;
        if (!container) continue;
        const arrows = Array.from(container.querySelectorAll('a, button, [onclick]')).filter(isSafeWeekControl);
        if (arrows.length >= 2) { target = isPrev ? arrows[0] : arrows[arrows.length - 1]; break; }
      }
    }
    if (target) {
      isSyncingWeek = true;
      updateSyncStatusText('⏳ جاري سحب جدول الأسبوع من منصة مدرستي...');
      target.click();
      setTimeout(() => { scrapeFullScheduleFromPage(true); isSyncingWeek = false; updateSyncStatusText(''); }, 1500);
      setTimeout(() => { scrapeFullScheduleFromPage(true); }, 3000);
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
        updateSyncStatusText('تم تبديل عرض الأسبوع داخل الأداة. لتحديث حصصه اضغط السهم داخل الجدول الدراسي بالمنصة.');
      }
    } else {
      updateSyncStatusText('انتقل إلى صفحة «الجدول الدراسي» في المنصة ليتم سحب حصص هذا الأسبوع آلياً.');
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

  function findClickableTargetInCell(cell) {
    if (!cell) return null;
    const directLink = cell.querySelector('a[href], a[onclick], button, [onclick], [data-href]');
    if (directLink) return directLink;
    if (cell.tagName === 'A' || cell.hasAttribute('onclick')) return cell;
    return cell.firstElementChild || cell;
  }

  function openSlotInBackground(slot) {
    if (!slot) return false;
    if (slot.href && !slot.href.endsWith('#') && !slot.href.toLowerCase().startsWith('javascript:')) { window.location.href = slot.href; return true; }
    const liveCell = document.querySelector(`[data-sa-slot-key="${slot.id}"]`);
    if (liveCell) {
      const clickTarget = findClickableTargetInCell(liveCell);
      if (clickTarget) { triggerFullClick(clickTarget); return true; }
    }
    setStageState(PENDING_AUTO_OPEN_SLOT_KEY, slot.id);
    if (!detectTimetablePageOnPage()) { navigateToSchedulePage(); return true; }
    return false;
  }

  function scrapeFullScheduleFromPage(forceRender) {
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
          let subjectName = ALL_SAUDI_SUBJECTS.find(s => rawTxt.includes(s)) || '';
          let cleanedRest = rawTxt.replace(/لم يتم رصد الحضور/g, '').replace(/تم رصد الحضور/g, '').replace(/غير محضر(ة)?/g, '').replace(/محضر(ة)?/g, '').replace(gMatch ? gMatch[0] : '', '').replace(/[!•✓✔]/g, '').trim();
          let topicName = '';
          if (subjectName) topicName = cleanedRest.replace(subjectName, '').replace(/^[-–—:|\s]+/, '').trim();
          else subjectName = cleanedRest.slice(0, 35) || 'حصة دراسية';
          const slotId = `${getWeekCacheKey(currentWeekOffset)}_${dayName}_${periodOrder}_${subjectName}_${gradeName}_${sectionCode}`.replace(/\s+/g, '_');
          cell.setAttribute('data-sa-slot-key', slotId);
          const clickEl = findClickableTargetInCell(cell);
          const rawHref = (clickEl && clickEl.tagName === 'A') ? (clickEl.getAttribute('href') || '') : '';
          const safeHref = (rawHref && !rawHref.startsWith('#') && !rawHref.toLowerCase().startsWith('javascript:')) ? clickEl.href : '';
          extracted.push({ id: slotId, dayName, periodNum, periodOrder, subjectName, topicName: topicName.slice(0, 45), gradeName: gradeName || '—', sectionCode: sectionCode || '—', prepared: isPrepared, href: safeHref });
        });
      });
    }
    if (extracted.length > 0) {
      setStageState(AUTO_SYNC_REDIRECTED_KEY, null);
      const oldList = getCachedScheduleForOffset(currentWeekOffset);
      if (extracted.map(x => `${x.id}:${x.prepared ? 1 : 0}`).join('|') !== oldList.map(x => `${x.id}:${x.prepared ? 1 : 0}`).join('|') || forceRender) {
        saveScheduleForOffset(currentWeekOffset, extracted);
        renderScheduleDashboard(true);
        renderToolsDashboard();
      }
      const pendingSlotId = getStageState(PENDING_AUTO_OPEN_SLOT_KEY);
      if (pendingSlotId) {
        const pendingSlot = extracted.find(s => s.id === pendingSlotId);
        if (pendingSlot) { setStageState(PENDING_AUTO_OPEN_SLOT_KEY, null); setTimeout(() => openSlotInBackground(pendingSlot), 300); }
      }
    }
    return extracted;
  }

  function markSlotAsPreparedInCache(subjectName, gradeName, sectionCode) {
    const list = getCachedScheduleForOffset(currentWeekOffset);
    if (!list || list.length === 0) return;
    let changed = false;
    const currentId = getStageState(CURRENT_SLOT_ID_KEY);
    const updated = list.map(item => {
      if ((currentId && item.id === currentId) || (subjectName && subjectName !== '—' && item.subjectName.includes(subjectName) && gradeName && gradeName !== '—' && item.gradeName.includes(gradeName) && sectionCode && sectionCode !== '—' && item.sectionCode === sectionCode)) {
        changed = true; return { ...item, prepared: true };
      }
      return item;
    });
    if (changed) { saveScheduleForOffset(currentWeekOffset, updated); renderScheduleDashboard(true); renderToolsDashboard(); }
  }

  function setManualLock(val) { memoryManualLock = val; setStageState(MANUAL_LOCK_KEY, val); }
  function getManualLock() { return memoryManualLock || getStageState(MANUAL_LOCK_KEY); }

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
    if (tabName === 'schedule') {
      setAppPhase('SCHEDULE_VIEW');
      setStageState(CURRENT_SLOT_ID_KEY, null);
      renderScheduleDashboard(true);
    } else if (tabName === 'attendance') {
      // تبقى في رصد الحضور
    } else if (tabName === 'tools') {
      setAppPhase('TOOLS_BROWSING');
      renderToolsDashboard();
    }
  }

  function findMadrasatiLinkByKeywords(keywords, excludeKeywords) {
    const links = Array.from(document.querySelectorAll('a[href]')).filter(a => !a.closest('#sa-v51-app'));
    const ex = excludeKeywords || ['parent', 'children', 'guardian', 'family', 'أبنائ', 'الأبناء'];
    for (const a of links) {
      const txt = getControlLabel(a);
      const href = (a.getAttribute('href') || '').toLowerCase();
      if (!href || href === '#' || href.startsWith('javascript:')) continue;
      if (ex.some(e => href.includes(e) || txt.includes(e))) continue;
      if (keywords.some(k => txt.includes(k) || href.includes(k.toLowerCase()))) return a.href;
    }
    return null;
  }

  function openMadrasatiSection(keywords, sectionName) {
    setAppPhase('TOOLS_BROWSING');
    setManualLock('minimized');
    applyUiMode('minimized');
    const url = findMadrasatiLinkByKeywords(keywords);
    if (url) {
      window.location.href = url;
    } else {
      showErrorPopup(`لم يتم العثور على رابط «${sectionName}» في الصفحة الحالية.\nافتح القائمة العلوية في المنصة أو عد إلى الرئيسية ثم أعد المحاولة.`);
    }
  }

  function showErrorPopup(msg) {
    const existing = document.getElementById('sa-err-modal'); if (existing) existing.remove();
    const overlay = document.createElement('div');
    overlay.id = 'sa-err-modal';
    overlay.className = 'sa-overlay-modal';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl;font-family:Tahoma,sans-serif;';
    overlay.innerHTML = `
      <div style="background:${C_WHITE};border:3px solid ${C_RED_MAIN};border-radius:16px;padding:20px;max-width:340px;width:100%;text-align:center;">
        <div style="font-size:34px;margin-bottom:6px;">⚠️</div>
        <div style="font-size:16px;font-weight:bold;color:${C_RED_DARK};margin-bottom:8px;">تنبيه / تعذر التنفيذ</div>
        <div style="font-size:13px;color:${C_RED_DARK};line-height:1.6;margin-bottom:14px;white-space:pre-line;">${msg}</div>
        <button id="sa-err-close" type="button" style="background:${C_RED_MAIN};color:${C_WHITE};border:none;padding:9px 22px;border-radius:9px;font-weight:bold;cursor:pointer;width:100%;">حسناً</button>
      </div>
    `;
    document.body.appendChild(overlay);
    document.getElementById('sa-err-close').onclick = () => overlay.remove();
  }

  function renderToolsDashboard() {
    const progWrap = document.getElementById('sa-tools-progress-card');
    if (progWrap) {
      const weekList = getCachedScheduleForOffset(currentWeekOffset);
      const total = weekList.length;
      const done = weekList.filter(s => s.prepared).length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      progWrap.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:13px;font-weight:bold;color:${C_GREEN_DARK};">
          <span>الإنجاز الأسبوعي (${getWeekRangeLabel(currentWeekOffset)})</span>
          <span>${pct}% (${done}/${total})</span>
        </div>
        <div style="width:100%;height:10px;background:${C_GREEN_SOFT};border:1px solid ${C_GREEN_MAIN};border-radius:99px;overflow:hidden;">
          <div style="width:${pct}%;height:100%;background:${C_GREEN_MAIN};border-radius:99px;"></div>
        </div>
      `;
    }
  }

  function renderScheduleDashboard(force) {
    injectResponsiveStyles();
    const columnsWrap = document.getElementById('sa-week-columns-wrap');
    const stats = document.getElementById('sa-schedule-stats');
    const rangeLabelEl = document.getElementById('sa-period-range-text');
    const rangeTitleEl = document.getElementById('sa-period-title-text');
    const prevBtn = document.getElementById('sa-nav-prev-btn');
    const nextBtn = document.getElementById('sa-nav-next-btn');
    const todayBtn = document.getElementById('sa-go-current-week-btn');
    const weeklyBtn = document.getElementById('sa-view-weekly-btn');
    const dailyBtn = document.getElementById('sa-view-daily-btn');
    if (!columnsWrap || !stats) return;

    const weekList = getCachedScheduleForOffset(currentWeekOffset);
    const renderKey = `${detectCurrentSchoolKey()}|${currentWeekOffset}|${viewMode}|${selectedDayIdx}|${scheduleFilter}|` + weekList.map(s => `${s.id}:${s.prepared ? 1 : 0}`).join(',');
    if (!force && renderKey === lastScheduleRenderKey) return;
    lastScheduleRenderKey = renderKey;

    if (viewMode === 'daily') columnsWrap.classList.add('sa-daily-mode');
    else columnsWrap.classList.remove('sa-daily-mode');

    const datesMap = getWeekDatesMap(currentWeekOffset);
    const activeDayObj = WEEK_DAYS[selectedDayIdx] || WEEK_DAYS[0];
    if (rangeTitleEl && rangeLabelEl) {
      if (viewMode === 'daily') { rangeTitleEl.textContent = `اليوم (${activeDayObj.key})`; rangeLabelEl.textContent = datesMap[activeDayObj.key]; }
      else { rangeTitleEl.textContent = 'الفترة'; rangeLabelEl.textContent = getWeekRangeLabel(currentWeekOffset); }
    }
    if (prevBtn && nextBtn) {
      prevBtn.title = viewMode === 'daily' ? 'اليوم السابق' : 'الأسبوع السابق';
      nextBtn.title = viewMode === 'daily' ? 'اليوم التالي' : 'الأسبوع التالي';
    }
    if (todayBtn) todayBtn.style.display = (currentWeekOffset !== 0) ? 'inline-flex' : 'none';
    if (weeklyBtn && dailyBtn) {
      weeklyBtn.style.background = viewMode === 'weekly' ? C_GREEN_MAIN : C_WHITE;
      weeklyBtn.style.color = viewMode === 'weekly' ? C_WHITE : C_GREEN_DARK;
      weeklyBtn.style.border = `1px solid ${C_GREEN_MAIN}`;
      dailyBtn.style.background = viewMode === 'daily' ? C_GREEN_MAIN : C_WHITE;
      dailyBtn.style.color = viewMode === 'daily' ? C_WHITE : C_GREEN_DARK;
      dailyBtn.style.border = `1px solid ${C_GREEN_MAIN}`;
    }

    const total = weekList.length;
    const preparedCount = weekList.filter(s => s.prepared).length;
    const unpreparedCount = total - preparedCount;

    stats.innerHTML = `
      <span style="background:${C_WHITE};color:${C_GREEN_DARK};border:1px solid ${C_GREEN_MAIN};padding:3px 9px;border-radius:7px;font-weight:bold;font-size:11.5px;">الكل: ${total}</span>
      <span style="background:${C_GREEN_MAIN};color:${C_WHITE};padding:3px 9px;border-radius:7px;font-weight:bold;font-size:11.5px;">مُعدّة / مرصودة: ${preparedCount}</span>
      <span style="background:${C_RED_MAIN};color:${C_WHITE};padding:3px 9px;border-radius:7px;font-weight:bold;font-size:11.5px;">غير مكتملة: ${unpreparedCount}</span>
    `;

    const listToShow = scheduleFilter === 'unprepared' ? weekList.filter(s => !s.prepared) : weekList;
    const daysToRender = viewMode === 'daily' ? [activeDayObj] : WEEK_DAYS;

    if (total === 0) {
      columnsWrap.innerHTML = `<div style="grid-column:1 / -1;width:100%;text-align:center;color:${C_GREEN_DARK};padding:24px 14px;background:${C_WHITE};border:1.5px dashed ${C_GREEN_MAIN};border-radius:14px;line-height:1.8;font-size:13.5px;box-sizing:border-box;">جاري جلب جدول هذه المدرسة تلقائياً (${getWeekRangeLabel(currentWeekOffset)})...<br>إذا لم يظهر خلال لحظات اضغط زر <b>«سحب / تحديث الجدول»</b> بالأعلى.</div>`;
      return;
    }

    columnsWrap.innerHTML = daysToRender.map(dayObj => {
      const daySlots = listToShow.filter(s => normalizeDayName(s.dayName) === dayObj.key).sort((a, b) => (a.periodOrder || extractPeriodOrder(a.periodNum)) - (b.periodOrder || extractPeriodOrder(b.periodNum)));
      const headerDate = datesMap[dayObj.key] || '';
      const cardsHtml = daySlots.length === 0
        ? `<div style="text-align:center;color:${C_GREEN_DARK};font-size:11.5px;padding:12px 4px;border:1px dashed ${C_GREEN_MAIN};border-radius:9px;background:${C_WHITE};">لا توجد حصص</div>`
        : daySlots.map(slot => `
            <div style="background:${slot.prepared ? C_GREEN_SOFT : C_RED_SOFT};border:2px solid ${slot.prepared ? C_GREEN_MAIN : C_RED_MAIN};border-radius:9px;padding:7px;display:flex;flex-direction:column;gap:4px;box-sizing:border-box;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:3px;flex-wrap:wrap;">
                <span style="font-size:10px;font-weight:bold;color:${C_GREEN_DARK};background:${C_WHITE};padding:1px 4px;border-radius:4px;border:1px solid ${slot.prepared ? C_GREEN_MAIN : C_RED_BDR};">${slot.periodNum}<span style="font-size:8.5px;font-weight:600;margin-inline-start:4px;">${shortSlotDate(headerDate)}</span></span>
                <span style="font-size:9.5px;font-weight:bold;color:${C_WHITE};background:${slot.prepared ? C_GREEN_MAIN : C_RED_MAIN};padding:1px 5px;border-radius:99px;">${slot.prepared ? 'مكتملة' : 'تحتاج إجراء'}</span>
              </div>
              <div style="font-size:12.5px;font-weight:bold;color:${slot.prepared ? C_GREEN_DARK : C_RED_DARK};line-height:1.2;">${slot.subjectName}</div>
              <div style="font-size:10.5px;color:#1e293b;font-weight:600;">${slot.gradeName} • فصل ${slot.sectionCode}</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:2px;">
                <button class="sa-slot-lesson-btn" data-slot-id="${slot.id}" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:1.5px solid ${C_GREEN_MAIN};padding:5px 2px;border-radius:6px;font-size:10px;font-weight:bold;cursor:pointer;">📘 إعداد الدرس</button>
                <button class="sa-slot-att-btn" data-slot-id="${slot.id}" type="button" style="background:${slot.prepared ? C_GREEN_MAIN : C_RED_MAIN};color:${C_WHITE};border:none;padding:5px 2px;border-radius:6px;font-size:10px;font-weight:bold;cursor:pointer;">✅ رصد الحضور</button>
              </div>
            </div>`).join('');
      return `
        <div class="sa-day-column" style="background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_MAIN};border-radius:11px;padding:6px;display:flex;flex-direction:column;gap:5px;">
          <div style="background:${C_GREEN_MAIN};color:${C_WHITE};border-radius:7px;padding:5px 4px;text-align:center;">
            <div style="font-weight:bold;font-size:12.5px;">${dayObj.key}</div>
            <div style="font-size:10px;opacity:0.95;">${headerDate}</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:5px;">${cardsHtml}</div>
        </div>`;
    }).join('');

    // زر «إعداد الدرس» — يفتح صفحة الحصة مباشرة في وضع TOOLS_BROWSING مع المساعد السريع
    columnsWrap.querySelectorAll('.sa-slot-lesson-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const sid = btn.getAttribute('data-slot-id');
        const slot = weekList.find(s => s.id === sid);
        if (!slot) return;
        setStageState(CURRENT_SLOT_ID_KEY, slot.id);
        setStageState(CLICKED_SLOT_DATA_KEY, JSON.stringify({ subjectName: slot.subjectName, gradeName: slot.gradeName, sectionCode: slot.sectionCode, periodFromRow: slot.periodNum, dayName: slot.dayName, ts: Date.now() }));
        setAppPhase('TOOLS_BROWSING');
        setManualLock('minimized');
        applyUiMode('minimized');
        openSlotInBackground(slot);
      };
    });

    // زر «رصد الحضور» — يفتح تبويب رصد الحضور لجلب الطلاب
    columnsWrap.querySelectorAll('.sa-slot-att-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const sid = btn.getAttribute('data-slot-id');
        const slot = weekList.find(s => s.id === sid);
        if (!slot) return;
        setStageState(CURRENT_SLOT_ID_KEY, slot.id);
        setStageState(CLICKED_SLOT_DATA_KEY, JSON.stringify({ subjectName: slot.subjectName, gradeName: slot.gradeName, sectionCode: slot.sectionCode, periodFromRow: slot.periodNum, dayName: slot.dayName, ts: Date.now() }));
        setAppPhase('ATTENDING_SLOT');
        setManualLock('full');
        setStageState(ATTENDANCE_NAVIGATED_KEY, null);
        activeStudentsList = [];
        switchTab('attendance');
        openSlotInBackground(slot);
      };
    });
  }

  function navigateToSchedulePage() {
    if (!isTeacherWorkspaceReady()) return;
    setAppPhase('SCHEDULE_VIEW'); setManualLock('full');
    setStageState(CURRENT_SLOT_ID_KEY, null); setStageState(ATTENDANCE_NAVIGATED_KEY, null);
    const scheduleLink = Array.from(document.querySelectorAll('a[href]')).find(a => {
      if (a.closest('#sa-v51-app')) return false;
      const txt = getControlLabel(a); const href = (a.getAttribute('href') || '').toLowerCase();
      if (href.includes('parent') || href.includes('children') || href.includes('attendance') || href.includes('lesson')) return false;
      return (txt === 'الجدول الدراسي' || txt === 'الجدول المدرسي' || href.includes('/teacher/schedule') || href.includes('timetable'));
    });
    if (scheduleLink && scheduleLink.href) window.location.href = scheduleLink.href;
  }

  function showAttendanceStatusPopup(isSuccess, subDetail) {
    const existing = document.getElementById('sa-v51-result-toast'); if (existing) existing.remove();
    if (isSuccess) markSlotAsPreparedInCache(document.getElementById('sa-disp-subj')?.textContent || '', document.getElementById('sa-disp-grade')?.textContent || '', document.getElementById('sa-disp-sec')?.textContent || '');
    const overlay = document.createElement('div');
    overlay.id = 'sa-v51-result-toast';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,0.52);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Segoe UI,Tahoma,sans-serif;direction:rtl;';
    overlay.innerHTML = `
      <div style="background:${C_WHITE};border:3px solid ${isSuccess ? C_GREEN_MAIN : C_RED_MAIN};border-radius:18px;padding:22px;max-width:340px;width:100%;text-align:center;">
        <div style="font-size:40px;margin-bottom:8px;">${isSuccess ? '✅' : '❌'}</div>
        <div style="font-size:21px;font-weight:bold;color:${isSuccess ? C_GREEN_DARK : C_RED_DARK};margin-bottom:8px;">${isSuccess ? 'تم بنجاح' : 'فشل التنفيذ'}</div>
        <div style="font-size:14px;color:#334155;line-height:1.6;margin-bottom:16px;">${subDetail || ''}</div>
        <button id="sa-v51-close-toast-btn" type="button" style="background:${isSuccess ? C_GREEN_MAIN : C_RED_MAIN};color:${C_WHITE};border:none;padding:10px 24px;border-radius:10px;font-size:15px;font-weight:bold;cursor:pointer;width:100%;">إغلاق</button>
      </div>`;
    (document.body || document.documentElement).appendChild(overlay);
    document.getElementById('sa-v51-close-toast-btn').onclick = () => overlay.remove();
  }

  function applyUiMode(mode) {
    const app = document.getElementById('sa-v51-app');
    const miniCard = document.getElementById('sa-v51-mini-card');
    const fullWrap = document.getElementById('sa-v51-full-wrap');
    if (!app || !miniCard || !fullWrap) return;
    currentUiMode = mode; app.style.display = 'flex';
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

  function handleManualExpand(e) {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    const now = Date.now(); if (now - lastToggleTs < 350) return; lastToggleTs = now;
    setManualLock('full'); applyUiMode('full');
    const p = getAppPhase();
    if (p === 'TOOLS_BROWSING') switchTab('tools');
    else if (p === 'ATTENDING_SLOT') switchTab('attendance');
    else switchTab('schedule');
  }

  function handleManualMinimize(e) {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    const now = Date.now(); if (now - lastToggleTs < 350) return; lastToggleTs = now;
    setManualLock('minimized'); applyUiMode('minimized');
  }

  function buildAppUI() {
    try {
      injectResponsiveStyles();
      const targetRoot = document.body || document.documentElement;
      if (!targetRoot || document.getElementById('sa-v51-app')) return;

      const app = document.createElement('div');
      app.id = 'sa-v51-app';
      app.style.cssText = `position:fixed;bottom:12px;left:12px;z-index:2147483647;border-radius:14px;background:${C_GREEN_MAIN};border:2px solid ${C_WHITE};box-shadow:0 8px 24px rgba(0,0,0,0.32);font-family:Segoe UI,Tahoma,sans-serif;direction:rtl;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;`;

      app.innerHTML = `
        <div id="sa-v51-mini-card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;color:${C_WHITE};cursor:pointer;">
          <div style="line-height:1.2;">
            <div style="font-weight:bold;font-size:13.5px;white-space:nowrap;">أداة التحضير الذكي 53.3</div>
            <div style="font-size:10.5px;opacity:0.95;white-space:nowrap;">تصميم: عبد الرحمن الثقفي</div>
          </div>
          <button id="sa-expand-btn" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:none;padding:6px 12px;border-radius:8px;font-size:13.5px;font-weight:bold;cursor:pointer;">+ فتح</button>
        </div>

        <div id="sa-v51-full-wrap" style="display:none;flex-direction:column;width:100%;height:100%;background:${C_WHITE};">
          <div id="sa-v51-header" style="background:${C_GREEN_MAIN};color:${C_WHITE};padding:8px 14px;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
            <div>
              <div style="font-weight:bold;font-size:15.5px;">أداة التحضير الذكي الشاملة — 53.3</div>
              <div style="font-size:11px;opacity:0.95;">تصميم: عبد الرحمن الثقفي</div>
            </div>
            <button id="sa-min-toggle-btn" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:none;width:36px;height:36px;border-radius:9px;font-size:20px;font-weight:bold;cursor:pointer;">—</button>
          </div>

          <div id="sa-v51-tabs-row" style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;padding:7px 12px 4px;background:${C_GREEN_SOFT};flex-shrink:0;">
            <button id="sa-tab-schedule-btn" type="button" style="padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">جدول حصصي</button>
            <button id="sa-tab-att-btn" type="button" style="padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">رصد الحضور</button>
            <button id="sa-tab-tools-btn" type="button" style="padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">أدوات مدرستي</button>
          </div>

          <div id="sa-pane-schedule" style="display:flex;flex-direction:column;gap:7px;padding:5px 12px 10px;overflow-y:auto;flex:1;background:${C_WHITE};">
            <!-- شريط التنقل بين الأسابيع والأيام -->
            <div id="sa-period-card" style="background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_MAIN};border-radius:11px;padding:7px 12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;">
              <div style="display:inline-flex;align-items:center;justify-content:center;gap:12px;">
                <button id="sa-nav-prev-btn" type="button" style="background:${C_WHITE};border:1.5px solid ${C_GREEN_MAIN};color:${C_GREEN_DARK};width:34px;height:34px;border-radius:8px;font-size:20px;font-weight:bold;cursor:pointer;">›</button>
                <div style="text-align:center;min-width:165px;">
                  <div id="sa-period-title-text" style="font-size:12px;font-weight:bold;color:${C_GREEN_DARK};">الفترة</div>
                  <div id="sa-period-range-text" style="font-size:13.5px;font-weight:bold;color:${C_GREEN_MAIN};direction:ltr;margin-top:1px;">—</div>
                </div>
                <button id="sa-nav-next-btn" type="button" style="background:${C_WHITE};border:1.5px solid ${C_GREEN_MAIN};color:${C_GREEN_DARK};width:34px;height:34px;border-radius:8px;font-size:20px;font-weight:bold;cursor:pointer;">‹</button>
              </div>
              <button id="sa-go-current-week-btn" type="button" style="display:none;background:${C_WHITE};color:${C_GREEN_DARK};border:1px solid ${C_GREEN_MAIN};padding:2px 10px;border-radius:99px;font-size:11px;font-weight:bold;cursor:pointer;">↩ العودة للأسبوع الحالي</button>
            </div>
            <div id="sa-sync-status-msg" style="display:none;text-align:center;font-size:11.5px;font-weight:bold;color:${C_GREEN_DARK};background:${C_GREEN_SOFT};border:1px solid ${C_GREEN_MAIN};padding:5px 10px;border-radius:8px;"></div>

            <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
              <div id="sa-schedule-stats" style="display:flex;gap:4px;flex-wrap:wrap;"></div>
              <div style="display:flex;gap:4px;flex-wrap:wrap;">
                <button id="sa-view-weekly-btn" type="button" style="padding:4px 8px;border-radius:7px;font-size:11px;font-weight:bold;cursor:pointer;">أسبوعي</button>
                <button id="sa-view-daily-btn" type="button" style="padding:4px 8px;border-radius:7px;font-size:11px;font-weight:bold;cursor:pointer;">يومي</button>
                <button id="sa-filter-all" type="button" style="background:${C_GREEN_MAIN};color:${C_WHITE};border:none;padding:4px 8px;border-radius:7px;font-size:11px;font-weight:bold;cursor:pointer;">الكل</button>
                <button id="sa-filter-unprep" type="button" style="background:${C_RED_MAIN};color:${C_WHITE};border:none;padding:4px 8px;border-radius:7px;font-size:11px;font-weight:bold;cursor:pointer;">تحتاج إجراء</button>
              </div>
            </div>
            <button id="sa-sync-schedule-btn" type="button" style="width:100%;background:${C_GREEN_MAIN};color:${C_WHITE};border:none;padding:8px;border-radius:9px;font-weight:bold;font-size:13px;cursor:pointer;">🔄 سحب / تحديث الجدول من منصة مدرستي</button>
            <div id="sa-week-columns-wrap"></div>
          </div>

          <div id="sa-pane-attendance" style="display:none;flex-direction:column;gap:8px;padding:8px 12px 12px;overflow-y:auto;flex:1;background:${C_WHITE};">
            <div style="background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_MAIN};border-radius:10px;padding:8px 10px;text-align:center;font-size:13px;font-weight:bold;color:${C_GREEN_DARK};">
              ✅ كشف رصد حضور الطلاب (منفصل عن إعداد الدرس)
            </div>
            <div id="sa-students-list-box" style="flex:1;min-height:130px;overflow-y:auto;background:${C_WHITE};border:1.5px solid ${C_GREEN_MAIN};border-radius:12px;padding:8px;">
              <div style="text-align:center;color:${C_GREEN_DARK};padding:20px 12px;font-size:13.5px;">اضغط زر <b>«✅ رصد الحضور»</b> على أي حصة من جدولك لجلب قائمة الطلاب هنا.</div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">
              <div style="background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_MAIN};color:${C_GREEN_DARK};padding:7px;border-radius:10px;text-align:center;font-size:14px;font-weight:bold;">✅ الحاضرون: <span id="sa-present-num">0</span></div>
              <div style="background:${C_RED_SOFT};border:1.5px solid ${C_RED_MAIN};color:${C_RED_DARK};padding:7px;border-radius:10px;text-align:center;font-size:14px;font-weight:bold;">❌ الغائبون: <span id="sa-absent-num">0</span></div>
            </div>
          </div>

          <div id="sa-pane-tools" style="display:none;flex-direction:column;gap:8px;padding:8px 12px 16px;overflow-y:auto;flex:1;background:${C_WHITE};">
            <div id="sa-tools-progress-card" style="background:${C_WHITE};border:1.5px solid ${C_GREEN_MAIN};border-radius:12px;padding:10px 12px;"></div>
            <div class="sa-tools-section-title">المقررات والمصادر</div>
            <div class="sa-tools-grid">
              <button data-sec="pathways" class="sa-tool-tile sa-tile-green"><span class="sa-ico">🧭</span>المسارات التعليمية</button>
              <button data-sec="courses" class="sa-tool-tile sa-tile-white"><span class="sa-ico">📚</span>مقرراتي</button>
              <button data-sec="assignments" class="sa-tool-tile sa-tile-green"><span class="sa-ico">📝</span>الواجبات</button>
              <button data-sec="exams" class="sa-tool-tile sa-tile-white"><span class="sa-ico">📋</span>الاختبارات</button>
              <button data-sec="enrichments" class="sa-tool-tile sa-tile-green"><span class="sa-ico">💡</span>بنك الإثراءات</button>
              <button data-sec="schedule" class="sa-tool-tile sa-tile-white"><span class="sa-ico">📅</span>الجدول الدراسي</button>
              <button data-sec="activities" class="sa-tool-tile sa-tile-green"><span class="sa-ico">✅</span>الأنشطة والمهام</button>
              <button data-sec="qbank" class="sa-tool-tile sa-tile-white"><span class="sa-ico">❓</span>بنك الأسئلة</button>
              <button data-sec="extralessons" class="sa-tool-tile sa-tile-green"><span class="sa-ico">➕</span>الحصص الإضافية</button>
              <button data-sec="discussions" class="sa-tool-tile sa-tile-white"><span class="sa-ico">💭</span>لوحات النقاش</button>
              <button data-sec="sources" class="sa-tool-tile sa-tile-green"><span class="sa-ico">📖</span>المصادر التعليمية</button>
            </div>
            <div class="sa-tools-section-title">سجلات المتابعة اليومية</div>
            <div class="sa-tools-grid">
              <button data-sec="track_settings" class="sa-tool-tile sa-tile-white"><span class="sa-ico">⚙️</span>إعدادات المتابعة</button>
              <button data-sec="track_classes" class="sa-tool-tile sa-tile-green"><span class="sa-ico">📒</span>سجلات متابعة الفصول</button>
              <button data-sec="final_grades" class="sa-tool-tile sa-tile-white"><span class="sa-ico">🎓</span>سجل الدرجات النهائي</button>
              <button data-sec="student_alerts" class="sa-tool-tile sa-tile-green"><span class="sa-ico">🔔</span>إشعارات الطلاب</button>
            </div>
            <div class="sa-tools-section-title">التقارير والإحصائيات</div>
            <div class="sa-tools-grid">
              <button data-sec="teacher_reports" class="sa-tool-tile sa-tile-green"><span class="sa-ico">📊</span>تقارير المعلم</button>
              <button data-sec="student_reports" class="sa-tool-tile sa-tile-white"><span class="sa-ico">📈</span>تقارير الطلاب</button>
            </div>
            <div class="sa-tools-section-title">التواصل المجتمعي وأقسام المنصة</div>
            <div class="sa-tools-grid">
              <button data-sec="messages" class="sa-tool-tile sa-tile-white"><span class="sa-ico">✉️</span>الرسائل</button>
              <button data-sec="meetings" class="sa-tool-tile sa-tile-green"><span class="sa-ico">👥</span>اللقاءات</button>
              <button data-sec="announcements" class="sa-tool-tile sa-tile-white"><span class="sa-ico">📢</span>الإعلانات</button>
              <button data-sec="inquiries" class="sa-tool-tile sa-tile-green"><span class="sa-ico">❓</span>استفسارات الطلاب</button>
              <button data-sec="students_list" class="sa-tool-tile sa-tile-white"><span class="sa-ico">🧑‍🎓</span>قائمة الطلاب</button>
              <button data-sec="calendar" class="sa-tool-tile sa-tile-green"><span class="sa-ico">🗓️</span>التقويم</button>
              <button data-sec="tickets" class="sa-tool-tile sa-tile-white"><span class="sa-ico">🛠️</span>البلاغات</button>
            </div>
          </div>
        </div>
      `;

      targetRoot.appendChild(app);

      ['pointerup', 'touchend', 'click'].forEach(evName => {
        document.getElementById('sa-v51-mini-card').addEventListener(evName, handleManualExpand);
        document.getElementById('sa-expand-btn').addEventListener(evName, handleManualExpand);
        document.getElementById('sa-min-toggle-btn').addEventListener(evName, handleManualMinimize);
      });

      document.getElementById('sa-tab-schedule-btn').onclick = () => switchTab('schedule');
      document.getElementById('sa-tab-att-btn').onclick = () => switchTab('attendance');
      document.getElementById('sa-tab-tools-btn').onclick = () => switchTab('tools');

      // ربط أزرار التنقل بين الأسابيع والأيام
      document.getElementById('sa-nav-prev-btn').onclick = () => { if (viewMode === 'daily') shiftDay(-1); else shiftWeek(-1); };
      document.getElementById('sa-nav-next-btn').onclick = () => { if (viewMode === 'daily') shiftDay(1); else shiftWeek(1); };
      document.getElementById('sa-go-current-week-btn').onclick = () => { currentWeekOffset = 0; setStageState(WEEK_OFFSET_KEY, '0'); updateSyncStatusText(''); renderScheduleDashboard(true); };
      document.getElementById('sa-view-weekly-btn').onclick = () => { viewMode = 'weekly'; setStageState(VIEW_MODE_KEY, 'weekly'); renderScheduleDashboard(true); };
      document.getElementById('sa-view-daily-btn').onclick = () => { viewMode = 'daily'; setStageState(VIEW_MODE_KEY, 'daily'); renderScheduleDashboard(true); };

      document.getElementById('sa-filter-all').onclick = () => { scheduleFilter = 'all'; renderScheduleDashboard(true); };
      document.getElementById('sa-filter-unprep').onclick = () => { scheduleFilter = 'unprepared'; renderScheduleDashboard(true); };
      document.getElementById('sa-sync-schedule-btn').onclick = () => {
        if (detectTimetablePageOnPage()) scrapeFullScheduleFromPage(true);
        else navigateToSchedulePage();
      };

      const SECTION_MAP = {
        pathways: [['المسارات التعليمية', 'pathway'], 'المسارات التعليمية'],
        courses: [['مقرراتي', 'المقررات', 'course'], 'مقرراتي'],
        assignments: [['الواجبات', 'assignment'], 'الواجبات'],
        exams: [['الاختبارات', 'exam', 'quiz'], 'الاختبارات'],
        enrichments: [['بنك الإثراءات', 'الإثراءات', 'enrichment'], 'بنك الإثراءات'],
        schedule: [['الجدول الدراسي', 'timetable', 'schedule'], 'الجدول الدراسي'],
        activities: [['الأنشطة', 'المهام الأدائية', 'activity'], 'الأنشطة والمهام الأدائية'],
        qbank: [['بنك الاسئلة', 'بنك الأسئلة', 'questionbank'], 'بنك الأسئلة'],
        extralessons: [['الحصص الإضافية', 'extralesson'], 'الحصص الإضافية'],
        discussions: [['لوحات النقاش', 'discussion'], 'لوحات النقاش'],
        sources: [['المصادر التعليمية', 'resource'], 'المصادر التعليمية'],
        track_settings: [['إعدادات سجلات المتابعة', 'إعدادات المتابعة'], 'إعدادات سجلات المتابعة'],
        track_classes: [['سجلات متابعة الفصول', 'متابعة الفصول'], 'سجلات متابعة الفصول'],
        final_grades: [['سجل الدرجات النهائي', 'الدرجات النهائي'], 'سجل الدرجات النهائي'],
        student_alerts: [['اشعارات الطلاب', 'إشعارات الطلاب'], 'إشعارات الطلاب'],
        teacher_reports: [['تقارير المعلم', 'التقارير والإحصائيات'], 'تقارير المعلم'],
        student_reports: [['تقارير الطلاب'], 'تقارير الطلاب'],
        messages: [['الرسائل', 'message'], 'الرسائل'],
        meetings: [['اللقاءات', 'meeting'], 'اللقاءات'],
        announcements: [['الإعلانات', 'announcement'], 'الإعلانات'],
        inquiries: [['استفسارات الطلاب', 'inquiry'], 'استفسارات الطلاب'],
        students_list: [['قائمة الطلاب', 'student'], 'قائمة الطلاب'],
        calendar: [['التقويم', 'calendar'], 'التقويم'],
        tickets: [['البلاغات', 'ticket'], 'البلاغات']
      };

      document.querySelectorAll('#sa-pane-tools [data-sec]').forEach(btn => {
        btn.onclick = () => {
          const entry = SECTION_MAP[btn.getAttribute('data-sec')];
          if (entry) {
            if (btn.getAttribute('data-sec') === 'schedule') {
              setAppPhase('SCHEDULE_VIEW');
              setManualLock('full');
              applyUiMode('full');
              switchTab('schedule');
              navigateToSchedulePage();
            } else {
              openMadrasatiSection(entry[0], entry[1]);
            }
          }
        };
      });

      evaluateCurrentStageAndMode(false);
    } catch (err) { console.error('[SmartAttendance 53.3] buildAppUI error:', err); }
  }

  function evaluateCurrentStageAndMode(forceScan) {
    try {
      if (!document.getElementById('sa-v51-app')) buildAppUI();
      updateLessonPrepAssistantBar();

      if (detectLoginOrSchoolPickerPage() || !isTeacherWorkspaceReady()) {
        if (schoolOpenTimer) { clearTimeout(schoolOpenTimer); schoolOpenTimer = null; }
        setAppPhase('IDLE_LOGIN'); setManualLock(null);
        setStageState(LAST_SCHOOL_KEY, ''); lastObservedSchoolKey = '';
        if (currentUiMode !== 'minimized') applyUiMode('minimized');
        return;
      }

      const currentSchoolKey = detectCurrentSchoolKey();
      if (currentSchoolKey && lastObservedSchoolKey && currentSchoolKey !== lastObservedSchoolKey) {
        lastObservedSchoolKey = currentSchoolKey;
        setStageState(LAST_SCHOOL_KEY, currentSchoolKey);
        clearCurrentWeekDisplayAndRescrape();
      } else if (currentSchoolKey && !lastObservedSchoolKey) {
        lastObservedSchoolKey = currentSchoolKey;
        setStageState(LAST_SCHOOL_KEY, currentSchoolKey);
      }

      let phase = getAppPhase();

      if (phase === 'TOOLS_BROWSING') {
        const manualLock = getManualLock();
        if (manualLock === 'minimized' && currentUiMode !== 'minimized') applyUiMode('minimized');
        else if (manualLock === 'full' && currentUiMode !== 'full') applyUiMode('full');
        return;
      }

      if (phase === 'IDLE_LOGIN') {
        if (currentUiMode !== 'minimized') applyUiMode('minimized');
        if (!schoolOpenTimer) {
          schoolOpenTimer = setTimeout(() => {
            schoolOpenTimer = null; if (!isTeacherWorkspaceReady()) return;
            setAppPhase('SCHEDULE_VIEW'); setManualLock('full'); applyUiMode('full'); switchTab('schedule');
            if (detectTimetablePageOnPage()) scrapeFullScheduleFromPage(true);
            else if (!getStageState(AUTO_SYNC_REDIRECTED_KEY)) { setStageState(AUTO_SYNC_REDIRECTED_KEY, '1'); navigateToSchedulePage(); }
          }, 900);
        }
        return;
      }

      const manualLock = getManualLock();
      if (manualLock === 'minimized' && currentUiMode !== 'minimized') applyUiMode('minimized');
      else if (manualLock === 'full' && currentUiMode !== 'full') applyUiMode('full');

      if (phase === 'SCHEDULE_VIEW') {
        if (detectTimetablePageOnPage() && !isSyncingWeek) scrapeFullScheduleFromPage(false);
        return;
      }
    } catch (e) {}
  }

  buildAppUI();
  setTimeout(buildAppUI, 250);
  setTimeout(buildAppUI, 900);
  document.addEventListener('DOMContentLoaded', () => { buildAppUI(); evaluateCurrentStageAndMode(false); });
  window.addEventListener('load', () => { buildAppUI(); evaluateCurrentStageAndMode(false); });
  setInterval(() => { buildAppUI(); evaluateCurrentStageAndMode(false); }, 450);
})();
