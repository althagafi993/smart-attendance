// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      53.0
// @description  الإصدار 53.0: دمج مركز أدوات مدرستي الملون (الوصول السريع للأقسام، الإنجاز، البحث السريع، السبورة الذكية، شهادات الشكر، مولّد QR، طباعة التحضير) + الحفاظ على كافة ميزات 52.2.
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
  if (IS_TOP) console.log('[SmartAttendance 53.0] Script started on:', location.href);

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
        display: grid; grid-template-columns: repeat(auto-fill, minmax(135px, 1fr));
        gap: 8px; width: 100%; box-sizing: border-box;
      }
      .sa-tool-tile {
        border: none; border-radius: 12px; padding: 12px 8px; color: #fff; font-weight: bold;
        font-size: 12.5px; cursor: pointer; display: flex; flex-direction: column; align-items: center;
        justify-content: center; gap: 6px; text-align: center; box-shadow: 0 3px 8px rgba(0,0,0,0.12);
        transition: transform 0.12s ease; touch-action: manipulation; line-height: 1.3;
      }
      .sa-tool-tile:active { transform: scale(0.96); }
      .sa-tool-tile span.sa-ico { font-size: 20px; }
      @media (orientation: landscape) and (max-height: 550px) {
        #sa-v51-header { padding: 4px 12px !important; }
        #sa-v51-header-title { font-size: 13px !important; }
        #sa-v51-header-sub { display: none !important; }
        #sa-min-toggle-btn { width: 30px !important; height: 30px !important; font-size: 18px !important; border-radius: 7px !important; }
        #sa-v51-tabs-row { padding: 4px 10px 2px !important; gap: 6px !important; }
        #sa-v51-tabs-row button { padding: 5px 6px !important; font-size: 11.5px !important; border-radius: 8px !important; }
        #sa-pane-schedule { padding: 4px 10px 8px !important; gap: 5px !important; }
        #sa-week-columns-wrap:not(.sa-daily-mode) { grid-template-columns: repeat(5, minmax(0, 1fr)) !important; gap: 5px !important; }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function findAttendanceButtonInDoc(doc) {
    if (!doc) return null;
    const allowedPhrases = ['الحضور والتحفيز', 'رصد الغياب', 'رصد الحضور', 'تحضير الطلاب', 'تسجيل الحضور', 'غياب الطلاب'];
    const interactiveEls = Array.from(doc.querySelectorAll('a, button, input[type="button"], input[type="submit"], [role="button"], [role="tab"], [onclick]')).filter(el => {
      if (el.closest && (el.closest('#sa-v51-app') || el.closest('#sa-v51-result-toast') || el.closest('#sa-v51-late-banner') || el.closest('.sa-overlay-modal'))) return false;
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
    const fallbackEls = Array.from(doc.querySelectorAll('span, div')).filter(el => {
      if (el.closest && (el.closest('#sa-v51-app') || el.closest('#sa-v51-result-toast') || el.closest('#sa-v51-late-banner'))) return false;
      if (el.closest && el.closest('nav, aside, header, footer, .sidebar, .main-menu, .navbar, [role="navigation"]')) return false;
      const txt = getControlLabel(el);
      return txt === 'الحضور والتحفيز' || (txt.length <= 25 && txt.includes('الحضور والتحفيز'));
    });
    if (fallbackEls.length > 0) {
      const target = fallbackEls[fallbackEls.length - 1];
      return target.closest('a, button, [role="button"], [onclick]') || target;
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
    const allContainers = Array.from(doc.querySelectorAll('form, div, section')).filter(el => {
      if (el.closest && (el.closest('#sa-v51-app') || el.closest('#sa-v51-result-toast') || el.closest('#sa-v51-late-banner') || el.closest('.sa-overlay-modal'))) return false;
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
      if (el.closest && (el.closest('#sa-v51-app') || el.closest('#sa-v51-result-toast') || el.closest('#sa-v51-late-banner') || el.closest('.sa-overlay-modal'))) return false;
      if (el.closest && el.closest('nav, aside, header, footer, .sidebar')) return false;
      return true;
    });
    const keywords = ['حفظ', 'اعتماد', 'رصد', 'إرسال', 'ارسال', 'تأكيد', 'تحضير الآن', 'save'];
    const matched = allBtns.find(el => {
      const lbl = getControlLabel(el).toLowerCase();
      const cls = (el.className || '').toString().toLowerCase();
      const hasIcon = Boolean(el.querySelector('.fa-save, .fa-check, .bi-check, svg'));
      if (lbl.includes('إلغاء') || lbl.includes('الغاء') || lbl.includes('عودة') || lbl.includes('رجوع') || lbl.includes('طباعة')) return false;
      return keywords.some(k => lbl.includes(k)) || (hasIcon && (cls.includes('success') || cls.includes('primary') || cls.includes('save')));
    });
    if (matched) return matched;
    const formSubmit = doc.querySelector('form button[type="submit"], form input[type="submit"]');
    return (formSubmit && !(formSubmit.closest && formSubmit.closest('#sa-v51-app'))) ? formSubmit : null;
  }

  function findBackButtonInDoc(doc) {
    if (!doc) return null;
    const els = Array.from(doc.querySelectorAll('button, a, input[type="button"]')).filter(el => {
      if (el.closest && (el.closest('#sa-v51-app') || el.closest('#sa-v51-result-toast') || el.closest('#sa-v51-late-banner') || el.closest('.sa-overlay-modal'))) return false;
      return true;
    });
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
    if (found.length > 0) return found;
    const tables = Array.from(doc.querySelectorAll('table')).filter(t => !t.closest('#sa-v51-app') && !t.closest('nav, aside, .sidebar'));
    for (const tbl of tables) {
      const tblText = tbl.innerText || '';
      if (tblText.includes('الأحد') && tblText.includes('الخميس')) continue;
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
      if (opt && sel.value !== opt.value) { sel.value = opt.value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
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
    if (window.saFrameAgentV51) return;
    window.saFrameAgentV51 = true;

    function scanFrameStudents(forceSend) {
      try {
        const selects = Array.from(document.querySelectorAll('select'));
        for (const sel of selects) {
          const allOpt = Array.from(sel.options).find(o => o.value === '-1' || o.text.includes('الكل') || o.text.includes('All') || Number(o.value) >= 100);
          if (allOpt && sel.value !== allOpt.value) { sel.value = allOpt.value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
        }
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
        else if (ev.data.type === 'SA_V51_CLICK_ATT_BTN') {
          const targetEl = findAttendanceButtonInDoc(document);
          if (targetEl) triggerFullClick(targetEl);
        } else if (ev.data.type === 'SA_V51_SET_STATE') {
          const row = document.querySelector(`[data-sa-idx="${ev.data.idx}"]`);
          if (row) applyDomRowState(row, ev.data.present);
        } else if (ev.data.type === 'SA_V51_SAVE') {
          const saveBtn = findSaveButtonInDoc(document);
          if (saveBtn) { saveBtn.click(); window.top.postMessage({ type: 'SA_V51_SAVE_CLICKED', success: true }, '*'); }
          else { window.top.postMessage({ type: 'SA_V51_SAVE_CLICKED', success: false, noSave: true, hasBack: Boolean(findBackButtonInDoc(document)) }, '*'); }
        }
      } catch (e) {}
    });

    setInterval(() => scanFrameStudents(false), 450);
    return;
  }

  // =========================================================================
  // 2. واجهة التطبيق الرئيسية في الصفحة العليا (State Machine)
  // =========================================================================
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
  const PENDING_SAVE_RESULT_KEY = 'sa_v51_pending_save_result';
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
  let lastSignature = '';
  let lastScheduleRenderKey = '';
  let lastAttendanceActionTime = 0;
  let lastToggleTs = 0;
  let currentUiMode = 'minimized';
  let proactiveAutoClickedDone = false;
  let frameSaveClickedAck = false;
  let frameNoSaveReply = false;
  let frameHasBack = false;
  let waitingForLateReasonModal = false;
  let lateReasonWatcherTimer = null;
  let lateModalOpenInFrame = false;
  let pendingCountsForToast = { present: 0, absent: 0 };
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

  function clickMadrasatiWeekArrow(direction) {
    const scope = findTimetableContainer();
    if (!scope) return false;
    const isPrev = direction === 'prev';
    const keywordMatches = isPrev ? ['الأسبوع السابق', 'الاسبوع السابق', 'السابق'] : ['الأسبوع التالي', 'الاسبوع التالي', 'التالي'];
    const isSafeWeekControl = (el) => {
      if (!el || el.closest('#sa-v51-app')) return false;
      if (el.closest('nav, aside, header, footer, .sidebar, .carousel, .slider, .banner, .swiper')) return false;
      if (!isElementVisible(el) || el.tagName === 'IMG') return false;
      const href = (el.getAttribute('href') || '').toLowerCase();
      if (href && (href.match(/\.(png|jpg|jpeg|gif|pdf|svg)(\?|$)/i) || (href.startsWith('http') && !href.includes('schedule') && !href.includes('timetable') && !href.includes('week')))) return false;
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

  function updateSyncStatusText(msg) {
    const el = document.getElementById('sa-sync-status-msg');
    if (el) { el.textContent = msg; el.style.display = msg ? 'block' : 'none'; }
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

  function shiftWeek(delta) {
    currentWeekOffset += delta;
    setStageState(WEEK_OFFSET_KEY, String(currentWeekOffset));
    renderScheduleDashboard(true);
    if (detectTimetablePageOnPage()) {
      if (!clickMadrasatiWeekArrow(delta < 0 ? 'prev' : 'next')) updateSyncStatusText('تم تبديل عرض الأسبوع داخل الأداة. لتحديث حصصه اضغط السهم داخل الجدول الدراسي بالمنصة.');
    } else updateSyncStatusText('انتقل إلى صفحة «الجدول الدراسي» في المنصة ليتم سحب حصص هذا الأسبوع آلياً.');
  }

  function shiftDay(delta) {
    let nextIdx = selectedDayIdx + delta;
    if (nextIdx > 4) { selectedDayIdx = 0; setStageState(SELECTED_DAY_IDX_KEY, '0'); shiftWeek(1); return; }
    if (nextIdx < 0) { selectedDayIdx = 4; setStageState(SELECTED_DAY_IDX_KEY, '4'); shiftWeek(-1); return; }
    selectedDayIdx = nextIdx; setStageState(SELECTED_DAY_IDX_KEY, String(selectedDayIdx)); renderScheduleDashboard(true);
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
      map[k].btn.style.background = active ? '#0d9488' : '#e2e8f0';
      map[k].btn.style.color = active ? '#ffffff' : '#334155';
    });
    if (tabName === 'schedule') {
      setAppPhase('SCHEDULE_VIEW');
      setStageState(CURRENT_SLOT_ID_KEY, null);
      renderScheduleDashboard(true);
    } else if (tabName === 'attendance') {
      updateRefreshButtonAvailability();
    } else if (tabName === 'tools') {
      renderToolsDashboard();
    }
  }

  function updateRefreshButtonAvailability() {
    const btn = document.getElementById('sa-manual-refresh-students');
    if (!btn) return;
    const allowed = (getAppPhase() === 'ATTENDING_SLOT');
    btn.disabled = !allowed;
    btn.style.opacity = allowed ? '1' : '0.5';
    btn.style.cursor = allowed ? 'pointer' : 'not-allowed';
  }

  // =========================================================================
  // 3. مركز أدوات مدرستي المدمج (الإصدار 53.0 - بدون أي ملفات خارجية)
  // =========================================================================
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
    const url = findMadrasatiLinkByKeywords(keywords);
    if (url) {
      setManualLock('minimized');
      applyUiMode('minimized');
      window.location.href = url;
    } else {
      alert(`لم يتم العثور على رابط «${sectionName}» في الصفحة الحالية.\nتأكد من أنك داخل الصفحة الرئيسية للمعلم في منصة مدرستي ثم أعد المحاولة.`);
    }
  }

  function openWhiteboardModal() {
    if (document.getElementById('sa-whiteboard-modal')) return;
    const overlay = document.createElement('div');
    overlay.id = 'sa-whiteboard-modal';
    overlay.className = 'sa-overlay-modal';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,0.75);display:flex;flex-direction:column;padding:10px;direction:rtl;font-family:Tahoma,sans-serif;';
    overlay.innerHTML = `
      <div style="background:#fff;border-radius:14px;display:flex;flex-direction:column;flex:1;overflow:hidden;border:2px solid #0d9488;">
        <div style="background:#0f766e;color:#fff;padding:8px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div style="font-weight:bold;font-size:14px;">🎨 السبورة الذكية الفورية</div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <input type="color" id="sa-wb-color" value="#0f172a" style="width:32px;height:28px;border:none;border-radius:6px;cursor:pointer;">
            <select id="sa-wb-size" style="padding:3px 6px;border-radius:6px;border:none;font-weight:bold;">
              <option value="3">رفيع</option><option value="6" selected>متوسط</option><option value="12">عريض</option>
            </select>
            <button id="sa-wb-eraser" type="button" style="background:#f1f5f9;color:#0f172a;border:none;padding:5px 9px;border-radius:6px;font-weight:bold;cursor:pointer;">ممحاة</button>
            <button id="sa-wb-clear" type="button" style="background:#fee2e2;color:#991b1b;border:none;padding:5px 9px;border-radius:6px;font-weight:bold;cursor:pointer;">مسح الكل</button>
            <button id="sa-wb-save" type="button" style="background:#dcfce7;color:#166534;border:none;padding:5px 9px;border-radius:6px;font-weight:bold;cursor:pointer;">حفظ صورة</button>
            <button id="sa-wb-close" type="button" style="background:#dc2626;color:#fff;border:none;padding:5px 11px;border-radius:6px;font-weight:bold;cursor:pointer;">إغلاق ✕</button>
          </div>
        </div>
        <canvas id="sa-wb-canvas" style="flex:1;width:100%;height:100%;background:#ffffff;touch-action:none;cursor:crosshair;"></canvas>
      </div>
    `;
    document.body.appendChild(overlay);
    const canvas = document.getElementById('sa-wb-canvas');
    const ctx = canvas.getContext('2d');
    const resize = () => {
      canvas.width = canvas.clientWidth; canvas.height = canvas.clientHeight;
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    };
    setTimeout(resize, 50);

    let drawing = false, erasing = false;
    const getPos = (e) => {
      const r = canvas.getBoundingClientRect();
      const pt = e.touches ? e.touches[0] : e;
      return { x: pt.clientX - r.left, y: pt.clientY - r.top };
    };
    const start = (e) => { drawing = true; const p = getPos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); e.preventDefault(); };
    const move = (e) => {
      if (!drawing) return;
      const p = getPos(e);
      ctx.lineWidth = erasing ? 24 : Number(document.getElementById('sa-wb-size').value);
      ctx.lineCap = 'round'; ctx.strokeStyle = erasing ? '#ffffff' : document.getElementById('sa-wb-color').value;
      ctx.lineTo(p.x, p.y); ctx.stroke(); e.preventDefault();
    };
    const stop = () => { drawing = false; };
    canvas.addEventListener('mousedown', start); canvas.addEventListener('mousemove', move); window.addEventListener('mouseup', stop);
    canvas.addEventListener('touchstart', start, { passive: false }); canvas.addEventListener('touchmove', move, { passive: false }); window.addEventListener('touchend', stop);

    document.getElementById('sa-wb-eraser').onclick = (e) => { erasing = !erasing; e.target.style.background = erasing ? '#fde047' : '#f1f5f9'; };
    document.getElementById('sa-wb-clear').onclick = () => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height); };
    document.getElementById('sa-wb-save').onclick = () => {
      const a = document.createElement('a'); a.download = `whiteboard-${Date.now()}.png`; a.href = canvas.toDataURL('image/png'); a.click();
    };
    document.getElementById('sa-wb-close').onclick = () => overlay.remove();
  }

  function openCertificateModal() {
    if (document.getElementById('sa-cert-modal')) return;
    const defaultStudent = activeStudentsList.length > 0 ? activeStudentsList[0].name : '';
    const defaultSubj = document.getElementById('sa-disp-subj')?.textContent;
    const subjVal = (defaultSubj && defaultSubj !== '—') ? defaultSubj : '';
    const overlay = document.createElement('div');
    overlay.id = 'sa-cert-modal';
    overlay.className = 'sa-overlay-modal';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,0.65);display:flex;align-items:center;justify-content:center;padding:14px;direction:rtl;font-family:Tahoma,sans-serif;';
    overlay.innerHTML = `
      <div style="background:#fff;border-radius:16px;padding:18px;max-width:400px;width:100%;border:2px solid #0284c7;box-shadow:0 20px 50px rgba(0,0,0,0.3);">
        <h3 style="margin:0 0 12px;color:#0369a1;text-align:center;">🏅 مولّد شهادات الشكر الفورية</h3>
        <label style="font-size:12px;font-weight:bold;color:#334155;">اسم الطالب:</label>
        <input id="sa-cert-name" type="text" value="${defaultStudent}" placeholder="مثال: محمد بن أحمد..." style="width:100%;padding:8px;margin:4px 0 10px;border:1.5px solid #cbd5e1;border-radius:8px;">
        <label style="font-size:12px;font-weight:bold;color:#334155;">المادة / المناسبة:</label>
        <input id="sa-cert-reason" type="text" value="${subjVal ? 'التميز والمشاركة الفاعلة في مادة ' + subjVal : 'التميز والانضباط والمشاركة الفاعلة'}" style="width:100%;padding:8px;margin:4px 0 10px;border:1.5px solid #cbd5e1;border-radius:8px;">
        <label style="font-size:12px;font-weight:bold;color:#334155;">اسم المعلم:</label>
        <input id="sa-cert-teacher" type="text" value="عبد الرحمن الثقفي" style="width:100%;padding:8px;margin:4px 0 14px;border:1.5px solid #cbd5e1;border-radius:8px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button id="sa-cert-print" type="button" style="background:#0284c7;color:#fff;border:none;padding:10px;border-radius:9px;font-weight:bold;cursor:pointer;">🖨️ طباعة الشهادة</button>
          <button id="sa-cert-close" type="button" style="background:#e2e8f0;color:#334155;border:none;padding:10px;border-radius:9px;font-weight:bold;cursor:pointer;">إغلاق</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    document.getElementById('sa-cert-close').onclick = () => overlay.remove();
    document.getElementById('sa-cert-print').onclick = () => {
      const name = document.getElementById('sa-cert-name').value.trim() || 'الطالب المتميز';
      const reason = document.getElementById('sa-cert-reason').value.trim() || 'التميز والمشاركة';
      const teacher = document.getElementById('sa-cert-teacher').value.trim() || 'معلم المادة';
      const today = formatHijriDate(new Date());
      const w = window.open('', '_blank', 'width=900,height=650');
      w.document.write(`
        <html lang="ar" dir="rtl"><head><title>شهادة شكر وتقدير</title>
        <style>
          body{font-family:Tahoma,sans-serif;background:#f8fafc;margin:0;padding:30px;display:flex;justify-content:center;align-items:center;min-height:100vh;}
          .cert{width:100%;max-width:800px;background:#fff;border:12px double #0f766e;padding:40px;text-align:center;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,0.08);}
          h1{color:#0f766e;font-size:38px;margin-bottom:10px;}
          h2{color:#b45309;font-size:28px;margin:20px 0;}
          p{font-size:20px;line-height:2;color:#1e293b;}
          .foot{margin-top:45px;display:flex;justify-content:space-between;font-size:18px;font-weight:bold;color:#334155;}
        </style></head><body>
        <div class="cert">
          <div style="font-size:18px;color:#475569;font-weight:bold;">المملكة العربية السعودية — وزارة التعليم</div>
          <h1>شهادة شكر وتقدير</h1>
          <p>يسر معلم المادة أن يتقدم بخالص الشكر والتقدير للطالب:</p>
          <h2>${name}</h2>
          <p>وذلك نظير <b>${reason}</b>، متمنين له دوام التوفيق والنجاح.</p>
          <div class="foot"><div>التاريخ: ${today} هـ</div><div>معلم المادة: ${teacher}</div></div>
        </div>
        <script>window.onload=function(){window.print();};<\/script></body></html>
      `);
      w.document.close();
    };
  }

  function openQrModal() {
    if (document.getElementById('sa-qr-modal')) return;
    const overlay = document.createElement('div');
    overlay.id = 'sa-qr-modal';
    overlay.className = 'sa-overlay-modal';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,0.65);display:flex;align-items:center;justify-content:center;padding:14px;direction:rtl;font-family:Tahoma,sans-serif;';
    overlay.innerHTML = `
      <div style="background:#fff;border-radius:16px;padding:18px;max-width:360px;width:100%;border:2px solid #0f172a;text-align:center;">
        <h3 style="margin:0 0 10px;color:#0f172a;">📱 مولّد رمز QR فوري</h3>
        <input id="sa-qr-input" type="text" value="${location.href}" placeholder="ضع رابطاً أو نصاً..." style="width:100%;padding:8px;border:1.5px solid #cbd5e1;border-radius:8px;direction:ltr;margin-bottom:10px;">
        <button id="sa-qr-gen" type="button" style="width:100%;background:#0f172a;color:#fff;border:none;padding:9px;border-radius:8px;font-weight:bold;cursor:pointer;margin-bottom:12px;">توليد الرمز</button>
        <div id="sa-qr-preview" style="min-height:180px;display:flex;align-items:center;justify-content:center;"></div>
        <button id="sa-qr-close" type="button" style="width:100%;background:#e2e8f0;color:#334155;border:none;padding:9px;border-radius:8px;font-weight:bold;cursor:pointer;margin-top:10px;">إغلاق</button>
      </div>
    `;
    document.body.appendChild(overlay);
    const draw = () => {
      const val = encodeURIComponent(document.getElementById('sa-qr-input').value.trim() || location.href);
      document.getElementById('sa-qr-preview').innerHTML = `<img alt="QR" style="width:190px;height:190px;border:1px solid #cbd5e1;border-radius:10px;padding:4px;" src="https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${val}">`;
    };
    draw();
    document.getElementById('sa-qr-gen').onclick = draw;
    document.getElementById('sa-qr-close').onclick = () => overlay.remove();
  }

  function renderToolsDashboard() {
    const progWrap = document.getElementById('sa-tools-progress-card');
    if (progWrap) {
      const weekList = getCachedScheduleForOffset(currentWeekOffset);
      const total = weekList.length;
      const done = weekList.filter(s => s.prepared).length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      progWrap.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:13px;font-weight:bold;color:#0f172a;">
          <span>📈 الإنجاز الأسبوعي (${getWeekRangeLabel(currentWeekOffset)})</span>
          <span style="color:#0f766e;">${pct}% (${done}/${total})</span>
        </div>
        <div style="width:100%;height:10px;background:#e2e8f0;border-radius:99px;overflow:hidden;">
          <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#10b981,#0d9488);border-radius:99px;"></div>
        </div>
      `;
    }

    const searchRes = document.getElementById('sa-tools-search-results');
    const searchInput = document.getElementById('sa-tools-search-input');
    if (searchInput && !searchInput.dataset.bound) {
      searchInput.dataset.bound = '1';
      searchInput.addEventListener('input', () => {
        const q = searchInput.value.trim().toLowerCase();
        if (!q || !searchRes) { if (searchRes) searchRes.innerHTML = ''; return; }
        const matches = [];
        // بحث في روابط المنصة
        Array.from(document.querySelectorAll('a[href]')).forEach(a => {
          if (a.closest('#sa-v51-app')) return;
          const t = getControlLabel(a);
          if (t && t.toLowerCase().includes(q) && !matches.some(m => m.t === t)) {
            matches.push({ t, href: a.href });
          }
        });
        // بحث في حصص الجدول
        getCachedScheduleForOffset(currentWeekOffset).forEach(s => {
          if (s.subjectName.toLowerCase().includes(q) || s.gradeName.toLowerCase().includes(q)) {
            matches.push({ t: `حصة: ${s.subjectName} (${s.dayName} - ${s.periodNum})`, href: s.href || '' });
          }
        });
        searchRes.innerHTML = matches.slice(0, 6).map(m =>
          m.href
            ? `<a href="${m.href}" style="display:block;padding:6px 9px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:7px;font-size:12px;color:#0f766e;text-decoration:none;font-weight:bold;margin-top:4px;">🔗 ${m.t}</a>`
            : `<div style="padding:6px 9px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:7px;font-size:12px;color:#334155;margin-top:4px;">📅 ${m.t}</div>`
        ).join('') || `<div style="font-size:12px;color:#64748b;margin-top:4px;">لا توجد نتائج مطابقة.</div>`;
      });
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
      weeklyBtn.style.background = viewMode === 'weekly' ? '#0f766e' : '#e2e8f0';
      weeklyBtn.style.color = viewMode === 'weekly' ? '#fff' : '#334155';
      dailyBtn.style.background = viewMode === 'daily' ? '#0f766e' : '#e2e8f0';
      dailyBtn.style.color = viewMode === 'daily' ? '#fff' : '#334155';
    }

    const total = weekList.length;
    const preparedCount = weekList.filter(s => s.prepared).length;
    const unpreparedCount = total - preparedCount;

    stats.innerHTML = `
      <span style="background:#f1f5f9;color:#1e293b;padding:3px 9px;border-radius:7px;font-weight:bold;font-size:11.5px;">الكل: ${total}</span>
      <span style="background:#dcfce7;color:#166534;padding:3px 9px;border-radius:7px;font-weight:bold;font-size:11.5px;">محضّرة: ${preparedCount}</span>
      <span style="background:#fee2e2;color:#991b1b;padding:3px 9px;border-radius:7px;font-weight:bold;font-size:11.5px;">غير محضّرة: ${unpreparedCount}</span>
    `;

    const listToShow = scheduleFilter === 'unprepared' ? weekList.filter(s => !s.prepared) : weekList;
    const daysToRender = viewMode === 'daily' ? [activeDayObj] : WEEK_DAYS;

    if (total === 0) {
      columnsWrap.innerHTML = `<div style="grid-column:1 / -1;width:100%;text-align:center;color:#64748b;padding:24px 14px;background:#ffffff;border:1.5px dashed #cbd5e1;border-radius:14px;line-height:1.8;font-size:13.5px;box-sizing:border-box;">جاري جلب جدول هذه المدرسة تلقائياً (${getWeekRangeLabel(currentWeekOffset)})...<br>إذا لم يظهر خلال لحظات اضغط زر <b>«سحب / تحديث الجدول»</b> بالأعلى.</div>`;
      return;
    }

    columnsWrap.innerHTML = daysToRender.map(dayObj => {
      const daySlots = listToShow.filter(s => normalizeDayName(s.dayName) === dayObj.key).sort((a, b) => (a.periodOrder || extractPeriodOrder(a.periodNum)) - (b.periodOrder || extractPeriodOrder(b.periodNum)));
      const headerDate = datesMap[dayObj.key] || '';
      const cardsHtml = daySlots.length === 0
        ? `<div style="text-align:center;color:#94a3b8;font-size:11.5px;padding:12px 4px;border:1px dashed #cbd5e1;border-radius:9px;background:#f8fafc;">لا توجد حصص</div>`
        : daySlots.map(slot => `
            <div style="background:${slot.prepared ? '#f0fdf4' : '#fef2f2'};border:2px solid ${slot.prepared ? '#22c55e' : '#ef4444'};border-radius:9px;padding:7px;display:flex;flex-direction:column;gap:3px;box-shadow:0 2px 4px rgba(0,0,0,0.04);box-sizing:border-box;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:3px;flex-wrap:wrap;">
                <span style="font-size:10px;font-weight:bold;color:#0f172a;background:#ffffff;padding:1px 4px;border-radius:4px;border:1px solid #cbd5e1;">${slot.periodNum}<span style="font-size:8.5px;font-weight:600;color:#64748b;margin-inline-start:4px;">${shortSlotDate(headerDate)}</span></span>
                <span style="font-size:9.5px;font-weight:bold;color:#ffffff;background:${slot.prepared ? '#16a34a' : '#dc2626'};padding:1px 5px;border-radius:99px;">${slot.prepared ? 'محضّرة' : 'غير محضّرة'}</span>
              </div>
              <div style="font-size:12.5px;font-weight:bold;color:${slot.prepared ? '#166534' : '#991b1b'};line-height:1.2;">${slot.subjectName}</div>
              ${slot.topicName ? `<div style="font-size:10.5px;color:#475569;line-height:1.2;">${slot.topicName}</div>` : ''}
              <div style="font-size:10.5px;color:#334155;font-weight:600;">${slot.gradeName} • فصل ${slot.sectionCode}</div>
              <button class="sa-slot-go-btn" data-slot-id="${slot.id}" type="button" style="margin-top:2px;width:100%;background:${slot.prepared ? '#15803d' : '#dc2626'};color:#ffffff;border:none;padding:6px 4px;border-radius:6px;font-size:11px;font-weight:bold;cursor:pointer;touch-action:manipulation;">${slot.prepared ? 'عرض / تعديل' : '⚡ تحضير الحصة'}</button>
            </div>`).join('');
      return `
        <div class="sa-day-column" style="background:#f1f5f9;border:1.5px solid #cbd5e1;border-radius:11px;padding:6px;display:flex;flex-direction:column;gap:5px;">
          <div style="background:linear-gradient(135deg,#0f766e,#0d9488);color:#ffffff;border-radius:7px;padding:5px 4px;text-align:center;">
            <div style="font-weight:bold;font-size:12.5px;">${dayObj.key}</div>
            <div style="font-size:10px;opacity:0.95;">${headerDate}</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:5px;">${cardsHtml}</div>
        </div>`;
    }).join('');

    columnsWrap.querySelectorAll('.sa-slot-go-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const sid = btn.getAttribute('data-slot-id');
        const slot = weekList.find(s => s.id === sid);
        if (!slot) return;
        setStageState(CURRENT_SLOT_ID_KEY, slot.id);
        setStageState(CLICKED_SLOT_DATA_KEY, JSON.stringify({ subjectName: slot.subjectName, gradeName: slot.gradeName, sectionCode: slot.sectionCode, periodFromRow: slot.periodNum, dayName: slot.dayName, ts: Date.now() }));
        setAppPhase('ATTENDING_SLOT'); setManualLock('full'); setStageState(ATTENDANCE_NAVIGATED_KEY, null);
        activeStudentsList = []; lastSignature = ''; proactiveAutoClickedDone = false;
        switchTab('attendance');
        const statusEl = document.getElementById('sa-auto-status');
        if (statusEl) { statusEl.textContent = `⏳ جاري فتح حصة (${slot.subjectName}) والضغط التلقائي على «الحضور والتحفيز»...`; statusEl.style.color = '#0f766e'; }
        openSlotInBackground(slot);
      };
    });
  }

  function detectAnyLateReasonModalOpen() {
    if (detectLateReasonModalInDoc(document)) return true;
    for (const f of document.querySelectorAll('iframe')) { try { if (f.contentDocument && detectLateReasonModalInDoc(f.contentDocument)) return true; } catch (e) {} }
    return lateModalOpenInFrame;
  }

  function showLateReasonBanner() {
    if (document.getElementById('sa-v51-late-banner')) return;
    const banner = document.createElement('div');
    banner.id = 'sa-v51-late-banner';
    banner.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#fef3c7;color:#92400e;border:2px solid #f59e0b;border-radius:12px;padding:10px 18px;font-family:Segoe UI,Tahoma,sans-serif;font-size:14.5px;font-weight:bold;box-shadow:0 8px 24px rgba(0,0,0,0.22);direction:rtl;text-align:center;max-width:92vw;';
    banner.innerHTML = '⚠️ ظهرت نافذة <b>سبب التحضير المتأخر</b> — أدخل السبب واضغط <b>حفظ/تأكيد</b> لتثبيت التحضير والعودة للجدول.';
    (document.body || document.documentElement).appendChild(banner);
  }

  function hideLateReasonBanner() { const b = document.getElementById('sa-v51-late-banner'); if (b) b.remove(); }

  function navigateToSchedulePage() {
    if (!isTeacherWorkspaceReady()) return;
    hideLateReasonBanner(); waitingForLateReasonModal = false;
    if (lateReasonWatcherTimer) { clearInterval(lateReasonWatcherTimer); lateReasonWatcherTimer = null; }
    setAppPhase('SCHEDULE_VIEW'); setManualLock('full');
    setStageState(CURRENT_SLOT_ID_KEY, null); setStageState(ATTENDANCE_NAVIGATED_KEY, null);
    lastAttendanceActionTime = 0; lastSignature = ''; activeStudentsList = []; proactiveAutoClickedDone = false;
    const scheduleLink = Array.from(document.querySelectorAll('a[href]')).find(a => {
      if (a.closest('#sa-v51-app')) return false;
      const txt = getControlLabel(a); const href = (a.getAttribute('href') || '').toLowerCase();
      if (href.includes('parent') || href.includes('children') || href.includes('guardian') || href.includes('family') || href.includes('attendance') || href.includes('lesson')) return false;
      if (txt.includes('أبنائ') || txt.includes('الأبناء') || txt.includes('غياب') || txt.includes('حضور') || txt.includes('تقرير')) return false;
      return (txt === 'الجدول الدراسي' || txt === 'الجدول المدرسي' || txt.includes('الجدول الأسبوعي للمعلم') || href.includes('/teacher/schedule') || href.includes('timetable'));
    });
    if (scheduleLink && scheduleLink.href) window.location.href = scheduleLink.href;
  }

  function showAttendanceStatusPopup(isSuccess, subDetail) {
    try {
      hideLateReasonBanner();
      const existing = document.getElementById('sa-v51-result-toast'); if (existing) existing.remove();
      if (isSuccess) markSlotAsPreparedInCache(document.getElementById('sa-disp-subj')?.textContent || '', document.getElementById('sa-disp-grade')?.textContent || '', document.getElementById('sa-disp-sec')?.textContent || '');
      const overlay = document.createElement('div');
      overlay.id = 'sa-v51-result-toast';
      overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,0.52);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Segoe UI,Tahoma,sans-serif;direction:rtl;';
      overlay.innerHTML = `
        <div style="background:#ffffff;border:3px solid ${isSuccess ? '#10b981' : '#ef4444'};border-radius:18px;padding:22px;max-width:340px;width:100%;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,0.35);">
          <div style="font-size:40px;margin-bottom:8px;">${isSuccess ? '✅' : '❌'}</div>
          <div style="font-size:21px;font-weight:bold;color:${isSuccess ? '#065f46' : '#991b1b'};margin-bottom:8px;">${isSuccess ? 'تم التحضير بنجاح' : 'فشل التحضير'}</div>
          <div style="font-size:14px;color:#475569;line-height:1.6;margin-bottom:16px;">${subDetail || ''}</div>
          <button id="sa-v51-close-toast-btn" type="button" style="background:${isSuccess ? '#0d9488' : '#dc2626'};color:#ffffff;border:none;padding:10px 24px;border-radius:10px;font-size:15px;font-weight:bold;cursor:pointer;width:100%;">العودة لنفس الجدول الآن</button>
        </div>`;
      (document.body || document.documentElement).appendChild(overlay);
      let closed = false;
      const closeAndGoFn = () => {
        if (closed) return; closed = true;
        if (overlay && overlay.parentNode) overlay.remove();
        setAppPhase('SCHEDULE_VIEW'); setManualLock('full'); applyUiMode('full'); switchTab('schedule'); renderScheduleDashboard(true);
      };
      document.getElementById('sa-v51-close-toast-btn').onclick = closeAndGoFn;
      overlay.onclick = (e) => { if (e.target === overlay) closeAndGoFn(); };
      setTimeout(closeAndGoFn, 2500);
    } catch (e) {}
  }

  function startWatchingLateReasonModal(presentCount, absentCount) {
    pendingCountsForToast = { present: presentCount, absent: absentCount };
    waitingForLateReasonModal = true; setManualLock('minimized'); applyUiMode('minimized'); showLateReasonBanner();
    if (lateReasonWatcherTimer) clearInterval(lateReasonWatcherTimer);
    lateReasonWatcherTimer = setInterval(() => {
      if (!waitingForLateReasonModal) { clearInterval(lateReasonWatcherTimer); lateReasonWatcherTimer = null; return; }
      if (!detectAnyLateReasonModalOpen()) {
        waitingForLateReasonModal = false; clearInterval(lateReasonWatcherTimer); lateReasonWatcherTimer = null; hideLateReasonBanner();
        const pageTxt = document.body ? (document.body.innerText || '') : '';
        if (pageTxt.includes('حدث خطأ') || pageTxt.includes('تعذر الحفظ') || pageTxt.includes('فشل الحفظ') || pageTxt.includes('غير مسموح')) showAttendanceStatusPopup(false, 'تعذر اعتماد الحضور بعد إدخال سبب التأخير.');
        else showAttendanceStatusPopup(true, `الحاضرون: <b>${pendingCountsForToast.present}</b>  |  الغائبون: <b>${pendingCountsForToast.absent}</b>`);
      }
    }, 500);
  }

  function expandPaginationIfPresent(doc) {
    try {
      for (const sel of Array.from(doc.querySelectorAll('select')).filter(s => !s.closest('#sa-v51-app'))) {
        const allOpt = Array.from(sel.options).find(o => o.value === '-1' || o.text.includes('الكل') || o.text.includes('All') || Number(o.value) >= 100);
        if (allOpt && sel.value !== allOpt.value) { sel.value = allOpt.value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
      }
    } catch (e) {}
  }

  function openLessonAttendanceSafely() {
    if (detectLoginOrSchoolPickerPage()) return false;
    const targetEl = findAttendanceButtonInDoc(document);
    if (targetEl) {
      const linkEl = targetEl.tagName === 'A' ? targetEl : targetEl.closest('a');
      const rawHref = linkEl ? (linkEl.getAttribute('href') || '').trim() : '';
      if (linkEl && rawHref && rawHref !== '#' && !rawHref.toLowerCase().startsWith('javascript:')) {
        if (getStageState(ATTENDANCE_NAVIGATED_KEY) !== linkEl.href) { setStageState(ATTENDANCE_NAVIGATED_KEY, linkEl.href); window.location.href = linkEl.href; }
        return true;
      }
      triggerFullClick(targetEl);
      setTimeout(() => { if (activeStudentsList.length === 0) triggerFullClick(targetEl); }, 350);
      return true;
    }
    document.querySelectorAll('iframe').forEach(f => { try { f.contentWindow.postMessage({ type: 'SA_V51_CLICK_ATT_BTN' }, '*'); } catch (e) {} });
    return false;
  }

  function triggerInstantStudentFetch(resetNavLock) {
    if (getAppPhase() !== 'ATTENDING_SLOT' || detectLoginOrSchoolPickerPage()) return;
    if (resetNavLock) setStageState(ATTENDANCE_NAVIGATED_KEY, null);
    lastAttendanceActionTime = 0; lastSignature = '';
    openLessonAttendanceSafely();
    document.querySelectorAll('iframe').forEach(f => { try { f.contentWindow.postMessage({ type: 'SA_V51_FORCE_SCAN' }, '*'); } catch (err) {} });
    evaluateCurrentStageAndMode(true);
  }

  function runProactiveRefreshButtonPress() {
    if (getAppPhase() !== 'ATTENDING_SLOT' || detectLoginOrSchoolPickerPage()) return;
    if (proactiveAutoClickedDone || activeStudentsList.length > 0) return;
    proactiveAutoClickedDone = true;
    [200, 750, 1400, 2200, 3200].forEach((delay, idx) => {
      setTimeout(() => { if (activeStudentsList.length === 0 && getAppPhase() === 'ATTENDING_SLOT' && !detectLoginOrSchoolPickerPage()) triggerInstantStudentFetch(idx === 0); }, delay);
    });
  }

  function readLiveLessonFromPage() {
    const clickedSlot = safeJsonParse(getStageState(CLICKED_SLOT_DATA_KEY), null);
    const valid = clickedSlot && (Date.now() - (clickedSlot.ts || 0)) < 25 * 60 * 1000;
    return {
      periodNumber: valid ? (clickedSlot.periodFromRow || '—') : '—',
      lessonName: valid ? (clickedSlot.subjectName || '—') : '—',
      subjectName: valid ? (clickedSlot.subjectName || '—') : '—',
      gradeName: valid ? (clickedSlot.gradeName || '—') : '—',
      sectionCode: valid ? (clickedSlot.sectionCode || '—') : '—'
    };
  }

  window.addEventListener('message', (ev) => {
    if (!ev.data || typeof ev.data !== 'object') return;
    if (ev.data.type === 'SA_V51_STUDENTS' && Array.isArray(ev.data.students)) {
      if (getAppPhase() !== 'ATTENDING_SLOT' || detectLoginOrSchoolPickerPage()) return;
      const incoming = ev.data.students;
      const sig = incoming.map(s => s.name).join('|');
      if (!ev.data.force && sig === lastSignature && activeStudentsList.length === incoming.length) return;
      lastSignature = sig;
      const mapped = incoming.map(s => ({ name: s.name, present: true, fromFrame: true, frameIdx: s.idx, rowEl: null }));
      mapped.forEach(st => broadcastFrameState(st.frameIdx, true));
      populateStudentsAutomatically(mapped);
    } else if (ev.data.type === 'SA_V51_SAVE_CLICKED') {
      if (ev.data.success) frameSaveClickedAck = true;
      if (ev.data.noSave) { frameNoSaveReply = true; if (ev.data.hasBack) frameHasBack = true; }
    } else if (ev.data.type === 'SA_V51_LATE_MODAL_STATE') lateModalOpenInFrame = Boolean(ev.data.open);
  });

  function broadcastFrameState(idx, present) {
    document.querySelectorAll('iframe').forEach(f => { try { f.contentWindow.postMessage({ type: 'SA_V51_SET_STATE', idx, present }, '*'); } catch (e) {} });
  }

  function applyUiMode(mode) {
    const app = document.getElementById('sa-v51-app');
    const miniCard = document.getElementById('sa-v51-mini-card');
    const fullWrap = document.getElementById('sa-v51-full-wrap');
    if (!app || !miniCard || !fullWrap) return;
    currentUiMode = mode; app.style.display = 'flex';
    if (mode === 'minimized') {
      fullWrap.style.display = 'none'; miniCard.style.display = 'flex';
      app.style.inset = 'auto auto 12px 12px'; app.style.top = 'auto'; app.style.left = '12px'; app.style.right = 'auto'; app.style.bottom = '12px';
      app.style.width = 'auto'; app.style.maxWidth = 'calc(100vw - 24px)'; app.style.height = 'auto';
      app.style.borderRadius = '14px'; app.style.background = 'linear-gradient(135deg,#0d9488,#0f766e)';
      app.style.border = '2px solid #ffffff'; app.style.boxShadow = '0 8px 24px rgba(0,0,0,0.32)';
    } else {
      miniCard.style.display = 'none'; fullWrap.style.display = 'flex';
      app.style.top = '1dvh'; app.style.left = '1vw'; app.style.right = '1vw'; app.style.bottom = '1dvh';
      app.style.width = '98vw'; app.style.maxWidth = '98vw'; app.style.height = '98dvh'; app.style.maxHeight = '98dvh';
      app.style.borderRadius = '14px'; app.style.background = '#f8fafc';
      app.style.border = '2px solid #0d9488'; app.style.boxShadow = '0 16px 48px rgba(0,0,0,0.38)';
    }
  }

  function handleManualExpand(e) {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    const now = Date.now(); if (now - lastToggleTs < 350) return; lastToggleTs = now;
    setManualLock('full'); applyUiMode('full');
    switchTab(getAppPhase() === 'ATTENDING_SLOT' ? 'attendance' : 'schedule');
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
      app.style.cssText = 'position:fixed;bottom:12px;left:12px;z-index:2147483647;width:auto;height:auto;border-radius:14px;background:linear-gradient(135deg,#0d9488,#0f766e);border:2px solid #ffffff;box-shadow:0 8px 24px rgba(0,0,0,0.32);font-family:Segoe UI,Tahoma,sans-serif;direction:rtl;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;';

      app.innerHTML = `
        <div id="sa-v51-mini-card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;color:#ffffff;cursor:pointer;touch-action:manipulation;">
          <div style="display:flex;align-items:center;gap:8px;">
            <div style="background:rgba(255,255,255,0.2);padding:5px;border-radius:9px;display:flex;">
              <svg width="22" height="22" viewBox="0 0 100 100" fill="#ffffff"><circle cx="50" cy="34" r="14"/><path d="M26 76c0-13 11-22 24-22s24 9 24 22z"/></svg>
            </div>
            <div style="line-height:1.2;">
              <div style="font-weight:bold;font-size:13.5px;white-space:nowrap;">أداة التحضير الذكي 53</div>
              <div style="font-size:10.5px;opacity:0.95;white-space:nowrap;">تصميم: عبد الرحمن الثقفي</div>
            </div>
          </div>
          <button id="sa-expand-btn" type="button" style="background:#ffffff;color:#0f766e;border:none;padding:6px 12px;border-radius:8px;font-size:13.5px;font-weight:bold;cursor:pointer;touch-action:manipulation;">+ فتح</button>
        </div>

        <div id="sa-v51-full-wrap" style="display:none;flex-direction:column;width:100%;height:100%;box-sizing:border-box;">
          <div id="sa-v51-header" style="background:linear-gradient(135deg,#0d9488,#0f766e);color:#fff;padding:8px 14px;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
            <div>
              <div id="sa-v51-header-title" style="font-weight:bold;font-size:15.5px;">أداة التحضير الذكي الشاملة — الإصدار 53.0</div>
              <div id="sa-v51-header-sub" style="font-size:11px;opacity:0.95;">تصميم: عبد الرحمن الثقفي</div>
            </div>
            <button id="sa-min-toggle-btn" type="button" style="background:#ffffff;color:#0f766e;border:none;width:36px;height:36px;border-radius:9px;font-size:20px;font-weight:bold;cursor:pointer;touch-action:manipulation;">—</button>
          </div>

          <div id="sa-v51-tabs-row" style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;padding:7px 12px 4px;background:#f8fafc;flex-shrink:0;">
            <button id="sa-tab-schedule-btn" type="button" style="padding:8px 4px;border:none;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;touch-action:manipulation;">📅 جدول حصصي</button>
            <button id="sa-tab-att-btn" type="button" style="padding:8px 4px;border:none;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;touch-action:manipulation;">✅ تحضير الحصة</button>
            <button id="sa-tab-tools-btn" type="button" style="padding:8px 4px;border:none;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;touch-action:manipulation;">🧰 أدوات مدرستي</button>
          </div>

          <div id="sa-pane-schedule" style="display:flex;flex-direction:column;gap:7px;padding:5px 12px 10px;overflow-y:auto;flex:1;-webkit-overflow-scrolling:touch;">
            <div id="sa-period-card" style="background:#ffffff;border:1.5px solid #cbd5e1;border-radius:11px;padding:7px 12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;">
              <div style="display:inline-flex;align-items:center;justify-content:center;gap:12px;">
                <button id="sa-nav-prev-btn" type="button" style="background:#f1f5f9;border:1.5px solid #94a3b8;color:#0f172a;width:32px;height:32px;border-radius:8px;font-size:18px;font-weight:bold;cursor:pointer;">›</button>
                <div style="text-align:center;min-width:160px;">
                  <div id="sa-period-title-text" style="font-size:12px;font-weight:bold;color:#0f172a;">الفترة</div>
                  <div id="sa-period-range-text" style="font-size:13.5px;font-weight:bold;color:#0f766e;direction:ltr;margin-top:1px;">—</div>
                </div>
                <button id="sa-nav-next-btn" type="button" style="background:#f1f5f9;border:1.5px solid #94a3b8;color:#0f172a;width:32px;height:32px;border-radius:8px;font-size:18px;font-weight:bold;cursor:pointer;">‹</button>
              </div>
              <button id="sa-go-current-week-btn" type="button" style="display:none;background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd;padding:2px 10px;border-radius:99px;font-size:11px;font-weight:bold;cursor:pointer;">↩ العودة للأسبوع الحالي</button>
            </div>
            <div id="sa-sync-status-msg" style="display:none;text-align:center;font-size:11.5px;font-weight:bold;color:#0f766e;background:#f0fdfa;border:1px solid #99f6e4;padding:5px 10px;border-radius:8px;"></div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
              <div id="sa-schedule-stats" style="display:flex;gap:4px;flex-wrap:wrap;"></div>
              <div style="display:flex;gap:4px;flex-wrap:wrap;">
                <button id="sa-view-weekly-btn" type="button" style="padding:4px 8px;border:none;border-radius:7px;font-size:11px;font-weight:bold;cursor:pointer;">أسبوعي</button>
                <button id="sa-view-daily-btn" type="button" style="padding:4px 8px;border:none;border-radius:7px;font-size:11px;font-weight:bold;cursor:pointer;">يومي</button>
                <button id="sa-filter-all" type="button" style="background:#0f766e;color:#fff;border:none;padding:4px 8px;border-radius:7px;font-size:11px;font-weight:bold;cursor:pointer;">الكل</button>
                <button id="sa-filter-unprep" type="button" style="background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;padding:4px 8px;border-radius:7px;font-size:11px;font-weight:bold;cursor:pointer;">غير المحضّرة</button>
              </div>
            </div>
            <button id="sa-sync-schedule-btn" type="button" style="width:100%;background:linear-gradient(135deg,#0f766e,#115e59);color:#fff;border:none;padding:8px;border-radius:9px;font-weight:bold;font-size:13px;cursor:pointer;">🔄 سحب / تحديث الجدول من منصة مدرستي</button>
            <div id="sa-week-columns-wrap"></div>
          </div>

          <div id="sa-pane-attendance" style="display:none;flex-direction:column;gap:8px;padding:8px 12px 12px;overflow-y:auto;flex:1;-webkit-overflow-scrolling:touch;">
            <div style="background:#ffffff;border:1.5px solid #99f6e4;border-radius:12px;padding:9px;">
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center;">
                <div style="background:#f0fdfa;padding:6px 4px;border-radius:8px;"><div style="font-size:10px;color:#64748b;font-weight:bold;">الحصة</div><div id="sa-disp-pnum" style="font-size:13px;color:#0f766e;font-weight:bold;">—</div></div>
                <div style="background:#f0fdfa;padding:6px 4px;border-radius:8px;"><div style="font-size:10px;color:#64748b;font-weight:bold;">المادة</div><div id="sa-disp-subj" style="font-size:13px;color:#0f766e;font-weight:bold;">—</div></div>
                <div style="background:#f0fdfa;padding:6px 4px;border-radius:8px;"><div style="font-size:10px;color:#64748b;font-weight:bold;">الصف / الفصل</div><div style="font-size:13px;color:#0f766e;font-weight:bold;"><span id="sa-disp-grade">—</span> (<span id="sa-disp-sec">—</span>)</div></div>
                <div style="background:#f0fdfa;padding:6px 6px;border-radius:8px;grid-column:span 2;"><div style="font-size:10px;color:#64748b;font-weight:bold;">عنوان الدرس</div><div id="sa-disp-lname" style="font-size:13px;color:#0f766e;font-weight:bold;">—</div></div>
                <div style="background:#f0fdfa;padding:6px 4px;border-radius:8px;"><div style="font-size:10px;color:#64748b;font-weight:bold;">الطلاب</div><div id="sa-disp-count" style="font-size:13px;color:#0f766e;font-weight:bold;">0 طالب</div></div>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:7px;flex-wrap:wrap;">
                <div id="sa-auto-status" style="font-size:12px;font-weight:bold;color:#065f46;flex:1;">اختر حصة من تبويب «جدول حصصي» لجلب طلابها مباشرة.</div>
                <button id="sa-manual-refresh-students" type="button" style="background:#0d9488;border:none;color:#fff;padding:6px 10px;border-radius:7px;font-size:11.5px;font-weight:bold;cursor:pointer;">🔄 تحديث الطلاب</button>
              </div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">
              <div style="background:#ecfdf5;border:1.5px solid #6ee7b7;color:#065f46;padding:7px;border-radius:10px;text-align:center;font-size:14px;font-weight:bold;">✅ الحاضرون: <span id="sa-present-num">0</span></div>
              <div style="background:#fef2f2;border:1.5px solid #fca5a5;color:#991b1b;padding:7px;border-radius:10px;text-align:center;font-size:14px;font-weight:bold;">❌ الغائبون: <span id="sa-absent-num">0</span></div>
            </div>
            <div id="sa-students-list-box" style="flex:1;min-height:130px;overflow-y:auto;background:#ffffff;border:1.5px solid #cbd5e1;border-radius:12px;padding:8px;">
              <div style="text-align:center;color:#64748b;padding:20px 12px;font-size:13.5px;">اختر حصة من جدول حصصك ليتم جلب جميع الطلاب وتحضيرهم تلقائياً.</div>
            </div>
            <button id="sa-save-madrasati-btn" type="button" style="width:100%;background:#0d9488;color:#fff;border:none;padding:12px;border-radius:11px;font-weight:bold;font-size:15px;cursor:pointer;">💾 تحضير الآن / حفظ في منصة مدرستي</button>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:5px;">
              <button id="sa-pr-all" type="button" style="background:#fff;border:1.5px solid #cbd5e1;color:#1e293b;padding:7px 2px;border-radius:9px;font-weight:bold;font-size:11.5px;cursor:pointer;">🖨️ الكل</button>
              <button id="sa-pr-pres" type="button" style="background:#ecfdf5;border:1.5px solid #a7f3d0;color:#065f46;padding:7px 2px;border-radius:9px;font-weight:bold;font-size:11.5px;cursor:pointer;">✅ الحاضرون</button>
              <button id="sa-pr-abs" type="button" style="background:#fef2f2;border:1.5px solid #fecaca;color:#991b1b;padding:7px 2px;border-radius:9px;font-weight:bold;font-size:11.5px;cursor:pointer;">❌ الغائبون</button>
              <button id="sa-quick-cert-btn" type="button" style="background:#e0f2fe;border:1.5px solid #7dd3fc;color:#0369a1;padding:7px 2px;border-radius:9px;font-weight:bold;font-size:11.5px;cursor:pointer;">🏅 شهادة شكر</button>
            </div>
          </div>

          <div id="sa-pane-tools" style="display:none;flex-direction:column;gap:10px;padding:8px 12px 14px;overflow-y:auto;flex:1;-webkit-overflow-scrolling:touch;">
            <div id="sa-tools-progress-card" style="background:#ffffff;border:1.5px solid #99f6e4;border-radius:12px;padding:10px 12px;"></div>

            <div style="background:#ffffff;border:1.5px solid #cbd5e1;border-radius:12px;padding:10px;">
              <input id="sa-tools-search-input" type="text" placeholder="🔍 بحث سريع في أقسام المنصة وحصص الجدول..." style="width:100%;padding:8px 10px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:13px;outline:none;">
              <div id="sa-tools-search-results"></div>
            </div>

            <div style="font-size:12.5px;font-weight:bold;color:#334155;">⚡ وصول سريع لأقسام منصة مدرستي (بصلاحيات حسابك)</div>
            <div class="sa-tools-grid">
              <button id="sa-tool-courses" class="sa-tool-tile" style="background:linear-gradient(135deg,#0284c7,#0369a1);"><span class="sa-ico">📚</span>المقررات والمصادر</button>
              <button id="sa-tool-assignments" class="sa-tool-tile" style="background:linear-gradient(135deg,#16a34a,#15803d);"><span class="sa-ico">📝</span>الواجبات</button>
              <button id="sa-tool-exams" class="sa-tool-tile" style="background:linear-gradient(135deg,#be123c,#9f1239);"><span class="sa-ico">📊</span>الاختبارات</button>
              <button id="sa-tool-reports" class="sa-tool-tile" style="background:linear-gradient(135deg,#4f46e5,#4338ca);"><span class="sa-ico">📑</span>التقارير والإحصائيات</button>
              <button id="sa-tool-tracking" class="sa-tool-tile" style="background:linear-gradient(135deg,#0f766e,#115e59);"><span class="sa-ico">📋</span>سجلات المتابعة</button>
              <button id="sa-tool-comm" class="sa-tool-tile" style="background:linear-gradient(135deg,#7c3aed,#6d28d9);"><span class="sa-ico">💬</span>التواصل والاستفسارات</button>
            </div>

            <div style="font-size:12.5px;font-weight:bold;color:#334155;margin-top:4px;">🛠️ أدوات مساعدة مدمجة (بدون ملفات خارجية)</div>
            <div class="sa-tools-grid">
              <button id="sa-tool-whiteboard" class="sa-tool-tile" style="background:linear-gradient(135deg,#2563eb,#1d4ed8);"><span class="sa-ico">🎨</span>السبورة الذكية</button>
              <button id="sa-tool-cert" class="sa-tool-tile" style="background:linear-gradient(135deg,#0ea5e9,#0284c7);"><span class="sa-ico">🏅</span>شهادات شكر</button>
              <button id="sa-tool-qr" class="sa-tool-tile" style="background:linear-gradient(135deg,#1e293b,#0f172a);"><span class="sa-ico">📱</span>مولّد كيو آر كود</button>
              <button id="sa-tool-print-page" class="sa-tool-tile" style="background:linear-gradient(135deg,#4338ca,#312e81);"><span class="sa-ico">🖨️</span>نسخ وطباعة التحضير</button>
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

      document.getElementById('sa-nav-prev-btn').onclick = () => { if (viewMode === 'daily') shiftDay(-1); else shiftWeek(-1); };
      document.getElementById('sa-nav-next-btn').onclick = () => { if (viewMode === 'daily') shiftDay(1); else shiftWeek(1); };
      document.getElementById('sa-go-current-week-btn').onclick = () => { currentWeekOffset = 0; setStageState(WEEK_OFFSET_KEY, '0'); updateSyncStatusText(''); renderScheduleDashboard(true); };
      document.getElementById('sa-view-weekly-btn').onclick = () => { viewMode = 'weekly'; setStageState(VIEW_MODE_KEY, 'weekly'); renderScheduleDashboard(true); };
      document.getElementById('sa-view-daily-btn').onclick = () => { viewMode = 'daily'; setStageState(VIEW_MODE_KEY, 'daily'); renderScheduleDashboard(true); };
      document.getElementById('sa-filter-all').onclick = () => { scheduleFilter = 'all'; renderScheduleDashboard(true); };
      document.getElementById('sa-filter-unprep').onclick = () => { scheduleFilter = 'unprepared'; renderScheduleDashboard(true); };
      document.getElementById('sa-sync-schedule-btn').onclick = () => {
        if (detectTimetablePageOnPage()) {
          const found = scrapeFullScheduleFromPage(true);
          updateSyncStatusText(found.length > 0 ? `✅ تم تحديث وسحب (${found.length}) حصة لهذه المدرسة.` : '⚠️ لم يُعثر على جدول حصص في هذه الصفحة.');
          setTimeout(() => updateSyncStatusText(''), 3000);
        } else navigateToSchedulePage();
      };

      document.getElementById('sa-manual-refresh-students').onclick = () => { triggerInstantStudentFetch(true); };
      document.getElementById('sa-save-madrasati-btn').onclick = commitAttendanceToMadrasati;
      document.getElementById('sa-pr-all').onclick = () => printSheet('all');
      document.getElementById('sa-pr-pres').onclick = () => printSheet('present');
      document.getElementById('sa-pr-abs').onclick = () => printSheet('absent');
      document.getElementById('sa-quick-cert-btn').onclick = openCertificateModal;

      // ربط أزرار مركز أدوات مدرستي
      document.getElementById('sa-tool-courses').onclick = () => openMadrasatiSection(['المقررات والمصادر', 'المقررات', 'course'], 'المقررات والمصادر');
      document.getElementById('sa-tool-assignments').onclick = () => openMadrasatiSection(['الواجبات', 'assignment'], 'الواجبات');
      document.getElementById('sa-tool-exams').onclick = () => openMadrasatiSection(['الاختبارات', 'exam', 'quiz'], 'الاختبارات');
      document.getElementById('sa-tool-reports').onclick = () => openMadrasatiSection(['التقارير والإحصائيات', 'التقارير', 'report'], 'التقارير والإحصائيات');
      document.getElementById('sa-tool-tracking').onclick = () => openMadrasatiSection(['سجلات المتابعة', 'متابعة الفصول'], 'سجلات المتابعة');
      document.getElementById('sa-tool-comm').onclick = () => openMadrasatiSection(['التواصل المجتمعي', 'استفسارات الطلاب', 'رسائل'], 'التواصل والاستفسارات');

      document.getElementById('sa-tool-whiteboard').onclick = openWhiteboardModal;
      document.getElementById('sa-tool-cert').onclick = openCertificateModal;
      document.getElementById('sa-tool-qr').onclick = openQrModal;
      document.getElementById('sa-tool-print-page').onclick = () => {
        if (activeStudentsList.length > 0) printSheet('all');
        else window.print();
      };

      checkPendingPostReloadSaveResult();
      evaluateCurrentStageAndMode(false);
    } catch (err) { console.error('[SmartAttendance 53.0] buildAppUI error:', err); }
  }

  function checkPendingPostReloadSaveResult() {
    try {
      const raw = getStageState(PENDING_SAVE_RESULT_KEY); if (!raw) return;
      setStageState(PENDING_SAVE_RESULT_KEY, null);
      const data = safeJsonParse(raw, null);
      if (!data || (Date.now() - (data.ts || 0)) > 20000) return;
      if (detectAnyLateReasonModalOpen()) { startWatchingLateReasonModal(data.present, data.absent); return; }
      const bodyTxt = document.body ? (document.body.innerText || '') : '';
      if (bodyTxt.includes('حدث خطأ') || bodyTxt.includes('فشل') || bodyTxt.includes('تعذر الحفظ') || bodyTxt.includes('غير مسموح')) showAttendanceStatusPopup(false, 'تعذر اعتماد الحضور في منصة مدرستي.');
      else showAttendanceStatusPopup(true, `الحاضرون: <b>${data.present}</b>  |  الغائبون: <b>${data.absent}</b>`);
    } catch (e) {}
  }

  function evaluateCurrentStageAndMode(forceScan) {
    try {
      if (!document.getElementById('sa-v51-app')) buildAppUI();
      updateRefreshButtonAvailability();
      if (detectLoginOrSchoolPickerPage() || !isTeacherWorkspaceReady()) {
        if (schoolOpenTimer) { clearTimeout(schoolOpenTimer); schoolOpenTimer = null; }
        setAppPhase('IDLE_LOGIN'); setManualLock(null);
        setStageState(ATTENDANCE_NAVIGATED_KEY, null); setStageState(CURRENT_SLOT_ID_KEY, null);
        setStageState(LAST_SCHOOL_KEY, ''); setStageState(PENDING_AUTO_OPEN_SLOT_KEY, null);
        setStageState(AUTO_SYNC_REDIRECTED_KEY, null); lastObservedSchoolKey = '';
        activeStudentsList = []; lastSignature = ''; lastScheduleRenderKey = '';
        if (currentUiMode !== 'minimized') applyUiMode('minimized');
        return;
      }
      const currentSchoolKey = detectCurrentSchoolKey();
      if (currentSchoolKey && lastObservedSchoolKey && currentSchoolKey !== lastObservedSchoolKey) {
        lastObservedSchoolKey = currentSchoolKey; setStageState(LAST_SCHOOL_KEY, currentSchoolKey); clearCurrentWeekDisplayAndRescrape();
      } else if (currentSchoolKey && !lastObservedSchoolKey) {
        lastObservedSchoolKey = currentSchoolKey; setStageState(LAST_SCHOOL_KEY, currentSchoolKey);
      }
      if (waitingForLateReasonModal || detectAnyLateReasonModalOpen()) { if (currentUiMode !== 'minimized') applyUiMode('minimized'); return; }
      let phase = getAppPhase();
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
        else if (getCachedScheduleForOffset(currentWeekOffset).length === 0 && !getStageState(AUTO_SYNC_REDIRECTED_KEY)) { setStageState(AUTO_SYNC_REDIRECTED_KEY, '1'); navigateToSchedulePage(); }
        return;
      }
      if (phase === 'ATTENDING_SLOT') {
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
        document.querySelectorAll('iframe').forEach(f => { try { if (f.contentDocument && f.contentDocument.body) { expandPaginationIfPresent(f.contentDocument); docsToScan.push(f.contentDocument); } } catch (e) {} });
        let foundRows = [];
        for (const d of docsToScan) {
          for (const it of collectStudentsFromDocument(d, false)) {
            if (!foundRows.some(x => x.name === it.name)) foundRows.push({ name: it.name, present: true, fromFrame: false, rowEl: it.rowEl });
          }
        }
        if (foundRows.length === 0 && activeStudentsList.length === 0) {
          runProactiveRefreshButtonPress();
          const now = Date.now();
          if ((now - lastAttendanceActionTime) > 850) { openLessonAttendanceSafely(); lastAttendanceActionTime = now; }
        }
        if (foundRows.length >= 1) {
          const sig = foundRows.map(r => r.name).join('|');
          if (!forceScan && sig === lastSignature && activeStudentsList.length === foundRows.length) return;
          lastSignature = sig; foundRows.forEach(st => applyDomRowState(st.rowEl, true)); populateStudentsAutomatically(foundRows);
        }
      }
    } catch (e) {}
  }

  function populateStudentsAutomatically(studentsArray) {
    activeStudentsList = studentsArray;
    if (document.getElementById('sa-disp-count')) document.getElementById('sa-disp-count').textContent = `${activeStudentsList.length} طالب`;
    const statusEl = document.getElementById('sa-auto-status');
    if (statusEl) { statusEl.textContent = `✅ تم استيراد (${activeStudentsList.length} طالب) وتحضيرهم آلياً — استبعد الغائب ثم اضغط تحضير الآن`; statusEl.style.color = '#065f46'; }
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
      <div class="sa-v51-student-card" data-i="${idx}" style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;margin-bottom:6px;border-radius:10px;background:${st.present ? '#ecfdf5' : '#fef2f2'};border:1.5px solid ${st.present ? '#6ee7b7' : '#fca5a5'};cursor:pointer;">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;">
          <span style="background:${st.present ? '#0d9488' : '#dc2626'};color:#fff;width:26px;height:26px;border-radius:7px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:bold;flex-shrink:0;">${idx + 1}</span>
          <span style="font-size:14.5px;font-weight:bold;color:#1e293b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${st.name}</span>
        </div>
        <div style="display:flex;align-items:center;gap:7px;flex-shrink:0;">
          <span style="font-size:12.5px;font-weight:bold;color:${st.present ? '#065f46' : '#991b1b'};">${st.present ? 'حاضر' : 'غائب'}</span>
          <input type="checkbox" ${st.present ? 'checked' : ''} style="width:20px;height:20px;accent-color:#0d9488;cursor:pointer;">
        </div>
      </div>`).join('');
    box.querySelectorAll('.sa-v51-student-card').forEach(card => {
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
    if (activeStudentsList.length === 0) { showAttendanceStatusPopup(false, 'لم يتم استيراد قائمة الطلاب بعد.'); return; }
    const presentCount = activeStudentsList.filter(s => s.present).length;
    const absentCount = activeStudentsList.length - presentCount;
    activeStudentsList.forEach(st => setStudentState(st, st.present));
    frameSaveClickedAck = false; frameNoSaveReply = false; frameHasBack = false;
    const iframes = Array.from(document.querySelectorAll('iframe'));
    iframes.forEach(f => { try { f.contentWindow.postMessage({ type: 'SA_V51_SAVE' }, '*'); } catch (e) {} });
    let saveBtn = null;
    for (const d of [document, ...iframes.map(f => { try { return f.contentDocument; } catch (e) { return null; } }).filter(Boolean)]) {
      saveBtn = findSaveButtonInDoc(d); if (saveBtn) break;
    }
    if (saveBtn) {
      setStageState(PENDING_SAVE_RESULT_KEY, JSON.stringify({ present: presentCount, absent: absentCount, ts: Date.now() }));
      setTimeout(() => {
        try { saveBtn.click(); } catch (err) { setStageState(PENDING_SAVE_RESULT_KEY, null); showAttendanceStatusPopup(false, 'حدث خطأ أثناء تنفيذ أمر الحفظ.'); return; }
        setTimeout(() => {
          if (detectAnyLateReasonModalOpen()) { setStageState(PENDING_SAVE_RESULT_KEY, null); startWatchingLateReasonModal(presentCount, absentCount); return; }
          setStageState(PENDING_SAVE_RESULT_KEY, null);
          const pageTxt = document.body ? (document.body.innerText || '') : '';
          if (pageTxt.includes('حدث خطأ') || pageTxt.includes('تعذر الحفظ') || pageTxt.includes('فشل الحفظ')) showAttendanceStatusPopup(false, 'تعذر اعتماد الحضور في المنصة.');
          else showAttendanceStatusPopup(true, `الحاضرون: <b>${presentCount}</b>  |  الغائبون: <b>${absentCount}</b>`);
        }, 1200);
      }, 150);
    } else {
      setTimeout(() => {
        if (detectAnyLateReasonModalOpen()) { startWatchingLateReasonModal(presentCount, absentCount); return; }
        const docsNow = [document, ...Array.from(document.querySelectorAll('iframe')).map(f => { try { return f.contentDocument; } catch (e) { return null; } }).filter(Boolean)];
        const hasBackNow = frameHasBack || docsNow.some(d => findBackButtonInDoc(d));
        if (!frameSaveClickedAck && (hasBackNow || frameNoSaveReply)) showAttendanceStatusPopup(false, 'لا يمكن تحضير الطلاب في هذه الحصة: لا يوجد زر حفظ، وغالباً أنها محضّرة مسبقاً أو مغلقة للتحضير.');
        else if (frameSaveClickedAck || activeStudentsList.some(s => s.fromFrame) || iframes.length > 0) showAttendanceStatusPopup(true, `الحاضرون: <b>${presentCount}</b>  |  الغائبون: <b>${absentCount}</b>`);
        else showAttendanceStatusPopup(false, 'لا يمكن تحضير الطلاب: لم يتم العثور على زر الحفظ.');
      }, 700);
    }
  }

  function printSheet(mode) {
    if (activeStudentsList.length === 0) return alert('لا توجد قائمة طلاب للطباعة حالياً.');
    const titles = { all: 'كشف الحضور والغياب الكامل', present: 'كشف الطلاب الحاضرين فقط', absent: 'كشف الطلاب الغائبين فقط' };
    const filtered = activeStudentsList.filter(s => mode === 'present' ? s.present : mode === 'absent' ? !s.present : true);
    const w = window.open('', '_blank', 'width=850,height=650');
    w.document.write(`<html lang="ar" dir="rtl"><head><title>${titles[mode]}</title><style>body{font-family:Tahoma,sans-serif;padding:24px;}h2{text-align:center;color:#0f766e;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #cbd5e1;padding:9px;text-align:right;}th{background:#0f766e;color:#fff;}</style></head><body><h2>${titles[mode]}</h2><table><thead><tr><th>م</th><th>اسم الطالب</th><th>الحالة</th></tr></thead><tbody>${filtered.map((s, i) => `<tr><td>${i + 1}</td><td>${s.name}</td><td>${s.present ? 'حاضر' : 'غائب'}</td></tr>`).join('')}</tbody></table><script>window.onload=function(){window.print();};<\/script></body></html>`);
    w.document.close();
  }

  buildAppUI();
  setTimeout(buildAppUI, 250);
  setTimeout(buildAppUI, 900);
  document.addEventListener('DOMContentLoaded', () => { buildAppUI(); evaluateCurrentStageAndMode(false); });
  window.addEventListener('load', () => { buildAppUI(); evaluateCurrentStageAndMode(false); });
  setInterval(() => { buildAppUI(); evaluateCurrentStageAndMode(false); }, 450);
})();
