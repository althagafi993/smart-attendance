// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      49.0
// @description  أسهم تنقل متقاربة من التاريخ مع تلميح (الأسبوع السابق/التالي)، واستجابة فورية بدون تجمّد، وسحب ذكي للجدول، وعودة تلقائية لنفس الأسبوع بعد التحضير ورسالة التأخير. تصميم: عبد الرحمن الثقفي.
// @author       عبد الرحمن الثقفي
// @match        https://*.madrasati.sa/*
// @updateURL    https://althagafi993.github.io/smart-attendance/smart-attendance.user.js
// @downloadURL  https://althagafi993.github.io/smart-attendance/smart-attendance.user.js
// @allFrames    true
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const IS_TOP = (window.top === window.self);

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

  function formatHijriDate(dateObj) {
    try {
      const formatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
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

  function getWeekRangeLabel(weekOffset) {
    const dates = getWeekDatesMap(weekOffset);
    return `${dates['الخميس']} - ${dates['الأحد']}`;
  }

  function getWeekCacheKey(weekOffset) {
    const dates = getWeekDatesMap(weekOffset);
    return `week_${dates['الأحد'].replace(/\//g, '-')}`;
  }

  function normalizeDayName(raw) {
    if (!raw) return 'الأحد';
    const found = WEEK_DAYS.find(d => d.match.some(m => raw.includes(m)));
    return found ? found.key : 'الأحد';
  }

  function extractPeriodOrder(periodText) {
    if (!periodText) return 99;
    const map = [
      { n: 1, k: ['الأولى', 'الاولى', '1'] },
      { n: 2, k: ['الثانية', '2'] },
      { n: 3, k: ['الثالثة', '3'] },
      { n: 4, k: ['الرابعة', '4'] },
      { n: 5, k: ['الخامسة', '5'] },
      { n: 6, k: ['السادسة', '6'] },
      { n: 7, k: ['السابعة', '7'] },
      { n: 8, k: ['الثامنة', '8'] }
    ];
    for (const item of map) {
      if (item.k.some(word => periodText.includes(word))) return item.n;
    }
    const digit = periodText.match(/\d+/);
    return digit ? Number(digit[0]) : 99;
  }

  function getControlLabel(el) {
    if (!el) return '';
    return (el.innerText || el.textContent || el.value || el.getAttribute('title') || el.getAttribute('aria-label') || '').trim();
  }

  function isElementVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 12 && rect.height > 12;
  }

  function detectLateReasonModalInDoc(doc) {
    if (!doc || !doc.body) return null;
    const keywords = [
      'سبب التأخير', 'سبب التحضير', 'التحضير المتأخر', 'تأخير التحضير',
      'مبرر التأخير', 'سبب عدم', 'ادخل السبب', 'أدخل السبب', 'ملاحظة التأخير', 'سبب التأخر'
    ];
    const modalSelectors = [
      '.modal.show', '.modal.in', '[role="dialog"]', '.swal2-container',
      '.sweet-alert', '.bootbox', '.ui-dialog', '.popup', '.dialog'
    ];
    for (const sel of modalSelectors) {
      const modals = Array.from(doc.querySelectorAll(sel));
      for (const m of modals) {
        if (m.closest && (m.closest('#sa-v49-app') || m.closest('#sa-v49-result-toast') || m.closest('#sa-v49-late-banner'))) continue;
        if (!isElementVisible(m)) continue;
        const txt = (m.innerText || '').trim();
        const hasInput = Boolean(m.querySelector('textarea, input[type="text"], input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]), select'));
        if (keywords.some(k => txt.includes(k)) || (hasInput && (txt.includes('تأخير') || txt.includes('متأخر') || txt.includes('سبب') || txt.includes('مبرر')))) {
          return m;
        }
      }
    }
    const allContainers = Array.from(doc.querySelectorAll('form, div, section')).filter(el => {
      if (el.closest && (el.closest('#sa-v49-app') || el.closest('#sa-v49-result-toast') || el.closest('#sa-v49-late-banner'))) return false;
      if (!isElementVisible(el)) return false;
      const txt = (el.innerText || '').trim();
      return txt.length >= 4 && txt.length <= 500 && keywords.some(k => txt.includes(k));
    });
    for (const box of allContainers) {
      if (box.querySelector('textarea, input[type="text"], select')) return box;
    }
    return null;
  }

  function findSaveButtonInDoc(doc) {
    if (!doc) return null;
    const allBtns = Array.from(doc.querySelectorAll('button, input[type="submit"], input[type="button"], a.btn, a[role="button"]')).filter(el => {
      if (el.closest && (el.closest('#sa-v49-app') || el.closest('#sa-v49-result-toast') || el.closest('#sa-v49-late-banner'))) return false;
      if (el.closest && el.closest('nav, aside, header, footer, .sidebar')) return false;
      return true;
    });
    const keywords = ['حفظ', 'اعتماد', 'رصد', 'إرسال', 'ارسال', 'تأكيد', 'save'];
    const matched = allBtns.find(el => {
      const lbl = getControlLabel(el).toLowerCase();
      const cls = (el.className || '').toString().toLowerCase();
      const hasIcon = Boolean(el.querySelector('.fa-save, .fa-check, .bi-check, svg'));
      if (lbl.includes('إلغاء') || lbl.includes('الغاء') || lbl.includes('عودة') || lbl.includes('رجوع') || lbl.includes('طباعة')) return false;
      return keywords.some(k => lbl.includes(k)) || (hasIcon && (cls.includes('success') || cls.includes('primary') || cls.includes('save')));
    });
    if (matched) return matched;
    const formSubmit = doc.querySelector('form button[type="submit"], form input[type="submit"]');
    return (formSubmit && !(formSubmit.closest && formSubmit.closest('#sa-v49-app'))) ? formSubmit : null;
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
    if (!row || (row.closest && row.closest('#sa-v49-app'))) return false;
    if (row.closest && row.closest('nav, aside, header, footer, .sidebar, .main-menu')) return false;
    const text = (row.innerText || '').trim();
    if (!text || text.length < 6) return false;
    if ((text.includes('اسم الطالب') && (text.includes('الحضور') || text.includes('الإجراءات') || text.includes('الرقم'))) || text.includes('تحديد الكل حاضر')) return false;

    const controls = Array.from(row.querySelectorAll('button, a, label, span, div, input[type="radio"], input[type="checkbox"], select'));
    const hasPresentWord = controls.some(b => { const t = getControlLabel(b); return t === 'حاضر' || t === 'حضور'; });
    const hasAbsentWord = controls.some(b => { const t = getControlLabel(b); return t === 'غائب' || t === 'غياب' || t === 'متأخر'; });
    const hasRadioOrCheck = row.querySelectorAll('input[type="radio"], input[type="checkbox"]').length >= 1;
    const hasAttendanceSelect = Array.from(row.querySelectorAll('select')).some(sel =>
      Array.from(sel.options).some(o => o.text.includes('حاضر') || o.text.includes('غائب'))
    );
    if (!(hasPresentWord && hasAbsentWord) && !hasRadioOrCheck && !hasAttendanceSelect) return false;
    return Boolean(extractCleanName(row));
  }

  function collectStudentsFromDocument(doc, skipAppCheck) {
    const found = [];
    const strictRows = Array.from(doc.querySelectorAll('table tbody tr, table tr, .row, .list-group-item, .card'))
      .filter(r => (!skipAppCheck ? !r.closest('#sa-v49-app') : true) && isStudentAttendanceRow(r));
    for (const row of strictRows) {
      const name = extractCleanName(row);
      if (name && !found.some(x => x.name === name)) found.push({ name, rowEl: row });
    }
    if (found.length > 0) return found;

    const tables = Array.from(doc.querySelectorAll('table')).filter(t => !t.closest('#sa-v49-app') && !t.closest('nav, aside, .sidebar'));
    for (const tbl of tables) {
      const tblText = tbl.innerText || '';
      if (tblText.includes('الحصة الأولى') && tblText.includes('الحصة الثانية')) continue;
      const trs = Array.from(tbl.querySelectorAll('tbody tr, tr'));
      const tempRows = [];
      for (const tr of trs) {
        const name = extractCleanName(tr);
        if (name && !tempRows.some(x => x.name === name)) tempRows.push({ name, rowEl: tr });
      }
      if (tempRows.length >= 2) return tempRows;
    }
    return found;
  }

  function applyDomRowState(row, isPresent) {
    if (!row) return;
    row.style.backgroundColor = isPresent ? '#ecfdf5' : '#fef2f2';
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
      if (opt && sel.value !== opt.value) {
        sel.value = opt.value;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return;
    }
    const radios = Array.from(row.querySelectorAll('input[type="radio"]'));
    if (radios.length >= 2) {
      const matchRadio = radios.find(r => (r.parentElement?.innerText || r.getAttribute('title') || r.getAttribute('aria-label') || '').trim().includes(targetWord));
      if (matchRadio) { if (!matchRadio.checked) matchRadio.click(); }
      else { const targetRadio = isPresent ? radios[0] : radios[1]; if (targetRadio && !targetRadio.checked) targetRadio.click(); }
      return;
    }
    const chk = row.querySelector('input[type="checkbox"]');
    if (chk && chk.checked !== isPresent) chk.click();
  }

  // =========================================================================
  // 1. وكيل الإطارات الفرعية (iframes)
  // =========================================================================
  if (!IS_TOP) {
    if (window.saFrameAgentV49) return;
    window.saFrameAgentV49 = true;

    function scanFrameStudents(forceSend) {
      try {
        const selects = Array.from(document.querySelectorAll('select'));
        for (const sel of selects) {
          const allOpt = Array.from(sel.options).find(o => o.value === '-1' || o.text.includes('الكل') || o.text.includes('All') || Number(o.value) >= 100);
          if (allOpt && sel.value !== allOpt.value) {
            sel.value = allOpt.value;
            sel.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }
        const collected = collectStudentsFromDocument(document, true);
        const list = [];
        collected.forEach((item, idx) => {
          item.rowEl.setAttribute('data-sa-idx', String(idx));
          list.push({ idx, name: item.name });
        });
        if (list.length > 0) window.top.postMessage({ type: 'SA_V49_STUDENTS', students: list, force: Boolean(forceSend) }, '*');
        window.top.postMessage({ type: 'SA_V49_LATE_MODAL_STATE', open: Boolean(detectLateReasonModalInDoc(document)) }, '*');
      } catch (e) {}
    }

    window.addEventListener('message', (ev) => {
      try {
        if (!ev.data || typeof ev.data !== 'object') return;
        if (ev.data.type === 'SA_V49_FORCE_SCAN') scanFrameStudents(true);
        else if (ev.data.type === 'SA_V49_SET_STATE') {
          const row = document.querySelector(`[data-sa-idx="${ev.data.idx}"]`);
          if (row) applyDomRowState(row, ev.data.present);
        } else if (ev.data.type === 'SA_V49_SAVE') {
          const saveBtn = findSaveButtonInDoc(document);
          if (saveBtn) {
            saveBtn.click();
            window.top.postMessage({ type: 'SA_V49_SAVE_CLICKED', success: true }, '*');
          } else {
            window.top.postMessage({ type: 'SA_V49_SAVE_CLICKED', success: collectStudentsFromDocument(document, true).length > 0 }, '*');
          }
        }
      } catch (e) {}
    });

    setInterval(() => scanFrameStudents(false), 600);
    return;
  }

  // =========================================================================
  // 2. واجهة التطبيق الرئيسية في الصفحة العليا
  // =========================================================================
  if (window.smartAttendanceV49) return;
  window.smartAttendanceV49 = true;

  function setStageState(key, val) {
    try { if (val === null || val === undefined) sessionStorage.removeItem(key); else sessionStorage.setItem(key, val); } catch (e) {}
    try { if (val === null || val === undefined) localStorage.removeItem(key); else localStorage.setItem(key, val); } catch (e) {}
    try {
      const store = JSON.parse(window.name || '{}');
      if (store && typeof store === 'object') {
        if (val === null || val === undefined) delete store[key]; else store[key] = val;
        window.name = JSON.stringify(store);
      }
    } catch (e) {}
  }

  function getStageState(key) {
    try { const s = sessionStorage.getItem(key); if (s !== null) return s; } catch (e) {}
    try { const l = localStorage.getItem(key); if (l !== null) return l; } catch (e) {}
    try {
      const store = JSON.parse(window.name || '{}');
      if (store && typeof store === 'object' && key in store) return store[key];
    } catch (e) {}
    return null;
  }

  const WEEKS_CACHE_KEY = 'sa_v49_weeks_cache_map';
  const WEEK_OFFSET_KEY = 'sa_v49_week_offset';
  const VIEW_MODE_KEY = 'sa_v49_view_mode';
  const SELECTED_DAY_IDX_KEY = 'sa_v49_selected_day_idx';
  const ACTIVE_TAB_KEY = 'sa_v49_active_tab';
  const SCHOOL_SELECTED_KEY = 'sa_v49_school_selected';
  const SCHOOL_EXPAND_AFTER_KEY = 'sa_v49_school_expand_after';
  const LESSON_EXPAND_AFTER_KEY = 'sa_v49_lesson_expand_after';
  const CLICKED_SLOT_DATA_KEY = 'sa_v49_clicked_slot_data';
  const SCHEDULE_HIDDEN_KEY = 'sa_v49_schedule_hidden';
  const LESSON_ACTIVE_KEY = 'sa_v49_lesson_active';
  const MANUAL_LOCK_KEY = 'sa_v49_manual_lock';
  const ATTENDANCE_NAVIGATED_KEY = 'sa_v49_attendance_navigated';
  const PENDING_SAVE_RESULT_KEY = 'sa_v49_pending_save_result';
  const CURRENT_SLOT_ID_KEY = 'sa_v49_current_slot_id';

  let memoryManualLock = getStageState(MANUAL_LOCK_KEY);
  let activeStudentsList = [];
  let weeksCacheMap = {};
  let currentWeekOffset = Number(getStageState(WEEK_OFFSET_KEY) || '0');
  let viewMode = getStageState(VIEW_MODE_KEY) || 'weekly';
  let selectedDayIdx = Number(getStageState(SELECTED_DAY_IDX_KEY) || String(Math.min(4, Math.max(0, new Date().getDay()))));
  let scheduleFilter = 'all';
  let activeTab = getStageState(ACTIVE_TAB_KEY) || 'schedule';
  let lastSignature = '';
  let lastScheduleRenderKey = '';
  let lastAttendanceActionTime = 0;
  let lastToggleTs = 0;
  let currentUiMode = 'minimized';
  let proactiveAutoClickedDone = false;
  let frameSaveClickedAck = false;
  let waitingForLateReasonModal = false;
  let lateReasonWatcherTimer = null;
  let lateModalOpenInFrame = false;
  let pendingCountsForToast = { present: 0, absent: 0 };
  let isSyncingWeek = false;

  try {
    const rawMap = getStageState(WEEKS_CACHE_KEY);
    if (rawMap) weeksCacheMap = JSON.parse(rawMap) || {};
  } catch (e) { weeksCacheMap = {}; }

  function getCachedScheduleForOffset(offset) {
    const k = getWeekCacheKey(offset);
    return Array.isArray(weeksCacheMap[k]) ? weeksCacheMap[k] : [];
  }

  function saveScheduleForOffset(offset, list) {
    const k = getWeekCacheKey(offset);
    weeksCacheMap[k] = list;
    setStageState(WEEKS_CACHE_KEY, JSON.stringify(weeksCacheMap));
  }

  function hasExplicitSelectedSlotOrLessonPage() {
    return Boolean(getStageState(CURRENT_SLOT_ID_KEY)) || getStageState(LESSON_ACTIVE_KEY) === '1' || detectLessonContentOnPage();
  }

  function detectLoginOrSchoolPickerPage() {
    const hrefLower = location.href.toLowerCase();
    const pageText = document.body ? (document.body.innerText || '') : '';
    return hrefLower.includes('login') || hrefLower.includes('signin') || hrefLower.includes('selectschool') || hrefLower.includes('changeschool') || pageText.includes('اختر المدرسة') || pageText.includes('اختيار المدرسة') || pageText.includes('تسجيل الدخول');
  }

  function detectLessonContentOnPage() {
    const hrefLower = location.href.toLowerCase();
    const pathOnly = hrefLower.split('?')[0];
    const pageText = document.body ? (document.body.innerText || '') : '';
    const hasTimetableGrid = pageText.includes('الحصة الأولى') && pageText.includes('الحصة الثانية') && (pageText.includes('الأحد') || pageText.includes('الإثنين') || pageText.includes('الاثنين'));
    if (hasTimetableGrid) return false;
    return pageText.includes('الحضور والتحفيز') || pageText.includes('تعديل محتويات الدرس') || pageText.includes('طباعة الدرس') || pageText.includes('رصد الغياب') || pageText.includes('تحديد الكل حاضر') || (pageText.includes('اسم الطالب') && pageText.includes('حالة الحضور')) || pathOnly.includes('lesson') || pathOnly.includes('attendance') || pathOnly.includes('session') || pathOnly.includes('classmanagement') || pathOnly.includes('lectures');
  }

  function detectTimetablePageOnPage() {
    if (detectLessonContentOnPage()) return false;
    const hrefLower = location.href.toLowerCase();
    const pathOnly = hrefLower.split('?')[0];
    const pageText = document.body ? (document.body.innerText || '') : '';
    const hasTimetableGrid = pageText.includes('الحصة الأولى') && pageText.includes('الحصة الثانية') && (pageText.includes('الأحد') || pageText.includes('الإثنين') || pageText.includes('الاثنين'));
    return hasTimetableGrid || pathOnly.includes('schedule') || pathOnly.includes('timetable');
  }

  function clickMadrasatiWeekArrow(direction) {
    const isPrev = direction === 'prev';
    const candidates = Array.from(document.querySelectorAll('a, button, span[onclick], div[onclick], i')).filter(el => {
      if (el.closest('#sa-v49-app') || !isElementVisible(el)) return false;
      return true;
    });

    const keywordMatches = isPrev
      ? ['السابق', 'الأسبوع السابق', 'الاسبوع السابق', 'prev', 'previous', 'before']
      : ['التالي', 'الأسبوع التالي', 'الاسبوع التالي', 'next', 'after'];

    let target = candidates.find(el => {
      const txt = `${getControlLabel(el)} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''} ${el.getAttribute('onclick') || ''}`.toLowerCase();
      return keywordMatches.some(k => txt.includes(k));
    });

    if (!target) {
      const periodEls = Array.from(document.querySelectorAll('div, span, h3, h4, p, td, th')).filter(el => {
        if (el.closest('#sa-v49-app')) return false;
        const t = (el.innerText || '').trim();
        return t === 'الفترة' || (t.includes('144') && t.includes('-'));
      });
      for (const p of periodEls) {
        const container = p.parentElement?.parentElement || p.parentElement;
        if (!container) continue;
        const arrows = Array.from(container.querySelectorAll('a, button, [onclick], i.fa-chevron-right, i.fa-chevron-left, i.fa-angle-right, i.fa-angle-left')).filter(el => !el.closest('#sa-v49-app'));
        if (arrows.length >= 2) {
          target = isPrev ? arrows[0] : arrows[arrows.length - 1];
          break;
        }
      }
    }

    if (target) {
      isSyncingWeek = true;
      updateSyncStatusText('⏳ جاري سحب جدول الأسبوع من منصة مدرستي...');
      target.click();
      setTimeout(() => {
        scrapeFullScheduleFromPage(true);
        isSyncingWeek = false;
        updateSyncStatusText('');
      }, 1400);
      setTimeout(() => { scrapeFullScheduleFromPage(true); }, 2800);
      return true;
    }
    return false;
  }

  function updateSyncStatusText(msg) {
    const el = document.getElementById('sa-sync-status-msg');
    if (el) {
      el.textContent = msg;
      el.style.display = msg ? 'block' : 'none';
    }
  }

  function scrapeFullScheduleFromPage(forceRender) {
    const tables = Array.from(document.querySelectorAll('table')).filter(t => !t.closest('#sa-v49-app'));
    const daysKeywords = ['الأحد', 'الاحد', 'الإثنين', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الاربعاء', 'الخميس'];
    const extracted = [];

    for (const tbl of tables) {
      const tblText = tbl.innerText || '';
      const isScheduleTable = (tblText.includes('الحصة الأولى') || tblText.includes('الحصة 1')) && daysKeywords.some(d => tblText.includes(d));
      if (!isScheduleTable) continue;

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
          if (!rawTxt || rawTxt.length < 3 || rawTxt === '-' || rawTxt === '—') return;
          if (daysKeywords.some(d => rawTxt === d) || rawTxt.startsWith('الحصة ')) return;

          const colLabel = headers[cIdx] || `الحصة ${cIdx}`;
          const rawDay = isRowDay ? rowLabel : colLabel;
          const dayName = normalizeDayName(rawDay);
          const periodNum = isRowDay ? colLabel : rowLabel;
          const periodOrder = extractPeriodOrder(periodNum);

          const gMatch = rawTxt.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)/);
          const gradeName = gMatch ? gMatch[1].trim() : '';
          const sectionCode = gMatch ? gMatch[2].trim() : '';

          const isUnprepared = rawTxt.includes('لم يتم رصد') || rawTxt.includes('غير محضر') || rawTxt.includes('لم يرصد') || Boolean(cell.querySelector('.text-danger, .bg-danger, .badge-danger, [style*="red"], [style*="dc2626"], [style*="ef4444"]'));
          const isPrepared = !isUnprepared && (rawTxt.includes('تم رصد') || rawTxt.includes('محضرة') || rawTxt.includes('تم التحضير') || Boolean(cell.querySelector('.text-success, .bg-success, .badge-success, [style*="green"], [style*="10b981"]')));

          let subjectName = ALL_SAUDI_SUBJECTS.find(s => rawTxt.includes(s)) || '';
          let cleanedRest = rawTxt
            .replace(/لم يتم رصد الحضور/g, '')
            .replace(/تم رصد الحضور/g, '')
            .replace(/غير محضر(ة)?/g, '')
            .replace(/محضر(ة)?/g, '')
            .replace(gMatch ? gMatch[0] : '', '')
            .replace(/[!•✓✔]/g, '')
            .trim();

          let topicName = '';
          if (subjectName) {
            topicName = cleanedRest.replace(subjectName, '').replace(/^[-–—:|\s]+/, '').trim();
          } else {
            subjectName = cleanedRest.slice(0, 35) || 'حصة دراسية';
          }

          const linkEl = cell.tagName === 'A' ? cell : cell.querySelector('a[href]');
          const href = linkEl ? linkEl.href : '';

          extracted.push({
            id: `${getWeekCacheKey(currentWeekOffset)}_${dayName}_${periodOrder}_${subjectName}_${gradeName}_${sectionCode}`.replace(/\s+/g, '_'),
            dayName,
            periodNum,
            periodOrder,
            subjectName,
            topicName: topicName.slice(0, 45),
            gradeName: gradeName || '—',
            sectionCode: sectionCode || '—',
            prepared: isPrepared,
            href
          });
        });
      });
    }

    if (extracted.length > 0) {
      const oldList = getCachedScheduleForOffset(currentWeekOffset);
      const sigNew = extracted.map(x => `${x.id}:${x.prepared ? 1 : 0}`).join('|');
      const sigOld = oldList.map(x => `${x.id}:${x.prepared ? 1 : 0}`).join('|');
      if (sigNew !== sigOld || forceRender) {
        saveScheduleForOffset(currentWeekOffset, extracted);
        renderScheduleDashboard(true);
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
      const matchSubj = subjectName && subjectName !== '—' && item.subjectName.includes(subjectName);
      const matchGrade = gradeName && gradeName !== '—' && item.gradeName.includes(gradeName);
      const matchSec = sectionCode && sectionCode !== '—' && item.sectionCode === sectionCode;
      if ((currentId && item.id === currentId) || (matchSubj && matchGrade && matchSec)) {
        changed = true;
        return { ...item, prepared: true };
      }
      return item;
    });
    if (changed) {
      saveScheduleForOffset(currentWeekOffset, updated);
      renderScheduleDashboard(true);
    }
  }

  function shiftWeek(delta) {
    currentWeekOffset += delta;
    setStageState(WEEK_OFFSET_KEY, String(currentWeekOffset));
    renderScheduleDashboard(true);
    if (detectTimetablePageOnPage()) {
      clickMadrasatiWeekArrow(delta < 0 ? 'prev' : 'next');
    } else {
      updateSyncStatusText('انتقل إلى صفحة «الجدول الدراسي» في المنصة ليتم سحب حصص هذا الأسبوع آلياً.');
    }
  }

  function shiftDay(delta) {
    let nextIdx = selectedDayIdx + delta;
    if (nextIdx > 4) {
      selectedDayIdx = 0;
      setStageState(SELECTED_DAY_IDX_KEY, '0');
      shiftWeek(1);
      return;
    }
    if (nextIdx < 0) {
      selectedDayIdx = 4;
      setStageState(SELECTED_DAY_IDX_KEY, '4');
      shiftWeek(-1);
      return;
    }
    selectedDayIdx = nextIdx;
    setStageState(SELECTED_DAY_IDX_KEY, String(selectedDayIdx));
    renderScheduleDashboard(true);
  }

  function setManualLock(val) { memoryManualLock = val; setStageState(MANUAL_LOCK_KEY, val); }
  function getManualLock() { return memoryManualLock || getStageState(MANUAL_LOCK_KEY); }

  function switchTab(tabName) {
    activeTab = tabName;
    setStageState(ACTIVE_TAB_KEY, tabName);
    const schedTabBtn = document.getElementById('sa-tab-schedule-btn');
    const attTabBtn = document.getElementById('sa-tab-att-btn');
    const schedPane = document.getElementById('sa-pane-schedule');
    const attPane = document.getElementById('sa-pane-attendance');
    if (!schedTabBtn || !attTabBtn || !schedPane || !attPane) return;

    if (tabName === 'schedule') {
      schedPane.style.display = 'flex';
      attPane.style.display = 'none';
      schedTabBtn.style.background = '#0d9488';
      schedTabBtn.style.color = '#ffffff';
      attTabBtn.style.background = '#e2e8f0';
      attTabBtn.style.color = '#334155';
      renderScheduleDashboard(true);
    } else {
      schedPane.style.display = 'none';
      attPane.style.display = 'flex';
      attTabBtn.style.background = '#0d9488';
      attTabBtn.style.color = '#ffffff';
      schedTabBtn.style.background = '#e2e8f0';
      schedTabBtn.style.color = '#334155';
      updateRefreshButtonAvailability();
    }
  }

  function updateRefreshButtonAvailability() {
    const btn = document.getElementById('sa-manual-refresh-students');
    if (!btn) return;
    const allowed = hasExplicitSelectedSlotOrLessonPage();
    btn.disabled = !allowed;
    btn.style.opacity = allowed ? '1' : '0.5';
    btn.style.cursor = allowed ? 'pointer' : 'not-allowed';
  }

  function renderScheduleDashboard(force) {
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
    const renderKey = `${currentWeekOffset}|${viewMode}|${selectedDayIdx}|${scheduleFilter}|` + weekList.map(s => `${s.id}:${s.prepared ? 1 : 0}`).join(',');
    if (!force && renderKey === lastScheduleRenderKey) return;
    lastScheduleRenderKey = renderKey;

    const datesMap = getWeekDatesMap(currentWeekOffset);
    const activeDayObj = WEEK_DAYS[selectedDayIdx] || WEEK_DAYS[0];

    if (rangeTitleEl && rangeLabelEl) {
      if (viewMode === 'daily') {
        rangeTitleEl.textContent = `اليوم (${activeDayObj.key})`;
        rangeLabelEl.textContent = datesMap[activeDayObj.key];
      } else {
        rangeTitleEl.textContent = 'الفترة';
        rangeLabelEl.textContent = getWeekRangeLabel(currentWeekOffset);
      }
    }

    if (prevBtn && nextBtn) {
      prevBtn.title = viewMode === 'daily' ? 'اليوم السابق' : 'الأسبوع السابق';
      prevBtn.setAttribute('aria-label', prevBtn.title);
      nextBtn.title = viewMode === 'daily' ? 'اليوم التالي' : 'الأسبوع التالي';
      nextBtn.setAttribute('aria-label', nextBtn.title);
    }

    if (todayBtn) {
      todayBtn.style.display = (currentWeekOffset !== 0) ? 'inline-flex' : 'none';
    }

    if (weeklyBtn && dailyBtn) {
      if (viewMode === 'weekly') {
        weeklyBtn.style.background = '#0f766e'; weeklyBtn.style.color = '#fff';
        dailyBtn.style.background = '#e2e8f0'; dailyBtn.style.color = '#334155';
      } else {
        dailyBtn.style.background = '#0f766e'; dailyBtn.style.color = '#fff';
        weeklyBtn.style.background = '#e2e8f0'; weeklyBtn.style.color = '#334155';
      }
    }

    const total = weekList.length;
    const preparedCount = weekList.filter(s => s.prepared).length;
    const unpreparedCount = total - preparedCount;

    stats.innerHTML = `
      <span style="background:#f1f5f9;color:#1e293b;padding:4px 10px;border-radius:8px;font-weight:bold;font-size:12px;">الكل: ${total}</span>
      <span style="background:#dcfce7;color:#166534;padding:4px 10px;border-radius:8px;font-weight:bold;font-size:12px;">محضّرة: ${preparedCount}</span>
      <span style="background:#fee2e2;color:#991b1b;padding:4px 10px;border-radius:8px;font-weight:bold;font-size:12px;">غير محضّرة: ${unpreparedCount}</span>
    `;

    const listToShow = scheduleFilter === 'unprepared' ? weekList.filter(s => !s.prepared) : weekList;
    const daysToRender = viewMode === 'daily' ? [activeDayObj] : WEEK_DAYS;

    if (total === 0) {
      columnsWrap.innerHTML = `
        <div style="width:100%;text-align:center;color:#64748b;padding:28px 14px;background:#ffffff;border:1.5px dashed #cbd5e1;border-radius:14px;line-height:1.8;font-size:14px;">
          لا توجد بيانات محفوظة لهذا الأسبوع (${getWeekRangeLabel(currentWeekOffset)}) بعد.<br>
          اضغط زر <b>«سحب / تحديث الجدول من منصة مدرستي»</b> بالأعلى لجلب حصصه آلياً.
        </div>
      `;
      return;
    }

    columnsWrap.innerHTML = daysToRender.map(dayObj => {
      const daySlots = listToShow
        .filter(s => normalizeDayName(s.dayName) === dayObj.key)
        .sort((a, b) => (a.periodOrder || extractPeriodOrder(a.periodNum)) - (b.periodOrder || extractPeriodOrder(b.periodNum)));

      const headerDate = datesMap[dayObj.key] || '';

      const cardsHtml = daySlots.length === 0
        ? `<div style="text-align:center;color:#94a3b8;font-size:12.5px;padding:16px 8px;border:1px dashed #cbd5e1;border-radius:10px;background:#f8fafc;">لا توجد حصص</div>`
        : daySlots.map(slot => {
            const bg = slot.prepared ? '#f0fdf4' : '#fef2f2';
            const border = slot.prepared ? '#22c55e' : '#ef4444';
            const badgeBg = slot.prepared ? '#16a34a' : '#dc2626';
            const statusText = slot.prepared ? 'محضّرة' : 'غير محضّرة';
            const titleColor = slot.prepared ? '#166534' : '#991b1b';

            return `
              <div style="background:${bg};border:2px solid ${border};border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:5px;box-shadow:0 2px 6px rgba(0,0,0,0.04);">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                  <span style="font-size:11.5px;font-weight:bold;color:#0f172a;background:#ffffff;padding:2px 6px;border-radius:6px;border:1px solid #cbd5e1;">
                    ${slot.periodNum}
                  </span>
                  <span style="font-size:10.5px;font-weight:bold;color:#ffffff;background:${badgeBg};padding:2px 8px;border-radius:99px;">
                    ${statusText}
                  </span>
                </div>

                <div style="font-size:14.5px;font-weight:bold;color:${titleColor};line-height:1.25;">
                  ${slot.subjectName}
                </div>

                ${slot.topicName ? `<div style="font-size:12px;color:#475569;line-height:1.3;">${slot.topicName}</div>` : ''}

                <div style="font-size:12px;color:#334155;font-weight:600;">
                  ${slot.gradeName} • فصل ${slot.sectionCode}
                </div>

                <button class="sa-slot-go-btn" data-slot-id="${slot.id}" type="button" style="margin-top:4px;width:100%;background:${slot.prepared ? '#15803d' : '#dc2626'};color:#ffffff;border:none;padding:8px;border-radius:8px;font-size:12.5px;font-weight:bold;cursor:pointer;touch-action:manipulation;">
                  ${slot.prepared ? 'عرض / تعديل التحضير' : '⚡ تحضير الحصة'}
                </button>
              </div>
            `;
          }).join('');

      return `
        <div style="background:#f1f5f9;border:1.5px solid #cbd5e1;border-radius:14px;padding:9px;display:flex;flex-direction:column;gap:8px;min-width:${viewMode === 'daily' ? '100%' : '190px'};flex:1;">
          <div style="background:linear-gradient(135deg,#0f766e,#0d9488);color:#ffffff;border-radius:10px;padding:8px;text-align:center;">
            <div style="font-weight:bold;font-size:14.5px;">${dayObj.key}</div>
            <div style="font-size:11.5px;opacity:0.95;margin-top:2px;">${headerDate}</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${cardsHtml}
          </div>
        </div>
      `;
    }).join('');

    columnsWrap.querySelectorAll('.sa-slot-go-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const sid = btn.getAttribute('data-slot-id');
        const slot = weekList.find(s => s.id === sid);
        if (!slot) return;

        setStageState(CURRENT_SLOT_ID_KEY, slot.id);
        setStageState(CLICKED_SLOT_DATA_KEY, JSON.stringify({
          subjectName: slot.subjectName,
          gradeName: slot.gradeName,
          sectionCode: slot.sectionCode,
          periodFromRow: slot.periodNum,
          dayName: slot.dayName,
          ts: Date.now()
        }));

        setManualLock(null);
        setStageState(SCHOOL_SELECTED_KEY, '1');
        setStageState(SCHEDULE_HIDDEN_KEY, null);
        setStageState(ATTENDANCE_NAVIGATED_KEY, null);
        setStageState(LESSON_ACTIVE_KEY, '1');
        setStageState(ACTIVE_TAB_KEY, 'attendance');
        activeStudentsList = [];
        lastSignature = '';
        proactiveAutoClickedDone = false;
        updateRefreshButtonAvailability();

        if (slot.href) {
          setStageState(LESSON_EXPAND_AFTER_KEY, String(Date.now() + 1200));
          window.location.href = slot.href;
        } else {
          navigateToSchedulePage();
        }
      };
    });
  }

  function detectAnyLateReasonModalOpen() {
    if (detectLateReasonModalInDoc(document)) return true;
    for (const f of document.querySelectorAll('iframe')) {
      try { if (f.contentDocument && detectLateReasonModalInDoc(f.contentDocument)) return true; } catch (e) {}
    }
    return lateModalOpenInFrame;
  }

  function showLateReasonBanner() {
    if (document.getElementById('sa-v49-late-banner')) return;
    const banner = document.createElement('div');
    banner.id = 'sa-v49-late-banner';
    banner.style.cssText = `
      position: fixed; top: 12px; left: 50%; transform: translateX(-50%);
      z-index: 2147483647; background: #fef3c7; color: #92400e;
      border: 2px solid #f59e0b; border-radius: 12px; padding: 10px 18px;
      font-family: 'Segoe UI', Tahoma, sans-serif; font-size: 14.5px; font-weight: bold;
      box-shadow: 0 8px 24px rgba(0,0,0,0.22); direction: rtl; text-align: center; max-width: 92vw;
    `;
    banner.innerHTML = '⚠️ تم تصغير الأداة لتظهر لك نافذة <b>سبب التحضير المتأخر</b> — أدخل السبب واضغط <b>حفظ/تأكيد</b> لتثبيت التحضير والعودة للجدول.';
    (document.body || document.documentElement).appendChild(banner);
  }

  function hideLateReasonBanner() {
    const b = document.getElementById('sa-v49-late-banner');
    if (b) b.remove();
  }

  function navigateToSchedulePage() {
    hideLateReasonBanner();
    waitingForLateReasonModal = false;
    if (lateReasonWatcherTimer) { clearInterval(lateReasonWatcherTimer); lateReasonWatcherTimer = null; }

    setManualLock(null);
    setStageState(LESSON_ACTIVE_KEY, null);
    setStageState(CURRENT_SLOT_ID_KEY, null);
    setStageState(LESSON_EXPAND_AFTER_KEY, null);
    setStageState(ATTENDANCE_NAVIGATED_KEY, null);
    setStageState(SCHEDULE_HIDDEN_KEY, '1');
    setStageState(SCHOOL_EXPAND_AFTER_KEY, null);
    setStageState(ACTIVE_TAB_KEY, 'schedule');
    lastAttendanceActionTime = 0;
    lastSignature = '';
    activeStudentsList = [];
    proactiveAutoClickedDone = false;

    const scheduleLink = Array.from(document.querySelectorAll('a[href]')).find(a => {
      if (a.closest('#sa-v49-app')) return false;
      const txt = (a.innerText || '').trim();
      const href = (a.getAttribute('href') || '').toLowerCase();
      return (txt === 'الجدول الدراسي' || txt === 'الجدول المدرسي' || href.includes('schedule')) && !href.includes('lesson');
    });

    if (scheduleLink) scheduleLink.click();
    else window.location.href = 'https://schools.madrasati.sa/Home/Index';
  }

  function showAttendanceStatusPopup(isSuccess, subDetail, goScheduleAfter) {
    try {
      hideLateReasonBanner();
      const existing = document.getElementById('sa-v49-result-toast');
      if (existing) existing.remove();

      if (isSuccess) {
        markSlotAsPreparedInCache(
          document.getElementById('sa-disp-subj')?.textContent || '',
          document.getElementById('sa-disp-grade')?.textContent || '',
          document.getElementById('sa-disp-sec')?.textContent || ''
        );
      }

      const overlay = document.createElement('div');
      overlay.id = 'sa-v49-result-toast';
      overlay.style.cssText = `
        position: fixed; inset: 0; z-index: 2147483647;
        background: rgba(15, 23, 42, 0.52); display: flex; align-items: center; justify-content: center;
        padding: 16px; font-family: 'Segoe UI', Tahoma, sans-serif; direction: rtl;
      `;

      const borderColor = isSuccess ? '#10b981' : '#ef4444';
      const iconBg = isSuccess ? '#ecfdf5' : '#fef2f2';
      const titleColor = isSuccess ? '#065f46' : '#991b1b';
      const btnBg = isSuccess ? '#0d9488' : '#dc2626';
      const titleText = isSuccess ? 'تم التحضير بنجاح' : 'فشل التحضير';
      const iconSvg = isSuccess
        ? `<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 12.5l2.8 2.8L16.5 9"/></svg>`
        : `<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`;

      overlay.innerHTML = `
        <div style="background:#ffffff;border:3px solid ${borderColor};border-radius:18px;padding:22px;max-width:340px;width:100%;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,0.35);">
          <div style="width:68px;height:68px;border-radius:50%;background:${iconBg};margin:0 auto 12px;display:flex;align-items:center;justify-content:center;">${iconSvg}</div>
          <div style="font-size:21px;font-weight:bold;color:${titleColor};margin-bottom:8px;">${titleText}</div>
          <div style="font-size:14px;color:#475569;line-height:1.6;margin-bottom:16px;">
            ${subDetail || ''}<br>
            <span style="font-size:12px;color:#64748b;">سيتم عرض جدول حصص هذا الأسبوع وتحديث حالتها بعد 5 ثوانٍ...</span>
          </div>
          <button id="sa-v49-close-toast-btn" type="button" style="background:${btnBg};color:#ffffff;border:none;padding:10px 24px;border-radius:10px;font-size:15px;font-weight:bold;cursor:pointer;width:100%;">
            عرض جدول حصصي الآن
          </button>
        </div>
      `;

      (document.body || document.documentElement).appendChild(overlay);

      let closed = false;
      const closeAndGoFn = () => {
        if (closed) return;
        closed = true;
        if (overlay && overlay.parentNode) overlay.remove();
        if (goScheduleAfter) {
          switchTab('schedule');
          applyUiMode('full');
        } else {
          setManualLock('minimized');
          applyUiMode('minimized');
        }
      };

      document.getElementById('sa-v49-close-toast-btn').onclick = closeAndGoFn;
      overlay.onclick = (e) => { if (e.target === overlay) closeAndGoFn(); };
      setTimeout(closeAndGoFn, 5000);
    } catch (e) {}
  }

  function startWatchingLateReasonModal(presentCount, absentCount) {
    pendingCountsForToast = { present: presentCount, absent: absentCount };
    waitingForLateReasonModal = true;
    setManualLock('minimized');
    applyUiMode('minimized');
    showLateReasonBanner();

    if (lateReasonWatcherTimer) clearInterval(lateReasonWatcherTimer);
    lateReasonWatcherTimer = setInterval(() => {
      if (!waitingForLateReasonModal) { clearInterval(lateReasonWatcherTimer); lateReasonWatcherTimer = null; return; }
      if (!detectAnyLateReasonModalOpen()) {
        waitingForLateReasonModal = false;
        clearInterval(lateReasonWatcherTimer);
        lateReasonWatcherTimer = null;
        hideLateReasonBanner();
        const pageTxt = document.body ? (document.body.innerText || '') : '';
        const hasError = pageTxt.includes('حدث خطأ') || pageTxt.includes('تعذر الحفظ') || pageTxt.includes('فشل الحفظ') || pageTxt.includes('غير مسموح');
        if (hasError) showAttendanceStatusPopup(false, 'تعذر اعتماد الحضور بعد إدخال سبب التأخير.', true);
        else showAttendanceStatusPopup(true, `الحاضرون: <b>${pendingCountsForToast.present}</b>  |  الغائبون: <b>${pendingCountsForToast.absent}</b>`, true);
      }
    }, 500);
  }

  function expandPaginationIfPresent(doc) {
    try {
      for (const sel of Array.from(doc.querySelectorAll('select')).filter(s => !s.closest('#sa-v49-app'))) {
        const allOpt = Array.from(sel.options).find(o => o.value === '-1' || o.text.includes('الكل') || o.text.includes('All') || Number(o.value) >= 100);
        if (allOpt && sel.value !== allOpt.value) {
          sel.value = allOpt.value;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    } catch (e) {}
  }

  function isInsideNavigationOrSidebar(el) {
    if (!el) return true;
    if (el.closest('nav, aside, header, footer, .sidebar, .main-menu, .side-menu, #sidebar, #nav, .navbar, .navigation')) return true;
    const href = (el.getAttribute && el.getAttribute('href') ? el.getAttribute('href') : '').toLowerCase();
    return href.includes('report') || href.includes('statistic') || href.includes('dashboard');
  }

  function openLessonAttendanceSafely() {
    const allowedPhrases = ['الحضور والتحفيز', 'رصد الغياب', 'رصد الحضور', 'تحضير الطلاب'];
    const candidates = Array.from(document.querySelectorAll('a, button, span, div[onclick], [role="tab"]')).filter(el => {
      if (el.closest('#sa-v49-app') || isInsideNavigationOrSidebar(el)) return false;
      const txt = getControlLabel(el);
      if (!txt || txt.length > 40 || txt.includes('تقرير') || txt.includes('تقارير') || txt.includes('إحصائيات') || txt.includes('الجدول')) return false;
      return allowedPhrases.some(phrase => txt === phrase || txt.includes(phrase));
    });
    if (candidates.length === 0) return false;
    candidates.sort((a, b) => {
      const aM = getControlLabel(a).includes('الحضور والتحفيز') ? 0 : 1;
      const bM = getControlLabel(b).includes('الحضور والتحفيز') ? 0 : 1;
      if (aM !== bM) return aM - bM;
      return ((a.tagName === 'A' || a.tagName === 'BUTTON') ? 0 : 1) - ((b.tagName === 'A' || b.tagName === 'BUTTON') ? 0 : 1);
    });
    const targetEl = candidates[0];
    const linkEl = targetEl.tagName === 'A' ? targetEl : targetEl.closest('a');
    if (linkEl) {
      const rawHref = linkEl.getAttribute('href') || '';
      if (rawHref && !rawHref.startsWith('#') && !rawHref.toLowerCase().startsWith('javascript')) {
        if (getStageState(ATTENDANCE_NAVIGATED_KEY) !== linkEl.href) {
          setStageState(ATTENDANCE_NAVIGATED_KEY, linkEl.href);
          window.location.href = linkEl.href;
          return true;
        }
      }
    }
    targetEl.click();
    targetEl.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    return true;
  }

  function triggerInstantStudentFetch(resetNavLock) {
    if (!hasExplicitSelectedSlotOrLessonPage()) {
      const statusEl = document.getElementById('sa-auto-status');
      if (statusEl) {
        statusEl.style.color = '#991b1b';
        statusEl.textContent = '⚠️ يرجى اختيار حصة محددة من تبويب «جدول حصصي» أولاً.';
      }
      return;
    }
    if (resetNavLock) setStageState(ATTENDANCE_NAVIGATED_KEY, null);
    lastAttendanceActionTime = 0;
    lastSignature = '';
    openLessonAttendanceSafely();
    document.querySelectorAll('iframe').forEach(f => { try { f.contentWindow.postMessage({ type: 'SA_V49_FORCE_SCAN' }, '*'); } catch (err) {} });
    evaluateCurrentStageAndMode(true);
  }

  function runProactiveRefreshButtonPress() {
    if (!hasExplicitSelectedSlotOrLessonPage()) return;
    if (proactiveAutoClickedDone || activeStudentsList.length > 0) return;
    proactiveAutoClickedDone = true;
    [300, 1000, 1800, 2800].forEach((delay, idx) => {
      setTimeout(() => { if (activeStudentsList.length === 0) triggerInstantStudentFetch(idx === 0); }, delay);
    });
  }

  function onGlobalInteractionCapture(e) {
    try {
      const target = e.target;
      if (!target || target.closest('#sa-v49-app') || target.closest('#sa-v49-result-toast') || target.closest('#sa-v49-late-banner')) return;
      const clickable = target.closest('a, button, .card, [onclick], label, tr, li');
      if (clickable) {
        const txt = (clickable.innerText || '').trim();
        const href = (clickable.getAttribute('href') || '').toLowerCase();
        if ((txt.includes('ابتدائية') || txt.includes('متوسطة') || txt.includes('ثانوية') || txt.includes('مدرسة') || href.includes('selectschool') || href.includes('changeschool') || href.includes('school')) && !txt.includes('الجدول الدراسي') && !txt.includes('الجدول المدرسي')) {
          setManualLock(null);
          setStageState(SCHOOL_SELECTED_KEY, '1');
          setStageState(SCHEDULE_HIDDEN_KEY, null);
          setStageState(LESSON_ACTIVE_KEY, null);
          setStageState(CURRENT_SLOT_ID_KEY, null);
          setStageState(LESSON_EXPAND_AFTER_KEY, null);
          setStageState(ATTENDANCE_NAVIGATED_KEY, null);
          setStageState(ACTIVE_TAB_KEY, 'schedule');
          setStageState(SCHOOL_EXPAND_AFTER_KEY, String(Date.now() + 2000));
        }
      }
    } catch (e) {}
  }

  document.addEventListener('click', onGlobalInteractionCapture, true);
  document.addEventListener('touchend', onGlobalInteractionCapture, { capture: true, passive: true });

  function readLiveLessonFromPage() {
    let clickedSlot = null;
    try {
      const raw = JSON.parse(getStageState(CLICKED_SLOT_DATA_KEY) || 'null');
      if (raw && (Date.now() - raw.ts) < 25 * 60 * 1000) clickedSlot = raw;
    } catch (e) {}

    const visibleText = document.body ? (document.body.innerText || '') : '';
    const lines = visibleText.split('\n').map(l => l.trim()).filter(Boolean);
    const periodMap = { 'الأولى': '1 (الأولى)', 'الثانية': '2 (الثانية)', 'الثالثة': '3 (الثالثة)', 'الرابعة': '4 (الرابعة)', 'الخامسة': '5 (الخامسة)', 'السادسة': '6 (السادسة)', 'السابعة': '7 (السابعة)', 'الثامنة': '8 (الثامنة)' };

    let periodNumber = '', lessonAndGradeLine = '';
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^الحصة\s+(الأولى|الثانية|الثالثة|الرابعة|الخامسة|السادسة|السابعة|الثامنة)$/);
      if (m) { periodNumber = periodMap[m[1]] || m[1]; if (lines[i + 1]) lessonAndGradeLine = lines[i + 1]; break; }
    }
    if (!periodNumber && clickedSlot && clickedSlot.periodFromRow) periodNumber = clickedSlot.periodFromRow;

    const searchTarget = lessonAndGradeLine || visibleText;
    const gradeMatch = searchTarget.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)?/);
    const gradeName = (gradeMatch ? gradeMatch[1].trim() : '') || (clickedSlot?.gradeName || '—');
    const sectionCode = (gradeMatch && gradeMatch[2] && !['ص', 'م', 'من', 'إلى'].includes(gradeMatch[2])) ? gradeMatch[2].trim() : (clickedSlot?.sectionCode || '1');
    let lessonName = lessonAndGradeLine ? (gradeMatch ? lessonAndGradeLine.replace(gradeMatch[0], '').trim() : lessonAndGradeLine.trim()) : '';
    const subjectName = ALL_SAUDI_SUBJECTS.find(s => searchTarget.includes(s)) || (clickedSlot?.subjectName || lessonName || '—');

    return { periodNumber: periodNumber || 'الحصة الحالية', lessonName: lessonName || subjectName || '—', subjectName, gradeName, sectionCode };
  }

  window.addEventListener('message', (ev) => {
    if (!ev.data || typeof ev.data !== 'object') return;
    if (ev.data.type === 'SA_V49_STUDENTS' && Array.isArray(ev.data.students)) {
      if (!hasExplicitSelectedSlotOrLessonPage()) return;
      const incoming = ev.data.students;
      const sig = incoming.map(s => s.name).join('|');
      if (!ev.data.force && sig === lastSignature && activeStudentsList.length === incoming.length) return;
      lastSignature = sig;
      const mapped = incoming.map(s => ({ name: s.name, present: true, fromFrame: true, frameIdx: s.idx, rowEl: null }));
      mapped.forEach(st => broadcastFrameState(st.frameIdx, true));
      populateStudentsAutomatically(mapped);
    } else if (ev.data.type === 'SA_V49_SAVE_CLICKED') {
      if (ev.data.success) frameSaveClickedAck = true;
    } else if (ev.data.type === 'SA_V49_LATE_MODAL_STATE') {
      lateModalOpenInFrame = Boolean(ev.data.open);
    }
  });

  function broadcastFrameState(idx, present) {
    document.querySelectorAll('iframe').forEach(f => { try { f.contentWindow.postMessage({ type: 'SA_V49_SET_STATE', idx, present }, '*'); } catch (e) {} });
  }

  function applyUiMode(mode) {
    const app = document.getElementById('sa-v49-app');
    const miniCard = document.getElementById('sa-v49-mini-card');
    const fullWrap = document.getElementById('sa-v49-full-wrap');
    if (!app || !miniCard || !fullWrap) return;

    currentUiMode = mode;
    app.style.display = 'flex';

    if (mode === 'minimized') {
      fullWrap.style.display = 'none';
      miniCard.style.display = 'flex';
      app.style.inset = 'auto auto 12px 12px';
      app.style.top = 'auto'; app.style.left = '12px'; app.style.right = 'auto'; app.style.bottom = '12px';
      app.style.width = 'auto'; app.style.maxWidth = 'calc(100vw - 24px)'; app.style.height = 'auto';
      app.style.borderRadius = '14px'; app.style.background = 'linear-gradient(135deg,#0d9488,#0f766e)';
      app.style.border = '2px solid #ffffff'; app.style.boxShadow = '0 8px 24px rgba(0,0,0,0.32)';
    } else {
      miniCard.style.display = 'none';
      fullWrap.style.display = 'flex';
      app.style.top = '2dvh'; app.style.left = '1vw'; app.style.right = '1vw'; app.style.bottom = '2dvh';
      app.style.width = '98vw'; app.style.maxWidth = '98vw'; app.style.height = '96dvh'; app.style.maxHeight = '96dvh';
      app.style.borderRadius = '16px'; app.style.background = '#f8fafc';
      app.style.border = '2px solid #0d9488'; app.style.boxShadow = '0 16px 48px rgba(0,0,0,0.38)';
    }
  }

  function handleManualExpand(e) {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    const now = Date.now(); if (now - lastToggleTs < 350) return; lastToggleTs = now;
    setManualLock('full');
    setStageState(SCHOOL_EXPAND_AFTER_KEY, null);
    setStageState(LESSON_EXPAND_AFTER_KEY, null);
    applyUiMode('full');
    switchTab(activeTab);
  }

  function handleManualMinimize(e) {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    const now = Date.now(); if (now - lastToggleTs < 350) return; lastToggleTs = now;
    setManualLock('minimized');
    setStageState(SCHOOL_EXPAND_AFTER_KEY, null);
    setStageState(LESSON_EXPAND_AFTER_KEY, null);
    applyUiMode('minimized');
  }

  function buildAppUI() {
    try {
      const targetRoot = document.body || document.documentElement;
      if (!targetRoot || document.getElementById('sa-v49-app')) return;

      const app = document.createElement('div');
      app.id = 'sa-v49-app';
      app.style.cssText = `
        position: fixed; bottom: 12px; left: 12px; z-index: 2147483647;
        width: auto; height: auto; border-radius: 14px;
        background: linear-gradient(135deg,#0d9488,#0f766e);
        border: 2px solid #ffffff; box-shadow: 0 8px 24px rgba(0,0,0,0.32);
        font-family: 'Segoe UI', Tahoma, sans-serif; direction: rtl;
        display: flex; flex-direction: column; overflow: hidden; box-sizing: border-box;
      `;

      app.innerHTML = `
        <div id="sa-v49-mini-card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;color:#ffffff;cursor:pointer;touch-action:manipulation;">
          <div style="display:flex;align-items:center;gap:8px;">
            <div style="background:rgba(255,255,255,0.2);padding:5px;border-radius:9px;display:flex;">
              <svg width="22" height="22" viewBox="0 0 100 100" fill="#ffffff"><circle cx="50" cy="34" r="14"/><path d="M26 76c0-13 11-22 24-22s24 9 24 22z"/></svg>
            </div>
            <div style="line-height:1.2;">
              <div style="font-weight:bold;font-size:13.5px;white-space:nowrap;">أداة التحضير الذكي</div>
              <div style="font-size:10.5px;opacity:0.95;white-space:nowrap;">تصميم: عبد الرحمن الثقفي</div>
            </div>
          </div>
          <button id="sa-expand-btn" type="button" style="background:#ffffff;color:#0f766e;border:none;padding:6px 12px;border-radius:8px;font-size:13.5px;font-weight:bold;cursor:pointer;touch-action:manipulation;">+ فتح</button>
        </div>

        <div id="sa-v49-full-wrap" style="display:none;flex-direction:column;width:100%;height:100%;box-sizing:border-box;">
          <div style="background:linear-gradient(135deg,#0d9488,#0f766e);color:#fff;padding:10px 16px;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
            <div>
              <div style="font-weight:bold;font-size:16.5px;">أداة التحضير الذكي — الجدول الأسبوعي واليومي</div>
              <div style="font-size:11.5px;opacity:0.95;">تصميم: عبد الرحمن الثقفي</div>
            </div>
            <button id="sa-min-toggle-btn" type="button" style="background:#ffffff;color:#0f766e;border:none;width:40px;height:40px;border-radius:10px;font-size:22px;font-weight:bold;cursor:pointer;touch-action:manipulation;">—</button>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px 14px 4px;background:#f8fafc;flex-shrink:0;">
            <button id="sa-tab-schedule-btn" type="button" style="padding:10px;border:none;border-radius:10px;font-weight:bold;font-size:14px;cursor:pointer;touch-action:manipulation;">📅 جدول حصصي</button>
            <button id="sa-tab-att-btn" type="button" style="padding:10px;border:none;border-radius:10px;font-weight:bold;font-size:14px;cursor:pointer;touch-action:manipulation;">✅ تحضير الحصة</button>
          </div>

          <div id="sa-pane-schedule" style="display:flex;flex-direction:column;gap:9px;padding:8px 14px 14px;overflow-y:auto;flex:1;-webkit-overflow-scrolling:touch;">
            
            <!-- شريط الفترة مع تقريب الأسهم من التاريخ مباشرة + تلميح بالفأرة -->
            <div style="background:#ffffff;border:1.5px solid #cbd5e1;border-radius:14px;padding:9px 14px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;box-shadow:0 2px 8px rgba(0,0,0,0.04);">
              <div style="display:inline-flex;align-items:center;justify-content:center;gap:14px;">
                <button id="sa-nav-prev-btn" type="button" title="الأسبوع السابق" aria-label="الأسبوع السابق" style="background:#f1f5f9;border:1.5px solid #94a3b8;color:#0f172a;width:36px;height:36px;border-radius:9px;font-size:20px;font-weight:bold;cursor:pointer;display:flex;align-items:center;justify-content:center;touch-action:manipulation;">›</button>
                <div style="text-align:center;min-width:175px;">
                  <div id="sa-period-title-text" style="font-size:13px;font-weight:bold;color:#0f172a;">الفترة</div>
                  <div id="sa-period-range-text" style="font-size:14.5px;font-weight:bold;color:#0f766e;direction:ltr;margin-top:1px;">—</div>
                </div>
                <button id="sa-nav-next-btn" type="button" title="الأسبوع التالي" aria-label="الأسبوع التالي" style="background:#f1f5f9;border:1.5px solid #94a3b8;color:#0f172a;width:36px;height:36px;border-radius:9px;font-size:20px;font-weight:bold;cursor:pointer;display:flex;align-items:center;justify-content:center;touch-action:manipulation;">‹</button>
              </div>
              <button id="sa-go-current-week-btn" type="button" style="display:none;background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd;padding:2px 10px;border-radius:99px;font-size:11px;font-weight:bold;cursor:pointer;">↩ العودة للأسبوع الحالي</button>
            </div>

            <div id="sa-sync-status-msg" style="display:none;text-align:center;font-size:12.5px;font-weight:bold;color:#0f766e;background:#f0fdfa;border:1px solid #99f6e4;padding:6px 10px;border-radius:9px;"></div>

            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
              <div id="sa-schedule-stats" style="display:flex;gap:6px;flex-wrap:wrap;"></div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button id="sa-view-weekly-btn" type="button" style="padding:5px 10px;border:none;border-radius:8px;font-size:12px;font-weight:bold;cursor:pointer;">أسبوعي</button>
                <button id="sa-view-daily-btn" type="button" style="padding:5px 10px;border:none;border-radius:8px;font-size:12px;font-weight:bold;cursor:pointer;">يومي</button>
                <button id="sa-filter-all" type="button" style="background:#0f766e;color:#fff;border:none;padding:5px 10px;border-radius:8px;font-size:12px;font-weight:bold;cursor:pointer;">الكل</button>
                <button id="sa-filter-unprep" type="button" style="background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;padding:5px 10px;border-radius:8px;font-size:12px;font-weight:bold;cursor:pointer;">غير المحضّرة فقط</button>
              </div>
            </div>

            <button id="sa-sync-schedule-btn" type="button" style="width:100%;background:linear-gradient(135deg,#0f766e,#115e59);color:#fff;border:none;padding:11px;border-radius:12px;font-weight:bold;font-size:14.5px;cursor:pointer;touch-action:manipulation;">
              🔄 سحب / تحديث الجدول من منصة مدرستي
            </button>

            <div id="sa-week-columns-wrap" style="display:flex;gap:10px;align-items:flex-start;overflow-x:auto;padding-bottom:10px;-webkit-overflow-scrolling:touch;"></div>
          </div>

          <div id="sa-pane-attendance" style="display:none;flex-direction:column;gap:10px;padding:10px 14px 14px;overflow-y:auto;flex:1;-webkit-overflow-scrolling:touch;">
            <div style="background:#ffffff;border:1.5px solid #99f6e4;border-radius:13px;padding:10px;">
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:7px;text-align:center;">
                <div style="background:#f0fdfa;padding:7px 4px;border-radius:9px;"><div style="font-size:10.5px;color:#64748b;font-weight:bold;">الحصة</div><div id="sa-disp-pnum" style="font-size:13.5px;color:#0f766e;font-weight:bold;">—</div></div>
                <div style="background:#f0fdfa;padding:7px 4px;border-radius:9px;"><div style="font-size:10.5px;color:#64748b;font-weight:bold;">المادة</div><div id="sa-disp-subj" style="font-size:13.5px;color:#0f766e;font-weight:bold;">—</div></div>
                <div style="background:#f0fdfa;padding:7px 4px;border-radius:9px;"><div style="font-size:10.5px;color:#64748b;font-weight:bold;">الصف / الفصل</div><div style="font-size:13.5px;color:#0f766e;font-weight:bold;"><span id="sa-disp-grade">—</span> (<span id="sa-disp-sec">—</span>)</div></div>
                <div style="background:#f0fdfa;padding:7px 6px;border-radius:9px;grid-column:span 2;"><div style="font-size:10.5px;color:#64748b;font-weight:bold;">عنوان الدرس</div><div id="sa-disp-lname" style="font-size:13.5px;color:#0f766e;font-weight:bold;">—</div></div>
                <div style="background:#f0fdfa;padding:7px 4px;border-radius:9px;"><div style="font-size:10.5px;color:#64748b;font-weight:bold;">الطلاب</div><div id="sa-disp-count" style="font-size:13.5px;color:#0f766e;font-weight:bold;">0 طالب</div></div>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;flex-wrap:wrap;">
                <div id="sa-auto-status" style="font-size:12.5px;font-weight:bold;color:#065f46;flex:1;">اختر حصة من تبويب «جدول حصصي» لجلب طلابها مباشرة.</div>
                <button id="sa-manual-refresh-students" type="button" style="background:#0d9488;border:none;color:#fff;padding:7px 11px;border-radius:8px;font-size:12px;font-weight:bold;cursor:pointer;">🔄 تحديث الطلاب</button>
              </div>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <div style="background:#ecfdf5;border:1.5px solid #6ee7b7;color:#065f46;padding:8px;border-radius:11px;text-align:center;font-size:15px;font-weight:bold;">✅ الحاضرون: <span id="sa-present-num">0</span></div>
              <div style="background:#fef2f2;border:1.5px solid #fca5a5;color:#991b1b;padding:8px;border-radius:11px;text-align:center;font-size:15px;font-weight:bold;">❌ الغائبون: <span id="sa-absent-num">0</span></div>
            </div>

            <div id="sa-students-list-box" style="flex:1;min-height:140px;overflow-y:auto;background:#ffffff;border:1.5px solid #cbd5e1;border-radius:13px;padding:9px;">
              <div style="text-align:center;color:#64748b;padding:24px 12px;font-size:14px;">اختر حصة من جدول حصصك ليتم جلب جميع الطلاب وتحضيرهم تلقائياً.</div>
            </div>

            <button id="sa-save-madrasati-btn" type="button" style="width:100%;background:#0d9488;color:#fff;border:none;padding:14px;border-radius:12px;font-weight:bold;font-size:16px;cursor:pointer;">💾 حفظ الغياب في منصة مدرستي الآن</button>

            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:7px;">
              <button id="sa-pr-all" type="button" style="background:#fff;border:1.5px solid #cbd5e1;color:#1e293b;padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">🖨️ الكل</button>
              <button id="sa-pr-pres" type="button" style="background:#ecfdf5;border:1.5px solid #a7f3d0;color:#065f46;padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">✅ الحاضرون</button>
              <button id="sa-pr-abs" type="button" style="background:#fef2f2;border:1.5px solid #fecaca;color:#991b1b;padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">❌ الغائبون</button>
            </div>
          </div>
        </div>
      `;

      targetRoot.appendChild(app);

      ['pointerup', 'touchend', 'click'].forEach(evName => {
        document.getElementById('sa-v49-mini-card').addEventListener(evName, handleManualExpand);
        document.getElementById('sa-expand-btn').addEventListener(evName, handleManualExpand);
        document.getElementById('sa-min-toggle-btn').addEventListener(evName, handleManualMinimize);
      });

      document.getElementById('sa-tab-schedule-btn').onclick = () => switchTab('schedule');
      document.getElementById('sa-tab-att-btn').onclick = () => switchTab('attendance');

      document.getElementById('sa-nav-prev-btn').onclick = () => {
        if (viewMode === 'daily') shiftDay(-1);
        else shiftWeek(-1);
      };
      document.getElementById('sa-nav-next-btn').onclick = () => {
        if (viewMode === 'daily') shiftDay(1);
        else shiftWeek(1);
      };
      document.getElementById('sa-go-current-week-btn').onclick = () => {
        currentWeekOffset = 0;
        setStageState(WEEK_OFFSET_KEY, '0');
        updateSyncStatusText('');
        renderScheduleDashboard(true);
      };

      document.getElementById('sa-view-weekly-btn').onclick = () => {
        viewMode = 'weekly';
        setStageState(VIEW_MODE_KEY, 'weekly');
        renderScheduleDashboard(true);
      };
      document.getElementById('sa-view-daily-btn').onclick = () => {
        viewMode = 'daily';
        setStageState(VIEW_MODE_KEY, 'daily');
        renderScheduleDashboard(true);
      };

      document.getElementById('sa-filter-all').onclick = () => { scheduleFilter = 'all'; renderScheduleDashboard(true); };
      document.getElementById('sa-filter-unprep').onclick = () => { scheduleFilter = 'unprepared'; renderScheduleDashboard(true); };
      document.getElementById('sa-sync-schedule-btn').onclick = () => {
        if (detectTimetablePageOnPage()) {
          const found = scrapeFullScheduleFromPage(true);
          updateSyncStatusText(found.length > 0 ? `✅ تم تحديث وسحب (${found.length}) حصة للأسبوع الحالي.` : '⚠️ لم يُعثر على جدول حصص في هذه الصفحة.');
          setTimeout(() => updateSyncStatusText(''), 2800);
        } else {
          navigateToSchedulePage();
        }
      };

      document.getElementById('sa-manual-refresh-students').onclick = () => { triggerInstantStudentFetch(true); };
      document.getElementById('sa-save-madrasati-btn').onclick = commitAttendanceToMadrasati;
      document.getElementById('sa-pr-all').onclick = () => printSheet('all');
      document.getElementById('sa-pr-pres').onclick = () => printSheet('present');
      document.getElementById('sa-pr-abs').onclick = () => printSheet('absent');

      switchTab(activeTab);
      updateRefreshButtonAvailability();
      checkPendingPostReloadSaveResult();
      evaluateCurrentStageAndMode(false);
    } catch (err) {}
  }

  function checkPendingPostReloadSaveResult() {
    try {
      const raw = getStageState(PENDING_SAVE_RESULT_KEY);
      if (!raw) return;
      setStageState(PENDING_SAVE_RESULT_KEY, null);
      const data = JSON.parse(raw);
      if (!data || (Date.now() - data.ts) > 20000) return;
      if (detectAnyLateReasonModalOpen()) { startWatchingLateReasonModal(data.present, data.absent); return; }
      const bodyTxt = document.body ? (document.body.innerText || '') : '';
      const hasErrorMsg = bodyTxt.includes('حدث خطأ') || bodyTxt.includes('فشل') || bodyTxt.includes('تعذر الحفظ') || bodyTxt.includes('غير مسموح');
      if (hasErrorMsg) showAttendanceStatusPopup(false, 'تعذر اعتماد الحضور في منصة مدرستي.', true);
      else showAttendanceStatusPopup(true, `الحاضرون: <b>${data.present}</b>  |  الغائبون: <b>${data.absent}</b>`, true);
    } catch (e) {}
  }

  function evaluateCurrentStageAndMode(forceScan) {
    try {
      if (!document.getElementById('sa-v49-app')) buildAppUI();
      updateRefreshButtonAvailability();

      if (detectLoginOrSchoolPickerPage()) {
        setStageState(SCHOOL_SELECTED_KEY, null);
        setStageState(LESSON_ACTIVE_KEY, null);
        setStageState(CURRENT_SLOT_ID_KEY, null);
        if (currentUiMode !== 'minimized') applyUiMode('minimized');
        return;
      }

      if (waitingForLateReasonModal || detectAnyLateReasonModalOpen()) {
        if (currentUiMode !== 'minimized') applyUiMode('minimized');
        return;
      }

      const inTimetablePageNow = detectTimetablePageOnPage();
      if (inTimetablePageNow && !isSyncingWeek) scrapeFullScheduleFromPage(false);

      const inLessonPageNow = detectLessonContentOnPage();
      const manualLock = getManualLock();
      const schoolExpandAfterTs = Number(getStageState(SCHOOL_EXPAND_AFTER_KEY) || '0');
      const lessonExpandAfterTs = Number(getStageState(LESSON_EXPAND_AFTER_KEY) || '0');
      const waitingForSchoolPage = schoolExpandAfterTs > 0 && Date.now() < schoolExpandAfterTs;
      const waitingForLessonPage = lessonExpandAfterTs > 0 && Date.now() < lessonExpandAfterTs;

      if (manualLock === 'minimized') {
        if (currentUiMode !== 'minimized') applyUiMode('minimized');
      } else if (manualLock === 'full') {
        if (currentUiMode !== 'full') applyUiMode('full');
      } else if (waitingForSchoolPage || waitingForLessonPage) {
        if (currentUiMode !== 'minimized') applyUiMode('minimized');
      } else {
        if (schoolExpandAfterTs > 0 && Date.now() >= schoolExpandAfterTs) {
          setStageState(SCHOOL_EXPAND_AFTER_KEY, null);
          setStageState(SCHOOL_SELECTED_KEY, '1');
          switchTab('schedule');
          applyUiMode('full');
        }
        if (lessonExpandAfterTs > 0 && Date.now() >= lessonExpandAfterTs) {
          setStageState(LESSON_EXPAND_AFTER_KEY, null);
        }

        if (inLessonPageNow) {
          setStageState(SCHOOL_SELECTED_KEY, '1');
          setStageState(LESSON_ACTIVE_KEY, '1');
          switchTab('attendance');
          if (currentUiMode !== 'full') applyUiMode('full');
          runProactiveRefreshButtonPress();
        } else if (getStageState(SCHOOL_SELECTED_KEY) === '1' && currentUiMode !== 'full') {
          applyUiMode('full');
        }
      }

      const meta = readLiveLessonFromPage();
      if (document.getElementById('sa-disp-pnum')) {
        document.getElementById('sa-disp-pnum').textContent = meta.periodNumber;
        document.getElementById('sa-disp-lname').textContent = meta.lessonName;
        document.getElementById('sa-disp-subj').textContent = meta.subjectName;
        document.getElementById('sa-disp-grade').textContent = meta.gradeName;
        document.getElementById('sa-disp-sec').textContent = meta.sectionCode;
      }

      if (!hasExplicitSelectedSlotOrLessonPage()) return;

      expandPaginationIfPresent(document);
      const docsToScan = [document];
      document.querySelectorAll('iframe').forEach(f => {
        try { if (f.contentDocument && f.contentDocument.body) { expandPaginationIfPresent(f.contentDocument); docsToScan.push(f.contentDocument); } } catch (e) {}
      });

      let foundRows = [];
      for (const d of docsToScan) {
        for (const it of collectStudentsFromDocument(d, false)) {
          if (!foundRows.some(x => x.name === it.name)) foundRows.push({ name: it.name, present: true, fromFrame: false, rowEl: it.rowEl });
        }
      }

      if (foundRows.length === 0 && inLessonPageNow && !waitingForLessonPage && activeStudentsList.length === 0) {
        runProactiveRefreshButtonPress();
        const now = Date.now();
        if ((now - lastAttendanceActionTime) > 1000 && openLessonAttendanceSafely()) lastAttendanceActionTime = now;
      }

      if (foundRows.length >= 1) {
        const sig = foundRows.map(r => r.name).join('|');
        if (!forceScan && sig === lastSignature && activeStudentsList.length === foundRows.length) return;
        lastSignature = sig;
        foundRows.forEach(st => applyDomRowState(st.rowEl, true));
        populateStudentsAutomatically(foundRows);
      }
    } catch (e) {}
  }

  function populateStudentsAutomatically(studentsArray) {
    activeStudentsList = studentsArray;
    setStageState(LESSON_ACTIVE_KEY, '1');
    switchTab('attendance');
    if (getManualLock() !== 'minimized' && !waitingForLateReasonModal && currentUiMode !== 'full') applyUiMode('full');
    if (document.getElementById('sa-disp-count')) document.getElementById('sa-disp-count').textContent = `${activeStudentsList.length} طالب`;
    const statusEl = document.getElementById('sa-auto-status');
    if (statusEl) {
      statusEl.style.color = '#065f46';
      statusEl.textContent = `✅ تم استيراد (${activeStudentsList.length} طالب) وتحضيرهم آلياً — استبعد الغائب فقط ثم اضغط حفظ`;
    }
    renderStudentsCards();
  }

  function setStudentState(stObj, isPresent) {
    if (stObj.fromFrame) broadcastFrameState(stObj.frameIdx, isPresent);
    else if (stObj.rowEl) applyDomRowState(stObj.rowEl, isPresent);
  }

  function renderStudentsCards() {
    const box = document.getElementById('sa-students-list-box');
    if (!box || activeStudentsList.length === 0) return;
    box.innerHTML = activeStudentsList.map((st, idx) => `
      <div class="sa-v49-student-card" data-i="${idx}" style="display:flex;justify-content:space-between;align-items:center;padding:11px 13px;margin-bottom:7px;border-radius:11px;background:${st.present ? '#ecfdf5' : '#fef2f2'};border:1.5px solid ${st.present ? '#6ee7b7' : '#fca5a5'};cursor:pointer;">
        <div style="display:flex;align-items:center;gap:9px;min-width:0;">
          <span style="background:${st.present ? '#0d9488' : '#dc2626'};color:#fff;width:27px;height:27px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:13.5px;font-weight:bold;flex-shrink:0;">${idx + 1}</span>
          <span style="font-size:15px;font-weight:bold;color:#1e293b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${st.name}</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
          <span style="font-size:13px;font-weight:bold;color:${st.present ? '#065f46' : '#991b1b'};">${st.present ? 'حاضر' : 'غائب'}</span>
          <input type="checkbox" ${st.present ? 'checked' : ''} style="width:22px;height:22px;accent-color:#0d9488;cursor:pointer;">
        </div>
      </div>
    `).join('');

    box.querySelectorAll('.sa-v49-student-card').forEach(card => {
      card.onclick = (e) => {
        e.stopPropagation();
        const i = Number(card.getAttribute('data-i'));
        activeStudentsList[i].present = !activeStudentsList[i].present;
        setStudentState(activeStudentsList[i], activeStudentsList[i].present);
        renderStudentsCards();
      };
    });

    const p = activeStudentsList.filter(s => s.present).length;
    document.getElementById('sa-present-num').textContent = p;
    document.getElementById('sa-absent-num').textContent = activeStudentsList.length - p;
  }

  function commitAttendanceToMadrasati() {
    if (activeStudentsList.length === 0) {
      showAttendanceStatusPopup(false, 'لم يتم استيراد قائمة الطلاب بعد.', false);
      return;
    }
    const presentCount = activeStudentsList.filter(s => s.present).length;
    const absentCount = activeStudentsList.length - presentCount;
    activeStudentsList.forEach(st => setStudentState(st, st.present));

    frameSaveClickedAck = false;
    const iframes = Array.from(document.querySelectorAll('iframe'));
    iframes.forEach(f => { try { f.contentWindow.postMessage({ type: 'SA_V49_SAVE' }, '*'); } catch (e) {} });

    let saveBtn = null;
    for (const d of [document, ...iframes.map(f => { try { return f.contentDocument; } catch (e) { return null; } }).filter(Boolean)]) {
      saveBtn = findSaveButtonInDoc(d);
      if (saveBtn) break;
    }

    if (saveBtn) {
      setStageState(PENDING_SAVE_RESULT_KEY, JSON.stringify({ present: presentCount, absent: absentCount, ts: Date.now() }));
      setTimeout(() => {
        try { saveBtn.click(); } catch (err) {
          setStageState(PENDING_SAVE_RESULT_KEY, null);
          showAttendanceStatusPopup(false, 'حدث خطأ أثناء تنفيذ أمر الحفظ.', true);
          return;
        }
        setTimeout(() => {
          if (detectAnyLateReasonModalOpen()) {
            setStageState(PENDING_SAVE_RESULT_KEY, null);
            startWatchingLateReasonModal(presentCount, absentCount);
            return;
          }
          setStageState(PENDING_SAVE_RESULT_KEY, null);
          const pageTxt = document.body ? (document.body.innerText || '') : '';
          if (pageTxt.includes('حدث خطأ') || pageTxt.includes('تعذر الحفظ') || pageTxt.includes('فشل الحفظ')) {
            showAttendanceStatusPopup(false, 'تعذر اعتماد الحضور في المنصة.', true);
          } else {
            showAttendanceStatusPopup(true, `الحاضرون: <b>${presentCount}</b>  |  الغائبون: <b>${absentCount}</b>`, true);
          }
        }, 1400);
      }, 180);
    } else {
      setTimeout(() => {
        if (detectAnyLateReasonModalOpen()) { startWatchingLateReasonModal(presentCount, absentCount); return; }
        if (frameSaveClickedAck || activeStudentsList.some(s => s.fromFrame) || iframes.length > 0) {
          showAttendanceStatusPopup(true, `الحاضرون: <b>${presentCount}</b>  |  الغائبون: <b>${absentCount}</b>`, true);
        } else {
          showAttendanceStatusPopup(false, 'لم يتم العثور على زر الحفظ الرسمي.', true);
        }
      }, 700);
    }
  }

  function printSheet(mode) {
    if (activeStudentsList.length === 0) return alert('لا توجد قائمة طلاب للطباعة حالياً.');
    const titles = { all: 'كشف الحضور والغياب الكامل', present: 'كشف الطلاب الحاضرين فقط', absent: 'كشف الطلاب الغائبين فقط' };
    const filtered = activeStudentsList.filter(s => mode === 'present' ? s.present : mode === 'absent' ? !s.present : true);
    const w = window.open('', '_blank', 'width=850,height=650');
    w.document.write(`
      <html lang="ar" dir="rtl"><head><title>${titles[mode]}</title>
      <style>body{font-family:Tahoma,sans-serif;padding:24px;}h2{text-align:center;color:#0f766e;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #cbd5e1;padding:9px;text-align:right;}th{background:#0f766e;color:#fff;}</style></head>
      <body><h2>${titles[mode]}</h2>
      <table><thead><tr><th>م</th><th>اسم الطالب</th><th>الحالة</th></tr></thead>
      <tbody>${filtered.map((s, i) => `<tr><td>${i + 1}</td><td>${s.name}</td><td>${s.present ? 'حاضر' : 'غائب'}</td></tr>`).join('')}</tbody></table>
      <script>window.onload=function(){window.print();};<\/script></body></html>
    `);
    w.document.close();
  }

  buildAppUI();
  document.addEventListener('DOMContentLoaded', () => { buildAppUI(); evaluateCurrentStageAndMode(false); });
  window.addEventListener('load', () => { buildAppUI(); evaluateCurrentStageAndMode(false); });
  setInterval(() => { buildAppUI(); evaluateCurrentStageAndMode(false); }, 600);
})();
 مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      48.0
