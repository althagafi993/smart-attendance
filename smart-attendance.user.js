// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      33.0
// @description  تنفيذ استباقي تلقائي لجلب بيانات الحصة وجميع طلاب الفصل فور فتح الحصة، تحضير جميع الطلاب بالاستثناء وحفظ الغياب في منصة مدرستي مع نافذة تحقق فورية توضح (تم التحضير بنجاح) أو (فشل التحضير). تصميم: عبد الرحمن الثقفي.
// @author       عبد الرحمن الثقفي
// @match        https://*.madrasati.sa/*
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
    if (!row || (row.closest && row.closest('#sa-v33-app'))) return false;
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
      .filter(r => (!skipAppCheck ? !r.closest('#sa-v33-app') : true) && isStudentAttendanceRow(r));

    for (const row of strictRows) {
      const name = extractCleanName(row);
      if (name && !found.some(x => x.name === name)) {
        found.push({ name, rowEl: row });
      }
    }

    if (found.length > 0) return found;

    const tables = Array.from(doc.querySelectorAll('table')).filter(t => !t.closest('#sa-v33-app') && !t.closest('nav, aside, .sidebar'));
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
    if (window.saFrameAgentV33) return;
    window.saFrameAgentV33 = true;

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
          window.top.postMessage({ type: 'SA_V33_STUDENTS', students: list, force: Boolean(forceSend) }, '*');
        }
      } catch (e) {}
    }

    window.addEventListener('message', (ev) => {
      try {
        if (!ev.data || typeof ev.data !== 'object') return;
        if (ev.data.type === 'SA_V33_FORCE_SCAN') {
          scanFrameStudents(true);
        } else if (ev.data.type === 'SA_V33_SET_STATE') {
          const row = document.querySelector(`[data-sa-idx="${ev.data.idx}"]`);
          if (row) applyDomRowState(row, ev.data.present);
        } else if (ev.data.type === 'SA_V33_SAVE') {
          const saveBtn = Array.from(document.querySelectorAll('button, input[type="submit"], a.btn')).find(el => {
            const t = getControlLabel(el);
            return (t === 'حفظ' || t.includes('حفظ الغياب') || t.includes('حفظ ورصد') || (t.includes('حفظ') && t.length <= 20)) && el.offsetParent !== null;
          });
          if (saveBtn) {
            saveBtn.click();
            window.top.postMessage({ type: 'SA_V33_SAVE_CLICKED', success: true }, '*');
          } else {
            window.top.postMessage({ type: 'SA_V33_SAVE_CLICKED', success: false }, '*');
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
  if (window.smartAttendanceV33) return;
  window.smartAttendanceV33 = true;

  const SCHOOL_SELECTED_KEY = 'sa_v33_school_selected';
  const CLICKED_SLOT_DATA_KEY = 'sa_v33_clicked_slot_data';
  const SCHEDULE_LOCK_KEY = 'sa_v33_schedule_lock';
  const LESSON_ACTIVE_KEY = 'sa_v33_lesson_active';
  const MANUAL_EXPAND_LOCK_KEY = 'sa_v33_manual_expand_lock';
  const ATTENDANCE_NAVIGATED_KEY = 'sa_v33_attendance_navigated';
  const PENDING_SAVE_RESULT_KEY = 'sa_v33_pending_save_result';

  let activeStudentsList = [];
  let lastSignature = '';
  let lastAttendanceActionTime = 0;
  let currentUiMode = ''; // 'minimized' | 'full'
  let proactiveBurstScheduled = false;
  let frameSaveClickedAck = false;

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

  // =========================================================================
  // نافذة إشعار نتيجة التحضير (تم التحضير بنجاح / فشل التحضير)
  // =========================================================================
  function showAttendanceStatusPopup(isSuccess, subDetail) {
    try {
      const existing = document.getElementById('sa-v33-result-toast');
      if (existing) existing.remove();

      const overlay = document.createElement('div');
      overlay.id = 'sa-v33-result-toast';
      overlay.style.cssText = `
        position: fixed; inset: 0; z-index: 2147483647;
        background: rgba(15, 23, 42, 0.45);
        display: flex; align-items: center; justify-content: center;
        padding: 16px; font-family: 'Segoe UI', Tahoma, sans-serif; direction: rtl;
      `;

      const borderColor = isSuccess ? '#10b981' : '#ef4444';
      const iconBg = isSuccess ? '#ecfdf5' : '#fef2f2';
      const titleColor = isSuccess ? '#065f46' : '#991b1b';
      const btnBg = isSuccess ? '#0d9488' : '#dc2626';
      const titleText = isSuccess ? 'تم التحضير بنجاح' : 'فشل التحضير';
      const iconSvg = isSuccess
        ? `<svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 12.5l2.8 2.8L16.5 9"/></svg>`
        : `<svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`;

      overlay.innerHTML = `
        <div style="background:#ffffff;border:3px solid ${borderColor};border-radius:20px;padding:24px 26px;max-width:360px;width:100%;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,0.32);">
          <div style="width:74px;height:74px;border-radius:50%;background:${iconBg};margin:0 auto 14px;display:flex;align-items:center;justify-content:center;">
            ${iconSvg}
          </div>
          <div style="font-size:23px;font-weight:bold;color:${titleColor};margin-bottom:8px;">
            ${titleText}
          </div>
          <div style="font-size:14.5px;color:#475569;line-height:1.6;margin-bottom:18px;">
            ${subDetail || ''}
          </div>
          <button id="sa-v33-close-toast-btn" type="button" style="background:${btnBg};color:#ffffff;border:none;padding:10px 28px;border-radius:11px;font-size:15.5px;font-weight:bold;cursor:pointer;width:100%;">
            حسناً
          </button>
        </div>
      `;

      (document.body || document.documentElement).appendChild(overlay);

      const closeFn = () => {
        if (overlay && overlay.parentNode) overlay.remove();
      };
      document.getElementById('sa-v33-close-toast-btn').onclick = closeFn;
      overlay.onclick = (e) => { if (e.target === overlay) closeFn(); };
      setTimeout(closeFn, 4200);
    } catch (e) {}
  }

  function expandPaginationIfPresent(doc) {
    try {
      const selects = Array.from(doc.querySelectorAll('select')).filter(s => !s.closest('#sa-v33-app'));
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

    const candidates = Array.from(document.querySelectorAll('a, button, span, div[onclick]')).filter(el => {
      if (el.closest('#sa-v33-app')) return false;
      if (isInsideNavigationOrSidebar(el)) return false;
      if (el.offsetParent === null) return false;

      const txt = getControlLabel(el);
      if (!txt || txt.length > 35) return false;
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
        if (sessionStorage.getItem(ATTENDANCE_NAVIGATED_KEY) !== linkEl.href) {
          sessionStorage.setItem(ATTENDANCE_NAVIGATED_KEY, linkEl.href);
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
      sessionStorage.removeItem(ATTENDANCE_NAVIGATED_KEY);
    }
    lastAttendanceActionTime = 0;
    lastSignature = '';

    const statusEl = document.getElementById('sa-auto-status');
    if (statusEl && activeStudentsList.length === 0) {
      statusEl.style.color = '#0f766e';
      statusEl.textContent = '⏳ جاري استيراد جميع طلاب الفصل وتحضيرهم...';
    }

    openLessonAttendanceSafely();
    document.querySelectorAll('iframe').forEach(f => {
      try { f.contentWindow.postMessage({ type: 'SA_V33_FORCE_SCAN' }, '*'); } catch (err) {}
    });

    evaluateCurrentStageAndMode(true);
  }

  function runProactiveAutoBurst() {
    if (proactiveBurstScheduled || activeStudentsList.length > 0) return;
    proactiveBurstScheduled = true;

    const delays = [350, 950, 1750, 2800];
    delays.forEach((ms, i) => {
      setTimeout(() => {
        if (activeStudentsList.length === 0) {
          triggerInstantStudentFetch(i === 0);
        }
        if (i === delays.length - 1) {
          proactiveBurstScheduled = false;
        }
      }, ms);
    });
  }

  document.addEventListener('click', (e) => {
    try {
      const target = e.target;
      if (!target || target.closest('#sa-v33-app') || target.closest('#sa-v33-result-toast')) return;

      const hrefLower = location.href.toLowerCase();
      const isCurrentlyInSchedule = hrefLower.includes('schedule') || hrefLower.includes('timetable');

      if (isCurrentlyInSchedule) {
        const cell = target.closest('td, .fc-event, .schedule-item, .lesson-card, a[href], [onclick]');
        if (cell && !isInsideNavigationOrSidebar(cell)) {
          const txt = (cell.innerText || '').trim().replace(/\s+/g, ' ');
          const gMatch = txt.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)/);
          const hasSubj = ALL_SAUDI_SUBJECTS.some(s => txt.includes(s));
          const hasStatus = txt.includes('رصد الحضور') || txt.includes('تفاصيل الدرس') || txt.includes('الحصة');

          if (gMatch || hasSubj || hasStatus) {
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

            sessionStorage.setItem(CLICKED_SLOT_DATA_KEY, JSON.stringify({
              subjectName: subj,
              gradeName,
              sectionCode,
              periodFromRow,
              ts: Date.now()
            }));

            sessionStorage.removeItem(SCHEDULE_LOCK_KEY);
            sessionStorage.removeItem(ATTENDANCE_NAVIGATED_KEY);
            sessionStorage.setItem(LESSON_ACTIVE_KEY, '1');
            lastAttendanceActionTime = 0;
            lastSignature = '';
            activeStudentsList = [];
            proactiveBurstScheduled = false;
            applyUiMode('full');
            runProactiveAutoBurst();
            return;
          }
        }
      }

      const clickable = target.closest('a, button, .card, [onclick]');
      if (clickable) {
        const txt = (clickable.innerText || '').trim();
        const href = (clickable.getAttribute('href') || '').toLowerCase();
        if (
          (txt.includes('ابتدائية') || txt.includes('متوسطة') || txt.includes('ثانوية') || txt.includes('مدرسة') || href.includes('selectschool') || href.includes('changeschool')) &&
          !txt.includes('الجدول الدراسي')
        ) {
          sessionStorage.setItem(SCHOOL_SELECTED_KEY, '1');
          sessionStorage.removeItem(SCHEDULE_LOCK_KEY);
          sessionStorage.removeItem(LESSON_ACTIVE_KEY);
          sessionStorage.removeItem(ATTENDANCE_NAVIGATED_KEY);
        }
      }
    } catch (e) {}
  }, true);

  function readLiveLessonFromPage() {
    let clickedSlot = null;
    try {
      const raw = JSON.parse(sessionStorage.getItem(CLICKED_SLOT_DATA_KEY) || 'null');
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

    if (!lessonName) {
      const lessonLabelIdx = lines.findIndex(l => l === 'عنوان الدرس' || l === 'اسم الدرس' || l.startsWith('عنوان الدرس:'));
      if (lessonLabelIdx !== -1) {
        lessonName = lines[lessonLabelIdx].replace('عنوان الدرس:', '').trim() || (lines[lessonLabelIdx + 1] || '');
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

    if (ev.data.type === 'SA_V33_STUDENTS' && Array.isArray(ev.data.students)) {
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
    } else if (ev.data.type === 'SA_V33_SAVE_CLICKED') {
      if (ev.data.success) {
        frameSaveClickedAck = true;
      }
    }
  });

  function broadcastFrameState(idx, present) {
    document.querySelectorAll('iframe').forEach(f => {
      try { f.contentWindow.postMessage({ type: 'SA_V33_SET_STATE', idx, present }, '*'); } catch (e) {}
    });
  }

  function applyUiMode(mode) {
    const app = document.getElementById('sa-v33-app');
    const miniCard = document.getElementById('sa-v33-mini-card');
    const fullWrap = document.getElementById('sa-v33-full-wrap');
    if (!app || !miniCard || !fullWrap) return;

    currentUiMode = mode;

    if (mode === 'minimized') {
      fullWrap.style.display = 'none';
      miniCard.style.display = 'flex';
      app.style.top = 'auto';
      app.style.left = '14px';
      app.style.bottom = '14px';
      app.style.transform = 'none';
      app.style.width = 'auto';
      app.style.maxWidth = '92vw';
      app.style.height = 'auto';
      app.style.borderRadius = '15px';
      app.style.background = 'linear-gradient(135deg,#0d9488,#0f766e)';
      app.style.border = '2px solid #ffffff';
      app.style.boxShadow = '0 10px 28px rgba(0, 0, 0, 0.35)';
    } else {
      miniCard.style.display = 'none';
      fullWrap.style.display = 'flex';
      app.style.top = '50%';
      app.style.left = '50%';
      app.style.bottom = 'auto';
      app.style.transform = 'translate(-50%, -50%)';
      app.style.width = '98vw';
      app.style.maxWidth = '98vw';
      app.style.height = '97vh';
      app.style.borderRadius = '18px';
      app.style.background = '#f8fafc';
      app.style.border = '2.5px solid #0d9488';
      app.style.boxShadow = '0 24px 64px rgba(0, 0, 0, 0.38)';
    }
  }

  function buildAppUI() {
    try {
      const targetRoot = document.body || document.documentElement;
      if (!targetRoot) return;
      if (document.getElementById('sa-v33-app')) return;

      const app = document.createElement('div');
      app.id = 'sa-v33-app';
      app.style.cssText = `
        position: fixed; bottom: 14px; left: 14px; z-index: 2147483647;
        width: auto; height: auto; border-radius: 15px;
        background: linear-gradient(135deg,#0d9488,#0f766e);
        border: 2px solid #ffffff; box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
        font-family: 'Segoe UI', Tahoma, sans-serif; direction: rtl;
        display: flex; flex-direction: column; overflow: hidden;
      `;

      app.innerHTML = `
        <div id="sa-v33-mini-card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;color:#ffffff;cursor:pointer;">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="background:rgba(255,255,255,0.2);padding:6px;border-radius:10px;display:flex;flex-shrink:0;">
              <svg width="26" height="26" viewBox="0 0 100 100" fill="#ffffff">
                <circle cx="50" cy="34" r="14"/><path d="M26 76c0-13 11-22 24-22s24 9 24 22z"/>
                <circle cx="23" cy="40" r="10" opacity="0.85"/><path d="M7 74c0-10 7-16 16-16 4 0 8 1 11 4-5 3-8 8-8 12H7z" opacity="0.85"/>
                <circle cx="77" cy="40" r="10" opacity="0.85"/><path d="M93 74c0-10-7-16-16-16-4 0-8 1-11 4 5 3 8 8 8 12h19z" opacity="0.85"/>
              </svg>
            </div>
            <div style="line-height:1.25;">
              <div style="font-weight:bold;font-size:14.5px;white-space:nowrap;">أداة التحضير الذكي</div>
              <div style="font-size:11.5px;opacity:0.95;white-space:nowrap;">تصميم: عبد الرحمن الثقفي</div>
            </div>
          </div>

          <button id="sa-expand-btn" type="button" title="تكبير الأداة" style="background:#ffffff;color:#0f766e;border:none;padding:6px 11px;border-radius:9px;font-size:16px;font-weight:bold;cursor:pointer;display:flex;align-items:center;gap:4px;flex-shrink:0;box-shadow:0 2px 6px rgba(0,0,0,0.15);">
            <span>+</span>
            <span style="font-size:12px;">تكبير</span>
          </button>
        </div>

        <div id="sa-v33-full-wrap" style="display:none;flex-direction:column;width:100%;height:100%;">
          <div id="sa-v33-header" style="background:linear-gradient(135deg,#0d9488,#0f766e);color:#fff;padding:15px 22px;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
            <div style="display:flex;align-items:center;gap:12px;">
              <div style="background:rgba(255,255,255,0.18);padding:7px;border-radius:12px;display:flex;">
                <svg width="32" height="32" viewBox="0 0 100 100" fill="#ffffff">
                  <circle cx="50" cy="34" r="14"/><path d="M26 76c0-13 11-22 24-22s24 9 24 22z"/>
                  <circle cx="23" cy="40" r="10" opacity="0.85"/><path d="M7 74c0-10 7-16 16-16 4 0 8 1 11 4-5 3-8 8-8 12H7z" opacity="0.85"/>
                  <circle cx="77" cy="40" r="10" opacity="0.85"/><path d="M93 74c0-10-7-16-16-16-4 0-8 1-11 4 5 3 8 8 8 12h19z" opacity="0.85"/>
                </svg>
              </div>
              <div>
                <div style="font-weight:bold;font-size:19px;line-height:1.2;">أداة التحضير الذكي</div>
                <div style="font-size:12px;opacity:0.95;">تصميم: عبد الرحمن الثقفي</div>
              </div>
            </div>

            <div style="display:flex;align-items:center;gap:8px;">
              <button id="sa-install-pwa-btn" type="button" style="background:rgba(255,255,255,0.2);color:#fff;border:1.5px solid rgba(255,255,255,0.55);padding:8px 13px;border-radius:10px;font-size:13px;font-weight:bold;cursor:pointer;">
                📲 إضافة للشاشة الرئيسية
              </button>
              <button id="sa-min-toggle-btn" type="button" title="تصغير الأداة يدوياً" style="background:#ffffff;color:#0f766e;border:none;width:40px;height:40px;border-radius:10px;font-size:21px;font-weight:bold;cursor:pointer;display:flex;align-items:center;justify-content:center;">
                —
              </button>
            </div>
          </div>

          <div id="sa-v33-body" style="padding:16px 22px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:12px;">
            
            <button id="sa-go-schedule-btn" type="button" style="width:100%;background:linear-gradient(135deg,#0f766e,#115e59);color:#fff;border:none;padding:15px;border-radius:13px;font-weight:bold;font-size:18px;cursor:pointer;box-shadow:0 5px 15px rgba(15,118,110,0.3);">
              📅 الذهاب إلى الجدول المدرسي لاختيار الحصة
            </button>

            <div style="background:#ffffff;border:2px solid #99f6e4;border-radius:15px;padding:14px;box-shadow:0 3px 10px rgba(0,0,0,0.04);">
              <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(150px, 1fr));gap:10px;text-align:center;">
                <div style="background:#f0fdfa;padding:10px;border-radius:11px;">
                  <div style="font-size:12px;color:#64748b;font-weight:bold;">رقم الحصة</div>
                  <div id="sa-disp-pnum" style="font-size:16px;color:#0f766e;font-weight:bold;margin-top:3px;">—</div>
                </div>
                <div style="background:#f0fdfa;padding:10px;border-radius:11px;">
                  <div style="font-size:12px;color:#64748b;font-weight:bold;">عنوان الدرس</div>
                  <div id="sa-disp-lname" style="font-size:16px;color:#0f766e;font-weight:bold;margin-top:3px;">—</div>
                </div>
                <div style="background:#f0fdfa;padding:10px;border-radius:11px;">
                  <div style="font-size:12px;color:#64748b;font-weight:bold;">اسم المادة</div>
                  <div id="sa-disp-subj" style="font-size:16px;color:#0f766e;font-weight:bold;margin-top:3px;">—</div>
                </div>
                <div style="background:#f0fdfa;padding:10px;border-radius:11px;">
                  <div style="font-size:12px;color:#64748b;font-weight:bold;">الصف</div>
                  <div id="sa-disp-grade" style="font-size:16px;color:#0f766e;font-weight:bold;margin-top:3px;">—</div>
                </div>
                <div style="background:#f0fdfa;padding:10px;border-radius:11px;">
                  <div style="font-size:12px;color:#64748b;font-weight:bold;">الفصل</div>
                  <div id="sa-disp-sec" style="font-size:16px;color:#0f766e;font-weight:bold;margin-top:3px;">—</div>
                </div>
                <div style="background:#f0fdfa;padding:10px;border-radius:11px;">
                  <div style="font-size:12px;color:#64748b;font-weight:bold;">جميع الطلاب</div>
                  <div id="sa-disp-count" style="font-size:16px;color:#0f766e;font-weight:bold;margin-top:3px;">0 طالب</div>
                </div>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;flex-wrap:wrap;">
                <div id="sa-auto-status" style="font-size:14px;font-weight:bold;color:#065f46;flex:1;">
                  اضغط «الذهاب إلى الجدول المدرسي»؛ وستتصغر الأداة حتى تختار الحصة ثم تتكبر تلقائياً بكافة البيانات وجميع الطلاب.
                </div>
                <button id="sa-manual-refresh-students" type="button" style="background:#0d9488;border:none;color:#ffffff;padding:8px 14px;border-radius:9px;font-size:13.5px;font-weight:bold;cursor:pointer;box-shadow:0 2px 6px rgba(13,148,136,0.25);">
                  🔄 تحديث جلب الطلاب
                </button>
              </div>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
              <div style="background:#ecfdf5;border:2px solid #6ee7b7;color:#065f46;padding:11px;border-radius:13px;text-align:center;font-size:17px;font-weight:bold;">
                ✅ الحاضرون: <span id="sa-present-num">0</span>
              </div>
              <div style="background:#fef2f2;border:2px solid #fca5a5;color:#991b1b;padding:11px;border-radius:13px;text-align:center;font-size:17px;font-weight:bold;">
                ❌ الغائبون: <span id="sa-absent-num">0</span>
              </div>
            </div>

            <div id="sa-students-list-box" style="flex:1;min-height:220px;overflow-y:auto;background:#ffffff;border:2px solid #cbd5e1;border-radius:15px;padding:12px;">
              <div style="text-align:center;color:#64748b;padding:38px 18px;font-size:16.5px;line-height:1.9;">
                بعد اختيار الحصة من الجدول الدراسي:<br>
                ستتكبر الأداة تلقائياً وتستورد <b>جميع طلاب الفصل</b> بعبارة (<b>✅ حاضر</b>)؛<br>
                أزل علامة الصح من بجانب الطالب الغائب فقط ثم اضغط حفظ الغياب.
              </div>
            </div>

            <button id="sa-save-madrasati-btn" type="button" style="width:100%;background:#0d9488;color:#fff;border:none;padding:16px;border-radius:13px;font-weight:bold;font-size:18px;cursor:pointer;box-shadow:0 6px 18px rgba(13,148,136,0.32);">
              💾 حفظ الغياب في منصة مدرستي الآن
            </button>

            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;">
              <button id="sa-pr-all" type="button" style="background:#ffffff;border:2px solid #cbd5e1;color:#1e293b;padding:10px;border-radius:11px;font-weight:bold;font-size:14px;cursor:pointer;">🖨️ الكشف كاملاً</button>
              <button id="sa-pr-pres" type="button" style="background:#ecfdf5;border:2px solid #a7f3d0;color:#065f46;padding:10px;border-radius:11px;font-weight:bold;font-size:14px;cursor:pointer;">✅ الحاضرون فقط</button>
              <button id="sa-pr-abs" type="button" style="background:#fef2f2;border:2px solid #fecaca;color:#991b1b;padding:10px;border-radius:11px;font-weight:bold;font-size:14px;cursor:pointer;">❌ الغائبون فقط</button>
            </div>
          </div>
        </div>
      `;

      targetRoot.appendChild(app);

      // التحقق إن كان هناك حفظ معلّق قبل إعادة تحميل الصفحة من منصة مدرستي
      checkPendingPostReloadSaveResult();

      document.getElementById('sa-v33-mini-card').onclick = () => {
        sessionStorage.setItem(SCHOOL_SELECTED_KEY, '1');
        sessionStorage.removeItem(SCHEDULE_LOCK_KEY);
        sessionStorage.setItem(MANUAL_EXPAND_LOCK_KEY, '1');
        applyUiMode('full');
      };

      document.getElementById('sa-min-toggle-btn').onclick = (e) => {
        e.stopPropagation();
        sessionStorage.removeItem(MANUAL_EXPAND_LOCK_KEY);
        sessionStorage.removeItem(LESSON_ACTIVE_KEY);
        sessionStorage.setItem(SCHEDULE_LOCK_KEY, '1');
        applyUiMode('minimized');
      };

      document.getElementById('sa-manual-refresh-students').onclick = (e) => {
        e.stopPropagation();
        triggerInstantStudentFetch(true);
        setTimeout(() => triggerInstantStudentFetch(false), 700);
        setTimeout(() => triggerInstantStudentFetch(false), 1500);
      };

      document.getElementById('sa-install-pwa-btn').onclick = () => {
        alert(
          'لإضافة أداة التحضير الذكي إلى الشاشة الرئيسية:\n\n' +
          '• آبل (Safari): زر المشاركة ← إضافة إلى الصفحة الرئيسية.\n' +
          '• أندرويد (Kiwi / Chrome): القائمة (⋮) ← الإضافة إلى الشاشة الرئيسية.'
        );
      };

      document.getElementById('sa-go-schedule-btn').onclick = () => {
        sessionStorage.removeItem(MANUAL_EXPAND_LOCK_KEY);
        sessionStorage.removeItem(LESSON_ACTIVE_KEY);
        sessionStorage.removeItem(ATTENDANCE_NAVIGATED_KEY);
        sessionStorage.setItem(SCHEDULE_LOCK_KEY, '1');
        lastAttendanceActionTime = 0;
        lastSignature = '';
        activeStudentsList = [];
        proactiveBurstScheduled = false;
        applyUiMode('minimized');

        const scheduleLink = Array.from(document.querySelectorAll('a[href]')).find(a => {
          if (a.closest('#sa-v33-app')) return false;
          const txt = (a.innerText || '').trim();
          const href = (a.getAttribute('href') || '').toLowerCase();
          return txt === 'الجدول الدراسي' || txt.includes('الجدول الدراسي') || href.includes('schedule');
        });

        if (scheduleLink) {
          scheduleLink.click();
        } else {
          window.location.href = 'https://schools.madrasati.sa/Home/Index';
        }
      };

      document.getElementById('sa-save-madrasati-btn').onclick = commitAttendanceToMadrasati;
      document.getElementById('sa-pr-all').onclick = () => printSheet('all');
      document.getElementById('sa-pr-pres').onclick = () => printSheet('present');
      document.getElementById('sa-pr-abs').onclick = () => printSheet('absent');

      evaluateCurrentStageAndMode(false);
    } catch (err) {}
  }

  function checkPendingPostReloadSaveResult() {
    try {
      const raw = sessionStorage.getItem(PENDING_SAVE_RESULT_KEY);
      if (!raw) return;
      sessionStorage.removeItem(PENDING_SAVE_RESULT_KEY);
      const data = JSON.parse(raw);
      if (!data || (Date.now() - data.ts) > 20000) return;

      const bodyTxt = document.body ? (document.body.innerText || '') : '';
      const hasErrorMsg = bodyTxt.includes('حدث خطأ') || bodyTxt.includes('فشل') || bodyTxt.includes('تعذر الحفظ') || bodyTxt.includes('غير مسموح');

      if (hasErrorMsg) {
        showAttendanceStatusPopup(false, 'تعذر اعتماد الحضور في منصة مدرستي، يرجى المحاولة مرة أخرى.');
      } else {
        showAttendanceStatusPopup(true, `الحاضرون: ${data.present}  |  الغائبون: ${data.absent}`);
      }
    } catch (e) {}
  }

  function evaluateCurrentStageAndMode(forceScan) {
    try {
      if (!document.getElementById('sa-v33-app')) buildAppUI();

      const hrefLower = location.href.toLowerCase();
      const pageText = document.body ? (document.body.innerText || '') : '';

      const isLoginOrSchoolPicker =
        hrefLower.includes('login') ||
        hrefLower.includes('signin') ||
        hrefLower.includes('selectschool') ||
        (pageText.includes('اختر المدرسة') && !pageText.includes('الجدول الدراسي'));

      const isSchedulePage = hrefLower.includes('schedule') || hrefLower.includes('timetable');

      if (!isSchedulePage && !isLoginOrSchoolPicker && sessionStorage.getItem(SCHEDULE_LOCK_KEY) === '1' && !hrefLower.includes('home/index')) {
        sessionStorage.removeItem(SCHEDULE_LOCK_KEY);
        sessionStorage.setItem(LESSON_ACTIVE_KEY, '1');
      }

      const isLessonActive = sessionStorage.getItem(LESSON_ACTIVE_KEY) === '1';
      const isScheduleLocked = sessionStorage.getItem(SCHEDULE_LOCK_KEY) === '1';
      const isManuallyExpanded = sessionStorage.getItem(MANUAL_EXPAND_LOCK_KEY) === '1';

      const hasSchoolDashboard = !isLoginOrSchoolPicker && (
        sessionStorage.getItem(SCHOOL_SELECTED_KEY) === '1' ||
        pageText.includes('الجدول الدراسي') ||
        pageText.includes('المقررات والمصادر') ||
        pageText.includes('إدارة الحصص')
      );

      if (isManuallyExpanded || isLessonActive) {
        if (currentUiMode !== 'full') applyUiMode('full');
      } else if (isLoginOrSchoolPicker || !hasSchoolDashboard) {
        if (currentUiMode !== 'minimized') applyUiMode('minimized');
      } else if (isSchedulePage || isScheduleLocked) {
        if (currentUiMode !== 'minimized') applyUiMode('minimized');
      } else {
        if (currentUiMode !== 'full') applyUiMode('full');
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

      if (foundRows.length === 0 && isLessonActive && !isSchedulePage && !isLoginOrSchoolPicker && activeStudentsList.length === 0) {
        runProactiveAutoBurst();
        const now = Date.now();
        if ((now - lastAttendanceActionTime) > 1200) {
          const opened = openLessonAttendanceSafely();
          if (opened) {
            lastAttendanceActionTime = now;
          }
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
    sessionStorage.removeItem(SCHEDULE_LOCK_KEY);
    sessionStorage.setItem(LESSON_ACTIVE_KEY, '1');
    if (currentUiMode !== 'full') applyUiMode('full');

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
      <div class="sa-v33-student-card" data-i="${idx}" style="display:flex;justify-content:space-between;align-items:center;padding:14px 16px;margin-bottom:9px;border-radius:13px;background:${st.present ? '#ecfdf5' : '#fef2f2'};border:2px solid ${st.present ? '#6ee7b7' : '#fca5a5'};cursor:pointer;">
        <div style="display:flex;align-items:center;gap:12px;">
          <span style="background:${st.present ? '#0d9488' : '#dc2626'};color:#fff;width:32px;height:32px;border-radius:9px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:bold;">
            ${idx + 1}
          </span>
          <span style="font-size:18px;font-weight:bold;color:#1e293b;">${st.name}</span>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="font-size:15px;font-weight:bold;color:${st.present ? '#065f46' : '#991b1b'};">
            ${st.present ? 'حاضر' : 'غائب'}
          </span>
          <input type="checkbox" ${st.present ? 'checked' : ''} style="width:26px;height:26px;accent-color:#0d9488;cursor:pointer;">
        </div>
      </div>
    `).join('');

    box.querySelectorAll('.sa-v33-student-card').forEach(card => {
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
      showAttendanceStatusPopup(false, 'لم يتم استيراد قائمة الطلاب بعد. يرجى اختيار الحصة أو تحديث جلب الطلاب.');
      return;
    }

    const presentCount = activeStudentsList.filter(s => s.present).length;
    const absentCount = activeStudentsList.length - presentCount;

    activeStudentsList.forEach(st => setStudentState(st, st.present));

    frameSaveClickedAck = false;
    document.querySelectorAll('iframe').forEach(f => {
      try { f.contentWindow.postMessage({ type: 'SA_V33_SAVE' }, '*'); } catch (e) {}
    });

    const docsToScan = [document];
    document.querySelectorAll('iframe').forEach(f => {
      try { if (f.contentDocument && f.contentDocument.body) docsToScan.push(f.contentDocument); } catch (e) {}
    });

    let saveBtn = null;
    for (const d of docsToScan) {
      saveBtn = Array.from(d.querySelectorAll('button, input[type="submit"], a.btn')).find(el => {
        if (el.closest('#sa-v33-app') || el.closest('#sa-v33-result-toast')) return false;
        const txt = getControlLabel(el);
        return (txt === 'حفظ' || txt.includes('حفظ الغياب') || txt.includes('حفظ ورصد') || (txt.includes('حفظ') && txt.length <= 20)) && el.offsetParent !== null;
      });
      if (saveBtn) break;
    }

    const statusEl = document.getElementById('sa-auto-status');

    if (saveBtn) {
      if (statusEl) {
        statusEl.style.color = '#065f46';
        statusEl.textContent = '⏳ جاري حفظ الغياب رسمياً والتحقق من النتيجة...';
      }

      sessionStorage.setItem(PENDING_SAVE_RESULT_KEY, JSON.stringify({
        present: presentCount,
        absent: absentCount,
        ts: Date.now()
      }));

      setTimeout(() => {
        try {
          saveBtn.click();
        } catch (err) {
          sessionStorage.removeItem(PENDING_SAVE_RESULT_KEY);
          showAttendanceStatusPopup(false, 'حدث خطأ أثناء تنفيذ أمر الحفظ في المنصة.');
          return;
        }

        // التحقق من نتيجة الحفظ داخل الصفحة دون إعادة تحميل كاملة
        setTimeout(() => {
          sessionStorage.removeItem(PENDING_SAVE_RESULT_KEY);
          const pageTxt = document.body ? (document.body.innerText || '') : '';
          const hasError = pageTxt.includes('حدث خطأ') || pageTxt.includes('تعذر الحفظ') || pageTxt.includes('فشل الحفظ') || pageTxt.includes('غير مسموح');

          if (hasError) {
            if (statusEl) {
              statusEl.style.color = '#991b1b';
              statusEl.textContent = '❌ فشل التحضير — تعذر اعتماد الغياب في المنصة.';
            }
            showAttendanceStatusPopup(false, 'تعذر اعتماد الغياب في منصة مدرستي، يرجى التحقق والمحاولة مرة أخرى.');
          } else {
            if (statusEl) {
              statusEl.style.color = '#065f46';
              statusEl.textContent = `✅ تم التحضير بنجاح (${presentCount} حاضر / ${absentCount} غائب)`;
            }
            showAttendanceStatusPopup(true, `الحاضرون: <b>${presentCount}</b>  |  الغائبون: <b>${absentCount}</b>`);
          }
        }, 1200);
      }, 220);
    } else {
      // الانتظار لحظة للتأكد مما إذا كان زر الحفظ داخل iframe خارجي استجاب
      setTimeout(() => {
        if (frameSaveClickedAck) {
          if (statusEl) {
            statusEl.style.color = '#065f46';
            statusEl.textContent = `✅ تم التحضير بنجاح (${presentCount} حاضر / ${absentCount} غائب)`;
          }
          showAttendanceStatusPopup(true, `الحاضرون: <b>${presentCount}</b>  |  الغائبون: <b>${absentCount}</b>`);
        } else {
          if (statusEl) {
            statusEl.style.color = '#991b1b';
            statusEl.textContent = '❌ فشل التحضير — لم يتم العثور على زر الحفظ في صفحة المنصة.';
          }
          showAttendanceStatusPopup(false, 'لم يتم العثور على زر الحفظ الرسمي في منصة مدرستي. تأكد من فتح قائمة الحضور.');
        }
      }, 500);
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
    if (sessionStorage.getItem(LESSON_ACTIVE_KEY) === '1') {
      runProactiveAutoBurst();
    }
  });
  window.addEventListener('load', () => {
    buildAppUI();
    if (sessionStorage.getItem(LESSON_ACTIVE_KEY) === '1') {
      runProactiveAutoBurst();
    }
  });
  setInterval(() => {
    buildAppUI();
    evaluateCurrentStageAndMode(false);
  }, 550);
})();
