// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      54.2
// @description  الإصدار 54.2: أتمتة كاملة من ضغطة واحدة من جدول الأسبوع (بدون ضغوط إضافية) + حل مشكلة «المسار التعليمي للحصة» مع Select2 والمطابقة الذكية مع المادة والصف + حفظ وإنهاء تلقائي.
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

  if (window.__SA_54_2_LOADED__) return;
  window.__SA_54_2_LOADED__ = true;

  const IS_TOP = (window.top === window.self);
  if (IS_TOP) console.log('[SmartAttendance 54.2] Started on:', location.href);

  // الألوان الرسمية المعتمدة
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
    for (const item of map) if (item.k.some(word => periodText.includes(word))) return item.n;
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

  function setStageState(key, val) {
    try { if (val === null || val === undefined) sessionStorage.removeItem(key); else sessionStorage.setItem(key, val); } catch (e) {}
    try { if (val === null || val === undefined) localStorage.removeItem(key); else localStorage.setItem(key, val); } catch (e) {}
  }

  function getStageState(key) {
    try { const s = sessionStorage.getItem(key); if (s !== null) return s; } catch (e) {}
    try { const l = localStorage.getItem(key); if (l !== null) return l; } catch (e) {}
    return null;
  }

  if (!IS_TOP) return;

  // =========================================================================
  // مفاتيح التخزين والتنسيق
  // =========================================================================
  const APP_PHASE_KEY        = 'sa_v51_app_phase';
  const WEEKS_CACHE_KEY      = 'sa_v51_weeks_cache_map_v2';
  const WEEK_OFFSET_KEY      = 'sa_v51_week_offset';
  const VIEW_MODE_KEY        = 'sa_v51_view_mode';
  const SELECTED_DAY_IDX_KEY = 'sa_v51_selected_day_idx';
  const MANUAL_LOCK_KEY      = 'sa_v51_manual_lock';
  const CURRENT_SLOT_ID_KEY  = 'sa_v51_current_slot_id';
  const AUTO_RUN_FLAG_KEY    = 'sa_v54_auto_run_pipeline';
  const AUTO_TARGET_META_KEY = 'sa_v54_target_slot_meta';

  let activeStudentsList = [];
  let weeksCacheMap = safeJsonParse(getStageState(WEEKS_CACHE_KEY), {});
  let currentWeekOffset = Number(getStageState(WEEK_OFFSET_KEY) || '0');
  let viewMode = getStageState(VIEW_MODE_KEY) || 'weekly';
  let selectedDayIdx = Number(getStageState(SELECTED_DAY_IDX_KEY) || String(Math.min(4, Math.max(0, new Date().getDay()))));
  let scheduleFilter = 'all';
  let lastScheduleRenderKey = '';
  let lastToggleTs = 0;
  let isPipelineRunning = false;

  // =========================================================================
  // 1. محرك التحضير الآلي الذكي (حل مشكلة مسار الدرس + المطابقة + التشغيل التلقائي)
  // =========================================================================
  function isLessonSetupPage() {
    const urlLow = location.href.toLowerCase();
    const txt = document.body ? (document.body.innerText || '') : '';
    return (
      urlLow.includes('multilessondetails') ||
      urlLow.includes('lesson/edit') ||
      urlLow.includes('lessons/create') ||
      txt.includes('المسار التعليمي للحصة') ||
      txt.includes('لا يمكن ترك حقل مسار الدرس بدون اختيار') ||
      txt.includes('ربط الدرس بالمحتوى') ||
      txt.includes('استراتيجيات التعلم')
    );
  }

  function setPipelineProgress(pct, msg, isError = false) {
    const bar = document.getElementById('sa-auto-progress-fill');
    const txt = document.getElementById('sa-auto-progress-text');
    if (bar) { bar.style.width = `${pct}%`; bar.style.background = isError ? C_RED_MAIN : C_GREEN_MAIN; }
    if (txt) { txt.textContent = msg; txt.style.color = isError ? C_RED_DARK : C_GREEN_DARK; }
  }

  // دالة متطورة لاختيار قيمة داخل select عادي أو Select2 أو قائمة مخصصة مع المطابقة
  async function smartSelectDropdown(sel, preferredKeywords = []) {
    if (!sel) return false;
    const opts = Array.from(sel.options || []).filter((o, i) => {
      const val = (o.value || '').trim();
      const txt = (o.text || '').trim();
      if (i === 0 && (txt === 'اختر' || txt.includes('اختر ') || !val || val === '0' || val === '-1')) return false;
      return !o.disabled && val !== '' && val !== '0' && val !== '-1' && txt !== 'اختر';
    });
    if (opts.length === 0) return false;

    // محاولة المطابقة الذكية مع المادة والصف القادم من بطاقة الحصة
    let targetOpt = null;
    if (preferredKeywords.length > 0) {
      targetOpt = opts.find(o => preferredKeywords.some(k => k && k.length >= 3 && (o.text || '').includes(k)));
    }
    if (!targetOpt) targetOpt = opts[0];

    sel.value = targetOpt.value;
    targetOpt.selected = true;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    sel.dispatchEvent(new Event('input', { bubbles: true }));

    // دعم jQuery / Select2 إن وجدت في منصة مدرستي
    try {
      if (window.jQuery) {
        window.jQuery(sel).val(targetOpt.value).trigger('change');
      }
    } catch (e) {}

    return true;
  }

  // دعم القوائم المنبثقة المخصصة (Select2 / Bootstrap Select) عندما يكون عنصر <select> مخفياً
  async function smartSelectCustomDropdownByLabel(labelKeywords, preferredKeywords = []) {
    // 1. جرب أولاً أي select مرتبط بالوسم أو ظاهر
    const allSelects = Array.from(document.querySelectorAll('select')).filter(s =>
      !s.closest('#sa-v51-app') && !s.closest('#sa-lesson-agent')
    );
    for (const sel of allSelects) {
      const ctx = (sel.closest('.form-group, .row, div')?.innerText || '').trim();
      if (labelKeywords.some(k => ctx.includes(k))) {
        const ok = await smartSelectDropdown(sel, preferredKeywords);
        if (ok) return true;
      }
    }

    // 2. إن كانت قائمة Select2 أو dropdown مخصص
    const triggers = Array.from(document.querySelectorAll('.select2-selection, [role="combobox"], .dropdown-toggle')).filter(el =>
      !el.closest('#sa-v51-app') && !el.closest('#sa-lesson-agent') && isElementVisible(el)
    );
    const matchingTrigger = triggers.find(el => {
      const t = (el.innerText || '').trim();
      const ctx = (el.closest('.form-group, .row, div')?.innerText || '').trim();
      return t === 'اختر' || t.includes('اختر') || labelKeywords.some(k => ctx.includes(k));
    });

    if (matchingTrigger) {
      matchingTrigger.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      matchingTrigger.click();
      await sleep(450);

      const items = Array.from(document.querySelectorAll('.select2-results__option, .dropdown-menu li a, [role="option"]')).filter(el => {
        if (!isElementVisible(el)) return false;
        const t = (el.innerText || '').trim();
        return t && t !== 'اختر' && !t.includes('لا توجد نتائج') && !el.classList.contains('select2-results__option--disabled');
      });

      if (items.length > 0) {
        let pick = items.find(el => preferredKeywords.some(k => k && k.length >= 3 && (el.innerText || '').includes(k)));
        if (!pick) pick = items[0];
        pick.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
        pick.click();
        return true;
      }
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

    const meta = safeJsonParse(getStageState(AUTO_TARGET_META_KEY), {});
    const preferredKeywords = [meta.subjectName || '', meta.gradeName || ''].filter(Boolean);
    const chosenMode = document.getElementById('sa-auto-mode-sel')?.value || 'افتراضي متزامن';
    const autoSave = document.getElementById('sa-auto-save-chk') ? document.getElementById('sa-auto-save-chk').checked : true;

    try {
      setPipelineProgress(12, `⏳ المرحلة 1/5: مطابقة واختيار المسار التعليمي (${meta.subjectName || 'تلقائي'})...`);
      await sleep(300);

      // اختيار المسار التعليمي للحصة (يعالج Select العادي و Select2)
      await smartSelectCustomDropdownByLabel(['المسار التعليمي', 'مسار الدرس'], preferredKeywords);
      await sleep(900);

      // اختيار القوائم التابعة إن ظهرت (الوحدة ثم الدرس)
      const allSelects = Array.from(document.querySelectorAll('select')).filter(s =>
        !s.closest('#sa-v51-app') && !s.closest('#sa-lesson-agent')
      );
      for (const s of allSelects) {
        if (!s.value || s.value === '0' || s.value === '-1') {
          await smartSelectDropdown(s, preferredKeywords);
          await sleep(750);
        }
      }

      setPipelineProgress(38, '⏳ المرحلة 2/5: تحديد نوع الحصة (درس) ونمط التعليم...');
      clickRadioByKeywords(['درس']);
      await sleep(250);
      clickRadioByKeywords([chosenMode]);
      await sleep(350);

      const nextBtn = findActionBtnByKeywords(['التالي']);
      if (nextBtn) {
        setPipelineProgress(55, '⏳ المرحلة 3/5: الانتقال للخطوة الثانية (المحتوى والاستراتيجيات)...');
        nextBtn.click();
        await sleep(1700);
      }

      setPipelineProgress(75, '⏳ المرحلة 4/5: تعبئة الاستراتيجيات والوسائل ومهارات التفكير والإغلاق آلياً...');
      const sCount = clickCheckboxesByGroup(['استراتيجيات', 'الاستراتيجيات'], 3);
      await sleep(250);
      const tCount = clickCheckboxesByGroup(['الوسائل', 'الوسيلة'], 2);
      await sleep(250);
      const mCount = clickCheckboxesByGroup(['مهارات التفكير', 'التفكير'], 2);
      await sleep(250);
      const fCount = fillEmptyLessonTextareas();

      setPipelineProgress(90, `✅ تم تجهيز المحتوى آلياً (${sCount} استراتيجيات • ${tCount} وسائل • ${mCount} مهارات • ${fCount} نصوص).`);
      await sleep(500);

      if (autoSave) {
        const saveBtn = findActionBtnByKeywords(['حفظ وإنهاء', 'حفظ ومتابعة', 'حفظ الدرس', 'حفظ']);
        if (saveBtn) {
          saveBtn.click();
          setPipelineProgress(100, '🎉 تم التحضير الآلي الكامل وحفظ الدرس بنجاح!');
          setStageState(AUTO_RUN_FLAG_KEY, null);
        } else {
          setPipelineProgress(96, '⚠️ اكتملت التعبئة الآلية! تأكد من اختيار المسار إن طُلب ثم اضغط «حفظ وإنهاء».');
        }
      } else {
        setPipelineProgress(100, '🎉 اكتملت التعبئة الآلية! جاهز للمراجعة والحفظ.');
        setStageState(AUTO_RUN_FLAG_KEY, null);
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

    if (!existing) {
      const bar = document.createElement('div');
      bar.id = 'sa-lesson-agent';
      bar.style.cssText = `position:fixed;bottom:70px;left:50%;transform:translateX(-50%);z-index:2147483646;background:${C_WHITE};border:2.5px solid ${C_GREEN_MAIN};border-radius:15px;padding:12px 15px;box-shadow:0 14px 36px rgba(10,104,71,0.28);direction:rtl;font-family:Segoe UI,Tahoma,sans-serif;display:flex;flex-direction:column;gap:8px;max-width:95vw;width:540px;box-sizing:border-box;`;
      bar.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div style="font-size:13.5px;font-weight:bold;color:${C_GREEN_DARK};">🤖 الوكيل الذكي — التحضير الآلي الكامل</div>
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
            <input type="checkbox" id="sa-auto-save-chk" checked> حفظ وإنهاء تلقائي
          </label>
        </div>
        <button type="button" id="sa-start-auto-pipeline-btn" style="width:100%;background:${C_GREEN_MAIN};color:${C_WHITE};border:none;border-radius:10px;padding:10px;font-size:13.5px;font-weight:bold;cursor:pointer;">⚡ إعادة تشغيل التحضير الآلي الآن</button>
        <div style="width:100%;height:10px;background:${C_GREEN_SOFT};border:1px solid ${C_GREEN_BDR};border-radius:99px;overflow:hidden;">
          <div id="sa-auto-progress-fill" style="width:0%;height:100%;background:${C_GREEN_MAIN};transition:width 0.3s ease;"></div>
        </div>
        <div id="sa-auto-progress-text" style="font-size:11.5px;font-weight:bold;color:${C_GREEN_DARK};text-align:center;">جاري التهيئة...</div>
      `;
      (document.body || document.documentElement).appendChild(bar);
      document.getElementById('sa-agent-close').onclick = () => bar.remove();
      document.getElementById('sa-start-auto-pipeline-btn').onclick = () => runAutonomousLessonPipeline();
    }

    // التشغيل التلقائي الفوري إذا تم فتح الصفحة من زر «تحضير الحصة الآن» في الجدول
    if (getStageState(AUTO_RUN_FLAG_KEY) === '1' && !isPipelineRunning) {
      setStageState(AUTO_RUN_FLAG_KEY, null);
      setTimeout(() => runAutonomousLessonPipeline(), 700);
    }
  }

  // =========================================================================
  // 2. واجهة التبويبات الثلاثة (جدول حصصي + رصد الحضور + أدوات مدرستي)
  // =========================================================================
  function injectResponsiveStyles() {
    if (document.getElementById('sa-v51-responsive-styles')) return;
    const style = document.createElement('style');
    style.id = 'sa-v51-responsive-styles';
    style.textContent = `
      #sa-week-columns-wrap { display:grid !important; grid-template-columns:repeat(5,minmax(0,1fr)) !important; gap:8px !important; width:100% !important; box-sizing:border-box !important; }
      #sa-week-columns-wrap.sa-daily-mode { grid-template-columns:1fr !important; }
      @media (max-width:960px) { #sa-week-columns-wrap:not(.sa-daily-mode) { grid-template-columns:repeat(3,minmax(0,1fr)) !important; } }
      @media (max-width:680px) { #sa-week-columns-wrap:not(.sa-daily-mode) { grid-template-columns:repeat(2,minmax(0,1fr)) !important; } }
      @media (max-width:440px) { #sa-week-columns-wrap:not(.sa-daily-mode) { grid-template-columns:1fr !important; } }
      .sa-tools-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(125px,1fr)); gap:7px; width:100%; }
      .sa-tool-tile { border-radius:11px; padding:10px 6px; font-weight:bold; font-size:12px; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:5px; text-align:center; }
      .sa-tool-tile.sa-tile-green { background:${C_GREEN_MAIN}; color:${C_WHITE}; border:1.5px solid ${C_GREEN_DARK}; }
      .sa-tool-tile.sa-tile-white { background:${C_WHITE}; color:${C_GREEN_DARK}; border:1.5px solid ${C_GREEN_MAIN}; }
      .sa-tool-tile span.sa-ico { font-size:18px; }
      .sa-tools-section-title { font-size:12px; font-weight:bold; color:${C_GREEN_DARK}; background:${C_GREEN_SOFT}; border-right:4px solid ${C_GREEN_MAIN}; padding:5px 10px; border-radius:6px; margin-top:4px; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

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
    return ['الأحد', 'الاحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'].filter(d => pageText.includes(d)).length >= 3 || pathOnly.includes('schedule') || pathOnly.includes('timetable');
  }

  function isCurrentPageMatchingWeekOffset(offset) {
    const dates = getWeekDatesMap(offset);
    const pageText = document.body ? (document.body.innerText || '') : '';
    return pageText.includes(dates['الأحد']) || pageText.includes(dates['الخميس']);
  }

  function findClickableTargetInCell(cell) {
    return cell ? (cell.querySelector('a[href], a[onclick], button, [onclick], [data-href]') || cell.firstElementChild || cell) : null;
  }

  function openSlotSafe(slot) {
    if (!slot) return;
    if (slot.href && !slot.href.endsWith('#') && !slot.href.toLowerCase().startsWith('javascript:')) {
      window.location.href = slot.href;
      return;
    }
    const liveCell = document.querySelector(`[data-sa-slot-key="${slot.id}"]`);
    if (liveCell) triggerFullClick(findClickableTargetInCell(liveCell));
  }

  function scrapeFullScheduleFromPage() {
    if (!detectTimetablePageOnPage() || !isCurrentPageMatchingWeekOffset(currentWeekOffset)) return [];
    const daysKeywords = ['الأحد', 'الاحد', 'الإثنين', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الاربعاء', 'الخميس'];
    const extracted = [];
    document.querySelectorAll('table').forEach(tbl => {
      if (tbl.closest('#sa-v51-app')) return;
      if (daysKeywords.filter(d => (tbl.innerText || '').includes(d)).length < 2) return;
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
          if (!rawTxt || rawTxt.length < 3 || rawTxt === '-' || rawTxt === 'لا يوجد') return;
          const dayName = normalizeDayName(isRowDay ? rowLabel : (headers[cIdx] || ''));
          const periodNum = isRowDay ? (headers[cIdx] || `الحصة ${cIdx}`) : rowLabel;
          const gMatch = rawTxt.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)/);
          const isUnprep = rawTxt.includes('لم يتم رصد') || rawTxt.includes('غير محضر') || Boolean(cell.querySelector('.text-danger, .bg-danger, [style*="red"]'));
          const isPrep = !isUnprep && (rawTxt.includes('تم رصد') || rawTxt.includes('محضرة') || Boolean(cell.querySelector('.text-success, .bg-success, [style*="green"]')));
          const subj = ALL_SAUDI_SUBJECTS.find(s => rawTxt.includes(s)) || rawTxt.slice(0, 30);
          const slotId = `${getWeekCacheKey(currentWeekOffset)}_${dayName}_${extractPeriodOrder(periodNum)}_${subj}`.replace(/\s+/g, '_');
          cell.setAttribute('data-sa-slot-key', slotId);
          const clickEl = findClickableTargetInCell(cell);
          const rawHref = (clickEl && clickEl.tagName === 'A') ? (clickEl.getAttribute('href') || '') : '';
          const safeHref = (rawHref && !rawHref.startsWith('#') && !rawHref.toLowerCase().startsWith('javascript:')) ? clickEl.href : '';
          extracted.push({ id: slotId, dayName, periodNum, periodOrder: extractPeriodOrder(periodNum), subjectName: subj, gradeName: gMatch ? gMatch[1].trim() : '—', sectionCode: gMatch ? gMatch[2].trim() : '—', prepared: isPrep, href: safeHref });
        });
      });
    });
    if (extracted.length > 0) {
      updateSyncStatusText('');
      saveScheduleForOffset(currentWeekOffset, extracted);
      renderScheduleDashboard(true);
      renderToolsDashboard();
    }
    return extracted;
  }

  function renderScheduleDashboard(force) {
    const columnsWrap = document.getElementById('sa-week-columns-wrap');
    const stats = document.getElementById('sa-schedule-stats');
    const rangeLabelEl = document.getElementById('sa-period-range-text');
    if (!columnsWrap || !stats) return;
    const weekList = getCachedScheduleForOffset(currentWeekOffset);
    const renderKey = `${currentWeekOffset}|${viewMode}|${selectedDayIdx}|${scheduleFilter}|${weekList.map(s => s.id + s.prepared).join(',')}`;
    if (!force && renderKey === lastScheduleRenderKey) return;
    lastScheduleRenderKey = renderKey;
    if (rangeLabelEl) rangeLabelEl.textContent = getWeekRangeLabel(currentWeekOffset);

    const total = weekList.length;
    const done = weekList.filter(s => s.prepared).length;
    stats.innerHTML = `<span style="background:${C_WHITE};color:${C_GREEN_DARK};border:1px solid ${C_GREEN_MAIN};padding:3px 8px;border-radius:6px;font-size:11px;font-weight:bold;">الكل: ${total}</span> <span style="background:${C_GREEN_MAIN};color:${C_WHITE};padding:3px 8px;border-radius:6px;font-size:11px;font-weight:bold;">مكتملة: ${done}</span> <span style="background:${C_RED_MAIN};color:${C_WHITE};padding:3px 8px;border-radius:6px;font-size:11px;font-weight:bold;">تحتاج إجراء: ${total - done}</span>`;

    const listToShow = scheduleFilter === 'unprepared' ? weekList.filter(s => !s.prepared) : weekList;
    const datesMap = getWeekDatesMap(currentWeekOffset);

    if (total === 0) {
      columnsWrap.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:${C_GREEN_DARK};padding:20px;border:1.5px dashed ${C_GREEN_MAIN};border-radius:12px;">لا توجد حصص محفوظة لهذا الأسبوع. افتح الجدول الدراسي ثم اضغط «سحب / تحديث».</div>`;
      return;
    }

    columnsWrap.innerHTML = WEEK_DAYS.map(dayObj => {
      const daySlots = listToShow.filter(s => normalizeDayName(s.dayName) === dayObj.key).sort((a, b) => a.periodOrder - b.periodOrder);
      const cardsHtml = daySlots.length === 0 ? `<div style="text-align:center;font-size:11px;color:${C_GREEN_DARK};padding:8px;">لا توجد حصص</div>` : daySlots.map(slot => `
        <div style="background:${slot.prepared ? C_GREEN_SOFT : C_RED_SOFT};border:2px solid ${slot.prepared ? C_GREEN_MAIN : C_RED_MAIN};border-radius:9px;padding:7px;display:flex;flex-direction:column;gap:4px;">
          <div style="font-size:10px;font-weight:bold;color:${C_GREEN_DARK};">${slot.periodNum} (${shortSlotDate(datesMap[dayObj.key])})</div>
          <div style="font-size:12.5px;font-weight:bold;color:${slot.prepared ? C_GREEN_DARK : C_RED_DARK};">${slot.subjectName}</div>
          <div style="font-size:10.5px;color:#1e293b;">${slot.gradeName} • فصل ${slot.sectionCode}</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
            <button class="sa-slot-lesson-btn" data-slot-id="${slot.id}" type="button" style="background:${C_GREEN_MAIN};color:${C_WHITE};border:none;padding:5px 2px;border-radius:6px;font-size:10px;font-weight:bold;cursor:pointer;">⚡ تحضير الآن</button>
            <button class="sa-slot-att-btn" data-slot-id="${slot.id}" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:1.5px solid ${C_GREEN_MAIN};padding:5px 2px;border-radius:6px;font-size:10px;font-weight:bold;cursor:pointer;">✅ حضور</button>
          </div>
        </div>`).join('');
      return `<div style="background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_MAIN};border-radius:10px;padding:6px;display:flex;flex-direction:column;gap:5px;"><div style="background:${C_GREEN_MAIN};color:${C_WHITE};border-radius:7px;padding:4px;text-align:center;font-size:12px;font-weight:bold;">${dayObj.key} ${datesMap[dayObj.key]}</div>${cardsHtml}</div>`;
    }).join('');

    columnsWrap.querySelectorAll('.sa-slot-lesson-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const slot = weekList.find(s => s.id === btn.getAttribute('data-slot-id'));
        if (!slot) return;
        setStageState(CURRENT_SLOT_ID_KEY, slot.id);
        setStageState(AUTO_TARGET_META_KEY, JSON.stringify({ subjectName: slot.subjectName, gradeName: slot.gradeName }));
        setStageState(AUTO_RUN_FLAG_KEY, '1');
        setStageState(MANUAL_LOCK_KEY, 'minimized');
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
        setStageState(MANUAL_LOCK_KEY, 'full');
        switchTab('attendance');
        openSlotSafe(slot);
      };
    });
  }

  function renderToolsDashboard() {
    const progWrap = document.getElementById('sa-tools-progress-card');
    if (!progWrap) return;
    const list = getCachedScheduleForOffset(currentWeekOffset);
    const total = list.length, done = list.filter(s => s.prepared).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    progWrap.innerHTML = `<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:bold;color:${C_GREEN_DARK};margin-bottom:5px;"><span>الإنجاز الأسبوعي</span><span>${pct}% (${done}/${total})</span></div><div style="width:100%;height:10px;background:${C_GREEN_SOFT};border:1px solid ${C_GREEN_MAIN};border-radius:99px;overflow:hidden;"><div style="width:${pct}%;height:100%;background:${C_GREEN_MAIN};"></div></div>`;
  }

  function switchTab(tabName) {
    const map = {
      schedule: { btn: document.getElementById('sa-tab-schedule-btn'), pane: document.getElementById('sa-pane-schedule') },
      attendance: { btn: document.getElementById('sa-tab-att-btn'), pane: document.getElementById('sa-pane-attendance') },
      tools: { btn: document.getElementById('sa-tab-tools-btn'), pane: document.getElementById('sa-pane-tools') }
    };
    if (!map.schedule.btn) return;
    Object.keys(map).forEach(k => {
      const a = k === tabName;
      map[k].pane.style.display = a ? 'flex' : 'none';
      map[k].btn.style.background = a ? C_GREEN_MAIN : C_WHITE;
      map[k].btn.style.color = a ? C_WHITE : C_GREEN_DARK;
      map[k].btn.style.border = `1.5px solid ${C_GREEN_MAIN}`;
    });
    if (tabName === 'schedule') renderScheduleDashboard(true);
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
      app.style.background = C_GREEN_MAIN; app.style.border = `2px solid ${C_WHITE}`;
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
    const app = document.createElement('div');
    app.id = 'sa-v51-app';
    app.style.cssText = `position:fixed;bottom:12px;left:12px;z-index:2147483647;border-radius:14px;background:${C_GREEN_MAIN};border:2px solid ${C_WHITE};box-shadow:0 8px 24px rgba(0,0,0,0.32);font-family:Segoe UI,Tahoma,sans-serif;direction:rtl;display:flex;flex-direction:column;overflow:hidden;`;
    app.innerHTML = `
      <div id="sa-v51-mini-card" style="display:flex;align-items:center;gap:10px;padding:8px 12px;color:${C_WHITE};cursor:pointer;">
        <div><div style="font-weight:bold;font-size:13.5px;">أداة التحضير الذكي 54.2</div><div style="font-size:10.5px;">تصميم: عبد الرحمن الثقفي</div></div>
        <button id="sa-expand-btn" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:none;padding:6px 12px;border-radius:8px;font-weight:bold;cursor:pointer;">+ فتح</button>
      </div>
      <div id="sa-v51-full-wrap" style="display:none;flex-direction:column;width:100%;height:100%;background:${C_WHITE};">
        <div style="background:${C_GREEN_MAIN};color:${C_WHITE};padding:8px 14px;display:flex;justify-content:space-between;align-items:center;">
          <div><div style="font-weight:bold;font-size:15px;">أداة التحضير الذكي الشاملة — 54.2</div><div style="font-size:11px;">تصميم: عبد الرحمن الثقفي</div></div>
          <button id="sa-min-toggle-btn" type="button" style="background:${C_WHITE};color:${C_GREEN_DARK};border:none;width:36px;height:36px;border-radius:9px;font-size:20px;font-weight:bold;cursor:pointer;">—</button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;padding:7px 12px 4px;background:${C_GREEN_SOFT};">
          <button id="sa-tab-schedule-btn" type="button" style="padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">جدول حصصي</button>
          <button id="sa-tab-att-btn" type="button" style="padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">رصد الحضور</button>
          <button id="sa-tab-tools-btn" type="button" style="padding:8px 4px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">أدوات مدرستي</button>
        </div>
        <div id="sa-pane-schedule" style="display:flex;flex-direction:column;gap:7px;padding:8px 12px;overflow-y:auto;flex:1;">
          <div style="display:flex;justify-content:center;align-items:center;gap:12px;background:${C_GREEN_SOFT};border:1.5px solid ${C_GREEN_MAIN};border-radius:10px;padding:6px;">
            <button id="sa-nav-prev-btn" type="button" style="background:${C_WHITE};border:1.5px solid ${C_GREEN_MAIN};color:${C_GREEN_DARK};width:32px;height:32px;border-radius:8px;font-size:18px;font-weight:bold;cursor:pointer;">›</button>
            <div id="sa-period-range-text" style="font-weight:bold;color:${C_GREEN_DARK};direction:ltr;">—</div>
            <button id="sa-nav-next-btn" type="button" style="background:${C_WHITE};border:1.5px solid ${C_GREEN_MAIN};color:${C_GREEN_DARK};width:32px;height:32px;border-radius:8px;font-size:18px;font-weight:bold;cursor:pointer;">‹</button>
          </div>
          <div id="sa-sync-status-msg" style="display:none;background:${C_RED_SOFT};border:1px solid ${C_RED_BDR};color:${C_RED_DARK};padding:6px;border-radius:8px;text-align:center;font-size:12px;font-weight:bold;"></div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <div id="sa-schedule-stats"></div>
            <button id="sa-sync-schedule-btn" type="button" style="background:${C_GREEN_MAIN};color:${C_WHITE};border:none;padding:6px 12px;border-radius:8px;font-weight:bold;cursor:pointer;">🔄 سحب / تحديث الجدول</button>
          </div>
          <div id="sa-week-columns-wrap"></div>
        </div>
        <div id="sa-pane-attendance" style="display:none;flex-direction:column;gap:8px;padding:12px;overflow-y:auto;flex:1;">
          <div style="text-align:center;font-weight:bold;color:${C_GREEN_DARK};padding:12px;background:${C_GREEN_SOFT};border-radius:10px;">كشف رصد حضور الطلاب — اضغط «✅ حضور» على الحصة لجلب الأسماء.</div>
        </div>
        <div id="sa-pane-tools" style="display:none;flex-direction:column;gap:8px;padding:10px 12px;overflow-y:auto;flex:1;">
          <div id="sa-tools-progress-card" style="background:${C_WHITE};border:1.5px solid ${C_GREEN_MAIN};border-radius:12px;padding:10px;"></div>
          <div class="sa-tools-section-title">المقررات والمصادر</div>
          <div class="sa-tools-grid">
            <button class="sa-tool-tile sa-tile-green" onclick="location.href='/Teacher/Courses'"><span class="sa-ico">📚</span>مقرراتي</button>
            <button class="sa-tool-tile sa-tile-white" onclick="location.href='/Teacher/Schedule'"><span class="sa-ico">📅</span>الجدول الدراسي</button>
            <button class="sa-tool-tile sa-tile-green" onclick="location.href='/Teacher/Assignments'"><span class="sa-ico">📝</span>الواجبات</button>
            <button class="sa-tool-tile sa-tile-white" onclick="location.href='/Teacher/Exams'"><span class="sa-ico">📋</span>الاختبارات</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(app);

    const expandFn = (e) => { if (e) e.stopPropagation(); setStageState(MANUAL_LOCK_KEY, 'full'); applyUiMode('full'); switchTab('schedule'); };
    document.getElementById('sa-v51-mini-card').onclick = expandFn;
    document.getElementById('sa-expand-btn').onclick = expandFn;
    document.getElementById('sa-min-toggle-btn').onclick = () => { setStageState(MANUAL_LOCK_KEY, 'minimized'); applyUiMode('minimized'); };
    document.getElementById('sa-tab-schedule-btn').onclick = () => switchTab('schedule');
    document.getElementById('sa-tab-att-btn').onclick = () => switchTab('attendance');
    document.getElementById('sa-tab-tools-btn').onclick = () => switchTab('tools');
    document.getElementById('sa-nav-prev-btn').onclick = () => { currentWeekOffset--; setStageState(WEEK_OFFSET_KEY, String(currentWeekOffset)); renderScheduleDashboard(true); };
    document.getElementById('sa-nav-next-btn').onclick = () => { currentWeekOffset++; setStageState(WEEK_OFFSET_KEY, String(currentWeekOffset)); renderScheduleDashboard(true); };
    document.getElementById('sa-sync-schedule-btn').onclick = () => scrapeFullScheduleFromPage();

    if (getStageState(MANUAL_LOCK_KEY) === 'full') applyUiMode('full');
    renderScheduleDashboard(true);
    renderToolsDashboard();
  }

  buildAppUI();
  setInterval(() => {
    buildAppUI();
    updateLessonAgentBar();
    if (detectTimetablePageOnPage()) scrapeFullScheduleFromPage();
  }, 600);
})();
