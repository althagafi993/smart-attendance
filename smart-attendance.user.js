// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      24.0
// @description  تكبير فوري للأداة عند اختيار الحصة، قفل التكبير اليدوي (لا تُصغر إلا يدوياً)، واستيراد شامل لرقم الحصة وعنوان الدرس والمادة والصف والفصل وجميع طلاب الفصل وتحضيرهم وحفظ الغياب في منصة مدرستي. تصميم: عبد الرحمن الثقفي.
// @author       عبد الرحمن الثقفي
// @match        https://*.madrasati.sa/*
// @allFrames    true
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const IS_TOP = (window.top === window.self);

  // =========================================================================
  // 1. وكيل الإطارات الفرعية (iframes): يلتقط جميع الطلاب وينفذ نقرات الحضور والحفظ
  // =========================================================================
  if (!IS_TOP) {
    if (window.saFrameAgentV24) return;
    window.saFrameAgentV24 = true;

    function scanFrameStudents() {
      expandPaginationIfPresent(document);

      const rows = Array.from(document.querySelectorAll('table tbody tr, table tr, .row, .list-group-item')).filter(r => {
        const controls = Array.from(r.querySelectorAll('button, a, label, span, input[type="radio"]'));
        return controls.some(b => getControlLabel(b) === 'حاضر') &&
               controls.some(b => getControlLabel(b) === 'غائب');
      });

      const list = [];
      rows.forEach((r, idx) => {
        r.setAttribute('data-sa-idx', String(idx));
        const name = extractCleanName(r);
        if (name && !list.some(x => x.name === name)) {
          list.push({ idx, name });
        }
      });

      if (list.length > 0) {
        window.top.postMessage({ type: 'SA_V24_STUDENTS', students: list }, '*');
      }
    }

    window.addEventListener('message', (ev) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'SA_V24_SET_STATE') {
        const row = document.querySelector(`[data-sa-idx="${ev.data.idx}"]`);
        if (row) {
          const targetWord = ev.data.present ? 'حاضر' : 'غائب';
          const btn = Array.from(row.querySelectorAll('button, a, label, span, input[type="radio"]'))
            .find(b => getControlLabel(b) === targetWord);
          if (btn) btn.click();
          row.style.backgroundColor = ev.data.present ? '#ecfdf5' : '#fef2f2';
        }
      } else if (ev.data.type === 'SA_V24_SAVE') {
        const saveBtn = Array.from(document.querySelectorAll('button, input[type="submit"], a.btn')).find(el => {
          const t = getControlLabel(el);
          return (t === 'حفظ' || t.includes('حفظ الغياب') || t.includes('حفظ ورصد') || (t.includes('حفظ') && t.length <= 20)) && el.offsetParent !== null;
        });
        if (saveBtn) saveBtn.click();
      }
    });

    setInterval(scanFrameStudents, 750);
    return;
  }

  // =========================================================================
  // 2. واجهة التطبيق الرئيسية في الصفحة العليا
  // =========================================================================
  if (window.smartAttendanceV24) return;
  window.smartAttendanceV24 = true;

  const SCHOOL_SELECTED_KEY = 'sa_v24_school_selected';
  const CLICKED_SLOT_DATA_KEY = 'sa_v24_clicked_slot_data';
  const LESSON_CHOSEN_KEY = 'sa_v24_lesson_chosen';
  const MANUAL_EXPAND_LOCK_KEY = 'sa_v24_manual_expand_lock';

  let activeStudentsList = [];
  let lastSignature = '';
  let attendanceClickAttempts = 0;
  let currentUiMode = ''; // 'bubble' | 'bar' | 'full'
  let manualBarOverride = false;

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

  function getControlLabel(el) {
    return (el.innerText || el.textContent || el.value || '').trim();
  }

  // توسيع قائمة العرض إن كانت مقسمة إلى صفحات (10 / 20 / 50 / الكل) لجلب جميع طلاب الفصل دفعة واحدة
  function expandPaginationIfPresent(doc) {
    const selects = Array.from(doc.querySelectorAll('select')).filter(s => !s.closest('#sa-v24-app'));
    for (const sel of selects) {
      const opts = Array.from(sel.options);
      const allOpt = opts.find(o => o.value === '-1' || o.text.includes('الكل') || o.text.includes('All') || Number(o.value) >= 100);
      if (allOpt && sel.value !== allOpt.value) {
        sel.value = allOpt.value;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  }

  // مراقبة نقرات المعلم في المنصة:
  // 1) اختيار المدرسة
  // 2) اختيار الحصة من الجدول الدراسي -> تكبير الأداة فوراً والتقاط بيانات المربع
  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!target || target.closest('#sa-v24-app')) return;

    const hrefLower = location.href.toLowerCase();
    const isCurrentlyInSchedule = hrefLower.includes('schedule');

    // اكتشاف النقر على حصة داخل الجدول الدراسي
    if (isCurrentlyInSchedule) {
      let el = target;
      for (let i = 0; i < 8 && el; i++) {
        const txt = (el.innerText || '').trim().replace(/\s+/g, ' ');
        const href = (el.getAttribute && el.getAttribute('href')) ? el.getAttribute('href').toLowerCase() : '';
        const gMatch = txt.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)/);

        const isLessonSlotClick =
          (gMatch && txt.length < 240) ||
          txt.includes('لم يتم رصد الحضور') ||
          txt.includes('تم رصد الحضور') ||
          href.includes('lecture') ||
          href.includes('lesson');

        if (isLessonSlotClick) {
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

          // محاولة استخراج رقم الحصة من نفس الصف في الجدول الدراسي
          let periodFromRow = '';
          const tr = el.closest('tr');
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

          // تفعيل حالة اختيار الحصة وتكبير الأداة فوراً!
          sessionStorage.setItem(LESSON_CHOSEN_KEY, '1');
          manualBarOverride = false;
          attendanceClickAttempts = 0;
          lastSignature = '';
          applyUiMode('full');
          break;
        }
        el = el.parentElement;
      }
    }

    // اكتشاف اختيار المدرسة
    const clickable = target.closest('a, button, .card, [onclick]');
    if (clickable) {
      const txt = (clickable.innerText || '').trim();
      const href = (clickable.getAttribute('href') || '').toLowerCase();
      if (
        (txt.includes('ابتدائية') || txt.includes('متوسطة') || txt.includes('ثانوية') || txt.includes('مدرسة') || href.includes('selectschool') || href.includes('changeschool')) &&
        !txt.includes('الجدول الدراسي')
      ) {
        sessionStorage.setItem(SCHOOL_SELECTED_KEY, '1');
        sessionStorage.removeItem(LESSON_CHOSEN_KEY);
        manualBarOverride = false;
      }
    }
  }, true);

  function extractCleanName(row) {
    const cells = row.tagName === 'TR' ? Array.from(row.querySelectorAll('td')) : [row];
    const blacklist = [
      'اسم الطالب', 'حالة الحضور والغياب', 'حاضر', 'غائب', 'متأخر', 'غائب بعذر',
      'الإجراءات', 'رصد الغياب', 'حفظ', 'طباعة الدرس', 'الحضور والتحفيز', 'مشاهدة تفاصيل الدرس',
      'الرقم الأكاديمي', 'رقم الهوية', 'الصف', 'الفصل'
    ];

    for (const cell of cells) {
      const lines = (cell.innerText || '').split(/\n|\t/).map(l =>
        l.replace(/\d+/g, '').replace(/[^\u0600-\u06FFa-zA-Z\s]/g, '').trim().replace(/\s+/g, ' ')
      ).filter(Boolean);

      for (const line of lines) {
        if (blacklist.some(b => line === b || line.includes(b))) continue;
        const words = line.split(' ').filter(w => w.length >= 2);
        if (words.length >= 2 && words.length <= 6 && line.length >= 6) {
          return line;
        }
      }
    }
    return null;
  }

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
      const m = lines[i].match(/^الحصة\s+(الأولى|الثانية|الثالثة|الرابعة|الخامسة|السادسة|السابعة|الث
