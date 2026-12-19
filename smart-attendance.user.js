// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      54.1
// @description  الإصدار 54.1 الكامل: إرجاع جميع التبويبات والأدوات والأيقونات (جدول حصصي، رصد الحضور، أدوات مدرستي، الإطارات) + التنقل بين الأسابيع + حماية تطابق التاريخ + محرك التحضير الآلي الفعلي لحصة واحدة مع شريط انتظار.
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

  if (window.__SA_54_1_LOADED__) return;
  window.__SA_54_1_LOADED__ = true;

  const IS_TOP = (window.top === window.self);
  if (IS_TOP) console.log('[SmartAttendance 54.1] Started on:', location.href);

  // الألوان الرسمية المعتمدة (الأخضر والأبيض + الأحمر للحالات غير المكتملة/الخطأ/الغياب)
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

  const sleep = (ms) => new Promise(res => setTimeout(res, ms));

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
    return rect.width > 8 && rect.height > 8;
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
      @media (max-width: 960px) { #sa-week-columns-wrap:not(.sa-daily-mode) { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; } }
      @media (max-width: 680px) { #sa-week-columns-wrap:not(.sa-daily-mode) { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; } }
      @media (max-width: 440px) { #sa-week-columns-wrap:not(.sa-daily-mode) { grid-template-columns: 1fr !important; } }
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
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // =========================================================================
  // 1. دوال رصد الطلاب والإطارات (iframes)
  // =========================================================================
  function findAttendanceButtonInDoc(doc) {
    if (!doc) return null;
    const allowedPhrases = ['الحضور والتحفيز', 'رصد الغياب', 'رصد الحضور', 'تحضير الطلاب', 'تسجيل الحضور', 'غياب الطلاب'];
    const interactiveEls = Array.from(doc.querySelectorAll('a, button, input[type="button"], input[type="submit"], [role="button"], [role="tab"], [onclick]')).filter(el => {
      if (el.closest && (el.closest('#sa-v51-app') || el.closest('#sa-lesson-agent'))) return false;
      if (el.closest && el.closest('nav, aside, header, footer, .sidebar, .main-menu, .navbar, [role="navigation"]')) return false;
      const txt = getControlLabel(el);
      const href = (el.getAttribute && el.getAttribute('href') ? el.getAttribute('href') : '').toLowerCase();
      if (txt && txt.length <= 50) {
        if (txt.includes('تقرير') || txt.includes('إحصائيات') || txt.includes('الجدول') || txt.includes('أبنائ') || txt.includes('طباعة')) return false;
        if (allowedPhrases.some(p => txt === p || txt.includes(p))) return true;
      }
      if (href && (href.includes('lessonattendance') || href.includes('studentattendance') || href.includes('attendance')) && !href.includes('report')) return true;
      return false;
    });
    return interactiveEls[0] || null;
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
    if (text.includes('اسم الطالب') && (text.includes('الحضور') || text.includes('الإجراءات'))) return false;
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
    if (window.saFrameAgentV54) return;
    window.saFrameAgentV54 = true;
    function scanFrameStudents(forceSend) {
      try {
        const collected = collectStudentsFromDocument(document, true);
        const list = [];
        collected.forEach((item, idx) => { item.rowEl.setAttribute('data-sa-idx', String(idx)); list.push({ idx, name: item.name }); });
        if (list.length > 0) window.top.postMessage({ type: 'SA_V51_STUDENTS', students: list, force: Boolean(forceSend) }, '*');
      } catch (e) {}
    }
    window.addEventListener('message', (ev) => {
      try {
        if (!ev.data || typeof ev.data !== 'object') return;
        if (ev.data.type === 'SA_V51_FORCE_SCAN') scanFrameStudents(true);
        else if (ev.data.type === 'SA_V51_CLICK_ATT_BTN') { const t = findAttendanceButtonInDoc(document); if (t) triggerFullClick(t); }
        else if (ev.data.type === 'SA_V51_SET_STATE') { const r = document.querySelector(`[data-sa-idx="${ev.data.idx}"]`); if (r) applyDomRowState(r, ev.data.present); }
      } catch (e) {}
    });
    setInterval(() => scanFrameStudents(false), 500);
    return;
  }

  // =========================================================================
  // 2. محرك التحضير الآلي لحصة واحدة (Autonomous Lesson Pipeline)
  // =========================================================================
  let isPipelineRunning = false;

  function isLessonSetupPage() {
    const txt = document.body ? (document.body.innerText || '') : '';
    return (
      txt.includes('إعداد الدرس') ||
      txt.includes('تعديل محتويات الدرس') ||
      txt.includes('ربط الدرس بالمحتوى') ||
      txt.includes('المسار التعليمي للحصة') ||
      txt.includes('استراتيجيات التعلم')
    );
  }

  function setPipelineProgress(pct, msg, isError = false) {
    const bar = document.getElementById('sa-auto-progress-fill');
    const txt = document.getElementById('sa-auto-progress-text');
    if (bar) { bar.style.width = `${pct}%`; bar.style.background = isError ? C_RED_MAIN : C_GREEN_MAIN; }
    if (txt) { txt.textContent = msg; txt.style.color = isError ? C_RED_DARK : C_GREEN_DARK; }
  }

  function getVisiblePageSelects() {
    return Array.from(document.querySelectorAll('select')).filter(s =>
      !s.closest('#sa-v51-app') && !s.closest('#sa-lesson-agent') && isElementVisible(s)
    );
  }

  function selectFirstValidOption(sel) {
    if (!sel || sel.options.length <= 1) return false;
    if (sel.selectedIndex > 0 && sel.value && sel.value !== '0' && sel.value !== '-1') return true;
    const validIdx = Array.from(sel.options).findIndex((o, i) => i > 0 && o.value && o.value !== '0' && o.value !== '-1' && !o.disabled);
    if (validIdx > 0) {
      sel.selectedIndex = validIdx;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    return false;
  }

  function clickRadioByKeywords(keywords) {
    const candidates = Array.from(document.querySelectorAll('label, span, div, li, button')).filter(el => {
      if (el.closest('#sa-v51-app') || el.closest('#sa-lesson-agent') || !isElementVisible(el)) return false;
      const t = (el.innerText || '').trim();
      return t.length > 0 && t.length <= 60 && keywords.some(k => t.includes(k));
    });
    if (candidates.length > 0) {
      const target = candidates[candidates.length - 1];
      const radio = target.querySelector('input[type="radio"]') || target.parentElement?.querySelector('input[type="radio"]');
      if (radio) { radio.checked = true; radio.dispatchEvent(new Event('change', { bubbles: true })); radio.click(); }
      else target.click();
      return true;
    }
    return false;
  }

  function clickCheckboxesByGroup(groupKeywords, maxPick = 2) {
    const matchingBox = Array.from(document.querySelectorAll('div, section, fieldset, .card, .form-group')).find(c => {
      if (c.closest('#sa-v51-app') || c.closest('#sa-lesson-agent')) return false;
      const t = (c.innerText || '').trim();
      return groupKeywords.some(k => t.includes(k)) && c.querySelectorAll('input[type="checkbox"]').length > 0;
    });
    if (!matchingBox) return 0;
    const boxes = Array.from(matchingBox.querySelectorAll('input[type="checkbox"]')).filter(cb => !cb.disabled && !cb.checked);
    let picked = 0;
    for (const cb of boxes) {
      if (picked >= maxPick) break;
      cb.click(); cb.checked = true; cb.dispatchEvent(new Event('change', { bubbles: true }));
      picked++;
    }
    return picked;
  }

  function fillEmptyLessonTextareas() {
    const areas = Array.from(document.querySelectorAll('textarea')).filter(ta =>
      !ta.closest('#sa-v51-app') && !ta.closest('#sa-lesson-agent') && isElementVisible(ta) && !ta.value.trim()
    );
    let filled = 0;
    areas.forEach(ta => {
      const label = (ta.closest('.form-group, div')?.innerText || '').trim();
      if (label.includes('مفردات') || label.includes('المصطلحات')) ta.value = 'المفاهيم الأساسية والمهارات التطبيقية للدرس حسب المقرر المعتمد.';
      else if (label.includes('إغلاق') || label.includes('التقويم') || label.includes('الخاتمة')) ta.value = 'مراجعة النقاط الرئيسة للدرس وطرح سؤال تقويمي سريع للتأكد من تحقق الأهداف.';
      else if (label.includes('تهيئة') || label.includes('تمهيد')) ta.value = 'ربط الدرس بالخبرات السابقة للطلاب وطرح سؤال استفتاحي مثير للتفكير.';
      else ta.value = 'تنفيذ أنشطة الدرس الأساسية وتفعيل مشاركة الطلاب بما يحقق نواتج التعلم.';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.dispatchEvent(new Event('change', { bubbles: true }));
      filled++;
    });
    return filled;
  }

  function findActionBtnByKeywords(keywords) {
    return Array.from(document.querySelectorAll('button, a, input[type="submit"], input[type="button"]')).find(el => {
      if (el.closest('#sa-v51-app') || el.closest('#sa-lesson-agent') || !isElementVisible(el)) return false;
      const t = getControlLabel(el);
      return keywords.some(k => t === k || t.includes(k));
    }) || null;
  }

  async function runAutonomousLessonPipeline() {
    if (isPipelineRunning) return;
    isPipelineRunning = true;
    const autoSave = Boolean(document.getElementById('sa-auto-save-chk')?.checked);
    const chosenMode = document.getElementById('sa-auto-mode-sel')?.value || 'افتراضي متزامن';
    try {
      setPipelineProgress(10, '⏳ المرحلة 1/5: فحص المسار والوحدة والدرس داخل المنصة...');
      await sleep(300);
      let selects = getVisiblePageSelects();
      for (let i = 0; i < selects.length; i++) {
        selects = getVisiblePageSelects();
        if (selects[i]) { selectFirstValidOption(selects[i]); await sleep(650); }
      }
      setPipelineProgress(35, '⏳ المرحلة 2/5: تحديد نوع الحصة ونمط التعليم...');
      clickRadioByKeywords(['درس']);
      await sleep(250);
      clickRadioByKeywords([chosenMode]);
      await sleep(350);
      const nextBtn = findActionBtnByKeywords(['التالي']);
      if (nextBtn) {
        setPipelineProgress(50, '⏳ المرحلة 3/5: الانتقال للخطوة الثانية (المحتوى والاستراتيجيات)...');
        nextBtn.click();
        await sleep(1600);
      }
      setPipelineProgress(70, '⏳ المرحلة 4/5: اختيار الاستراتيجيات والوسائل ومهارات التفكير آلياً...');
      const sCount = clickCheckboxesByGroup(['استراتيجيات', 'الاستراتيجيات'], 3);
      await sleep(250);
      const tCount = clickCheckboxesByGroup(['الوسائل', 'الوسيلة'], 2);
      await sleep(250);
      const mCount = clickCheckboxesByGroup(['مهارات التفكير', 'التفكير'], 2);
      await sleep(250);
      const fCount = fillEmptyLessonTextareas();
      setPipelineProgress(88, `✅ تم تجهيز المحتوى آلياً (${sCount} استراتيجيات • ${tCount} وسائل • ${mCount} مهارات • ${fCount} حقول نصية).`);
      await sleep(450);
      if (autoSave) {
        const saveBtn = findActionBtnByKeywords(['حفظ وإنهاء', 'حفظ ومتابعة', 'حفظ الدرس', 'حفظ']);
        if (saveBtn) { saveBtn.click(); setPipelineProgress(100, '🎉 تم التحضير الآلي وحفظ الدرس بنجاح!'); }
        else setPipelineProgress(95, '⚠️ اكتملت التعبئة الآلية! اضغط زر «حفظ وإنهاء» في الصفحة لتأكيد الحفظ.');
      } else {
        setPipelineProgress(100, '🎉 اكتملت التعبئة الآلية! راجع الاختيارات ثم اضغط «حفظ وإنهاء» في المنصة.');
      }
    } catch (e) {
      setPipelineProgress(100, '❌ حدث خطأ أثناء الأتمتة. راجع الحقول الظاهرة في الصفحة.', true);
    } finally {
      isPipelineRunning = false;
    }
  }

  function updateLessonAgentBar() {
    const existing = document.getElementById('sa-lesson-agent');
    if (!isLessonSetupPage()) { if (existing) existing.remove(); return; }
    if (existing) return;
    const bar = document.createElement('div');
    bar.id = 'sa-lesson-agent';
    bar.style.cssText = `position:fixed;bottom:70px;left:50%;transform:translateX(-50%);z-index:2147483646;background:${C_WHITE};border:2.5px solid ${C_GREEN_MAIN};border-radius:15px;padding:12px 15px;box-shadow:0 14px 36px rgba(10,104,71,0.28);direction:rtl;font-family:Segoe UI,Tahoma,sans-serif;display:flex;flex-direction:column;gap:8px;max-width:95vw;width:540px;box-sizing:border-box;`;
    bar.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div style="font-size:13.5px;font-weight:bold;color:${C_GREEN_DARK};">🤖 الوكيل الذكي — التحضير الآلي لحصة واحدة</div>
        <button type="button" id="sa-agent-close" style="background:${C_WHITE};color:${C_GREEN_DARK};border:1px solid ${C_GREEN_MAIN};border-radius:6px;padding:2px 8px;font-size:11px;font-weight:bold;cursor:pointer;">إخفاء ✕</button>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;color:${C_GREEN_DARK};">
        <label style="font-weight:bold;">نمط التعليم:</label>
        <select id="sa-auto-mode-sel" style="padding:4px 8px;border:1.5px solid ${C_GREEN_MAIN};border-radius:7px;font-size:12px;color:${C_GREEN_DARK};background:${C_WHITE};">
          <option value="افتراضي متزامن">افتراضي متزامن</option>
          <option value="افتراضي غير متزامن">افتراضي غير متزامن</option>
          <option value="معياري">معياري</option>
        </select>
        <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;font-weight:600;">
          <input type="checkbox" id="sa-auto-save-chk"> حفظ وإنهاء تلقائي
        </label>
      </div>
      <button type="button" id="sa-start-auto-pipeline-btn" style="width:100%;background:${C_GREEN_MAIN};color:${C_WHITE};border:none;border-radius:10px;padding:10px;font-size:13.5px;font-weight:bold;cursor:pointer;">⚡ ابدأ التحضير الآلي لهذه الحصة الآن</button>
      <div style="width:100%;height:10px;background:${C_GREEN_SOFT};border:1px solid ${C_GREEN_BDR};border-radius:99px;overflow:hidden;">
        <div id="sa-auto-progress-fill" style="width:0%;height:100%;background:${C_GREEN_MAIN};transition:width 0.3s ease;"></div>
      </div>
      <div id="sa-auto-progress-text" style="font-size:11.5px;font-weight:bold;color:${C_GREEN_DARK};text-align:center;">جاهز — اضغط الزر أعلاه لتعبئة المسار والدرس والاستراتيجيات والوسائل آلياً.</div>
    `;
    (document.body || document.documentElement).appendChild(bar);
    document.getElementById('sa-agent-close').onclick = () => bar.remove();
    document.getElementById('sa-start-auto-pipeline-btn').onclick = () => runAutonomousLessonPipeline();
  }

  // =========================================================================
  // 3. إدارة الحالة والتبويبات الثلاثة (جدول حصصي + رصد الحضور + أدوات مدرستي)
  // =========================================================================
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
  const WEEKS_CACHE_KEY = 'sa_v51_weeks_cache_map_v2';
  const WEEK_OFFSET_KEY = 'sa_v51_week_offset';
  const VIEW_MODE_KEY = 'sa_v51_view_mode';
  const SELECTED_DAY_IDX_KEY = 'sa_v51_selected_day_idx';
  const MANUAL_LOCK_KEY = 'sa_v51_manual_lock';
  const CURRENT_SLOT_ID_KEY = 'sa_v51_current_slot_id';

  let activeStudentsList = [];
  let weeksCacheMap = safeJsonParse(getStageState(WEEKS_CACHE_KEY), {});
  let currentWeekOffset = Number(getStageState(WEEK_OFFSET_KEY) || '0');
  let viewMode = getStageState(VIEW_MODE_KEY) || 'weekly';
  let selectedDayIdx = Number(getStageState(SELECTED_DAY_IDX_KEY) || String(Math.min(4, Math.max(0, new Date().getDay()))));
  let scheduleFilter = 'all';
  let lastScheduleRenderKey = '';
  let lastToggleTs = 0;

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

  function isCurrentPageMatchingWeekOffset(offset) {
    const dates = getWeekDatesMap(offset);
    const pageText = document.body ? (document.body.innerText || '') : '';
    return pageText.includes(dates['الأحد']) || pageText.includes(dates['الخميس']);
  }

  function findClickableTargetInCell(cell) {
    if (!cell) return null;
    const directLink = cell.querySelector('a[href], a[onclick], button, [onclick], [data-href]');
    return directLink || cell.firstElementChild || cell;
  }

  function openSlotSafe(slot) {
    if (!slot) return;
    if (slot.href && !slot.href.endsWith('#') && !slot.href.toLowerCase().startsWith('javascript:')) {
      window.location.href = slot.href;
      return;
    }
    const liveCell = document.querySelector(`[data-sa-slot-key="${slot.id}"]`);
    if (liveCell) triggerFullClick(findClickableTargetInCell(liveCell));
    else showErrorPopup('انتقل أولاً لنفس الأسبوع داخل صفحة «الجدول الدراسي» في منصة مدرستي، ثم اضغط «سحب / تحديث الجدول» حتى لا تفتح حصة أسبوع آخر.');
  }

  function scrapeFullScheduleFromPage() {
    if (!detectTimetablePageOnPage()) return [];
    if (!isCurrentPageMatchingWeekOffset(currentWeekOffset)) {
      updateSyncStatusText('⚠️ تنبيه: الأسبوع المعروض داخل الأداة يختلف عن الأسبوع المفتوح في المنصة. اضغط سهم الأسبوع داخل جدول مدرستي ثم اضغط «سحب / تحديث».');
      return [];
    }
    const tables = Array.from(document.querySelectorAll('table')).filter(t => !t.closest('#sa-v51-app'));
    const daysKeywords = ['الأحد', 'الاحد', 'الإثنين', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الاربعاء', 'الخميس'];
    const extracted = [];
    for (const tbl of tables) {
      if (daysKeywords.filter(d => (tbl.innerText || '').includes(d)).length < 2) continue;
      const headers = Array.from(tbl.querySelectorAll('thead th, thead td, tr:first-child th, tr:first-child td')).map(h => (h.innerText || '').trim().replace(/\s+/g, ' '));
      tbl.querySelectorAll('tbody tr, tr').forEach((tr, rIdx) => {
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
          const dayName = normalizeDayName(isRowDay ? rowLabel : (headers[cIdx] || ''));
          const periodNum = isRowDay ? (headers[cIdx] || `الحصة ${cIdx}`) : rowLabel;
          const periodOrder = extractPeriodOrder(periodNum);
          const gMatch = rawTxt.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)/);
          const isUnprepared = rawTxt.includes('لم يتم رصد') || rawTxt.includes('غير محضر') || rawTxt.includes('لم يرصد') || Boolean(cell.querySelector('.text-danger, .bg-danger, .badge-danger, [style*="red"], [style*="dc2626"], [style*="ef4444"]'));
          const isPrepared = !isUnprepared && (rawTxt.includes('تم رصد') || rawTxt.includes('محضرة') || rawTxt.includes('تم التحضير') || Boolean(cell.querySelector('.text-success, .bg-success, .badge-success, [style*="green"], [style*="10b981"]')));
          const subjectName = ALL_SAUDI_SUBJECTS.find(s => rawTxt.includes(s)) || rawTxt.slice(0, 30);
          const slotId = `${getWeekCacheKey(currentWeekOffset)}_${dayName}_${periodOrder}_${subjectName}_${gMatch ? gMatch[1] : ''}_${gMatch ? gMatch[2] : ''}`.replace(/\s+/g, '_');
          cell.setAttribute('data-sa-slot-key', slotId);
          const clickEl = findClickableTargetInCell(cell);
          const rawHref = (clickEl && clickEl.tagName === 'A') ? (clickEl.getAttribute('href') || '') : '';
          const safeHref = (rawHref && !rawHref.startsWith('#') && !rawHref.toLowerCase().startsWith('javascript:')) ? clickEl.href : '';
          extracted.push({ id: slotId, dayName, periodNum, periodOrder, subjectName, gradeName: gMatch ? gMatch[1].trim() : '—', sectionCode: gMatch ? gMatch[2].trim() : '—', prepared: isPrepared, href: safeHref });
        });
      });
    }
    if (extracted.length > 0) {
      updateSyncStatusText('');
      saveScheduleForOffset(currentWeekOffset, extracted);
      renderScheduleDashboard(true);
      renderToolsDashboard();
    }
    return extracted;
  }

  function clickMadrasatiWeekArrow(direction) {
    const keywords = direction === 'prev' ? ['الأسبوع السابق', 'الاسبوع السابق', 'السابق'] : ['الأسبوع التالي', 'الاسبوع التالي', 'التالي'];
    const target = Array.from(document.querySelectorAll('a, button, span[onclick], div[onclick]')).find(el =>
      !el.closest('#sa-v51-app') && isElementVisible(el) && keywords.some(k => `${getControlLabel(el)} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''}`.includes(k))
    );
    if (target) { target.click(); setTimeout(() => scrapeFullScheduleFromPage(), 1600); return true; }
    return false;
  }

  function shiftWeek(delta) {
    currentWeekOffset += delta;
    setStageState(WEEK_OFFSET_KEY, String(currentWeekOffset));
    renderScheduleDashboard(true);
    if (detectTimetablePageOnPage() && !clickMadrasatiWeekArrow(delta < 0 ? 'prev' : 'next')) {
      updateSyncStatusText('⚠️ تم تبديل الأسبوع داخل الأداة. لتجنب فتح حصة خاطئة، اضغط سهم الأسبوع داخل جدول مدرستي ثم اضغط «سحب / تحديث».');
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
    if (url) window.location.href = url;
    else showErrorPopup(`لم يتم العثور على رابط «${sectionName}» في الصفحة الحالية.\nافتح القائمة الجانبية في المنصة أو عد إلى الرئيسية ثم أعد المحاولة.`);
  }

  function showErrorPopup(msg) {
    const existing = document.getElementById('sa-err-modal'); if (existing) existing.remove();
    const overlay = document.createElement('div');
    overlay.id = 'sa-err-modal';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl;font-family:Tahoma,sans-serif;';
    overlay.innerHTML = `<div style="background:${C_WHITE};border:3px solid ${C_RED_MAIN};border-radius:16px;padding:20px;max-width:340px;width:100%;text-align:center;"><div style="font-size:32px;">⚠️</div><div style="font-size:13.5px;color:${C_RED_DARK};line-height:1.6;margin:10px 0 14px;white-space:pre-line;">${msg}</div><button id="sa-err-close" type="button" style="background:${C_RED_MAIN};color:${C_WHITE};border:none;padding:9px 22px;border-radius:9px;font-weight:bold;cursor:pointer;width:100%;">حسناً</button></div>`;
    document.body.appendChild(overlay);
    document.getElementById('sa-err-close').onclick = () => overlay.remove();
  }

  function renderStudentsListUI() {
    const box = document.getElementById('sa-students-list-box');
    const pNum = document.getElementById('sa-present-num');
    const aNum = document.getElementById('sa-absent-num');
    if (!box) return;
    if (!activeStudentsList || activeStudentsList.length === 0) {
      box.innerHTML = `<div style="text-align:center;color:${C_GREEN_DARK};padding:20px 12px;font-size:13.5px;">اضغط زر <b>«✅ رصد الحضور»</b> على أي حصة من جدولك لجلب قائمة الطلاب هنا.</div>`;
      if (pNum) pNum.textContent = '0';
      if (aNum) aNum.textContent = '0';
      return;
    }
    const presentCount = activeStudentsList.filter(s => s.present).length;
    if (pNum) pNum.textContent = String(presentCount);
    if (aNum) aNum.textContent = String(activeStudentsList.length - presentCount);
    box.innerHTML = activeStudentsList.map((st, idx) => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;border-bottom:1px solid ${C_GREEN_SOFT};background:${st.present ? C_GREEN_SOFT : C_RED_SOFT};border-radius:6px;margin-bottom:4px;">
        <span style="font-size:13px;font-weight:bold;color:${st.present ? C_GREEN_DARK : C_RED_DARK};">${idx + 1}. ${st.name}</span>
        <button type="button" class="sa-st-toggle-btn" data-idx="${idx}" style="background:${st.present ? C_GREEN_MAIN : C_RED_MAIN};color:${C_WHITE};border:none;padding:4px 10px;border-radius:6px;font-size:11.5px;font-weight:bold;cursor:pointer;">${st.present ? 'حاضر' : 'غائب'}</button>
      </div>
    `).join('');
    box.querySelectorAll('.sa-st-toggle-btn').forEach(btn => {
      btn.onclick = () => {
        const i = Number(btn.getAttribute('data-idx'));
        activeStudentsList[i].present = !activeStudentsList[i].present;
        const st = activeStudentsList[i];
        document.querySelectorAll('iframe').forEach(fr => {
          try { fr.contentWindow.postMessage({ type: 'SA_V51_SET_STATE', idx: st.idx, present: st.present }, '*'); } catch (e) {}
        });
        renderStudentsListUI();
      };
    });
  }

  window.addEventListener('message', (ev) => {
    try {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'SA_V51_STUDENTS' && Array.isArray(ev.data.students)) {
        if (activeStudentsList.length === 0 || ev.data.force) {
          activeStudentsList = ev.data.students.map(s => ({ idx: s.idx, name: s.name, present: true }));
          renderStudentsListUI();
        }
      }
    } catch (e) {}
  });

  function renderToolsDashboard() {
    const progWrap = document.getElementById('sa-tools-progress-card');
    if (!progWrap) return;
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
    else if (tabName === 'attendance') { renderStudentsListUI(); }
    else if (tabName === 'tools') { setAppPhase('TOOLS_BROWSING'); renderToolsDashboard(); }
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
        activeStudentsList = [];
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
        <div><div style="font-weight:bold;font-size:13.5px;">أداة التحضير الذكي 54.1</div><div style="font-size:10.5px;">تصميم: عبد الرحمن الثقفي</div></div>
        <button id="sa-expand-btn" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:none;padding:6px 12px;border-radius:8px;font-weight:bold;cursor:pointer;">+ فتح</button>
      </div>
      <div id="sa-v51-full-wrap" style="display:none;flex-direction:column;width:100%;height:100%;background:${C_WHITE};">
        <div style="background:${C_GREEN_MAIN};color:${C_WHITE};padding:8px 14px;display:flex;align-items:center;justify-content:space-between;">
          <div><div style="font-weight:bold;font-size:15.5px;">أداة التحضير الذكي الشاملة — 54.1</div><div style="font-size:11px;">تصميم: عبد الرحمن الثقفي</div></div>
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

        <div id="sa-pane-attendance" style="display:none;flex-direction:column;gap:8px;padding:8px 12px 12px;overflow-y:auto;flex:1;">
          <div style="background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_MAIN};border-radius:10px;padding:8px 10px;text-align:center;font-size:13px;font-weight:bold;color:${C_GREEN_DARK};">✅ كشف رصد حضور الطلاب (منفصل عن إعداد الدرس)</div>
          <div id="sa-students-list-box" style="flex:1;min-height:140px;overflow-y:auto;background:${C_WHITE};border:1.5px solid ${C_GREEN_MAIN};border-radius:12px;padding:8px;"></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">
            <div style="background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_MAIN};color:${C_GREEN_DARK};padding:7px;border-radius:10px;text-align:center;font-size:14px;font-weight:bold;">✅ الحاضرون: <span id="sa-present-num">0</span></div>
            <div style="background:${C_RED_SOFT};border:1.5px solid ${C_RED_MAIN};color:${C_RED_DARK};padding:7px;border-radius:10px;text-align:center;font-size:14px;font-weight:bold;">❌ الغائبون: <span id="sa-absent-num">0</span></div>
          </div>
        </div>

        <div id="sa-pane-tools" style="display:none;flex-direction:column;gap:8px;padding:8px 12px 16px;overflow-y:auto;flex:1;">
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
    document.getElementById('sa-sync-schedule-btn').onclick = () => scrapeFullScheduleFromPage();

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
        if (entry) openMadrasatiSection(entry[0], entry[1]);
      };
    });

    if (getManualLock() === 'full') applyUiMode('full');
    renderScheduleDashboard(true);
    renderToolsDashboard();
    renderStudentsListUI();
  }

  buildAppUI();
  setInterval(() => {
    buildAppUI();
    updateLessonAgentBar();
    if (detectTimetablePageOnPage()) scrapeFullScheduleFromPage();
  }, 600);
})();
