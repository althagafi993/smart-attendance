// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      22.0
// @description  تكبير فوري للنافذة بمجرد اختيار الحصة من الجدول، استيراد تلقائي كامل لرقم الحصة واسم الدرس والمادة والصف والفصل وجميع الطلاب، وتحضيرهم بالاستثناء وحفظ الغياب في منصة مدرستي. تصميم: عبد الرحمن الثقفي.
// @author       عبد الرحمن الثقفي
// @match        https://*.madrasati.sa/*
// @allFrames    true
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const IS_TOP = (window.top === window.self);

  // =========================================================================
  // 1. وكيل الإطارات الفرعية (iframes): يلتقط الطلاب وينفذ نقرات الحضور والحفظ
  // =========================================================================
  if (!IS_TOP) {
    if (window.saFrameAgentV22) return;
    window.saFrameAgentV22 = true;

    function scanFrameStudents() {
      const rows = Array.from(document.querySelectorAll('table tbody tr, table tr, .row')).filter(r => {
        const btns = Array.from(r.querySelectorAll('button, a, input[type="radio"]'));
        return btns.some(b => (b.innerText || b.value || '').trim() === 'حاضر') &&
               btns.some(b => (b.innerText || b.value || '').trim() === 'غائب');
      });

      const list = [];
      rows.forEach((r, idx) => {
        r.setAttribute('data-sa-idx', String(idx));
        const name = extractCleanName(r);
        if (name) list.push({ idx, name });
      });

      if (list.length > 0) {
        window.top.postMessage({ type: 'SA_V22_STUDENTS', students: list }, '*');
      }
    }

    window.addEventListener('message', (ev) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'SA_V22_SET_STATE') {
        const row = document.querySelector(`[data-sa-idx="${ev.data.idx}"]`);
        if (row) {
          const targetWord = ev.data.present ? 'حاضر' : 'غائب';
          const btn = Array.from(row.querySelectorAll('button, a, input[type="radio"]'))
            .find(b => (b.innerText || b.value || '').trim() === targetWord);
          if (btn) btn.click();
          row.style.backgroundColor = ev.data.present ? '#ecfdf5' : '#fef2f2';
        }
      } else if (ev.data.type === 'SA_V22_SAVE') {
        const saveBtn = Array.from(document.querySelectorAll('button, input[type="submit"], a.btn')).find(el => {
          const t = (el.innerText || el.value || '').trim();
          return (t === 'حفظ' || t.includes('حفظ الغياب') || t.includes('حفظ ورصد') || (t.includes('حفظ') && t.length <= 20)) && el.offsetParent !== null;
        });
        if (saveBtn) saveBtn.click();
      }
    });

    setInterval(scanFrameStudents, 800);
    return;
  }

  // =========================================================================
  // 2. واجهة التطبيق الرئيسية
  // =========================================================================
  if (window.smartAttendanceV22) return;
  window.smartAttendanceV22 = true;

  const SCHOOL_SELECTED_KEY = 'sa_v22_school_selected';
  const CLICKED_SLOT_DATA_KEY = 'sa_v22_clicked_slot_data';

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

  // إزالة أي نافذة قديمة مكررة
  function destroyDuplicateLegacyWindows() {
    Array.from(document.body.children).forEach(el => {
      if (el.id === 'sa-v22-app') return;
      const txt = el.innerText || '';
      if (txt.includes('أداة التحضير الذكي') || txt.includes('استيراد طلاب الفصل الحالي وحفظه')) {
        el.style.setProperty('display', 'none', 'important');
        el.remove();
      }
    });
  }

  new MutationObserver(() => destroyDuplicateLegacyWindows())
    .observe(document.documentElement, { childList: true, subtree: true });

  // مراقبة نقرات المعلم:
  // أ) اختيار المدرسة
  // ب) اختيار مربع الحصة من الجدول الدراسي (التقاط المادة والصف والفصل وتفعيل التكبير الفوري عند الانتقال)
  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!target || target.closest('#sa-v22-app')) return;

    const hrefLower = location.href.toLowerCase();
    const isCurrentlyInSchedule = hrefLower.includes('schedule');

    // التقاط بيانات الحصة لحظة النقر عليها في الجدول الدراسي
    if (isCurrentlyInSchedule) {
      let el = target;
      for (let i = 0; i < 6 && el; i++) {
        const txt = (el.innerText || '').trim().replace(/\s+/g, ' ');
        const gMatch = txt.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)/);
        if (gMatch && txt.length < 200) {
          const gradeName = gMatch[1].trim();
          const sectionCode = gMatch[2].trim();
          let subj = txt
            .replace(/لم يتم رصد الحضور/g, '')
            .replace(/تم رصد الحضور/g, '')
            .replace(gMatch[0], '')
            .replace(/[!•✓✔]/g, '')
            .trim();
          if (!subj || subj.length < 2) {
            subj = ALL_SAUDI_SUBJECTS.find(s => txt.includes(s)) || '';
          }
          sessionStorage.setItem(CLICKED_SLOT_DATA_KEY, JSON.stringify({
            subjectName: subj,
            gradeName,
            sectionCode,
            ts: Date.now()
          }));
          manualBarOverride = false;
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
        manualBarOverride = false;
      }
    }
  }, true);

  function extractCleanName(row) {
    const cells = row.tagName === 'TR' ? Array.from(row.querySelectorAll('td')) : [row];
    const blacklist = [
      'اسم الطالب', 'حالة الحضور والغياب', 'حاضر', 'غائب', 'متأخر', 'غائب بعذر',
      'الإجراءات', 'رصد الغياب', 'حفظ', 'طباعة الدرس', 'الحضور والتحفيز', 'مشاهدة تفاصيل الدرس'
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

  // استخراج جميع بيانات الحصة (رقم الحصة، اسم الدرس، المادة، الصف، الفصل) من الصفحة ومن المربع المختار
  function readLiveLessonFromPage() {
    let clickedSlot = null;
    try {
      const raw = JSON.parse(sessionStorage.getItem(CLICKED_SLOT_DATA_KEY) || 'null');
      if (raw && (Date.now() - raw.ts) < 20 * 60 * 1000) clickedSlot = raw;
    } catch (e) {}

    const visibleText = document.body.innerText || '';
    const lines = visibleText.split('\n').map(l => l.trim()).filter(Boolean);

    const periodMap = {
      'الأولى': '1 (الأولى)',
      'الثانية': '2 (الثانية)',
      'الثالثة': '3 (الثالثة)',
      'الرابعة': '4 (الرابعة)',
      'الخامسة': '5 (الخامسة)',
      'السادسة': '6 (السادسة)',