// @description  شريط تنقل احترافي بين الأسابيع والأيام بالتاريخ الهجري مع سحب آلي لحظي لكل أسبوع، وذاكرة مؤقتة للأسابيع، وأعمدة أيام مرتبة بدون حصص فارغة. تصميم: عبد الرحمن الثقفي.
// @author       عبد الرحمن الثقفي
// @match        https://*.madrasati.sa/*
// @updateURL    https://althagafi993.github.io/smart-attendance/smart-attendance.user.js
// @downloadURL  https://althagafi993.github.io/smart-attendance/smart-attendance.user.js
// @allFrames    true
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const IS_TOP = (window.top === window.self);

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

  // =========================================================================
  // دوال التاريخ الهجري وحساب الأسابيع والأيام
  // =========================================================================
  function formatHijriDate(dateObj) {
    try {
      const formatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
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
    const dayOfWeek = now.getDay(); // 0 = Sunday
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

  function getWeekRangeLabel(weekOffset) {
    const dates = getWeekDatesMap(weekOffset);
    return `${dates['الخميس']} - ${dates['الأحد']}`;
  }

  function getWeekCacheKey(weekOffset) {
    const dates = getWeekDatesMap(weekOffset);
    return `week_${dates['الأحد'].replace(/\//g, '-')}`;
  }

  function normalizeDayName(raw) {
    if (!raw) return 'الأحد';
    const found = WEEK_DAYS.find(d => d.match.some(m => raw.includes(m)));
    return found ? found.key : 'الأحد';
  }

  function extractPeriodOrder(periodText) {
    if (!periodText) return 99;
    const map = [
      { n: 1, k: ['الأولى', 'الاولى', '1'] },
      { n: 2, k: ['الثانية', '2'] },
      { n: 3, k: ['الثالثة', '3'] },
      { n: 4, k: ['الرابعة', '4'] },
      { n: 5, k: ['الخامسة', '5'] },
      { n: 6, k: ['السادسة', '6'] },
      { n: 7, k: ['السابعة', '7'] },
      { n: 8, k: ['الثامنة', '8'] }
    ];
    for (const item of map) {
      if (item.k.some(word => periodText.includes(word))) return item.n;
    }
    const digit = periodText.match(/\d+/);
    return digit ? Number(digit[0]) : 99;
  }

  function getControlLabel(el) {
    if (!el) return '';
    return (el.innerText || el.textContent || el.value || el.getAttribute('title') || el.getAttribute('aria-label') || '').trim();
  }

  function isElementVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 12 && rect.height > 12;
  }

  function detectLateReasonModalInDoc(doc) {
    if (!doc || !doc.body) return null;
    const keywords = [
      'سبب التأخير', 'سبب التحضير', 'التحضير المتأخر', 'تأخير التحضير',
      'مبرر التأخير', 'سبب عدم', 'ادخل السبب', 'أدخل السبب', 'ملاحظة التأخير', 'سبب التأخر'
    ];
    const modalSelectors = [
      '.modal.show', '.modal.in', '[role="dialog"]', '.swal2-container',
      '.sweet-alert', '.bootbox', '.ui-dialog', '.popup', '.dialog'
    ];
    for (const sel of modalSelectors) {
      const modals = Array.from(doc.querySelectorAll(sel));
      for (const m of modals) {
        if (m.closest && (m.closest('#sa-v48-app') || m.closest('#sa-v48-result-toast') || m.closest('#sa-v48-late-banner'))) continue;
        if (!isElementVisible(m)) continue;
        const txt = (m.innerText || '').trim();
        const hasInput = Boolean(m.querySelector('textarea, input[type="text"], input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]), select'));
        if (keywords.some(k => txt.includes(k)) || (hasInput && (txt.includes('تأخير') || txt.includes('متأخر') || txt.includes('سبب') || txt.includes('مبرر')))) {
          return m;
        }
      }
    }
    const allContainers = Array.from(doc.querySelectorAll('form, div, section')).filter(el => {
      if (el.closest && (el.closest('#sa-v48-app') || el.closest('#sa-v48-result-toast') || el.closest('#sa-v48-late-banner'))) return false;
      if (!isElementVisible(el)) return false;
      const txt = (el.innerText || '').trim();
      return txt.length >= 4 && txt.length <= 500 && keywords.some(k => txt.includes(k));
    });
    for (const box of allContainers) {
      if (box.querySelector('textarea, input[type="text"], select')) return box;
    }
    return null;
  }

  function findSaveButtonInDoc(doc) {
    if (!doc) return null;
    const allBtns = Array.from(doc.querySelectorAll('button, input[type="submit"], input[type="button"], a.btn, a[role="button"]')).filter(el => {
      if (el.closest && (el.closest('#sa-v48-app') || el.closest('#sa-v48-result-toast') || el.closest('#sa-v48-late-banner'))) return false;
      if (el.closest && el.closest('nav, aside, header, footer, .sidebar')) return false;
      return true;
    });
    const keywords = ['حفظ', 'اعتماد', 'رصد', 'إرسال', 'ارسال', 'تأكيد', 'save'];
    const matched = allBtns.find(el => {
      const lbl = getControlLabel(el).toLowerCase();
      const cls = (el.className || '').toString().toLowerCase();
      const hasIcon = Boolean(el.querySelector('.fa-save, .fa-check, .bi-check, svg'));
      if (lbl.includes('إلغاء') || lbl.includes('الغاء') || lbl.includes('عودة') || lbl.includes('رجوع') || lbl.includes('طباعة')) return false;
      return keywords.some(k => lbl.includes(k)) || (hasIcon && (cls.includes('success') || cls.includes('primary') || cls.includes('save')));
    });
    if (matched) return matched;
    const formSubmit = doc.querySelector('form button[type="submit"], form input[type="submit"]');
    return (formSubmit && !(formSubmit.closest && formSubmit.closest('#sa-v48-app'))) ? formSubmit : null;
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
    if (!row || (row.closest && row.closest('#sa-v48-app'))) return false;
    if (row.closest && row.closest('nav, aside, header, footer, .sidebar, .main-menu')) return false;
    const text = (row.innerText || '').trim();
    if (!text || text.length < 6) return false;
    if ((text.includes('اسم الطالب') && (text.includes('الحضور') || text.includes('الإجراءات') || text.includes('الرقم'))) || text.includes('تحديد الكل حاضر')) return false;

    const controls = Array.from(row.querySelectorAll('button, a, label, span, div, input[type="radio"], input[type="checkbox"], select'));
    const hasPresentWord = controls.some(b => { const t = getControlLabel(b); return t === 'حاضر' || t === 'حضور'; });
    const hasAbsentWord = controls.some(b => { const t = getControlLabel(b); return t === 'غائب' || t === 'غياب' || t === 'متأخر'; });
    const hasRadioOrCheck = row.querySelectorAll('input[type="radio"], input[type="checkbox"]').length >= 1;
    const hasAttendanceSelect = Array.from(row.querySelectorAll('select')).some(sel =>
      Array.from(sel.options).some(o => o.text.includes('حاضر') || o.text.includes('غائب'))
    );
    if (!(hasPresentWord && hasAbsentWord) && !hasRadioOrCheck && !hasAttendanceSelect) return false;
    return Boolean(extractCleanName(row));
  }

  function collectStudentsFromDocument(doc, skipAppCheck) {
    const found = [];
    const strictRows = Array.from(doc.querySelectorAll('table tbody tr, table tr, .row, .list-group-item, .card'))
      .filter(r => (!skipAppCheck ? !r.closest('#sa-v48-app') : true) && isStudentAttendanceRow(r));
    for (const row of strictRows) {
      const name = extractCleanName(row);
      if (name && !found.some(x => x.name === name)) found.push({ name, rowEl: row });
    }
    if (found.length > 0) return found;

    const tables = Array.from(doc.querySelectorAll('table')).filter(t => !t.closest('#sa-v48-app') && !t.closest('nav, aside, .sidebar'));
    for (const tbl of tables) {
      const tblText = tbl.innerText || '';
      if (tblText.includes('الحصة الأولى') && tblText.includes('الحصة الثانية')) continue;
      const trs = Array.from(tbl.querySelectorAll('tbody tr, tr'));
      const tempRows = [];
      for (const tr of trs) {
        const name = extractCleanName(tr);
        if (name && !tempRows.some(x => x.name === name)) tempRows.push({ name, rowEl: tr });
      }
      if (tempRows.length >= 2) return tempRows;
    }
    return found;
  }

  function applyDomRowState(row, isPresent) {
    if (!row) return;
    row.style.backgroundColor = isPresent ? '#ecfdf5' : '#fef2f2';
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
      if (opt && sel.value !== opt.value) {
        sel.value = opt.value;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return;
    }
    const radios = Array.from(row.querySelectorAll('input[type="radio"]'));
    if (radios.length >= 2) {
      const matchRadio = radios.find(r => (r.parentElement?.innerText || r.getAttribute('title') || r.getAttribute('aria-label') || '').trim().includes(targetWord));
      if (matchRadio) { if (!matchRadio.checked) matchRadio.click(); }
      else { const targetRadio = isPresent ? radios[0] : radios[1]; if (targetRadio && !targetRadio.checked) targetRadio.click(); }
      return;
    }
    const chk = row.querySelector('input[type="checkbox"]');
    if (chk && chk.checked !== isPresent) chk.click();
  }

  // =========================================================================
  // 1. وكيل الإطارات الفرعية (iframes)
  // =========================================================================
  if (!IS_TOP) {
    if (window.saFrameAgentV48) return;
    window.saFrameAgentV48 = true;

    function scanFrameStudents(forceSend) {
      try {
        const selects = Array.from(document.querySelectorAll('select'));
        for (const sel of selects) {
          const allOpt = Array.from(sel.options).find(o => o.value === '-1' || o.text.includes('الكل') || o.text.includes('All') || Number(o.value) >= 100);
          if (allOpt && sel.value !== allOpt.value) {
            sel.value = allOpt.value;
            sel.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }
        const collected = collectStudentsFromDocument(document, true);
        const list = [];
        collected.forEach((item, idx) => {
          item.rowEl.setAttribute('data-sa-idx', String(idx));
          list.push({ idx, name: item.name });
        });
        if (list.length > 0) window.top.postMessage({ type: 'SA_V48_STUDENTS', students: list, force: Boolean(forceSend) }, '*');
        window.top.postMessage({ type: 'SA_V48_LATE_MODAL_STATE', open: Boolean(detectLateReasonModalInDoc(document)) }, '*');
      } catch (e) {}
    }

    window.addEventListener('message', (ev) => {
      try {
        if (!ev.data || typeof ev.data !== 'object') return;
        if (ev.data.type === 'SA_V48_FORCE_SCAN') scanFrameStudents(true);
        else if (ev.data.type === 'SA_V48_SET_STATE') {
          const row = document.querySelector(`[data-sa-idx="${ev.data.idx}"]`);
          if (row) applyDomRowState(row, ev.data.present);
        } else if (ev.data.type === 'SA_V48_SAVE') {
          const saveBtn = findSaveButtonInDoc(document);
          if (saveBtn) {
            saveBtn.click();
            window.top.postMessage({ type: 'SA_V48_SAVE_CLICKED', success: true }, '*');
          } else {
            window.top.postMessage({ type: 'SA_V48_SAVE_CLICKED', success: collectStudentsFromDocument(document, true).length > 0 }, '*');
          }
        }
      } catch (e) {}
    });

    setInterval(() => scanFrameStudents(false), 600);
    return;
  }

  // =========================================================================
  // 2. واجهة التطبيق الرئيسية في الصفحة العليا
  // =========================================================================
  if (window.smartAttendanceV48) return;
  window.smartAttendanceV48 = true;

  function setStageState(key, val) {
    try { if (val === null || val === undefined) sessionStorage.removeItem(key); else sessionStorage.setItem(key, val); } catch (e) {}
    try { if (val === null || val === undefined) localStorage.removeItem(key); else localStorage.setItem(key, val); } catch (e) {}
    try {
      const store = JSON.parse(window.name || '{}');
      if (store && typeof store === 'object') {
        if (val === null || val === undefined) delete store[key]; else store[key] = val;
        window.name = JSON.stringify(store);
      }
    } catch (e) {}
  }

  function getStageState(key) {
    try { const s = sessionStorage.getItem(key); if (s !== null) return s; } catch (e) {}
    try { const l = localStorage.getItem(key); if (l !== null) return l; } catch (e) {}
    try {
      const store = JSON.parse(window.name || '{}');
      if (store && typeof store === 'object' && key in store) return store[key];
    } catch (e) {}
    return null;
  }

  const WEEKS_CACHE_KEY = 'sa_v48_weeks_cache_map';
  const WEEK_OFFSET_KEY = 'sa_v48_week_offset';
  const VIEW_MODE_KEY = 'sa_v48_view_mode'; // 'weekly' | 'daily'
  const SELECTED_DAY_IDX_KEY = 'sa_v48_selected_day_idx'; // 0..4
  const ACTIVE_TAB_KEY = 'sa_v48_active_tab';
  const SCHOOL_SELECTED_KEY = 'sa_v48_school_selected';
  const SCHOOL_EXPAND_AFTER_KEY = 'sa_v48_school_expand_after';
  const LESSON_EXPAND_AFTER_KEY = 'sa_v48_lesson_expand_after';
  const CLICKED_SLOT_DATA_KEY = 'sa_v48_clicked_slot_data';
  const SCHEDULE_HIDDEN_KEY = 'sa_v48_schedule_hidden';
  const LESSON_ACTIVE_KEY = 'sa_v48_lesson_active';
  const MANUAL_LOCK_KEY = 'sa_v48_manual_lock';
  const ATTENDANCE_NAVIGATED_KEY = 'sa_v48_attendance_navigated';
  const PENDING_SAVE_RESULT_KEY = 'sa_v48_pending_save_result';
  const CURRENT_SLOT_ID_KEY = 'sa_v48_current_slot_id';

  let memoryManualLock = getStageState(MANUAL_LOCK_KEY);
  let activeStudentsList = [];
  let weeksCacheMap = {};
  let currentWeekOffset = Number(getStageState(WEEK_OFFSET_KEY) || '0');
  let viewMode = getStageState(VIEW_MODE_KEY) || 'weekly';
  let selectedDayIdx = Number(getStageState(SELECTED_DAY_IDX_KEY) || String(Math.min(4, Math.max(0, new Date().getDay()))));
  let scheduleFilter = 'all';
  let activeTab = getStageState(ACTIVE_TAB_KEY) || 'schedule';
  let lastSignature = '';
  let lastAttendanceActionTime = 0;
  let lastToggleTs = 0;
  let currentUiMode = 'minimized';
  let proactiveAutoClickedDone = false;
  let frameSaveClickedAck = false;
  let waitingForLateReasonModal = false;
  let lateReasonWatcherTimer = null;
  let lateModalOpenInFrame = false;
  let pendingCountsForToast = { present: 0, absent: 0 };
  let isSyncingWeek = false;

  try {
    const rawMap = getStageState(WEEKS_CACHE_KEY);
    if (rawMap) weeksCacheMap = JSON.parse(rawMap) || {};
  } catch (e) { weeksCacheMap = {}; }

  function getCachedScheduleForOffset(offset) {
    const k = getWeekCacheKey(offset);
    return Array.isArray(weeksCacheMap[k]) ? weeksCacheMap[k] : [];
  }

  function saveScheduleForOffset(offset, list) {
    const k = getWeekCacheKey(offset);
    weeksCacheMap[k] = list;
    setStageState(WEEKS_CACHE_KEY, JSON.stringify(weeksCacheMap));
  }

  function hasExplicitSelectedSlotOrLessonPage() {
    return Boolean(getStageState(CURRENT_SLOT_ID_KEY)) || getStageState(LESSON_ACTIVE_KEY) === '1' || detectLessonContentOnPage();
  }

  function detectLoginOrSchoolPickerPage() {
    const hrefLower = location.href.toLowerCase();
    const pageText = document.body ? (document.body.innerText || '') : '';
    return hrefLower.includes('login') || hrefLower.includes('signin') || hrefLower.includes('selectschool') || hrefLower.includes('changeschool') || pageText.includes('اختر المدرسة') || pageText.includes('اختيار المدرسة') || pageText.includes('تسجيل الدخول');
  }

  function detectLessonContentOnPage() {
    const hrefLower = location.href.toLowerCase();
    const pathOnly = hrefLower.split('?')[0];
    const pageText = document.body ? (document.body.innerText || '') : '';
    const hasTimetableGrid = pageText.includes('الحصة الأولى') && pageText.includes('الحصة الثانية') && (pageText.includes('الأحد') || pageText.includes('الإثنين') || pageText.includes('الاثنين'));
    if (hasTimetableGrid) return false;
    return pageText.includes('الحضور والتحفيز') || pageText.includes('تعديل محتويات الدرس') || pageText.includes('طباعة الدرس') || pageText.includes('رصد الغياب') || pageText.includes('تحديد الكل حاضر') || (pageText.includes('اسم الطالب') && pageText.includes('حالة الحضور')) || pathOnly.includes('lesson') || pathOnly.includes('attendance') || pathOnly.includes('session') || pathOnly.includes('classmanagement') || pathOnly.includes('lectures');
  }

  function detectTimetablePageOnPage() {
    if (detectLessonContentOnPage()) return false;
    const hrefLower = location.href.toLowerCase();
    const pathOnly = hrefLower.split('?')[0];
    const pageText = document.body ? (document.body.innerText || '') : '';
    const hasTimetableGrid = pageText.includes('الحصة الأولى') && pageText.includes('الحصة الثانية') && (pageText.includes('الأحد') || pageText.includes('الإثنين') || pageText.includes('الاثنين'));
    return hasTimetableGrid || pathOnly.includes('schedule') || pathOnly.includes('timetable');
  }

  // البحث عن أسهم التنقّل الحقيقية في جدول منصة مدرستي والنقر عليها لسحب الأسبوع المطلوب
  function clickMadrasatiWeekArrow(direction) {
    // direction: 'prev' (الأسبوع السابق) | 'next' (الأسبوع التالي)
    const isPrev = direction === 'prev';
    const candidates = Array.from(document.querySelectorAll('a, button, span[onclick], div[onclick], i')).filter(el => {
      if (el.closest('#sa-v48-app') || !isElementVisible(el)) return false;
      return true;
    });

    const keywordMatches = isPrev
      ? ['السابق', 'الأسبوع السابق', 'الاسبوع السابق', 'prev', 'previous', 'before']
      : ['التالي', 'الأسبوع التالي', 'الاسبوع التالي', 'next', 'after'];

    // 1) البحث عبر النص أو title أو aria-label
    let target = candidates.find(el => {
      const txt = `${getControlLabel(el)} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''} ${el.getAttribute('onclick') || ''}`.toLowerCase();
      return keywordMatches.some(k => txt.includes(k));
    });

    // 2) البحث عبر أيقونات الأسهم بجانب عبارة "الفترة" في المنصة
    if (!target) {
      const periodEls = Array.from(document.querySelectorAll('div, span, h3, h4, p, td, th')).filter(el => {
        if (el.closest('#sa-v48-app')) return false;
        const t = (el.innerText || '').trim();
        return t === 'الفترة' || (t.includes('144') && t.includes('-'));
      });
      for (const p of periodEls) {
        const container = p.parentElement?.parentElement || p.parentElement;
        if (!container) continue;
        const arrows = Array.from(container.querySelectorAll('a, button, [onclick], i.fa-chevron-right, i.fa-chevron-left, i.fa-angle-right, i.fa-angle-left')).filter(el => !el.closest('#sa-v48-app'));
        if (arrows.length >= 2) {
          // في الواجهة العربية RTL: السهم الأول (يمين) هو السابق، والأخير (يسار) هو التالي
          target = isPrev ? arrows[0] : arrows[arrows.length - 1];
          break;
        }
      }
    }

    if (target) {
      isSyncingWeek = true;
      updateSyncStatusText('⏳ جاري سحب جدول الأسبوع من منصة مدرستي...');
      target.click();
      setTimeout(() => {
        scrapeFullScheduleFromPage();
        isSyncingWeek = false;
        updateSyncStatusText('');
      }, 1500);
      setTimeout(() => {
        scrapeFullScheduleFromPage();
      }, 3000);
      return true;
    }
    return false;
  }

  function updateSyncStatusText(msg) {
    const el = document.getElementById('sa-sync-status-msg');
    if (el) {
      el.textContent = msg;
      el.style.display = msg ? 'block' : 'none';
    }
  }

  function scrapeFullScheduleFromPage() {
    const tables = Array.from(document.querySelectorAll('table')).filter(t => !t.closest('#sa-v48-app'));
    const daysKeywords = ['الأحد', 'الاحد', 'الإثنين', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الاربعاء', 'الخميس'];
    const extracted = [];

    for (const tbl of tables) {
      const tblText = tbl.innerText || '';
      const isScheduleTable = (tblText.includes('الحصة الأولى') || tblText.includes('الحصة 1')) && daysKeywords.some(d => tblText.includes(d));
      if (!isScheduleTable) continue;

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
          if (!rawTxt || rawTxt.length < 3 || rawTxt === '-' || rawTxt === '—') return;
          if (daysKeywords.some(d => rawTxt === d) || rawTxt.startsWith('الحصة ')) return;

          const colLabel = headers[cIdx] || `الحصة ${cIdx}`;
          const rawDay = isRowDay ? rowLabel : colLabel;
          const dayName = normalizeDayName(rawDay);
          const periodNum = isRowDay ? colLabel : rowLabel;
          const periodOrder = extractPeriodOrder(periodNum);

          const gMatch = rawTxt.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)/);
          const gradeName = gMatch ? gMatch[1].trim() : '';
          const sectionCode = gMatch ? gMatch[2].trim() : '';

          const isUnprepared = rawTxt.includes('لم يتم رصد') || rawTxt.includes('غير محضر') || rawTxt.includes('لم يرصد') || Boolean(cell.querySelector('.text-danger, .bg-danger, .badge-danger, [style*="red"], [style*="dc2626"], [style*="ef4444"]'));
          const isPrepared = !isUnprepared && (rawTxt.includes('تم رصد') || rawTxt.includes('محضرة') || rawTxt.includes('تم التحضير') || Boolean(cell.querySelector('.text-success, .bg-success, .badge-success, [style*="green"], [style*="10b981"]')));

          let subjectName = ALL_SAUDI_SUBJECTS.find(s => rawTxt.includes(s)) || '';
          let cleanedRest = rawTxt
            .replace(/لم يتم رصد الحضور/g, '')
            .replace(/تم رصد الحضور/g, '')
            .replace(/غير محضر(ة)?/g, '')
            .replace(/محضر(ة)?/g, '')
            .replace(gMatch ? gMatch[0] : '', '')
            .replace(/[!•✓✔]/g, '')
            .trim();

          let topicName = '';
          if (subjectName) {
            topicName = cleanedRest.replace(subjectName, '').replace(/^[-–—:|\s]+/, '').trim();
          } else {
            subjectName = cleanedRest.slice(0, 35) || 'حصة دراسية';
          }

          const linkEl = cell.tagName === 'A' ? cell : cell.querySelector('a[href]');
          const href = linkEl ? linkEl.href : '';

          extracted.push({
            id: `${getWeekCacheKey(currentWeekOffset)}_${dayName}_${periodOrder}_${subjectName}_${gradeName}_${sectionCode}`.replace(/\s+/g, '_'),
            dayName,
            periodNum,
            periodOrder,
            subjectName,
            topicName: topicName.slice(0, 45),
            gradeName: gradeName || '—',
            sectionCode: sectionCode || '—',
            prepared: isPrepared,
            href
          });
        });
      });
    }

    if (extracted.length > 0) {
      saveScheduleForOffset(currentWeekOffset, extracted);
      renderScheduleDashboard();
    }
    return extracted;
  }

  function markSlotAsPreparedInCache(subjectName, gradeName, sectionCode) {
    const list = getCachedScheduleForOffset(currentWeekOffset);
    if (!list || list.length === 0) return;
    let changed = false;
    const currentId = getStageState(CURRENT_SLOT_ID_KEY);
    const updated = list.map(item => {
      const matchSubj = subjectName && subjectName !== '—' && item.subjectName.includes(subjectName);
      const matchGrade = gradeName && gradeName !== '—' && item.gradeName.includes(gradeName);
      const matchSec = sectionCode && sectionCode !== '—' && item.sectionCode === sectionCode;
      if ((currentId && item.id === currentId) || (matchSubj && matchGrade && matchSec)) {
        changed = true;
        return { ...item, prepared: true };
      }
      return item;
    });
    if (changed) {
      saveScheduleForOffset(currentWeekOffset, updated);
      renderScheduleDashboard();
    }
  }

  function shiftWeek(delta) {
    currentWeekOffset += delta;
    setStageState(WEEK_OFFSET_KEY, String(currentWeekOffset));
    renderScheduleDashboard();
    if (detectTimetablePageOnPage()) {
      clickMadrasatiWeekArrow(delta < 0 ? 'prev' : 'next');
    } else {
      updateSyncStatusText('انتقل إلى صفحة «الجدول الدراسي» في المنصة ليتم سحب حصص هذا الأسبوع آلياً.');
    }
  }

  function shiftDay(delta) {
    let nextIdx = selectedDayIdx + delta;
    if (nextIdx > 4) {
      selectedDayIdx = 0;
      setStageState(SELECTED_DAY_IDX_KEY, '0');
      shiftWeek(1);
      return;
    }
    if (nextIdx < 0) {
      selectedDayIdx = 4;
      setStageState(SELECTED_DAY_IDX_KEY, '4');
      shiftWeek(-1);
      return;
    }
    selectedDayIdx = nextIdx;
    setStageState(SELECTED_DAY_IDX_KEY, String(selectedDayIdx));
    renderScheduleDashboard();
  }

  function setManualLock(val) { memoryManualLock = val; setStageState(MANUAL_LOCK_KEY, val); }
  function getManualLock() { return memoryManualLock || getStageState(MANUAL_LOCK_KEY); }

  function switchTab(tabName) {
    activeTab = tabName;
    setStageState(ACTIVE_TAB_KEY, tabName);
    const schedTabBtn = document.getElementById('sa-tab-schedule-btn');
    const attTabBtn = document.getElementById('sa-tab-att-btn');
    const schedPane = document.getElementById('sa-pane-schedule');
    const attPane = document.getElementById('sa-pane-attendance');
    if (!schedTabBtn || !attTabBtn || !schedPane || !attPane) return;

    if (tabName === 'schedule') {
      schedPane.style.display = 'flex';
      attPane.style.display = 'none';
      schedTabBtn.style.background = '#0d9488';
      schedTabBtn.style.color = '#ffffff';
      attTabBtn.style.background = '#e2e8f0';
      attTabBtn.style.color = '#334155';
      renderScheduleDashboard();
    } else {
      schedPane.style.display = 'none';
      attPane.style.display = 'flex';
      attTabBtn.style.background = '#0d9488';
      attTabBtn.style.color = '#ffffff';
      schedTabBtn.style.background = '#e2e8f0';
      schedTabBtn.style.color = '#334155';
      updateRefreshButtonAvailability();
    }
  }

  function updateRefreshButtonAvailability() {
    const btn = document.getElementById('sa-manual-refresh-students');
    if (!btn) return;
    const allowed = hasExplicitSelectedSlotOrLessonPage();
    btn.disabled = !allowed;
    btn.style.opacity = allowed ? '1' : '0.5';
    btn.style.cursor = allowed ? 'pointer' : 'not-allowed';
  }

  function renderScheduleDashboard() {
    const columnsWrap = document.getElementById('sa-week-columns-wrap');
    const stats = document.getElementById('sa-schedule-stats');
    const rangeLabelEl = document.getElementById('sa-period-range-text');
    const rangeTitleEl = document.getElementById('sa-period-title-text');
    const todayBtn = document.getElementById('sa-go-current-week-btn');
    const weeklyBtn = document.getElementById('sa-view-weekly-btn');
    const dailyBtn = document.getElementById('sa-view-daily-btn');
    if (!columnsWrap || !stats) return;

    const datesMap = getWeekDatesMap(currentWeekOffset);
    const activeDayObj = WEEK_DAYS[selectedDayIdx] || WEEK_DAYS[0];

    if (rangeTitleEl && rangeLabelEl) {
      if (viewMode === 'daily') {
        rangeTitleEl.textContent = `اليوم (${activeDayObj.key})`;
        rangeLabelEl.textContent = datesMap[activeDayObj.key];
      } else {
        rangeTitleEl.textContent = 'الفترة';
        rangeLabelEl.textContent = getWeekRangeLabel(currentWeekOffset);
      }
    }

    if (todayBtn) {
      todayBtn.style.display = (currentWeekOffset !== 0) ? 'inline-flex' : 'none';
    }

    if (weeklyBtn && dailyBtn) {
      if (viewMode === 'weekly') {
        weeklyBtn.style.background = '#0f766e'; weeklyBtn.style.color = '#fff';
        dailyBtn.style.background = '#e2e8f0'; dailyBtn.style.color = '#334155';
      } else {
        dailyBtn.style.background = '#0f766e'; dailyBtn.style.color = '#fff';
        weeklyBtn.style.background = '#e2e8f0'; weeklyBtn.style.color = '#334155';
      }
    }

    const weekList = getCachedScheduleForOffset(currentWeekOffset);
    const total = weekList.length;
    const preparedCount = weekList.filter(s => s.prepared).length;
    const unpreparedCount = total - preparedCount;

    stats.innerHTML = `
      <span style="background:#f1f5f9;color:#1e293b;padding:4px 10px;border-radius:8px;font-weight:bold;font-size:12px;">الكل: ${total}</span>
      <span style="background:#dcfce7;color:#166534;padding:4px 10px;border-radius:8px;font-weight:bold;font-size:12px;">محضّرة: ${preparedCount}</span>
      <span style="background:#fee2e2;color:#991b1b;padding:4px 10px;border-radius:8px;font-weight:bold;font-size:12px;">غير محضّرة: ${unpreparedCount}</span>
    `;

    const listToShow = scheduleFilter === 'unprepared' ? weekList.filter(s => !s.prepared) : weekList;
    const daysToRender = viewMode === 'daily' ? [activeDayObj] : WEEK_DAYS;

    if (total === 0) {
      columnsWrap.innerHTML = `
        <div style="width:100%;text-align:center;color:#64748b;padding:28px 14px;background:#ffffff;border:1.5px dashed #cbd5e1;border-radius:14px;line-height:1.8;font-size:14px;">
          لا توجد بيانات محفوظة لهذا الأسبوع (${getWeekRangeLabel(currentWeekOffset)}) بعد.<br>
          اضغط زر <b>«سحب / تحديث الجدول من منصة مدرستي»</b> بالأعلى لجلب حصصه آلياً.
        </div>
      `;
      return;
    }

    columnsWrap.innerHTML = daysToRender.map(dayObj => {
      const daySlots = listToShow
        .filter(s => normalizeDayName(s.dayName) === dayObj.key)
        .sort((a, b) => (a.periodOrder || extractPeriodOrder(a.periodNum)) - (b.periodOrder || extractPeriodOrder(b.periodNum)));

      const headerDate = datesMap[dayObj.key] || '';

      const cardsHtml = daySlots.length === 0
        ? `<div style="text-align:center;color:#94a3b8;font-size:12.5px;padding:16px 8px;border:1px dashed #cbd5e1;border-radius:10px;background:#f8fafc;">لا توجد حصص</div>`
        : daySlots.map(slot => {
            const bg = slot.prepared ? '#f0fdf4' : '#fef2f2';
            const border = slot.prepared ? '#22c55e' : '#ef4444';
            const badgeBg = slot.prepared ? '#16a34a' : '#dc2626';
            const statusText = slot.prepared ? 'محضّرة' : 'غير محضّرة';
            const titleColor = slot.prepared ? '#166534' : '#991b1b';

            return `
              <div style="background:${bg};border:2px solid ${border};border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:5px;box-shadow:0 2px 6px rgba(0,0,0,0.04);">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                  <span style="font-size:11.5px;font-weight:bold;color:#0f172a;background:#ffffff;padding:2px 6px;border-radius:6px;border:1px solid #cbd5e1;">
                    ${slot.periodNum}
                  </span>
                  <span style="font-size:10.5px;font-weight:bold;color:#ffffff;background:${badgeBg};padding:2px 8px;border-radius:99px;">
                    ${statusText}
                  </span>
                </div>

                <div style="font-size:14.5px;font-weight:bold;color:${titleColor};line-height:1.25;">
                  ${slot.subjectName}
                </div>

                ${slot.topicName ? `<div style="font-size:12px;color:#475569;line-height:1.3;">${slot.topicName}</div>` : ''}

                <div style="font-size:12px;color:#334155;font-weight:600;">
                  ${slot.gradeName} • فصل ${slot.sectionCode}
                </div>

                <button class="sa-slot-go-btn" data-slot-id="${slot.id}" type="button" style="margin-top:4px;width:100%;background:${slot.prepared ? '#15803d' : '#dc2626'};color:#ffffff;border:none;padding:8px;border-radius:8px;font-size:12.5px;font-weight:bold;cursor:pointer;touch-action:manipulation;">
                  ${slot.prepared ? 'عرض / تعديل التحضير' : '⚡ تحضير الحصة'}
                </button>
              </div>
            `;
          }).join('');

      return `
        <div style="background:#f1f5f9;border:1.5px solid #cbd5e1;border-radius:14px;padding:9px;display:flex;flex-direction:column;gap:8px;min-width:${viewMode === 'daily' ? '100%' : '190px'};flex:1;">
          <div style="background:linear-gradient(135deg,#0f766e,#0d9488);color:#ffffff;border-radius:10px;padding:8px;text-align:center;">
            <div style="font-weight:bold;font-size:14.5px;">${dayObj.key}</div>
            <div style="font-size:11.5px;opacity:0.95;margin-top:2px;">${headerDate}</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${cardsHtml}
          </div>
        </div>
      `;
    }).join('');

    columnsWrap.querySelectorAll('.sa-slot-go-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const sid = btn.getAttribute('data-slot-id');
        const slot = weekList.find(s => s.id === sid);
        if (!slot) return;

        setStageState(CURRENT_SLOT_ID_KEY, slot.id);
        setStageState(CLICKED_SLOT_DATA_KEY, JSON.stringify({
          subjectName: slot.subjectName,
          gradeName: slot.gradeName,
          sectionCode: slot.sectionCode,
          periodFromRow: slot.periodNum,
          dayName: slot.dayName,
          ts: Date.now()
        }));

        setManualLock(null);
        setStageState(SCHOOL_SELECTED_KEY, '1');
        setStageState(SCHEDULE_HIDDEN_KEY, null);
        setStageState(ATTENDANCE_NAVIGATED_KEY, null);
        setStageState(LESSON_ACTIVE_KEY, '1');
        setStageState(ACTIVE_TAB_KEY, 'attendance');
        activeStudentsList = [];
        lastSignature = '';
        proactiveAutoClickedDone = false;
        updateRefreshButtonAvailability();

        if (slot.href) {
          setStageState(LESSON_EXPAND_AFTER_KEY, String(Date.now() + 1200));
          window.location.href = slot.href;
        } else {
          navigateToSchedulePage();
        }
      };
    });
  }

  function detectAnyLateReasonModalOpen() {
    if (detectLateReasonModalInDoc(document)) return true;
    for (const f of document.querySelectorAll('iframe')) {
      try { if (f.contentDocument && detectLateReasonModalInDoc(f.contentDocument)) return true; } catch (e) {}
    }
    return lateModalOpenInFrame;
  }

  function showLateReasonBanner() {
    if (document.getElementById('sa-v48-late-banner')) return;
    const banner = document.createElement('div');
    banner.id = 'sa-v48-late-banner';
    banner.style.cssText = `
      position: fixed; top: 12px; left: 50%; transform: translateX(-50%);
      z-index: 2147483647; background: #fef3c7; color: #92400e;
      border: 2px solid #f59e0b; border-radius: 12px; padding: 10px 18px;
      font-family: 'Segoe UI', Tahoma, sans-serif; font-size: 14.5px; font-weight: bold;
      box-shadow: 0 8px 24px rgba(0,0,0,0.22); direction: rtl; text-align: center; max-width: 92vw;
    `;
    banner.innerHTML = '⚠️ تم تصغير الأداة لتظهر لك نافذة <b>سبب التحضير المتأخر</b> — أدخل السبب واضغط <b>حفظ/تأكيد</b> لتثبيت التحضير رسمياً.';
    (document.body || document.documentElement).appendChild(banner);
  }

  function hideLateReasonBanner() {
    const b = document.getElementById('sa-v48-late-banner');
    if (b) b.remove();
  }

  function navigateToSchedulePage() {
    hideLateReasonBanner();
    waitingForLateReasonModal = false;
    if (lateReasonWatcherTimer) { clearInterval(lateReasonWatcherTimer); lateReasonWatcherTimer = null; }

    setManualLock(null);
    setStageState(LESSON_ACTIVE_KEY, null);
    setStageState(CURRENT_SLOT_ID_KEY, null);
    setStageState(LESSON_EXPAND_AFTER_KEY, null);
    setStageState(ATTENDANCE_NAVIGATED_KEY, null);
    setStageState(SCHEDULE_HIDDEN_KEY, '1');
    setStageState(SCHOOL_EXPAND_AFTER_KEY, null);
    setStageState(ACTIVE_TAB_KEY, 'schedule');
    lastAttendanceActionTime = 0;
    lastSignature = '';
    activeStudentsList = [];
    proactiveAutoClickedDone = false;

    const scheduleLink = Array.from(document.querySelectorAll('a[href]')).find(a => {
      if (a.closest('#sa-v48-app')) return false;
      const txt = (a.innerText || '').trim();
      const href = (a.getAttribute('href') || '').toLowerCase();
      return (txt === 'الجدول الدراسي' || txt === 'الجدول المدرسي' || href.includes('schedule')) && !href.includes('lesson');
    });

    if (scheduleLink) scheduleLink.click();
    else window.location.href = 'https://schools.madrasati.sa/Home/Index';
  }

  function showAttendanceStatusPopup(isSuccess, subDetail, goScheduleAfter) {
    try {
      hideLateReasonBanner();
      const existing = document.getElementById('sa-v48-result-toast');
      if (existing) existing.remove();

      if (isSuccess) {
        markSlotAsPreparedInCache(
          document.getElementById('sa-disp-subj')?.textContent || '',
          document.getElementById('sa-disp-grade')?.textContent || '',
          document.getElementById('sa-disp-sec')?.textContent || ''
        );
      }

      const overlay = document.createElement('div');
      overlay.id = 'sa-v48-result-toast';
      overlay.style.cssText = `
        position: fixed; inset: 0; z-index: 2147483647;
        background: rgba(15, 23, 42, 0.52); display: flex; align-items: center; justify-content: center;
        padding: 16px; font-family: 'Segoe UI', Tahoma, sans-serif; direction: rtl;
      `;

      const borderColor = isSuccess ? '#10b981' : '#ef4444';
      const iconBg = isSuccess ? '#ecfdf5' : '#fef2f2';
      const titleColor = isSuccess ? '#065f46' : '#991b1b';
      const btnBg = isSuccess ? '#0d9488' : '#dc2626';
      const titleText = isSuccess ? 'تم التحضير بنجاح' : 'فشل التحضير';
      const iconSvg = isSuccess
        ? `<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 12.5l2.8 2.8L16.5 9"/></svg>`
        : `<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`;

      overlay.innerHTML = `
        <div style="background:#ffffff;border:3px solid ${borderColor};border-radius:18px;padding:22px;max-width:340px;width:100%;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,0.35);">
          <div style="width:68px;height:68px;border-radius:50%;background:${iconBg};margin:0 auto 12px;display:flex;align-items:center;justify-content:center;">${iconSvg}</div>
          <div style="font-size:21px;font-weight:bold;color:${titleColor};margin-bottom:8px;">${titleText}</div>
          <div style="font-size:14px;color:#475569;line-height:1.6;margin-bottom:16px;">
            ${subDetail || ''}<br>
            <span style="font-size:12px;color:#64748b;">سيتم تحديث جدول الحصص والعودة إليه بعد 5 ثوانٍ...</span>
          </div>
          <button id="sa-v48-close-toast-btn" type="button" style="background:${btnBg};color:#ffffff;border:none;padding:10px 24px;border-radius:10px;font-size:15px;font-weight:bold;cursor:pointer;width:100%;">
            عرض جدول الحصص الآن
          </button>
        </div>
      `;

      (document.body || document.documentElement).appendChild(overlay);

      let closed = false;
      const closeAndGoFn = () => {
        if (closed) return;
        closed = true;
        if (overlay && overlay.parentNode) overlay.remove();
        if (goScheduleAfter) {
          switchTab('schedule');
          applyUiMode('full');
        } else {
          setManualLock('minimized');
          applyUiMode('minimized');
        }
      };

      document.getElementById('sa-v48-close-toast-btn').onclick = closeAndGoFn;
      overlay.onclick = (e) => { if (e.target === overlay) closeAndGoFn(); };
      setTimeout(closeAndGoFn, 5000);
    } catch (e) {}
  }

  function startWatchingLateReasonModal(presentCount, absentCount) {
    pendingCountsForToast = { present: presentCount, absent: absentCount };
    waitingForLateReasonModal = true;
    setManualLock('minimized');
    applyUiMode('minimized');
    showLateReasonBanner();

    if (lateReasonWatcherTimer) clearInterval(lateReasonWatcherTimer);
    lateReasonWatcherTimer = setInterval(() => {
      if (!waitingForLateReasonModal) { clearInterval(lateReasonWatcherTimer); lateReasonWatcherTimer = null; return; }
      if (!detectAnyLateReasonModalOpen()) {
        waitingForLateReasonModal = false;
        clearInterval(lateReasonWatcherTimer);
        lateReasonWatcherTimer = null;
        hideLateReasonBanner();
        const pageTxt = document.body ? (document.body.innerText || '') : '';
        const hasError = pageTxt.includes('حدث خطأ') || pageTxt.includes('تعذر الحفظ') || pageTxt.includes('فشل الحفظ') || pageTxt.includes('غير مسموح');
        if (hasError) showAttendanceStatusPopup(false, 'تعذر اعتماد الحضور بعد إدخال سبب التأخير.', true);
        else showAttendanceStatusPopup(true, `الحاضرون: <b>${pendingCountsForToast.present}</b>  |  الغائبون: <b>${pendingCountsForToast.absent}</b>`, true);
      }
    }, 500);
  }

  function expandPaginationIfPresent(doc) {
    try {
      for (const sel of Array.from(doc.querySelectorAll('select')).filter(s => !s.closest('#sa-v48-app'))) {
        const allOpt = Array.from(sel.options).find(o => o.value === '-1' || o.text.includes('الكل') || o.text.includes('All') || Number(o.value) >= 100);
        if (allOpt && sel.value !== allOpt.value) {
          sel.value = allOpt.value;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    } catch (e) {}
  }

  function isInsideNavigationOrSidebar(el) {
    if (!el) return true;
    if (el.closest('nav, aside, header, footer, .sidebar, .main-menu, .side-menu, #sidebar, #nav, .navbar, .navigation')) return true;
    const href = (el.getAttribute && el.getAttribute('href') ? el.getAttribute('href') : '').toLowerCase();
    return href.includes('report') || href.includes('statistic') || href.includes('dashboard');
  }

  function openLessonAttendanceSafely() {
    const allowedPhrases = ['الحضور والتحفيز', 'رصد الغياب', 'رصد الحضور', 'تحضير الطلاب'];
    const candidates = Array.from(document.querySelectorAll('a, button, span, div[onclick], [role="tab"]')).filter(el => {
      if (el.closest('#sa-v48-app') || isInsideNavigationOrSidebar(el)) return false;
      const txt = getControlLabel(el);
      if (!txt || txt.length > 40 || txt.includes('تقرير') || txt.includes('تقارير') || txt.includes('إحصائيات') || txt.includes('الجدول')) return false;
      return allowedPhrases.some(phrase => txt === phrase || txt.includes(phrase));
    });
    if (candidates.length === 0) return false;
    candidates.sort((a, b) => {
      const aM = getControlLabel(a).includes('الحضور والتحفيز') ? 0 : 1;
      const bM = getControlLabel(b).includes('الحضور والتحفيز') ? 0 : 1;
      if (aM !== bM) return aM - bM;
      return ((a.tagName === 'A' || a.tagName === 'BUTTON') ? 0 : 1) - ((b.tagName === 'A' || b.tagName === 'BUTTON') ? 0 : 1);
    });
    const targetEl = candidates[0];
    const linkEl = targetEl.tagName === 'A' ? targetEl : targetEl.closest('a');
    if (linkEl) {
      const rawHref = linkEl.getAttribute('href') || '';
      if (rawHref && !rawHref.startsWith('#') && !rawHref.toLowerCase().startsWith('javascript')) {
        if (getStageState(ATTENDANCE_NAVIGATED_KEY) !== linkEl.href) {
          setStageState(ATTENDANCE_NAVIGATED_KEY, linkEl.href);
          window.location.href = linkEl.href;
          return true;
        }
      }
    }
    targetEl.click();
    targetEl.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    return true;
  }

  function triggerInstantStudentFetch(resetNavLock) {
    if (!hasExplicitSelectedSlotOrLessonPage()) {
      const statusEl = document.getElementById('sa-auto-status');
      if (statusEl) {
        statusEl.style.color = '#991b1b';
        statusEl.textContent = '⚠️ يرجى اختيار حصة محددة من تبويب «جدول حصصي» أولاً.';
      }
      return;
    }
    if (resetNavLock) setStageState(ATTENDANCE_NAVIGATED_KEY, null);
    lastAttendanceActionTime = 0;
    lastSignature = '';
    openLessonAttendanceSafely();
    document.querySelectorAll('iframe').forEach(f => { try { f.contentWindow.postMessage({ type: 'SA_V48_FORCE_SCAN' }, '*'); } catch (err) {} });
    evaluateCurrentStageAndMode(true);
  }

  function runProactiveRefreshButtonPress() {
    if (!hasExplicitSelectedSlotOrLessonPage()) return;
    if (proactiveAutoClickedDone || activeStudentsList.length > 0) return;
    proactiveAutoClickedDone = true;
    [300, 1000, 1800, 2800].forEach((delay, idx) => {
      setTimeout(() => { if (activeStudentsList.length === 0) triggerInstantStudentFetch(idx === 0); }, delay);
    });
  }

  function onGlobalInteractionCapture(e) {
    try {
      const target = e.target;
      if (!target || target.closest('#sa-v48-app') || target.closest('#sa-v48-result-toast') || target.closest('#sa-v48-late-banner')) return;
      const clickable = target.closest('a, button, .card, [onclick], label, tr, li');
      if (clickable) {
        const txt = (clickable.innerText || '').trim();
        const href = (clickable.getAttribute('href') || '').toLowerCase();
        if ((txt.includes('ابتدائية') || txt.includes('متوسطة') || txt.includes('ثانوية') || txt.includes('مدرسة') || href.includes('selectschool') || href.includes('changeschool') || href.includes('school')) && !txt.includes('الجدول الدراسي') && !txt.includes('الجدول المدرسي')) {
          setManualLock(null);
          setStageState(SCHOOL_SELECTED_KEY, '1');
          setStageState(SCHEDULE_HIDDEN_KEY, null);
          setStageState(LESSON_ACTIVE_KEY, null);
          setStageState(CURRENT_SLOT_ID_KEY, null);
          setStageState(LESSON_EXPAND_AFTER_KEY, null);
          setStageState(ATTENDANCE_NAVIGATED_KEY, null);
          setStageState(ACTIVE_TAB_KEY, 'schedule');
          setStageState(SCHOOL_EXPAND_AFTER_KEY, String(Date.now() + 2000));
        }
      }
    } catch (e) {}
  }

  document.addEventListener('click', onGlobalInteractionCapture, true);
  document.addEventListener('touchend', onGlobalInteractionCapture, { capture: true, passive: true });

  function readLiveLessonFromPage() {
    let clickedSlot = null;
    try {
      const raw = JSON.parse(getStageState(CLICKED_SLOT_DATA_KEY) || 'null');
      if (raw && (Date.now() - raw.ts) < 25 * 60 * 1000) clickedSlot = raw;
    } catch (e) {}

    const visibleText = document.body ? (document.body.innerText || '') : '';
    const lines = visibleText.split('\n').map(l => l.trim()).filter(Boolean);
    const periodMap = { 'الأولى': '1 (الأولى)', 'الثانية': '2 (الثانية)', 'الثالثة': '3 (الثالثة)', 'الرابعة': '4 (الرابعة)', 'الخامسة': '5 (الخامسة)', 'السادسة': '6 (السادسة)', 'السابعة': '7 (السابعة)', 'الثامنة': '8 (الثامنة)' };

    let periodNumber = '', lessonAndGradeLine = '';
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^الحصة\s+(الأولى|الثانية|الثالثة|الرابعة|الخامسة|السادسة|السابعة|الثامنة)$/);
      if (m) { periodNumber = periodMap[m[1]] || m[1]; if (lines[i + 1]) lessonAndGradeLine = lines[i + 1]; break; }
    }
    if (!periodNumber && clickedSlot && clickedSlot.periodFromRow) periodNumber = clickedSlot.periodFromRow;

    const searchTarget = lessonAndGradeLine || visibleText;
    const gradeMatch = searchTarget.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)?/);
    const gradeName = (gradeMatch ? gradeMatch[1].trim() : '') || (clickedSlot?.gradeName || '—');
    const sectionCode = (gradeMatch && gradeMatch[2] && !['ص', 'م', 'من', 'إلى'].includes(gradeMatch[2])) ? gradeMatch[2].trim() : (clickedSlot?.sectionCode || '1');
    let lessonName = lessonAndGradeLine ? (gradeMatch ? lessonAndGradeLine.replace(gradeMatch[0], '').trim() : lessonAndGradeLine.trim()) : '';
    const subjectName = ALL_SAUDI_SUBJECTS.find(s => searchTarget.includes(s)) || (clickedSlot?.subjectName || lessonName || '—');

    return { periodNumber: periodNumber || 'الحصة الحالية', lessonName: lessonName || subjectName || '—', subjectName, gradeName, sectionCode };
  }

  window.addEventListener('message', (ev) => {
    if (!ev.data || typeof ev.data !== 'object') return;
    if (ev.data.type === 'SA_V48_STUDENTS' && Array.isArray(ev.data.students)) {
      if (!hasExplicitSelectedSlotOrLessonPage()) return;
      const incoming = ev.data.students;
      const sig = incoming.map(s => s.name).join('|');
      if (!ev.data.force && sig === lastSignature && activeStudentsList.length === incoming.length) return;
      lastSignature = sig;
      const mapped = incoming.map(s => ({ name: s.name, present: true, fromFrame: true, frameIdx: s.idx, rowEl: null }));
      mapped.forEach(st => broadcastFrameState(st.frameIdx, true));
      populateStudentsAutomatically(mapped);
    } else if (ev.data.type === 'SA_V48_SAVE_CLICKED') {
      if (ev.data.success) frameSaveClickedAck = true;
    } else if (ev.data.type === 'SA_V48_LATE_MODAL_STATE') {
      lateModalOpenInFrame = Boolean(ev.data.open);
    }
  });

  function broadcastFrameState(idx, present) {
    document.querySelectorAll('iframe').forEach(f => { try { f.contentWindow.postMessage({ type: 'SA_V48_SET_STATE', idx, present }, '*'); } catch (e) {} });
  }

  function applyUiMode(mode) {
    const app = document.getElementById('sa-v48-app');
    const miniCard = document.getElementById('sa-v48-mini-card');
    const fullWrap = document.getElementById('sa-v48-full-wrap');
    if (!app || !miniCard || !fullWrap) return;

    currentUiMode = mode;
    app.style.display = 'flex';

    if (mode === 'minimized') {
      fullWrap.style.display = 'none';
      miniCard.style.display = 'flex';
      app.style.inset = 'auto auto 12px 12px';
      app.style.top = 'auto'; app.style.left = '12px'; app.style.right = 'auto'; app.style.bottom = '12px';
      app.style.width = 'auto'; app.style.maxWidth = 'calc(100vw - 24px)'; app.style.height = 'auto';
      app.style.borderRadius = '14px'; app.style.background = 'linear-gradient(135deg,#0d9488,#0f766e)';
      app.style.border = '2px solid #ffffff'; app.style.boxShadow = '0 8px 24px rgba(0,0,0,0.32)';
    } else {
      miniCard.style.display = 'none';
      fullWrap.style.display = 'flex';
      app.style.top = '2dvh'; app.style.left = '1vw'; app.style.right = '1vw'; app.style.bottom = '2dvh';
      app.style.width = '98vw'; app.style.maxWidth = '98vw'; app.style.height = '96dvh'; app.style.maxHeight = '96dvh';
      app.style.borderRadius = '16px'; app.style.background = '#f8fafc';
      app.style.border = '2px solid #0d9488'; app.style.boxShadow = '0 16px 48px rgba(0,0,0,0.38)';
    }
  }

  function handleManualExpand(e) {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    const now = Date.now(); if (now - lastToggleTs < 350) return; lastToggleTs = now;
    setManualLock('full');
    setStageState(SCHOOL_EXPAND_AFTER_KEY, null);
    setStageState(LESSON_EXPAND_AFTER_KEY, null);
    applyUiMode('full');
    switchTab(activeTab);
  }

  function handleManualMinimize(e) {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    const now = Date.now(); if (now - lastToggleTs < 350) return; lastToggleTs = now;
    setManualLock('minimized');
    setStageState(SCHOOL_EXPAND_AFTER_KEY, null);
    setStageState(LESSON_EXPAND_AFTER_KEY, null);
    applyUiMode('minimized');
  }

  function buildAppUI() {
    try {
      const targetRoot = document.body || document.documentElement;
      if (!targetRoot || document.getElementById('sa-v48-app')) return;

      const app = document.createElement('div');
      app.id = 'sa-v48-app';
      app.style.cssText = `
        position: fixed; bottom: 12px; left: 12px; z-index: 2147483647;
        width: auto; height: auto; border-radius: 14px;
        background: linear-gradient(135deg,#0d9488,#0f766e);
        border: 2px solid #ffffff; box-shadow: 0 8px 24px rgba(0,0,0,0.32);
        font-family: 'Segoe UI', Tahoma, sans-serif; direction: rtl;
        display: flex; flex-direction: column; overflow: hidden; box-sizing: border-box;
      `;

      app.innerHTML = `
        <div id="sa-v48-mini-card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;color:#ffffff;cursor:pointer;touch-action:manipulation;">
          <div style="display:flex;align-items:center;gap:8px;">
            <div style="background:rgba(255,255,255,0.2);padding:5px;border-radius:9px;display:flex;">
              <svg width="22" height="22" viewBox="0 0 100 100" fill="#ffffff"><circle cx="50" cy="34" r="14"/><path d="M26 76c0-13 11-22 24-22s24 9 24 22z"/></svg>
            </div>
            <div style="line-height:1.2;">
              <div style="font-weight:bold;font-size:13.5px;white-space:nowrap;">أداة التحضير الذكي</div>
              <div style="font-size:10.5px;opacity:0.95;white-space:nowrap;">تصميم: عبد الرحمن الثقفي</div>
            </div>
          </div>
          <button id="sa-expand-btn" type="button" style="background:#ffffff;color:#0f766e;border:none;padding:6px 12px;border-radius:8px;font-size:13.5px;font-weight:bold;cursor:pointer;touch-action:manipulation;">+ فتح</button>
        </div>

        <div id="sa-v48-full-wrap" style="display:none;flex-direction:column;width:100%;height:100%;box-sizing:border-box;">
          <div style="background:linear-gradient(135deg,#0d9488,#0f766e);color:#fff;padding:10px 16px;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
            <div>
              <div style="font-weight:bold;font-size:16.5px;">أداة التحضير الذكي — الجدول الأسبوعي واليومي</div>
              <div style="font-size:11.5px;opacity:0.95;">تصميم: عبد الرحمن الثقفي</div>
            </div>
            <button id="sa-min-toggle-btn" type="button" style="background:#ffffff;color:#0f766e;border:none;width:40px;height:40px;border-radius:10px;font-size:22px;font-weight:bold;cursor:pointer;touch-action:manipulation;">—</button>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px 14px 4px;background:#f8fafc;flex-shrink:0;">
            <button id="sa-tab-schedule-btn" type="button" style="padding:10px;border:none;border-radius:10px;font-weight:bold;font-size:14px;cursor:pointer;touch-action:manipulation;">📅 جدول حصصي</button>
            <button id="sa-tab-att-btn" type="button" style="padding:10px;border:none;border-radius:10px;font-weight:bold;font-size:14px;cursor:pointer;touch-action:manipulation;">✅ تحضير الحصة</button>
          </div>

          <div id="sa-pane-schedule" style="display:flex;flex-direction:column;gap:9px;padding:8px 14px 14px;overflow-y:auto;flex:1;-webkit-overflow-scrolling:touch;">
            
            <!-- شريط التنقل بين الأسابيع والأيام مطابق للتصميم المرفق -->
            <div style="background:#ffffff;border:1.5px solid #cbd5e1;border-radius:14px;padding:8px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;box-shadow:0 2px 8px rgba(0,0,0,0.04);">
              <button id="sa-nav-prev-btn" type="button" title="السابق" style="background:#f1f5f9;border:1.5px solid #cbd5e1;color:#0f172a;width:40px;height:40px;border-radius:10px;font-size:20px;font-weight:bold;cursor:pointer;display:flex;align-items:center;justify-content:center;touch-action:manipulation;">›</button>
              
              <div style="text-align:center;flex:1;">
                <div id="sa-period-title-text" style="font-size:13.5px;font-weight:bold;color:#0f172a;">الفترة</div>
                <div id="sa-period-range-text" style="font-size:14px;font-weight:bold;color:#0f766e;direction:ltr;margin-top:2px;">—</div>
                <button id="sa-go-current-week-btn" type="button" style="display:none;margin-top:4px;background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd;padding:2px 10px;border-radius:99px;font-size:11px;font-weight:bold;cursor:pointer;">↩ العودة للأسبوع الحالي</button>
              </div>

              <button id="sa-nav-next-btn" type="button" title="التالي" style="background:#f1f5f9;border:1.5px solid #cbd5e1;color:#0f172a;width:40px;height:40px;border-radius:10px;font-size:20px;font-weight:bold;cursor:pointer;display:flex;align-items:center;justify-content:center;touch-action:manipulation;">‹</button>
            </div>

            <div id="sa-sync-status-msg" style="display:none;text-align:center;font-size:12.5px;font-weight:bold;color:#0f766e;background:#f0fdfa;border:1px solid #99f6e4;padding:6px 10px;border-radius:9px;"></div>

            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
              <div id="sa-schedule-stats" style="display:flex;gap:6px;flex-wrap:wrap;"></div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button id="sa-view-weekly-btn" type="button" style="padding:5px 10px;border:none;border-radius:8px;font-size:12px;font-weight:bold;cursor:pointer;">أسبوعي</button>
                <button id="sa-view-daily-btn" type="button" style="padding:5px 10px;border:none;border-radius:8px;font-size:12px;font-weight:bold;cursor:pointer;">يومي</button>
                <button id="sa-filter-all" type="button" style="background:#0f766e;color:#fff;border:none;padding:5px 10px;border-radius:8px;font-size:12px;font-weight:bold;cursor:pointer;">الكل</button>
                <button id="sa-filter-unprep" type="button" style="background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;padding:5px 10px;border-radius:8px;font-size:12px;font-weight:bold;cursor:pointer;">غير المحضّرة فقط</button>
              </div>
            </div>

            <button id="sa-sync-schedule-btn" type="button" style="width:100%;background:linear-gradient(135deg,#0f766e,#115e59);color:#fff;border:none;padding:11px;border-radius:12px;font-weight:bold;font-size:14.5px;cursor:pointer;touch-action:manipulation;">
              🔄 سحب / تحديث الجدول من منصة مدرستي
            </button>

            <div id="sa-week-columns-wrap" style="display:flex;gap:10px;align-items:flex-start;overflow-x:auto;padding-bottom:10px;-webkit-overflow-scrolling:touch;"></div>
          </div>

          <div id="sa-pane-attendance" style="display:none;flex-direction:column;gap:10px;padding:10px 14px 14px;overflow-y:auto;flex:1;-webkit-overflow-scrolling:touch;">
            <div style="background:#ffffff;border:1.5px solid #99f6e4;border-radius:13px;padding:10px;">
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:7px;text-align:center;">
                <div style="background:#f0fdfa;padding:7px 4px;border-radius:9px;"><div style="font-size:10.5px;color:#64748b;font-weight:bold;">الحصة</div><div id="sa-disp-pnum" style="font-size:13.5px;color:#0f766e;font-weight:bold;">—</div></div>
                <div style="background:#f0fdfa;padding:7px 4px;border-radius:9px;"><div style="font-size:10.5px;color:#64748b;font-weight:bold;">المادة</div><div id="sa-disp-subj" style="font-size:13.5px;color:#0f766e;font-weight:bold;">—</div></div>
                <div style="background:#f0fdfa;padding:7px 4px;border-radius:9px;"><div style="font-size:10.5px;color:#64748b;font-weight:bold;">الصف / الفصل</div><div style="font-size:13.5px;color:#0f766e;font-weight:bold;"><span id="sa-disp-grade">—</span> (<span id="sa-disp-sec">—</span>)</div></div>
                <div style="background:#f0fdfa;padding:7px 6px;border-radius:9px;grid-column:span 2;"><div style="font-size:10.5px;color:#64748b;font-weight:bold;">عنوان الدرس</div><div id="sa-disp-lname" style="font-size:13.5px;color:#0f766e;font-weight:bold;">—</div></div>
                <div style="background:#f0fdfa;padding:7px 4px;border-radius:9px;"><div style="font-size:10.5px;color:#64748b;font-weight:bold;">الطلاب</div><div id="sa-disp-count" style="font-size:13.5px;color:#0f766e;font-weight:bold;">0 طالب</div></div>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;flex-wrap:wrap;">
                <div id="sa-auto-status" style="font-size:12.5px;font-weight:bold;color:#065f46;flex:1;">اختر حصة من تبويب «جدول حصصي» لجلب طلابها مباشرة.</div>
                <button id="sa-manual-refresh-students" type="button" style="background:#0d9488;border:none;color:#fff;padding:7px 11px;border-radius:8px;font-size:12px;font-weight:bold;cursor:pointer;">🔄 تحديث الطلاب</button>
              </div>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <div style="background:#ecfdf5;border:1.5px solid #6ee7b7;color:#065f46;padding:8px;border-radius:11px;text-align:center;font-size:15px;font-weight:bold;">✅ الحاضرون: <span id="sa-present-num">0</span></div>
              <div style="background:#fef2f2;border:1.5px solid #fca5a5;color:#991b1b;padding:8px;border-radius:11px;text-align:center;font-size:15px;font-weight:bold;">❌ الغائبون: <span id="sa-absent-num">0</span></div>
            </div>

            <div id="sa-students-list-box" style="flex:1;min-height:140px;overflow-y:auto;background:#ffffff;border:1.5px solid #cbd5e1;border-radius:13px;padding:9px;">
              <div style="text-align:center;color:#64748b;padding:24px 12px;font-size:14px;">اختر حصة من جدول حصصك ليتم جلب جميع الطلاب وتحضيرهم تلقائياً.</div>
            </div>

            <button id="sa-save-madrasati-btn" type="button" style="width:100%;background:#0d9488;color:#fff;border:none;padding:14px;border-radius:12px;font-weight:bold;font-size:16px;cursor:pointer;">💾 حفظ الغياب في منصة مدرستي الآن</button>

            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:7px;">
              <button id="sa-pr-all" type="button" style="background:#fff;border:1.5px solid #cbd5e1;color:#1e293b;padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">🖨️ الكل</button>
              <button id="sa-pr-pres" type="button" style="background:#ecfdf5;border:1.5px solid #a7f3d0;color:#065f46;padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">✅ الحاضرون</button>
              <button id="sa-pr-abs" type="button" style="background:#fef2f2;border:1.5px solid #fecaca;color:#991b1b;padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">❌ الغائبون</button>
            </div>
          </div>
        </div>
      `;

      targetRoot.appendChild(app);

      ['pointerup', 'touchend', 'click'].forEach(evName => {
        document.getElementById('sa-v48-mini-card').addEventListener(evName, handleManualExpand);
        document.getElementById('sa-expand-btn').addEventListener(evName, handleManualExpand);
        document.getElementById('sa-min-toggle-btn').addEventListener(evName, handleManualMinimize);
      });

      document.getElementById('sa-tab-schedule-btn').onclick = () => switchTab('schedule');
      document.getElementById('sa-tab-att-btn').onclick = () => switchTab('attendance');

      document.getElementById('sa-nav-prev-btn').onclick = () => {
        if (viewMode === 'daily') shiftDay(-1);
        else shiftWeek(-1);
      };
      document.getElementById('sa-nav-next-btn').onclick = () => {
        if (viewMode === 'daily') shiftDay(1);
        else shiftWeek(1);
      };
      document.getElementById('sa-go-current-week-btn').onclick = () => {
        currentWeekOffset = 0;
        setStageState(WEEK_OFFSET_KEY, '0');
        updateSyncStatusText('');
        renderScheduleDashboard();
      };

      document.getElementById('sa-view-weekly-btn').onclick = () => {
        viewMode = 'weekly';
        setStageState(VIEW_MODE_KEY, 'weekly');
        renderScheduleDashboard();
      };
      document.getElementById('sa-view-daily-btn').onclick = () => {
        viewMode = 'daily';
        setStageState(VIEW_MODE_KEY, 'daily');
        renderScheduleDashboard();
      };

      document.getElementById('sa-filter-all').onclick = () => { scheduleFilter = 'all'; renderScheduleDashboard(); };
      document.getElementById('sa-filter-unprep').onclick = () => { scheduleFilter = 'unprepared'; renderScheduleDashboard(); };
      document.getElementById('sa-sync-schedule-btn').onclick = () => {
        if (detectTimetablePageOnPage()) {
          scrapeFullScheduleFromPage();
          updateSyncStatusText('✅ تم تحديث بيانات الأسبوع الحالي.');
          setTimeout(() => updateSyncStatusText(''), 2500);
        } else {
          navigateToSchedulePage();
        }
      };

      document.getElementById('sa-manual-refresh-students').onclick = () => { triggerInstantStudentFetch(true); };
      document.getElementById('sa-save-madrasati-btn').onclick = commitAttendanceToMadrasati;
      document.getElementById('sa-pr-all').onclick = () => printSheet('all');
      document.getElementById('sa-pr-pres').onclick = () => printSheet('present');
      document.getElementById('sa-pr-abs').onclick = () => printSheet('absent');

      switchTab(activeTab);
      updateRefreshButtonAvailability();
      checkPendingPostReloadSaveResult();
      evaluateCurrentStageAndMode(false);
    } catch (err) {}
  }

  function checkPendingPostReloadSaveResult() {
    try {
      const raw = getStageState(PENDING_SAVE_RESULT_KEY);
      if (!raw) return;
      setStageState(PENDING_SAVE_RESULT_KEY, null);
      const data = JSON.parse(raw);
      if (!data || (Date.now() - data.ts) > 20000) return;
      if (detectAnyLateReasonModalOpen()) { startWatchingLateReasonModal(data.present, data.absent); return; }
      const bodyTxt = document.body ? (document.body.innerText || '') : '';
      const hasErrorMsg = bodyTxt.includes('حدث خطأ') || bodyTxt.includes('فشل') || bodyTxt.includes('تعذر الحفظ') || bodyTxt.includes('غير مسموح');
      if (hasErrorMsg) showAttendanceStatusPopup(false, 'تعذر اعتماد الحضور في منصة مدرستي.', true);
      else showAttendanceStatusPopup(true, `الحاضرون: <b>${data.present}</b>  |  الغائبون: <b>${data.absent}</b>`, true);
    } catch (e) {}
  }

  function evaluateCurrentStageAndMode(forceScan) {
    try {
      if (!document.getElementById('sa-v48-app')) buildAppUI();
      updateRefreshButtonAvailability();

      if (detectLoginOrSchoolPickerPage()) {
        setStageState(SCHOOL_SELECTED_KEY, null);
        setStageState(LESSON_ACTIVE_KEY, null);
        setStageState(CURRENT_SLOT_ID_KEY, null);
        if (currentUiMode !== 'minimized') applyUiMode('minimized');
        return;
      }

      if (waitingForLateReasonModal || detectAnyLateReasonModalOpen()) {
        if (currentUiMode !== 'minimized') applyUiMode('minimized');
        return;
      }

      const inTimetablePageNow = detectTimetablePageOnPage();
      if (inTimetablePageNow && !isSyncingWeek) scrapeFullScheduleFromPage();

      const inLessonPageNow = detectLessonContentOnPage();
      const manualLock = getManualLock();
      const schoolExpandAfterTs = Number(getStageState(SCHOOL_EXPAND_AFTER_KEY) || '0');
      const lessonExpandAfterTs = Number(getStageState(LESSON_EXPAND_AFTER_KEY) || '0');
      const waitingForSchoolPage = schoolExpandAfterTs > 0 && Date.now() < schoolExpandAfterTs;
      const waitingForLessonPage = lessonExpandAfterTs > 0 && Date.now() < lessonExpandAfterTs;

      if (manualLock === 'minimized') {
        if (currentUiMode !== 'minimized') applyUiMode('minimized');
      } else if (manualLock === 'full') {
        if (currentUiMode !== 'full') applyUiMode('full');
      } else if (waitingForSchoolPage || waitingForLessonPage) {
        if (currentUiMode !== 'minimized') applyUiMode('minimized');
      } else {
        if (schoolExpandAfterTs > 0 && Date.now() >= schoolExpandAfterTs) {
          setStageState(SCHOOL_EXPAND_AFTER_KEY, null);
          setStageState(SCHOOL_SELECTED_KEY, '1');
          switchTab('schedule');
          applyUiMode('full');
        }
        if (lessonExpandAfterTs > 0 && Date.now() >= lessonExpandAfterTs) {
          setStageState(LESSON_EXPAND_AFTER_KEY, null);
        }

        if (inLessonPageNow) {
          setStageState(SCHOOL_SELECTED_KEY, '1');
          setStageState(LESSON_ACTIVE_KEY, '1');
          switchTab('attendance');
          if (currentUiMode !== 'full') applyUiMode('full');
          runProactiveRefreshButtonPress();
        } else if (getStageState(SCHOOL_SELECTED_KEY) === '1' && currentUiMode !== 'full') {
          applyUiMode('full');
        }
      }

      const meta = readLiveLessonFromPage();
      if (document.getElementById('sa-disp-pnum')) {
        document.getElementById('sa-disp-pnum').textContent = meta.periodNumber;
        document.getElementById('sa-disp-lname').textContent = meta.lessonName;
        document.getElementById('sa-disp-subj').textContent = meta.subjectName;
        document.getElementById('sa-disp-grade').textContent = meta.gradeName;
        document.getElementById('sa-disp-sec').textContent = meta.sectionCode;
      }

      if (!hasExplicitSelectedSlotOrLessonPage()) return;

      expandPaginationIfPresent(document);
      const docsToScan = [document];
      document.querySelectorAll('iframe').forEach(f => {
        try { if (f.contentDocument && f.contentDocument.body) { expandPaginationIfPresent(f.contentDocument); docsToScan.push(f.contentDocument); } } catch (e) {}
      });

      let foundRows = [];
      for (const d of docsToScan) {
        for (const it of collectStudentsFromDocument(d, false)) {
          if (!foundRows.some(x => x.name === it.name)) foundRows.push({ name: it.name, present: true, fromFrame: false, rowEl: it.rowEl });
        }
      }

      if (foundRows.length === 0 && inLessonPageNow && !waitingForLessonPage && activeStudentsList.length === 0) {
        runProactiveRefreshButtonPress();
        const now = Date.now();
        if ((now - lastAttendanceActionTime) > 1000 && openLessonAttendanceSafely()) lastAttendanceActionTime = now;
      }

      if (foundRows.length >= 1) {
        const sig = foundRows.map(r => r.name).join('|');
        if (!forceScan && sig === lastSignature && activeStudentsList.length === foundRows.length) return;
        lastSignature = sig;
        foundRows.forEach(st => applyDomRowState(st.rowEl, true));
        populateStudentsAutomatically(foundRows);
      }
    } catch (e) {}
  }

  function populateStudentsAutomatically(studentsArray) {
    activeStudentsList = studentsArray;
    setStageState(LESSON_ACTIVE_KEY, '1');
    switchTab('attendance');
    if (getManualLock() !== 'minimized' && !waitingForLateReasonModal && currentUiMode !== 'full') applyUiMode('full');
    if (document.getElementById('sa-disp-count')) document.getElementById('sa-disp-count').textContent = `${activeStudentsList.length} طالب`;
    const statusEl = document.getElementById('sa-auto-status');
    if (statusEl) {
      statusEl.style.color = '#065f46';
      statusEl.textContent = `✅ تم استيراد (${activeStudentsList.length} طالب) وتحضيرهم آلياً — استبعد الغائب فقط ثم اضغط حفظ`;
    }
    renderStudentsCards();
  }

  function setStudentState(stObj, isPresent) {
    if (stObj.fromFrame) broadcastFrameState(stObj.frameIdx, isPresent);
    else if (stObj.rowEl) applyDomRowState(stObj.rowEl, isPresent);
  }

  function renderStudentsCards() {
    const box = document.getElementById('sa-students-list-box');
    if (!box || activeStudentsList.length === 0) return;
    box.innerHTML = activeStudentsList.map((st, idx) => `
      <div class="sa-v48-student-card" data-i="${idx}" style="display:flex;justify-content:space-between;align-items:center;padding:11px 13px;margin-bottom:7px;border-radius:11px;background:${st.present ? '#ecfdf5' : '#fef2f2'};border:1.5px solid ${st.present ? '#6ee7b7' : '#fca5a5'};cursor:pointer;">
        <div style="display:flex;align-items:center;gap:9px;min-width:0;">
          <span style="background:${st.present ? '#0d9488' : '#dc2626'};color:#fff;width:27px;height:27px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:13.5px;font-weight:bold;flex-shrink:0;">${idx + 1}</span>
          <span style="font-size:15px;font-weight:bold;color:#1e293b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${st.name}</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
          <span style="font-size:13px;font-weight:bold;color:${st.present ? '#065f46' : '#991b1b'};">${st.present ? 'حاضر' : 'غائب'}</span>
          <input type="checkbox" ${st.present ? 'checked' : ''} style="width:22px;height:22px;accent-color:#0d9488;cursor:pointer;">
        </div>
      </div>
    `).join('');

    box.querySelectorAll('.sa-v48-student-card').forEach(card => {
      card.onclick = (e) => {
        e.stopPropagation();
        const i = Number(card.getAttribute('data-i'));
        activeStudentsList[i].present = !activeStudentsList[i].present;
        setStudentState(activeStudentsList[i], activeStudentsList[i].present);
        renderStudentsCards();
      };
    });

    const p = activeStudentsList.filter(s => s.present).length;
    document.getElementById('sa-present-num').textContent = p;
    document.getElementById('sa-absent-num').textContent = activeStudentsList.length - p;
  }

  function commitAttendanceToMadrasati() {
    if (activeStudentsList.length === 0) {
      showAttendanceStatusPopup(false, 'لم يتم استيراد قائمة الطلاب بعد.', false);
      return;
    }
    const presentCount = activeStudentsList.filter(s => s.present).length;
    const absentCount = activeStudentsList.length - presentCount;
    activeStudentsList.forEach(st => setStudentState(st, st.present));

    frameSaveClickedAck = false;
    const iframes = Array.from(document.querySelectorAll('iframe'));
    iframes.forEach(f => { try { f.contentWindow.postMessage({ type: 'SA_V48_SAVE' }, '*'); } catch (e) {} });

    let saveBtn = null;
    for (const d of [document, ...iframes.map(f => { try { return f.contentDocument; } catch (e) { return null; } }).filter(Boolean)]) {
      saveBtn = findSaveButtonInDoc(d);
      if (saveBtn) break;
    }

    if (saveBtn) {
      setStageState(PENDING_SAVE_RESULT_KEY, JSON.stringify({ present: presentCount, absent: absentCount, ts: Date.now() }));
      setTimeout(() => {
        try { saveBtn.click(); } catch (err) {
          setStageState(PENDING_SAVE_RESULT_KEY, null);
          showAttendanceStatusPopup(false, 'حدث خطأ أثناء تنفيذ أمر الحفظ.', true);
          return;
        }
        setTimeout(() => {
          if (detectAnyLateReasonModalOpen()) {
            setStageState(PENDING_SAVE_RESULT_KEY, null);
            startWatchingLateReasonModal(presentCount, absentCount);
            return;
          }
          setStageState(PENDING_SAVE_RESULT_KEY, null);
          const pageTxt = document.body ? (document.body.innerText || '') : '';
          if (pageTxt.includes('حدث خطأ') || pageTxt.includes('تعذر الحفظ') || pageTxt.includes('فشل الحفظ')) {
            showAttendanceStatusPopup(false, 'تعذر اعتماد الحضور في المنصة.', true);
          } else {
            showAttendanceStatusPopup(true, `الحاضرون: <b>${presentCount}</b>  |  الغائبون: <b>${absentCount}</b>`, true);
          }
        }, 1400);
      }, 180);
    } else {
      setTimeout(() => {
        if (detectAnyLateReasonModalOpen()) { startWatchingLateReasonModal(presentCount, absentCount); return; }
        if (frameSaveClickedAck || activeStudentsList.some(s => s.fromFrame) || iframes.length > 0) {
          showAttendanceStatusPopup(true, `الحاضرون: <b>${presentCount}</b>  |  الغائبون: <b>${absentCount}</b>`, true);
        } else {
          showAttendanceStatusPopup(false, 'لم يتم العثور على زر الحفظ الرسمي.', true);
        }
      }, 700);
    }
  }

  function printSheet(mode) {
    if (activeStudentsList.length === 0) return alert('لا توجد قائمة طلاب للطباعة حالياً.');
    const titles = { all: 'كشف الحضور والغياب الكامل', present: 'كشف الطلاب الحاضرين فقط', absent: 'كشف الطلاب الغائبين فقط' };
    const filtered = activeStudentsList.filter(s => mode === 'present' ? s.present : mode === 'absent' ? !s.present : true);
    const w = window.open('', '_blank', 'width=850,height=650');
    w.document.write(`
      <html lang="ar" dir="rtl"><head><title>${titles[mode]}</title>
      <style>body{font-family:Tahoma,sans-serif;padding:24px;}h2{text-align:center;color:#0f766e;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #cbd5e1;padding:9px;text-align:right;}th{background:#0f766e;color:#fff;}</style></head>
      <body><h2>${titles[mode]}</h2>
      <table><thead><tr><th>م</th><th>اسم الطالب</th><th>الحالة</th></tr></thead>
      <tbody>${filtered.map((s, i) => `<tr><td>${i + 1}</td><td>${s.name}</td><td>${s.present ? 'حاضر' : 'غائب'}</td></tr>`).join('')}</tbody></table>
      <script>window.onload=function(){window.print();};<\/script></body></html>
    `);
    w.document.close();
  }

  buildAppUI();
  document.addEventListener('DOMContentLoaded', () => { buildAppUI(); evaluateCurrentStageAndMode(false); });
  window.addEventListener('load', () => { buildAppUI(); evaluateCurrentStageAndMode(false); });
  setInterval(() => { buildAppUI(); evaluateCurrentStageAndMode(false); }, 600);
})();
