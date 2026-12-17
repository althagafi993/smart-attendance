// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      45.0
// @description  إصلاح متكامل لهواتف الأندرويد ومتصفح Edge: البداية مصغرة دائماً، منع الارتداد اللحظي عند التصغير اليدوي، فتح تلقائي بعد اختيار المدرسة بمهلة 2 ثانية، مع الحفاظ على ميزة نافذة سبب التحضير المتأخر. تصميم: عبد الرحمن الثقفي.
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

  function getControlLabel(el) {
    if (!el) return '';
    return (el.innerText || el.textContent || el.value || el.getAttribute('title') || el.getAttribute('aria-label') || '').trim();
  }

  function isElementVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 20 && rect.height > 20;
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
        if (m.closest && (m.closest('#sa-v45-app') || m.closest('#sa-v45-result-toast') || m.closest('#sa-v45-late-banner'))) continue;
        if (!isElementVisible(m)) continue;
        const txt = (m.innerText || '').trim();
        const hasInput = Boolean(m.querySelector('textarea, input[type="text"], input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]), select'));
        const hasKeyword = keywords.some(k => txt.includes(k));
        if (hasKeyword || (hasInput && (txt.includes('تأخير') || txt.includes('متأخر') || txt.includes('سبب') || txt.includes('مبرر')))) {
          return m;
        }
      }
    }

    const allContainers = Array.from(doc.querySelectorAll('form, div, section')).filter(el => {
      if (el.closest && (el.closest('#sa-v45-app') || el.closest('#sa-v45-result-toast') || el.closest('#sa-v45-late-banner'))) return false;
      if (!isElementVisible(el)) return false;
      const txt = (el.innerText || '').trim();
      if (txt.length > 500 || txt.length < 4) return false;
      return keywords.some(k => txt.includes(k));
    });

    for (const box of allContainers) {
      if (box.querySelector('textarea, input[type="text"], select')) {
        return box;
      }
    }

    return null;
  }

  function findSaveButtonInDoc(doc) {
    if (!doc) return null;
    const allBtns = Array.from(doc.querySelectorAll('button, input[type="submit"], input[type="button"], a.btn, a[role="button"]')).filter(el => {
      if (el.closest && (el.closest('#sa-v45-app') || el.closest('#sa-v45-result-toast') || el.closest('#sa-v45-late-banner'))) return false;
      if (el.closest && el.closest('nav, aside, header, footer, .sidebar')) return false;
      return true;
    });

    const keywords = ['حفظ', 'اعتماد', 'رصد', 'إرسال', 'ارسال', 'تأكيد', 'save'];
    const matched = allBtns.find(el => {
      const lbl = getControlLabel(el).toLowerCase();
      const cls = (el.className || '').toString().toLowerCase();
      const hasIcon = Boolean(el.querySelector('.fa-save, .fa-check, .bi-check, svg'));
      const matchesWord = keywords.some(k => lbl.includes(k));
      if (lbl.includes('إلغاء') || lbl.includes('الغاء') || lbl.includes('عودة') || lbl.includes('رجوع') || lbl.includes('طباعة')) {
        return false;
      }
      return matchesWord || (hasIcon && (cls.includes('success') || cls.includes('primary') || cls.includes('save')));
    });

    if (matched) return matched;

    const formSubmit = doc.querySelector('form button[type="submit"], form input[type="submit"]');
    if (formSubmit && !(formSubmit.closest && formSubmit.closest('#sa-v45-app'))) {
      return formSubmit;
    }

    return null;
  }

  function extractCleanName(row) {
    if (!row) return null;
    const cells = row.tagName === 'TR' ? Array.from(row.querySelectorAll('td')) : [row];

    for (const cell of cells) {
      if (cell.querySelector('select') && cell.querySelectorAll('a, span, div, p').length === 0) continue;

      const rawLines = (cell.innerText || '').split(/\n|\t/);
      for (const raw of rawLines) {
        const cleaned = raw
          .replace(/\d+/g, '')
          .replace(/[^\u0600-\u06FFa-zA-Z\s]/g, '')
          .trim()
          .replace(/\s+/g, ' ');

        if (!cleaned || cleaned.length < 7) continue;
        if (NAME_BLACKLIST.some(b => cleaned === b || cleaned.includes(b))) continue;

        const words = cleaned.split(' ').filter(w => w.length >= 2);
        if (words.length >= 3 && words.length <= 6) {
          return cleaned;
        }
      }
    }
    return null;
  }

  function isStudentAttendanceRow(row) {
    if (!row || (row.closest && row.closest('#sa-v45-app'))) return false;
    if (row.closest && row.closest('nav, aside, header, footer, .sidebar, .main-menu')) return false;

    const text = (row.innerText || '').trim();
    if (!text || text.length < 6) return false;

    if (
      (text.includes('اسم الطالب') && (text.includes('الحضور') || text.includes('الإجراءات') || text.includes('الرقم'))) ||
      text.includes('تحديد الكل حاضر')
    ) {
      return false;
    }

    const controls = Array.from(row.querySelectorAll('button, a, label, span, div, input[type="radio"], input[type="checkbox"], select'));
    const hasPresentWord = controls.some(b => {
      const t = getControlLabel(b);
      return t === 'حاضر' || t === 'حضور';
    });
    const hasAbsentWord = controls.some(b => {
      const t = getControlLabel(b);
      return t === 'غائب' || t === 'غياب' || t === 'متأخر';
    });

    const hasRadioOrCheck = row.querySelectorAll('input[type="radio"], input[type="checkbox"]').length >= 1;
    const hasAttendanceSelect = Array.from(row.querySelectorAll('select')).some(sel =>
      Array.from(sel.options).some(o => o.text.includes('حاضر') || o.text.includes('غائب'))
    );

    if (!(hasPresentWord && hasAbsentWord) && !hasRadioOrCheck && !hasAttendanceSelect) {
      return false;
    }

    return Boolean(extractCleanName(row));
  }

  function collectStudentsFromDocument(doc, skipAppCheck) {
    const found = [];

    const strictRows = Array.from(doc.querySelectorAll('table tbody tr, table tr, .row, .list-group-item, .card'))
      .filter(r => (!skipAppCheck ? !r.closest('#sa-v45-app') : true) && isStudentAttendanceRow(r));

    for (const row of strictRows) {
      const name = extractCleanName(row);
      if (name && !found.some(x => x.name === name)) {
        found.push({ name, rowEl: row });
      }
    }

    if (found.length > 0) return found;

    const tables = Array.from(doc.querySelectorAll('table')).filter(t => !t.closest('#sa-v45-app') && !t.closest('nav, aside, .sidebar'));
    for (const tbl of tables) {
      const tblText = tbl.innerText || '';
      if (tblText.includes('الحصة الأولى') && tblText.includes('الحصة الثانية')) continue;

      const trs = Array.from(tbl.querySelectorAll('tbody tr, tr'));
      const tempRows = [];
      for (const tr of trs) {
        const name = extractCleanName(tr);
        if (name && !tempRows.some(x => x.name === name)) {
          tempRows.push({ name, rowEl: tr });
        }
      }
      if (tempRows.length >= 2) {
        return tempRows;
      }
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

    const sel = Array.from(row.querySelectorAll('select')).find(s =>
      Array.from(s.options).some(o => o.text.includes('حاضر') || o.text.includes('غائب'))
    );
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
      const matchRadio = radios.find(r => {
        const lbl = (r.parentElement?.innerText || r.getAttribute('title') || r.getAttribute('aria-label') || '').trim();
        return lbl.includes(targetWord);
      });
      if (matchRadio) {
        if (!matchRadio.checked) matchRadio.click();
      } else {
        const targetRadio = isPresent ? radios[0] : radios[1];
        if (targetRadio && !targetRadio.checked) targetRadio.click();
      }
      return;
    }

    const chk = row.querySelector('input[type="checkbox"]');
    if (chk && chk.checked !== isPresent) {
      chk.click();
    }
  }

  // =========================================================================
  // 1. وكيل الإطارات الفرعية (iframes)
  // =========================================================================
  if (!IS_TOP) {
    if (window.saFrameAgentV45) return;
    window.saFrameAgentV45 = true;

    function scanFrameStudents(forceSend) {
      try {
        const selects = Array.from(document.querySelectorAll('select'));
        for (const sel of selects) {
          const opts = Array.from(sel.options);
          const allOpt = opts.find(o => o.value === '-1' || o.text.includes('الكل') || o.text.includes('All') || Number(o.value) >= 100);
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

        if (list.length > 0) {
          window.top.postMessage({ type: 'SA_V45_STUDENTS', students: list, force: Boolean(forceSend) }, '*');
        }

        const hasLateModal = Boolean(detectLateReasonModalInDoc(document));
        window.top.postMessage({ type: 'SA_V45_LATE_MODAL_STATE', open: hasLateModal }, '*');
      } catch (e) {}
    }

    window.addEventListener('message', (ev) => {
      try {
        if (!ev.data || typeof ev.data !== 'object') return;
        if (ev.data.type === 'SA_V45_FORCE_SCAN') {
          scanFrameStudents(true);
        } else if (ev.data.type === 'SA_V45_SET_STATE') {
          const row = document.querySelector(`[data-sa-idx="${ev.data.idx}"]`);
          if (row) applyDomRowState(row, ev.data.present);
        } else if (ev.data.type === 'SA_V45_SAVE') {
          const saveBtn = findSaveButtonInDoc(document);
          if (saveBtn) {
            saveBtn.click();
            window.top.postMessage({ type: 'SA_V45_SAVE_CLICKED', success: true }, '*');
          } else {
            const hasRows = collectStudentsFromDocument(document, true).length > 0;
            window.top.postMessage({ type: 'SA_V45_SAVE_CLICKED', success: hasRows }, '*');
          }
        }
      } catch (e) {}
    });

    setInterval(() => scanFrameStudents(false), 500);
    return;
  }

  // =========================================================================
  // 2. واجهة التطبيق الرئيسية في الصفحة العليا
  // =========================================================================
  if (window.smartAttendanceV45) return;
  window.smartAttendanceV45 = true;

  function setStageState(key, val) {
    try {
      if (val === null || val === undefined) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, val);
    } catch (e) {}
    try {
      if (val === null || val === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, val);
    } catch (e) {}
    try {
      const store = JSON.parse(window.name || '{}');
      if (store && typeof store === 'object') {
        if (val === null || val === undefined) delete store[key];
        else store[key] = val;
        window.name = JSON.stringify(store);
      }
    } catch (e) {}
  }

  function getStageState(key) {
    try {
      const s = sessionStorage.getItem(key);
      if (s !== null) return s;
    } catch (e) {}
    try {
      const l = localStorage.getItem(key);
      if (l !== null) return l;
    } catch (e) {}
    try {
      const store = JSON.parse(window.name || '{}');
      if (store && typeof store === 'object' && key in store) return store[key];
    } catch (e) {}
    return null;
  }

  const SCHOOL_SELECTED_KEY = 'sa_v45_school_selected';
  const SCHOOL_EXPAND_AFTER_KEY = 'sa_v45_school_expand_after';
  const LESSON_EXPAND_AFTER_KEY = 'sa_v45_lesson_expand_after';
  const CLICKED_SLOT_DATA_KEY = 'sa_v45_clicked_slot_data';
  const SCHEDULE_HIDDEN_KEY = 'sa_v45_schedule_hidden';
  const LESSON_ACTIVE_KEY = 'sa_v45_lesson_active';
  const MANUAL_LOCK_KEY = 'sa_v45_manual_lock'; // 'minimized' | 'full' | null
  const ATTENDANCE_NAVIGATED_KEY = 'sa_v45_attendance_navigated';
  const PENDING_SAVE_RESULT_KEY = 'sa_v45_pending_save_result';

  let memoryManualLock = getStageState(MANUAL_LOCK_KEY);
  let activeStudentsList = [];
  let lastSignature = '';
  let lastAttendanceActionTime = 0;
  let lastToggleTs = 0;
  let currentUiMode = 'minimized'; // الافتراضي دائماً مصغّر
  let proactiveAutoClickedDone = false;
  let frameSaveClickedAck = false;

  let waitingForLateReasonModal = false;
  let lateReasonWatcherTimer = null;
  let lateModalOpenInFrame = false;
  let pendingCountsForToast = { present: 0, absent: 0 };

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

  function detectAnyLateReasonModalOpen() {
    if (detectLateReasonModalInDoc(document)) return true;
    const iframes = Array.from(document.querySelectorAll('iframe'));
    for (const f of iframes) {
      try {
        if (f.contentDocument && detectLateReasonModalInDoc(f.contentDocument)) return true;
      } catch (e) {}
    }
    return lateModalOpenInFrame;
  }

  function showLateReasonBanner() {
    if (document.getElementById('sa-v45-late-banner')) return;
    const banner = document.createElement('div');
    banner.id = 'sa-v45-late-banner';
    banner.style.cssText = `
      position: fixed; top: 12px; left: 50%; transform: translateX(-50%);
      z-index: 2147483647; background: #fef3c7; color: #92400e;
      border: 2px solid #f59e0b; border-radius: 12px; padding: 10px 18px;
      font-family: 'Segoe UI', Tahoma, sans-serif; font-size: 14.5px; font-weight: bold;
      box-shadow: 0 8px 24px rgba(0,0,0,0.22); direction: rtl; text-align: center;
      max-width: 92vw;
    `;
    banner.innerHTML = '⚠️ تم تصغير الأداة لتظهر لك نافذة <b>سبب التحضير المتأخر</b> — أدخل السبب واضغط <b>حفظ/تأكيد</b> لتثبيت التحضير رسمياً.';
    (document.body || document.documentElement).appendChild(banner);
  }

  function hideLateReasonBanner() {
    const b = document.getElementById('sa-v45-late-banner');
    if (b) b.remove();
  }

  function detectLoginOrSchoolPickerPage() {
    const hrefLower = location.href.toLowerCase();
    const pageText = document.body ? (document.body.innerText || '') : '';
    return (
      hrefLower.includes('login') ||
      hrefLower.includes('signin') ||
      hrefLower.includes('selectschool') ||
      hrefLower.includes('changeschool') ||
      pageText.includes('اختر المدرسة') ||
      pageText.includes('اختيار المدرسة') ||
      pageText.includes('تسجيل الدخول')
    );
  }

  function detectLessonContentOnPage() {
    const hrefLower = location.href.toLowerCase();
    const pathOnly = hrefLower.split('?')[0];
    const pageText = document.body ? (document.body.innerText || '') : '';

    const hasTimetableGrid =
      pageText.includes('الحصة الأولى') &&
      pageText.includes('الحصة الثانية') &&
      (pageText.includes('الأحد') || pageText.includes('الإثنين') || pageText.includes('الاثنين'));

    if (hasTimetableGrid) return false;

    return (
      pageText.includes('الحضور والتحفيز') ||
      pageText.includes('تعديل محتويات الدرس') ||
      pageText.includes('طباعة الدرس') ||
      pageText.includes('رصد الغياب') ||
      pageText.includes('تحديد الكل حاضر') ||
      (pageText.includes('اسم الطالب') && pageText.includes('حالة الحضور')) ||
      pathOnly.includes('lesson') ||
      pathOnly.includes('attendance') ||
      pathOnly.includes('session') ||
      pathOnly.includes('classmanagement') ||
      pathOnly.includes('lectures')
    );
  }

  function detectTimetablePageOnPage() {
    if (detectLessonContentOnPage()) return false;
    const hrefLower = location.href.toLowerCase();
    const pathOnly = hrefLower.split('?')[0];
    const pageText = document.body ? (document.body.innerText || '') : '';

    const hasTimetableGrid =
      pageText.includes('الحصة الأولى') &&
      pageText.includes('الحصة الثانية') &&
      (pageText.includes('الأحد') || pageText.includes('الإثنين') || pageText.includes('الاثنين'));

    return hasTimetableGrid || pathOnly.includes('schedule') || pathOnly.includes('timetable');
  }

  function setManualLock(val) {
    memoryManualLock = val;
    setStageState(MANUAL_LOCK_KEY, val);
  }

  function getManualLock() {
    return memoryManualLock || getStageState(MANUAL_LOCK_KEY);
  }

  function navigateToSchedulePage() {
    hideLateReasonBanner();
    waitingForLateReasonModal = false;
    if (lateReasonWatcherTimer) {
      clearInterval(lateReasonWatcherTimer);
      lateReasonWatcherTimer = null;
    }

    setManualLock(null);
    setStageState(LESSON_ACTIVE_KEY, null);
    setStageState(LESSON_EXPAND_AFTER_KEY, null);
    setStageState(ATTENDANCE_NAVIGATED_KEY, null);
    setStageState(SCHEDULE_HIDDEN_KEY, '1');
    setStageState(SCHOOL_EXPAND_AFTER_KEY, null);
    lastAttendanceActionTime = 0;
    lastSignature = '';
    activeStudentsList = [];
    proactiveAutoClickedDone = false;
    applyUiMode('minimized');

    const scheduleLink = Array.from(document.querySelectorAll('a[href]')).find(a => {
      if (a.closest('#sa-v45-app')) return false;
      const txt = (a.innerText || '').trim();
      const href = (a.getAttribute('href') || '').toLowerCase();
      return (txt === 'الجدول الدراسي' || txt.includes('الجدول الدراسي') || href.includes('schedule')) && !href.includes('lesson');
    });

    if (scheduleLink) {
      scheduleLink.click();
    } else {
      window.location.href = 'https://schools.madrasati.sa/Home/Index';
    }
  }

  function showAttendanceStatusPopup(isSuccess, subDetail, goScheduleAfter) {
    try {
      hideLateReasonBanner();
      const existing = document.getElementById('sa-v45-result-toast');
      if (existing) existing.remove();

      const overlay = document.createElement('div');
      overlay.id = 'sa-v45-result-toast';
      overlay.style.cssText = `
        position: fixed; inset: 0; z-index: 2147483647;
        background: rgba(15, 23, 42, 0.52);
        display: flex; align-items: center; justify-content: center;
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
          <div style="width:68px;height:68px;border-radius:50%;background:${iconBg};margin:0 auto 12px;display:flex;align-items:center;justify-content:center;">
            ${iconSvg}
          </div>
          <div style="font-size:21px;font-weight:bold;color:${titleColor};margin-bottom:8px;">
            ${titleText}
          </div>
          <div style="font-size:14px;color:#475569;line-height:1.6;margin-bottom:16px;">
            ${subDetail || ''}<br>
            <span style="font-size:12px;color:#64748b;">سيتم تصغير الأداة والعودة للجدول المدرسي بعد 5 ثوانٍ...</span>
          </div>
          <button id="sa-v45-close-toast-btn" type="button" style="background:${btnBg};color:#ffffff;border:none;padding:10px 24px;border-radius:10px;font-size:15px;font-weight:bold;cursor:pointer;width:100%;">
            الانتقال للجدول الآن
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
          navigateToSchedulePage();
        } else {
          setManualLock('minimized');
          applyUiMode('minimized');
        }
      };

      document.getElementById('sa-v45-close-toast-btn').onclick = closeAndGoFn;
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
      if (!waitingForLateReasonModal) {
        clearInterval(lateReasonWatcherTimer);
        lateReasonWatcherTimer = null;
        return;
      }

      const stillOpen = detectAnyLateReasonModalOpen();
      if (!stillOpen) {
        waitingForLateReasonModal = false;
        clearInterval(lateReasonWatcherTimer);
        lateReasonWatcherTimer = null;
        hideLateReasonBanner();

        const pageTxt = document.body ? (document.body.innerText || '') : '';
        const hasError = pageTxt.includes('حدث خطأ') || pageTxt.includes('تعذر الحفظ') || pageTxt.includes('فشل الحفظ') || pageTxt.includes('غير مسموح');

        if (hasError) {
          showAttendanceStatusPopup(false, 'تعذر اعتماد الحضور بعد إدخال سبب التأخير، يرجى المحاولة مرة أخرى.', true);
        } else {
          showAttendanceStatusPopup(true, `الحاضرون: <b>${pendingCountsForToast.present}</b>  |  الغائبون: <b>${pendingCountsForToast.absent}</b>`, true);
        }
      }
    }, 500);
  }

  function expandPaginationIfPresent(doc) {
    try {
      const selects = Array.from(doc.querySelectorAll('select')).filter(s => !s.closest('#sa-v45-app'));
      for (const sel of selects) {
        const opts = Array.from(sel.options);
        const allOpt = opts.find(o => o.value === '-1' || o.text.includes('الكل') || o.text.includes('All') || Number(o.value) >= 100);
        if (allOpt && sel.value !== allOpt.value) {
          sel.value = allOpt.value;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    } catch (e) {}
  }

  function isInsideNavigationOrSidebar(el) {
    if (!el) return true;
    if (el.closest('nav, aside, header, footer, .sidebar, .main-menu, .side-menu, #sidebar, #nav, .navbar, .navigation')) {
      return true;
    }
    const href = (el.getAttribute && el.getAttribute('href') ? el.getAttribute('href') : '').toLowerCase();
    if (href.includes('report') || href.includes('statistic') || href.includes('dashboard')) {
      return true;
    }
    return false;
  }

  function openLessonAttendanceSafely() {
    const allowedPhrases = [
      'الحضور والتحفيز',
      'رصد الغياب',
      'رصد الحضور',
      'تحضير الطلاب'
    ];

    const candidates = Array.from(document.querySelectorAll('a, button, span, div[onclick], [role="tab"]')).filter(el => {
      if (el.closest('#sa-v45-app')) return false;
      if (isInsideNavigationOrSidebar(el)) return false;

      const txt = getControlLabel(el);
      if (!txt || txt.length > 40) return false;
      if (txt.includes('تقرير') || txt.includes('تقارير') || txt.includes('إحصائيات') || txt.includes('الجدول')) {
        return false;
      }

      return allowedPhrases.some(phrase => txt === phrase || txt.includes(phrase));
    });

    if (candidates.length === 0) return false;

    candidates.sort((a, b) => {
      const aIsMain = getControlLabel(a).includes('الحضور والتحفيز') ? 0 : 1;
      const bIsMain = getControlLabel(b).includes('الحضور والتحفيز') ? 0 : 1;
      if (aIsMain !== bIsMain) return aIsMain - bIsMain;
      const aIsLink = (a.tagName === 'A' || a.tagName === 'BUTTON') ? 0 : 1;
      const bIsLink = (b.tagName === 'A' || b.tagName === 'BUTTON') ? 0 : 1;
      return aIsLink - bIsLink;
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
    if (resetNavLock) {
      setStageState(ATTENDANCE_NAVIGATED_KEY, null);
    }
    lastAttendanceActionTime = 0;
    lastSignature = '';

    const statusEl = document.getElementById('sa-auto-status');
    if (statusEl && activeStudentsList.length === 0) {
      statusEl.style.color = '#0f766e';
      statusEl.textContent = '⏳ جاري الضغط الاستباقي على «الحضور والتحفيز» وجلب جميع الطلاب...';
    }

    openLessonAttendanceSafely();
    document.querySelectorAll('iframe').forEach(f => {
      try { f.contentWindow.postMessage({ type: 'SA_V45_FORCE_SCAN' }, '*'); } catch (err) {}
    });

    evaluateCurrentStageAndMode(true);
  }

  function runProactiveRefreshButtonPress() {
    if (proactiveAutoClickedDone || activeStudentsList.length > 0) return;
    proactiveAutoClickedDone = true;

    const intervals = [300, 1000, 1800, 2800];
    intervals.forEach((delay, idx) => {
      setTimeout(() => {
        if (activeStudentsList.length > 0) return;
        triggerInstantStudentFetch(idx === 0);
      }, delay);
    });
  }

  function onGlobalInteractionCapture(e) {
    try {
      const target = e.target;
      if (!target || target.closest('#sa-v45-app') || target.closest('#sa-v45-result-toast') || target.closest('#sa-v45-late-banner')) return;

      // 1) عند الضغط على "الجدول الدراسي" في المنصة -> تصغير الأداة آلياً وإلغاء أي قفل يدوي
      const clickedNav = target.closest('a, button');
      if (clickedNav) {
        const lTxt = (clickedNav.innerText || '').trim();
        const lHref = (clickedNav.getAttribute('href') || '').toLowerCase();
        if (lTxt === 'الجدول الدراسي' || lTxt === 'الجدول المدرسي' || (lHref.includes('schedule') && !lHref.includes('lesson') && !lHref.includes('details'))) {
          setManualLock(null);
          setStageState(LESSON_ACTIVE_KEY, null);
          setStageState(LESSON_EXPAND_AFTER_KEY, null);
          setStageState(SCHEDULE_HIDDEN_KEY, '1');
          setStageState(SCHOOL_EXPAND_AFTER_KEY, null);
          proactiveAutoClickedDone = false;
          applyUiMode('minimized');
          return;
        }
      }

      // 2) عند اختيار الحصة من الجدول الدراسي
      if (detectTimetablePageOnPage() || getStageState(SCHEDULE_HIDDEN_KEY) === '1') {
        const cell = target.closest('td, .fc-event, .schedule-item, .lesson-card, a[href], [onclick], .card, .box');
        if (cell && !isInsideNavigationOrSidebar(cell)) {
          const txt = (cell.innerText || '').trim().replace(/\s+/g, ' ');
          const isHeaderCell =
            txt.startsWith('الحصة ') ||
            ['الأحد', 'الإثنين', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'اليوم / الحصة', 'الأيام / الحصص'].includes(txt);

          if (!isHeaderCell && txt.length >= 4) {
            const gMatch = txt.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)/);
            const gradeName = gMatch ? gMatch[1].trim() : '';
            const sectionCode = gMatch ? gMatch[2].trim() : '';
            let subj = txt
              .replace(/لم يتم رصد الحضور/g, '')
              .replace(/تم رصد الحضور/g, '')
              .replace(gMatch ? gMatch[0] : '', '')
              .replace(/[!•✓✔]/g, '')
              .trim();
            if (!subj || subj.length < 2) {
              subj = ALL_SAUDI_SUBJECTS.find(s => txt.includes(s)) || '';
            }

            let periodFromRow = '';
            const tr = cell.closest('tr');
            if (tr) {
              const rowTxt = tr.innerText || '';
              const pMatch = rowTxt.match(/الحصة\s+(الأولى|الثانية|الثالثة|الرابعة|الخامسة|السادسة|السابعة|الثامنة)|([1-8])\s*[-–]/);
              if (pMatch) periodFromRow = pMatch[0].trim();
            }

            setStageState(CLICKED_SLOT_DATA_KEY, JSON.stringify({
              subjectName: subj,
              gradeName,
              sectionCode,
              periodFromRow,
              ts: Date.now()
            }));

            setManualLock(null);
            setStageState(SCHOOL_SELECTED_KEY, '1');
            setStageState(SCHOOL_EXPAND_AFTER_KEY, null);
            setStageState(SCHEDULE_HIDDEN_KEY, null);
            setStageState(ATTENDANCE_NAVIGATED_KEY, null);
            setStageState(LESSON_ACTIVE_KEY, '1');
            setStageState(LESSON_EXPAND_AFTER_KEY, String(Date.now() + 1500));
            activeStudentsList = [];
            lastSignature = '';
            proactiveAutoClickedDone = false;
            return;
          }
        }
      }

      // 3) عند اختيار المدرسة -> تأجيل التكبير 2 ثانية حتى تفتح صفحة المدرسة أولاً
      const clickable = target.closest('a, button, .card, [onclick], label, tr, li');
      if (clickable) {
        const txt = (clickable.innerText || '').trim();
        const href = (clickable.getAttribute('href') || '').toLowerCase();
        if (
          (txt.includes('ابتدائية') || txt.includes('متوسطة') || txt.includes('ثانوية') || txt.includes('مدرسة') || href.includes('selectschool') || href.includes('changeschool') || href.includes('school')) &&
          !txt.includes('الجدول الدراسي') &&
          !txt.includes('الجدول المدرسي')
        ) {
          setManualLock(null);
          setStageState(SCHOOL_SELECTED_KEY, '1');
          setStageState(SCHEDULE_HIDDEN_KEY, null);
          setStageState(LESSON_ACTIVE_KEY, null);
          setStageState(LESSON_EXPAND_AFTER_KEY, null);
          setStageState(ATTENDANCE_NAVIGATED_KEY, null);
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

    const periodMap = {
      'الأولى': '1 (الأولى)',
      'الثانية': '2 (الثانية)',
      'الثالثة': '3 (الثالثة)',
      'الرابعة': '4 (الرابعة)',
      'الخامسة': '5 (الخامسة)',
      'السادسة': '6 (السادسة)',
      'السابعة': '7 (السابعة)',
      'الثامنة': '8 (الثامنة)'
    };

    let periodNumber = '';
    let lessonAndGradeLine = '';

    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^الحصة\s+(الأولى|الثانية|الثالثة|الرابعة|الخامسة|السادسة|السابعة|الثامنة)$/);
      if (m) {
        periodNumber = periodMap[m[1]] || m[1];
        if (lines[i + 1]) lessonAndGradeLine = lines[i + 1];
        break;
      }
    }

    if (!periodNumber && clickedSlot && clickedSlot.periodFromRow) {
      periodNumber = clickedSlot.periodFromRow;
    }

    const searchTarget = lessonAndGradeLine || visibleText;
    const gradeMatch = searchTarget.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)?/);

    const gradeName = (gradeMatch ? gradeMatch[1].trim() : '') || (clickedSlot && clickedSlot.gradeName ? clickedSlot.gradeName : '—');
    const sectionCode = (gradeMatch && gradeMatch[2] && !['ص', 'م', 'من', 'إلى'].includes(gradeMatch[2]))
      ? gradeMatch[2].trim()
      : (clickedSlot && clickedSlot.sectionCode ? clickedSlot.sectionCode : '1');

    let lessonName = '';
    if (lessonAndGradeLine) {
      lessonName = gradeMatch ? lessonAndGradeLine.replace(gradeMatch[0], '').trim() : lessonAndGradeLine.trim();
    }

    if (!lessonName || lessonName === 'عنوان الدرس' || lessonName === 'اسم الدرس') {
      const lessonLabelIdx = lines.findIndex(l => l === 'عنوان الدرس' || l === 'اسم الدرس' || l.startsWith('عنوان الدرس:'));
      if (lessonLabelIdx !== -1) {
        const inlineVal = lines[lessonLabelIdx].replace('عنوان الدرس:', '').replace('اسم الدرس:', '').trim();
        lessonName = (inlineVal && inlineVal !== 'عنوان الدرس' && inlineVal !== 'اسم الدرس')
          ? inlineVal
          : (lines[lessonLabelIdx + 1] || '');
      }
    }

    const subjectName = ALL_SAUDI_SUBJECTS.find(s => searchTarget.includes(s)) ||
                        (clickedSlot && clickedSlot.subjectName ? clickedSlot.subjectName : '') ||
                        lessonName ||
                        '—';

    return {
      periodNumber: periodNumber || 'الحصة الحالية',
      lessonName: lessonName || subjectName || '—',
      subjectName,
      gradeName,
      sectionCode
    };
  }

  window.addEventListener('message', (ev) => {
    if (!ev.data || typeof ev.data !== 'object') return;

    if (ev.data.type === 'SA_V45_STUDENTS' && Array.isArray(ev.data.students)) {
      const incoming = ev.data.students;
      const sig = incoming.map(s => s.name).join('|');
      if (!ev.data.force && sig === lastSignature && activeStudentsList.length === incoming.length) return;
      lastSignature = sig;

      const mapped = incoming.map(s => ({
        name: s.name,
        present: true,
        fromFrame: true,
        frameIdx: s.idx,
        rowEl: null
      }));

      mapped.forEach(st => broadcastFrameState(st.frameIdx, true));
      populateStudentsAutomatically(mapped);
    } else if (ev.data.type === 'SA_V45_SAVE_CLICKED') {
      if (ev.data.success) {
        frameSaveClickedAck = true;
      }
    } else if (ev.data.type === 'SA_V45_LATE_MODAL_STATE') {
      lateModalOpenInFrame = Boolean(ev.data.open);
    }
  });

  function broadcastFrameState(idx, present) {
    document.querySelectorAll('iframe').forEach(f => {
      try { f.contentWindow.postMessage({ type: 'SA_V45_SET_STATE', idx, present }, '*'); } catch (e) {}
    });
  }

  function applyUiMode(mode) {
    const app = document.getElementById('sa-v45-app');
    const miniCard = document.getElementById('sa-v45-mini-card');
    const fullWrap = document.getElementById('sa-v45-full-wrap');
    if (!app || !miniCard || !fullWrap) return;

    currentUiMode = mode;
    app.style.display = 'flex';

    if (mode === 'minimized') {
      fullWrap.style.display = 'none';
      miniCard.style.display = 'flex';
      app.style.inset = 'auto auto 12px 12px';
      app.style.top = 'auto';
      app.style.left = '12px';
      app.style.right = 'auto';
      app.style.bottom = '12px';
      app.style.transform = 'none';
      app.style.width = 'auto';
      app.style.maxWidth = 'calc(100vw - 24px)';
      app.style.height = 'auto';
      app.style.maxHeight = 'none';
      app.style.borderRadius = '14px';
      app.style.background = 'linear-gradient(135deg,#0d9488,#0f766e)';
      app.style.border = '2px solid #ffffff';
      app.style.boxShadow = '0 8px 24px rgba(0, 0, 0, 0.32)';
    } else {
      miniCard.style.display = 'none';
      fullWrap.style.display = 'flex';
      app.style.top = '2dvh';
      app.style.left = '1vw';
      app.style.right = '1vw';
      app.style.bottom = '2dvh';
      app.style.transform = 'none';
      app.style.width = '98vw';
      app.style.maxWidth = '98vw';
      app.style.height = '96dvh';
      app.style.maxHeight = '96dvh';
      app.style.borderRadius = '16px';
      app.style.background = '#f8fafc';
      app.style.border = '2px solid #0d9488';
      app.style.boxShadow = '0 16px 48px rgba(0, 0, 0, 0.38)';
    }
  }

  // دالة موثوقة لتبديل التصغير/التكبير في الجوال ومتصفح Edge دون تكرار أو ارتداد
  function handleManualExpand(e) {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    const now = Date.now();
    if (now - lastToggleTs < 350) return;
    lastToggleTs = now;
    setManualLock('full');
    setStageState(SCHOOL_EXPAND_AFTER_KEY, null);
    setStageState(LESSON_EXPAND_AFTER_KEY, null);
    applyUiMode('full');
  }

  function handleManualMinimize(e) {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    const now = Date.now();
    if (now - lastToggleTs < 350) return;
    lastToggleTs = now;
    setManualLock('minimized');
    setStageState(SCHOOL_EXPAND_AFTER_KEY, null);
    setStageState(LESSON_EXPAND_AFTER_KEY, null);
    applyUiMode('minimized');
  }

  function buildAppUI() {
    try {
      const targetRoot = document.body || document.documentElement;
      if (!targetRoot) return;
      if (document.getElementById('sa-v45-app')) return;

      const app = document.createElement('div');
      app.id = 'sa-v45-app';
      app.style.cssText = `
        position: fixed; bottom: 12px; left: 12px; z-index: 2147483647;
        width: auto; height: auto; border-radius: 14px;
        background: linear-gradient(135deg,#0d9488,#0f766e);
        border: 2px solid #ffffff; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.32);
        font-family: 'Segoe UI', Tahoma, sans-serif; direction: rtl;
        display: flex; flex-direction: column; overflow: hidden; box-sizing: border-box;
      `;

      app.innerHTML = `
        <div id="sa-v45-mini-card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;color:#ffffff;cursor:pointer;touch-action:manipulation;">
          <div style="display:flex;align-items:center;gap:8px;">
            <div style="background:rgba(255,255,255,0.2);padding:5px;border-radius:9px;display:flex;flex-shrink:0;">
              <svg width="22" height="22" viewBox="0 0 100 100" fill="#ffffff">
                <circle cx="50" cy="34" r="14"/><path d="M26 76c0-13 11-22 24-22s24 9 24 22z"/>
                <circle cx="23" cy="40" r="10" opacity="0.85"/><path d="M7 74c0-10 7-16 16-16 4 0 8 1 11 4-5 3-8 8-8 12H7z" opacity="0.85"/>
                <circle cx="77" cy="40" r="10" opacity="0.85"/><path d="M93 74c0-10-7-16-16-16-4 0-8 1-11 4 5 3 8 8 8 12h19z" opacity="0.85"/>
              </svg>
            </div>
            <div style="line-height:1.2;">
              <div style="font-weight:bold;font-size:13.5px;white-space:nowrap;">أداة التحضير الذكي</div>
              <div style="font-size:10.5px;opacity:0.95;white-space:nowrap;">تصميم: عبد الرحمن الثقفي</div>
            </div>
          </div>

          <button id="sa-expand-btn" type="button" title="فتح الأداة" style="background:#ffffff;color:#0f766e;border:none;padding:6px 12px;border-radius:8px;font-size:13.5px;font-weight:bold;cursor:pointer;flex-shrink:0;touch-action:manipulation;">
            + فتح
          </button>
        </div>

        <div id="sa-v45-full-wrap" style="display:none;flex-direction:column;width:100%;height:100%;box-sizing:border-box;">
          <div id="sa-v45-header" style="background:linear-gradient(135deg,#0d9488,#0f766e);color:#fff;padding:11px 16px;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;gap:8px;">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
              <div style="background:rgba(255,255,255,0.18);padding:6px;border-radius:10px;display:flex;flex-shrink:0;">
                <svg width="26" height="26" viewBox="0 0 100 100" fill="#ffffff">
                  <circle cx="50" cy="34" r="14"/><path d="M26 76c0-13 11-22 24-22s24 9 24 22z"/>
                  <circle cx="23" cy="40" r="10" opacity="0.85"/><path d="M7 74c0-10 7-16 16-16 4 0 8 1 11 4-5 3-8 8-8 12H7z" opacity="0.85"/>
                  <circle cx="77" cy="40" r="10" opacity="0.85"/><path d="M93 74c0-10-7-16-16-16-4 0-8 1-11 4 5 3 8 8 8 12h19z" opacity="0.85"/>
                </svg>
              </div>
              <div style="min-width:0;">
                <div style="font-weight:bold;font-size:16.5px;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">أداة التحضير الذكي</div>
                <div style="font-size:11.5px;opacity:0.95;white-space:nowrap;">تصميم: عبد الرحمن الثقفي</div>
              </div>
            </div>

            <div style="display:flex;align-items:center;gap:7px;flex-shrink:0;">
              <button id="sa-min-toggle-btn" type="button" title="تصغير الأداة يدوياً" style="background:#ffffff;color:#0f766e;border:none;width:40px;height:40px;border-radius:10px;font-size:22px;font-weight:bold;cursor:pointer;display:flex;align-items:center;justify-content:center;touch-action:manipulation;">
                —
              </button>
            </div>
          </div>

          <div id="sa-v45-body" style="padding:12px 16px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:10px;-webkit-overflow-scrolling:touch;">
            
            <button id="sa-go-schedule-btn" type="button" style="width:100%;background:linear-gradient(135deg,#0f766e,#115e59);color:#fff;border:none;padding:13px 12px;border-radius:12px;font-weight:bold;font-size:16px;cursor:pointer;box-shadow:0 4px 12px rgba(15,118,110,0.28);flex-shrink:0;touch-action:manipulation;">
              📅 استعراض الجدول المدرسي لاختيار الحصة
            </button>

            <div style="background:#ffffff;border:1.5px solid #99f6e4;border-radius:13px;padding:10px;box-shadow:0 2px 8px rgba(0,0,0,0.03);flex-shrink:0;">
              <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:7px;text-align:center;">
                <div style="background:#f0fdfa;padding:7px 4px;border-radius:9px;">
                  <div style="font-size:10.5px;color:#64748b;font-weight:bold;">الحصة</div>
                  <div id="sa-disp-pnum" style="font-size:13.5px;color:#0f766e;font-weight:bold;margin-top:2px;">—</div>
                </div>
                <div style="background:#f0fdfa;padding:7px 4px;border-radius:9px;">
                  <div style="font-size:10.5px;color:#64748b;font-weight:bold;">المادة</div>
                  <div id="sa-disp-subj" style="font-size:13.5px;color:#0f766e;font-weight:bold;margin-top:2px;">—</div>
                </div>
                <div style="background:#f0fdfa;padding:7px 4px;border-radius:9px;">
                  <div style="font-size:10.5px;color:#64748b;font-weight:bold;">الصف / الفصل</div>
                  <div style="font-size:13.5px;color:#0f766e;font-weight:bold;margin-top:2px;"><span id="sa-disp-grade">—</span> (<span id="sa-disp-sec">—</span>)</div>
                </div>
                <div style="background:#f0fdfa;padding:7px 6px;border-radius:9px;grid-column:span 2;">
                  <div style="font-size:10.5px;color:#64748b;font-weight:bold;">عنوان الدرس</div>
                  <div id="sa-disp-lname" style="font-size:13.5px;color:#0f766e;font-weight:bold;margin-top:2px;">—</div>
                </div>
                <div style="background:#f0fdfa;padding:7px 4px;border-radius:9px;">
                  <div style="font-size:10.5px;color:#64748b;font-weight:bold;">الطلاب</div>
                  <div id="sa-disp-count" style="font-size:13.5px;color:#0f766e;font-weight:bold;margin-top:2px;">0 طالب</div>
                </div>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;flex-wrap:wrap;">
                <div id="sa-auto-status" style="font-size:12.5px;font-weight:bold;color:#065f46;flex:1;line-height:1.45;">
                  اضغط «استعراض الجدول المدرسي» ثم اختر الحصة ليتم فتحها وجلب الطلاب تلقائياً.
                </div>
                <button id="sa-manual-refresh-students" type="button" style="background:#0d9488;border:none;color:#ffffff;padding:7px 11px;border-radius:8px;font-size:12.5px;font-weight:bold;cursor:pointer;flex-shrink:0;touch-action:manipulation;">
                  🔄 تحديث جلب الطلاب
                </button>
              </div>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;flex-shrink:0;">
              <div style="background:#ecfdf5;border:1.5px solid #6ee7b7;color:#065f46;padding:8px;border-radius:11px;text-align:center;font-size:15px;font-weight:bold;">
                ✅ الحاضرون: <span id="sa-present-num">0</span>
              </div>
              <div style="background:#fef2f2;border:1.5px solid #fca5a5;color:#991b1b;padding:8px;border-radius:11px;text-align:center;font-size:15px;font-weight:bold;">
                ❌ الغائبون: <span id="sa-absent-num">0</span>
              </div>
            </div>

            <div id="sa-students-list-box" style="flex:1;min-height:150px;overflow-y:auto;background:#ffffff;border:1.5px solid #cbd5e1;border-radius:13px;padding:9px;">
              <div style="text-align:center;color:#64748b;padding:24px 12px;font-size:14.5px;line-height:1.8;">
                بعد اختيار الحصة من الجدول الدراسي:<br>
                تفتح صفحة الحصة أولاً ثم تستورد الأداة <b>جميع طلاب الفصل</b> بعبارة (<b>✅ حاضر</b>)؛<br>
                أزل الصح عن الطالب الغائب فقط ثم اضغط حفظ الغياب.
              </div>
            </div>

            <button id="sa-save-madrasati-btn" type="button" style="width:100%;background:#0d9488;color:#fff;border:none;padding:14px;border-radius:12px;font-weight:bold;font-size:16.5px;cursor:pointer;box-shadow:0 5px 14px rgba(13,148,136,0.3);flex-shrink:0;touch-action:manipulation;">
              💾 حفظ الغياب في منصة مدرستي الآن
            </button>

            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:7px;flex-shrink:0;">
              <button id="sa-pr-all" type="button" style="background:#ffffff;border:1.5px solid #cbd5e1;color:#1e293b;padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;touch-action:manipulation;">🖨️ الكل</button>
              <button id="sa-pr-pres" type="button" style="background:#ecfdf5;border:1.5px solid #a7f3d0;color:#065f46;padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;touch-action:manipulation;">✅ الحاضرون</button>
              <button id="sa-pr-abs" type="button" style="background:#fef2f2;border:1.5px solid #fecaca;color:#991b1b;padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;touch-action:manipulation;">❌ الغائبون</button>
            </div>
          </div>
        </div>
      `;

      targetRoot.appendChild(app);

      checkPendingPostReloadSaveResult();

      const miniCard = document.getElementById('sa-v45-mini-card');
      const expandBtn = document.getElementById('sa-expand-btn');
      const minBtn = document.getElementById('sa-min-toggle-btn');

      // ربط أحداث اللمس والنقر معاً لضمان الاستجابة الفورية على Edge للأندرويد
      ['pointerup', 'touchend', 'click'].forEach(evName => {
        miniCard.addEventListener(evName, handleManualExpand);
        expandBtn.addEventListener(evName, handleManualExpand);
        minBtn.addEventListener(evName, handleManualMinimize);
      });

      document.getElementById('sa-manual-refresh-students').onclick = (e) => {
        e.stopPropagation();
        triggerInstantStudentFetch(true);
        setTimeout(() => triggerInstantStudentFetch(false), 650);
        setTimeout(() => triggerInstantStudentFetch(false), 1400);
      };

      document.getElementById('sa-go-schedule-btn').onclick = navigateToSchedulePage;
      document.getElementById('sa-save-madrasati-btn').onclick = commitAttendanceToMadrasati;
      document.getElementById('sa-pr-all').onclick = () => printSheet('all');
      document.getElementById('sa-pr-pres').onclick = () => printSheet('present');
      document.getElementById('sa-pr-abs').onclick = () => printSheet('absent');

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

      if (detectAnyLateReasonModalOpen()) {
        startWatchingLateReasonModal(data.present, data.absent);
        return;
      }

      const bodyTxt = document.body ? (document.body.innerText || '') : '';
      const hasErrorMsg = bodyTxt.includes('حدث خطأ') || bodyTxt.includes('فشل') || bodyTxt.includes('تعذر الحفظ') || bodyTxt.includes('غير مسموح');

      if (hasErrorMsg) {
        showAttendanceStatusPopup(false, 'تعذر اعتماد الحضور في منصة مدرستي، يرجى المحاولة مرة أخرى.', true);
      } else {
        showAttendanceStatusPopup(true, `الحاضرون: <b>${data.present}</b>  |  الغائبون: <b>${data.absent}</b>`, true);
      }
    } catch (e) {}
  }

  function evaluateCurrentStageAndMode(forceScan) {
    try {
      if (!document.getElementById('sa-v45-app')) buildAppUI();

      // في حال ظهور شاشة الدخول أو اختيار المدرسة -> تصفير الحالة والبقاء مصغرة دائماً ابتداءً
      const isLoginOrSchoolPicker = detectLoginOrSchoolPickerPage();
      if (isLoginOrSchoolPicker) {
        setStageState(SCHOOL_SELECTED_KEY, null);
        setStageState(LESSON_ACTIVE_KEY, null);
        if (currentUiMode !== 'minimized') applyUiMode('minimized');
        return;
      }

      if (waitingForLateReasonModal || detectAnyLateReasonModalOpen()) {
        if (currentUiMode !== 'minimized') applyUiMode('minimized');
        return;
      }

      const inLessonPageNow = detectLessonContentOnPage();
      const inTimetablePageNow = detectTimetablePageOnPage();
      const manualLock = getManualLock();

      const schoolExpandAfterTs = Number(getStageState(SCHOOL_EXPAND_AFTER_KEY) || '0');
      const lessonExpandAfterTs = Number(getStageState(LESSON_EXPAND_AFTER_KEY) || '0');
      const waitingForSchoolPage = schoolExpandAfterTs > 0 && Date.now() < schoolExpandAfterTs;
      const waitingForLessonPage = lessonExpandAfterTs > 0 && Date.now() < lessonExpandAfterTs;

      // القفل اليدوي له الأولوية المطلقة ولا يمكن ارتداده لحظياً أبداً
      if (manualLock === 'minimized') {
        if (currentUiMode !== 'minimized') applyUiMode('minimized');
      } else if (manualLock === 'full') {
        if (currentUiMode !== 'full') applyUiMode('full');
      } else if (waitingForSchoolPage || waitingForLessonPage) {
        if (currentUiMode !== 'minimized') applyUiMode('minimized');
      } else {
        // انتهاء مهلة فتح صفحة المدرسة -> تكبير تلقائي
        if (schoolExpandAfterTs > 0 && Date.now() >= schoolExpandAfterTs) {
          setStageState(SCHOOL_EXPAND_AFTER_KEY, null);
          setStageState(SCHOOL_SELECTED_KEY, '1');
          applyUiMode('full');
        }
        if (lessonExpandAfterTs > 0 && Date.now() >= lessonExpandAfterTs) {
          setStageState(LESSON_EXPAND_AFTER_KEY, null);
        }

        if (inLessonPageNow) {
          setStageState(SCHOOL_SELECTED_KEY, '1');
          setStageState(SCHEDULE_HIDDEN_KEY, null);
          setStageState(LESSON_ACTIVE_KEY, '1');
          if (currentUiMode !== 'full') applyUiMode('full');
          runProactiveRefreshButtonPress();
        } else {
          const isSchoolSelected = getStageState(SCHOOL_SELECTED_KEY) === '1';
          const isLessonActive = getStageState(LESSON_ACTIVE_KEY) === '1';
          const isScheduleHidden = getStageState(SCHEDULE_HIDDEN_KEY) === '1';

          if (!isSchoolSelected && !isLessonActive) {
            if (currentUiMode !== 'minimized') applyUiMode('minimized');
          } else if ((inTimetablePageNow || isScheduleHidden) && !isLessonActive) {
            if (currentUiMode !== 'minimized') applyUiMode('minimized');
          } else if (isLessonActive || isSchoolSelected) {
            if (currentUiMode !== 'full') applyUiMode('full');
          }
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

      expandPaginationIfPresent(document);

      const docsToScan = [document];
      document.querySelectorAll('iframe').forEach(f => {
        try {
          if (f.contentDocument && f.contentDocument.body) {
            expandPaginationIfPresent(f.contentDocument);
            docsToScan.push(f.contentDocument);
          }
        } catch (e) {}
      });

      let foundRows = [];
      for (const d of docsToScan) {
        const items = collectStudentsFromDocument(d, false);
        for (const it of items) {
          if (!foundRows.some(x => x.name === it.name)) {
            foundRows.push({
              name: it.name,
              present: true,
              fromFrame: false,
              rowEl: it.rowEl
            });
          }
        }
      }

      if (foundRows.length === 0 && inLessonPageNow && !waitingForLessonPage && activeStudentsList.length === 0) {
        runProactiveRefreshButtonPress();
        const now = Date.now();
        if ((now - lastAttendanceActionTime) > 1000) {
          const opened = openLessonAttendanceSafely();
          if (opened) lastAttendanceActionTime = now;
        }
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
    setStageState(SCHEDULE_HIDDEN_KEY, null);
    setStageState(LESSON_ACTIVE_KEY, '1');
    if (getManualLock() !== 'minimized' && !waitingForLateReasonModal && currentUiMode !== 'full') {
      applyUiMode('full');
    }

    if (document.getElementById('sa-disp-count')) {
      document.getElementById('sa-disp-count').textContent = `${activeStudentsList.length} طالب`;
    }
    const statusEl = document.getElementById('sa-auto-status');
    if (statusEl) {
      statusEl.style.color = '#065f46';
      statusEl.textContent = `✅ تم استيراد جميع طلاب الفصل (${activeStudentsList.length} طالب) وتحضيرهم آلياً — استبعد الغائب فقط ثم اضغط حفظ`;
    }
    renderStudentsCards();
  }

  function setStudentState(stObj, isPresent) {
    if (stObj.fromFrame) {
      broadcastFrameState(stObj.frameIdx, isPresent);
      return;
    }
    if (stObj.rowEl) applyDomRowState(stObj.rowEl, isPresent);
  }

  function renderStudentsCards() {
    const box = document.getElementById('sa-students-list-box');
    if (!box || activeStudentsList.length === 0) return;

    box.innerHTML = activeStudentsList.map((st, idx) => `
      <div class="sa-v45-student-card" data-i="${idx}" style="display:flex;justify-content:space-between;align-items:center;padding:11px 13px;margin-bottom:7px;border-radius:11px;background:${st.present ? '#ecfdf5' : '#fef2f2'};border:1.5px solid ${st.present ? '#6ee7b7' : '#fca5a5'};cursor:pointer;">
        <div style="display:flex;align-items:center;gap:9px;min-width:0;">
          <span style="background:${st.present ? '#0d9488' : '#dc2626'};color:#fff;width:27px;height:27px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:13.5px;font-weight:bold;flex-shrink:0;">
            ${idx + 1}
          </span>
          <span style="font-size:15.5px;font-weight:bold;color:#1e293b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${st.name}</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
          <span style="font-size:13.5px;font-weight:bold;color:${st.present ? '#065f46' : '#991b1b'};">
            ${st.present ? 'حاضر' : 'غائب'}
          </span>
          <input type="checkbox" ${st.present ? 'checked' : ''} style="width:23px;height:23px;accent-color:#0d9488;cursor:pointer;">
        </div>
      </div>
    `).join('');

    box.querySelectorAll('.sa-v45-student-card').forEach(card => {
      card.onclick = (e) => {
        e.stopPropagation();
        const i = Number(card.getAttribute('data-i'));
        activeStudentsList[i].present = !activeStudentsList[i].present;
        setStudentState(activeStudentsList[i], activeStudentsList[i].present);
        renderStudentsCards();
      };
    });

    const p = activeStudentsList.filter(s => s.present).length;
    const a = activeStudentsList.length - p;
    document.getElementById('sa-present-num').textContent = p;
    document.getElementById('sa-absent-num').textContent = a;
  }

  function commitAttendanceToMadrasati() {
    if (activeStudentsList.length === 0) {
      showAttendanceStatusPopup(false, 'لم يتم استيراد قائمة الطلاب بعد. يرجى اختيار الحصة أو تحديث جلب الطلاب.', false);
      return;
    }

    const presentCount = activeStudentsList.filter(s => s.present).length;
    const absentCount = activeStudentsList.length - presentCount;

    activeStudentsList.forEach(st => setStudentState(st, st.present));

    frameSaveClickedAck = false;
    const iframes = Array.from(document.querySelectorAll('iframe'));
    iframes.forEach(f => {
      try { f.contentWindow.postMessage({ type: 'SA_V45_SAVE' }, '*'); } catch (e) {}
    });

    const docsToScan = [document];
    iframes.forEach(f => {
      try { if (f.contentDocument && f.contentDocument.body) docsToScan.push(f.contentDocument); } catch (e) {}
    });

    let saveBtn = null;
    for (const d of docsToScan) {
      saveBtn = findSaveButtonInDoc(d);
      if (saveBtn) break;
    }

    const statusEl = document.getElementById('sa-auto-status');

    if (saveBtn) {
      if (statusEl) {
        statusEl.style.color = '#065f46';
        statusEl.textContent = '⏳ جاري حفظ الغياب رسمياً والتحقق من ظهور نافذة سبب التأخير...';
      }

      setStageState(PENDING_SAVE_RESULT_KEY, JSON.stringify({
        present: presentCount,
        absent: absentCount,
        ts: Date.now()
      }));

      setTimeout(() => {
        try {
          saveBtn.click();
          const formEl = saveBtn.closest('form');
          if (formEl && typeof formEl.requestSubmit === 'function') {
            try { formEl.requestSubmit(saveBtn); } catch (ex) {}
          }
        } catch (err) {
          setStageState(PENDING_SAVE_RESULT_KEY, null);
          showAttendanceStatusPopup(false, 'حدث خطأ أثناء تنفيذ أمر الحفظ في المنصة.', true);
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
          const hasError = pageTxt.includes('حدث خطأ') || pageTxt.includes('تعذر الحفظ') || pageTxt.includes('فشل الحفظ') || pageTxt.includes('غير مسموح');

          if (hasError) {
            if (statusEl) {
              statusEl.style.color = '#991b1b';
              statusEl.textContent = '❌ فشل التحضير — تعذر اعتماد الغياب في المنصة.';
            }
            showAttendanceStatusPopup(false, 'تعذر اعتماد الحضور في منصة مدرستي، يرجى التحقق والمحاولة مرة أخرى.', true);
          } else {
            if (statusEl) {
              statusEl.style.color = '#065f46';
              statusEl.textContent = `✅ تم التحضير بنجاح (${presentCount} حاضر / ${absentCount} غائب)`;
            }
            showAttendanceStatusPopup(true, `الحاضرون: <b>${presentCount}</b>  |  الغائبون: <b>${absentCount}</b>`, true);
          }
        }, 1400);
      }, 180);
    } else {
      setTimeout(() => {
        if (detectAnyLateReasonModalOpen()) {
          startWatchingLateReasonModal(presentCount, absentCount);
          return;
        }

        const hasFrameStudents = activeStudentsList.some(s => s.fromFrame);
        if (frameSaveClickedAck || hasFrameStudents || iframes.length > 0) {
          if (statusEl) {
            statusEl.style.color = '#065f46';
            statusEl.textContent = `✅ تم التحضير بنجاح (${presentCount} حاضر / ${absentCount} غائب)`;
          }
          showAttendanceStatusPopup(true, `الحاضرون: <b>${presentCount}</b>  |  الغائبون: <b>${absentCount}</b>`, true);
        } else {
          if (statusEl) {
            statusEl.style.color = '#991b1b';
            statusEl.textContent = '❌ فشل التحضير — لم يتم العثور على زر الحفظ في صفحة المنصة.';
          }
          showAttendanceStatusPopup(false, 'لم يتم العثور على زر الحفظ الرسمي في منصة مدرستي. تأكد من فتح قائمة الحضور.', true);
        }
      }, 700);
    }
  }

  function printSheet(mode) {
    if (activeStudentsList.length === 0) return alert('لا توجد قائمة طلاب للطباعة حالياً.');
    const titles = { all: 'كشف الحضور والغياب الكامل', present: 'كشف الطلاب الحاضرين فقط', absent: 'كشف الطلاب الغائبين فقط' };
    const filtered = activeStudentsList.filter(s => mode === 'present' ? s.present : mode === 'absent' ? !s.present : true);
    const pnum = document.getElementById('sa-disp-pnum')?.textContent || '';
    const lname = document.getElementById('sa-disp-lname')?.textContent || '';
    const subj = document.getElementById('sa-disp-subj')?.textContent || '';
    const grade = document.getElementById('sa-disp-grade')?.textContent || '';
    const sec = document.getElementById('sa-disp-sec')?.textContent || '';
    const today = new Date().toLocaleDateString('ar-SA');

    const w = window.open('', '_blank', 'width=850,height=650');
    w.document.write(`
      <html lang="ar" dir="rtl">
      <head><title>${titles[mode]}</title>
      <style>
        body{font-family:Tahoma,sans-serif;padding:24px;} h2{text-align:center;color:#0f766e;margin-bottom:8px;}
        .info{text-align:center;font-size:14px;color:#1e293b;margin-bottom:16px;background:#f8fafc;padding:10px;border:1px solid #cbd5e1;border-radius:8px;}
        table{width:100%;border-collapse:collapse;} th,td{border:1px solid #cbd5e1;padding:9px;text-align:right;font-size:14px;}
        th{background:#0f766e;color:#fff;} .sig{margin-top:24px;text-align:center;font-weight:bold;color:#0f766e;font-size:13px;}
      </style></head>
      <body>
        <h2>${titles[mode]}</h2>
        <div class="info">
          الحصة: <b>${pnum}</b>  |  الدرس: <b>${lname}</b>  |  المادة: <b>${subj}</b><br>
          الصف: <b>${grade}</b>  |  الفصل: <b>${sec}</b>  |  التاريخ: ${today}  |  العدد: (${filtered.length}) طالب
        </div>
        <table><thead><tr><th style="width:50px;">م</th><th>اسم الطالب</th><th style="width:120px;">الحالة</th></tr></thead>
        <tbody>${filtered.map((s, i) => `<tr><td>${i + 1}</td><td>${s.name}</td><td>${s.present ? 'حاضر' : 'غائب'}</td></tr>`).join('')}</tbody></table>
        <div class="sig">أداة التحضير الذكي — تصميم: عبد الرحمن الثقفي</div>
        <script>window.onload=function(){window.print();};<\/script>
      </body></html>
    `);
    w.document.close();
  }

  buildAppUI();
  document.addEventListener('DOMContentLoaded', () => {
    buildAppUI();
    evaluateCurrentStageAndMode(false);
  });
  window.addEventListener('load', () => {
    buildAppUI();
    evaluateCurrentStageAndMode(false);
  });
  setInterval(() => {
    buildAppUI();
    evaluateCurrentStageAndMode(false);
  }, 500);
})();
