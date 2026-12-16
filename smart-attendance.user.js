// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      18.0
// @description  واجهة تطبيق ثابتة وكبيرة مع إزالة أي نافذة قديمة، تصغير تلقائي في الجدول الدراسي وتكبير تلقائي داخل الحصة مع استيراد الطلاب وتحضيرهم بالاستثناء وحفظ الغياب في منصة مدرستي. تصميم: عبد الرحمن الثقفي.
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
    if (window.saFrameAgentV18) return;
    window.saFrameAgentV18 = true;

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
        window.top.postMessage({ type: 'SA_V18_STUDENTS', students: list }, '*');
      }
    }

    window.addEventListener('message', (ev) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'SA_V18_SET_STATE') {
        const row = document.querySelector(`[data-sa-idx="${ev.data.idx}"]`);
        if (row) {
          const targetWord = ev.data.present ? 'حاضر' : 'غائب';
          const btn = Array.from(row.querySelectorAll('button, a, input[type="radio"]'))
            .find(b => (b.innerText || b.value || '').trim() === targetWord);
          if (btn) btn.click();
          row.style.backgroundColor = ev.data.present ? '#ecfdf5' : '#fef2f2';
        }
      } else if (ev.data.type === 'SA_V18_SAVE') {
        const saveBtn = Array.from(document.querySelectorAll('button, input[type="submit"], a.btn')).find(el => {
          const t = (el.innerText || el.value || '').trim();
          return (t === 'حفظ' || t.includes('حفظ الغياب') || t.includes('حفظ ورصد') || (t.includes('حفظ') && t.length <= 20)) && el.offsetParent !== null;
        });
        if (saveBtn) saveBtn.click();
      }
    });

    setInterval(scanFrameStudents, 1000);
    return;
  }

  // =========================================================================
  // 2. واجهة التطبيق الرئيسية في الصفحة العليا (مع منع الازدواجية وثبات الحجم)
  // =========================================================================
  if (window.smartAttendanceV18) return;
  window.smartAttendanceV18 = true;

  let activeStudentsList = []; // [{ name, present, presentBtn, absentBtn, rowEl, fromFrame, frameIdx }]
  let lastSignature = '';
  let autoClickedAttendanceBtn = false;
  let isMinimized = false;
  let lastRouteType = ''; // 'schedule' | 'lesson' | 'home'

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

  // دالة إزالة أي واجهة قديمة متراكمة من إصدارات سابقة
  function purgeLegacyOverlays() {
    const legacyIds = ['sa-v11-box', 'sa-v12-box', 'sa-v13-box', 'sa-v14-box', 'sa-v15-box', 'sa-v16-box', 'sa-v17-app'];
    legacyIds.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });

    // إزالة أي نافذة عائمة قديمة تحتوي على نصوص الإصدارات السابقة
    Array.from(document.querySelectorAll('div')).forEach(div => {
      if (div.id === 'sa-v18-app' || div.closest('#sa-v18-app')) return;
      const st = window.getComputedStyle(div);
      if (st.position === 'fixed' && (div.innerText || '').includes('أداة التحضير الذكي')) {
        div.remove();
      }
    });
  }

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

  function readLiveLessonFromPage() {
    const visibleText = document.body.innerText || '';
    const lines = visibleText.split('\n').map(l => l.trim()).filter(Boolean);

    let periodName = '';
    let lessonAndGradeLine = '';

    for (let i = 0; i < lines.length; i++) {
      if (/^الحصة\s+(الأولى|الثانية|الثالثة|الرابعة|الخامسة|السادسة|السابعة|الثامنة)$/.test(lines[i])) {
        periodName = lines[i];
        if (lines[i + 1]) lessonAndGradeLine = lines[i + 1];
        break;
      }
    }

    const searchTarget = lessonAndGradeLine || visibleText;
    const gradeMatch = searchTarget.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)?/);

    const gradeName = gradeMatch ? gradeMatch[1].trim() : '';
    const sectionCode = (gradeMatch && gradeMatch[2] && !['ص', 'م', 'من', 'إلى'].includes(gradeMatch[2])) ? gradeMatch[2].trim() : '';

    let stage = 'ثانوي';
    if (gradeName.includes('ابتدائي') || visibleText.includes('الابتدائية')) stage = 'ابتدائي';
    else if (gradeName.includes('متوسط') || visibleText.includes('المتوسطة')) stage = 'متوسط';

    let lessonTitle = '';
    if (lessonAndGradeLine) {
      lessonTitle = gradeMatch ? lessonAndGradeLine.replace(gradeMatch[0], '').trim() : lessonAndGradeLine.trim();
    }

    const subject = ALL_SAUDI_SUBJECTS.find(s => searchTarget.includes(s)) || lessonTitle || 'المادة الدراسية';

    return {
      periodName: periodName || 'الحصة الحالية',
      gradeName,
      sectionCode: sectionCode || '1',
      stage,
      lessonTitle,
      subject
    };
  }

  window.addEventListener('message', (ev) => {
    if (ev.data && ev.data.type === 'SA_V18_STUDENTS' && Array.isArray(ev.data.students)) {
      const incoming = ev.data.students;
      const sig = incoming.map(s => s.name).join('|');
      if (sig === lastSignature) return;
      lastSignature = sig;

      const mapped = incoming.map(s => ({
        name: s.name,
        present: true,
        fromFrame: true,
        frameIdx: s.idx,
        presentBtn: null,
        absentBtn: null,
        rowEl: null
      }));

      mapped.forEach(st => broadcastFrameState(st.frameIdx, true));
      populateStudentsAutomatically(mapped);
    }
  });

  function broadcastFrameState(idx, present) {
    document.querySelectorAll('iframe').forEach(f => {
      try { f.contentWindow.postMessage({ type: 'SA_V18_SET_STATE', idx, present }, '*'); } catch (e) {}
    });
  }

  // التحكم الصريح في وضع النافذة (كبيرة أو مصغّرة) دون اهتزاز
  function setWindowMinimized(minimize) {
    const app = document.getElementById('sa-v18-app');
    const body = document.getElementById('sa-v18-body');
    const btn = document.getElementById('sa-min-toggle-btn');
    if (!app || !body || !btn) return;

    isMinimized = Boolean(minimize);
    if (isMinimized) {
      body.style.display = 'none';
      app.style.top = 'auto';
      app.style.left = '14px';
      app.style.bottom = '14px';
      app.style.transform = 'none';
      app.style.width = '310px';
      app.style.height = 'auto';
      btn.textContent = '⛶';
      btn.title = 'تكبير النافذة الكبرى';
    } else {
      body.style.display = 'flex';
      app.style.top = '50%';
      app.style.left = '50%';
      app.style.bottom = 'auto';
      app.style.transform = 'translate(-50%, -50%)';
      app.style.width = 'min(94vw, 880px)';
      app.style.height = '90vh';
      btn.textContent = '—';
      btn.title = 'تصغير النافذة';
    }
  }

  function buildAppUI() {
    purgeLegacyOverlays();
    if (document.getElementById('sa-v18-app')) return;
    if (location.pathname.toLowerCase().includes('login') || location.pathname.toLowerCase().includes('signin')) return;

    const app = document.createElement('div');
    app.id = 'sa-v18-app';
    app.style.cssText = `
      position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
      z-index: 999999; width: min(94vw, 880px); height: 90vh;
      background: #f8fafc; border: 2px solid #0d9488; border-radius: 20px;
      box-shadow: 0 20px 55px rgba(0, 0, 0, 0.35);
      font-family: 'Segoe UI', Tahoma, sans-serif; direction: rtl;
      display: flex; flex-direction: column; overflow: hidden;
    `;

    app.innerHTML = `
      <!-- شريط التطبيق العلوي -->
      <div style="background:linear-gradient(135deg,#0d9488,#0f766e);color:#fff;padding:14px 20px;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
        <div style="display:flex;align-items:center;gap:12px;">
          <div style="background:rgba(255,255,255,0.16);padding:7px;border-radius:12px;display:flex;">
            <svg width="32" height="32" viewBox="0 0 100 100" fill="#ffffff">
              <circle cx="50" cy="34" r="14"/><path d="M26 76c0-13 11-22 24-22s24 9 24 22z"/>
              <circle cx="23" cy="40" r="10" opacity="0.85"/><path d="M7 74c0-10 7-16 16-16 4 0 8 1 11 4-5 3-8 8-8 12H7z" opacity="0.85"/>
              <circle cx="77" cy="40" r="10" opacity="0.85"/><path d="M93 74c0-10-7-16-16-16-4 0-8 1-11 4 5 3 8 8 8 12h19z" opacity="0.85"/>
            </svg>
          </div>
          <div>
            <div style="font-weight:bold;font-size:18px;">أداة التحضير الذكي</div>
            <div style="font-size:12px;opacity:0.92;">تصميم: عبد الرحمن الثقفي</div>
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:8px;">
          <button id="sa-install-pwa-btn" type="button" style="background:rgba(255,255,255,0.18);color:#fff;border:1px solid rgba(255,255,255,0.45);padding:7px 12px;border-radius:10px;font-size:12px;font-weight:bold;cursor:pointer;">
            📲 إضافة للشاشة الرئيسية
          </button>
          <button id="sa-min-toggle-btn" type="button" title="تصغير النافذة" style="background:#ffffff;color:#0f766e;border:none;width:36px;height:36px;border-radius:10px;font-size:20px;font-weight:bold;cursor:pointer;display:flex;align-items:center;justify-content:center;">
            —
          </button>
        </div>
      </div>

      <!-- جسم التطبيق الرئيسي -->
      <div id="sa-v18-body" style="padding:16px 20px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:12px;">
        
        <button id="sa-go-schedule-btn" type="button" style="width:100%;background:linear-gradient(135deg,#0f766e,#115e59);color:#fff;border:none;padding:14px;border-radius:12px;font-weight:bold;font-size:16px;cursor:pointer;box-shadow:0 4px 14px rgba(15,118,110,0.28);">
          📅 فتح الجدول الدراسي والذهاب للحصة
        </button>

        <!-- بطاقة بيانات الحصة المستوردة آلياً -->
        <div style="background:#ffffff;border:1.5px solid #99f6e4;border-radius:14px;padding:14px;box-shadow:0 2px 8px rgba(0,0,0,0.04);">
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(140px, 1fr));gap:10px;text-align:center;">
            <div style="background:#f0fdfa;padding:8px;border-radius:10px;">
              <div style="font-size:11px;color:#64748b;font-weight:bold;">الحصة</div>
              <div id="sa-disp-period" style="font-size:14px;color:#0f766e;font-weight:bold;margin-top:2px;">—</div>
            </div>
            <div style="background:#f0fdfa;padding:8px;border-radius:10px;">
              <div style="font-size:11px;color:#64748b;font-weight:bold;">المرحلة والمادة</div>
              <div id="sa-disp-subject" style="font-size:14px;color:#0f766e;font-weight:bold;margin-top:2px;">—</div>
            </div>
            <div style="background:#f0fdfa;padding:8px;border-radius:10px;">
              <div style="font-size:11px;color:#64748b;font-weight:bold;">الصف ورمز الفصل</div>
              <div id="sa-disp-section" style="font-size:14px;color:#0f766e;font-weight:bold;margin-top:2px;">—</div>
            </div>
            <div style="background:#f0fdfa;padding:8px;border-radius:10px;">
              <div style="font-size:11px;color:#64748b;font-weight:bold;">عدد الطلاب</div>
              <div id="sa-disp-count" style="font-size:14px;color:#0f766e;font-weight:bold;margin-top:2px;">0 طالب</div>
            </div>
          </div>

          <div id="sa-auto-status" style="margin-top:10px;text-align:center;font-size:13px;font-weight:bold;color:#065f46;">
            اختر المدرسة ثم اضغط «فتح الجدول الدراسي والذهاب للحصة»؛ وسيتم استيراد الطلاب وتحقيق التحضير آلياً.
          </div>
        </div>

        <!-- إحصاء الحضور والغياب -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div style="background:#ecfdf5;border:1.5px solid #6ee7b7;color:#065f46;padding:10px;border-radius:12px;text-align:center;font-size:15px;font-weight:bold;">
            ✅ الحاضرون: <span id="sa-present-num">0</span>
          </div>
          <div style="background:#fef2f2;border:1.5px solid #fca5a5;color:#991b1b;padding:10px;border-radius:12px;text-align:center;font-size:15px;font-weight:bold;">
            ❌ الغائبون: <span id="sa-absent-num">0</span>
          </div>
        </div>

        <!-- قائمة طلاب الحصة -->
        <div id="sa-students-list-box" style="flex:1;min-height:220px;overflow-y:auto;background:#ffffff;border:1.5px solid #cbd5e1;border-radius:14px;padding:10px;">
          <div style="text-align:center;color:#64748b;padding:35px 15px;font-size:15px;line-height:1.8;">
            بمجرد الضغط على الحصة في الجدول الدراسي:<br>
            ستظهر النافذة الكبرى تلقائياً وبها أسماء الطلاب وعلامة (<b>✅ حاضر</b>)؛<br>
            فقط أزل علامة الصح من بجانب الطالب الغائب ثم اضغط زر الحفظ بالأسفل.
          </div>
        </div>

        <!-- زر الحفظ المباشر -->
        <button id="sa-save-madrasati-btn" type="button" style="width:100%;background:#0d9488;color:#fff;border:none;padding:15px;border-radius:12px;font-weight:bold;font-size:16px;cursor:pointer;box-shadow:0 6px 16px rgba(13,148,136,0.3);">
          💾 حفظ الغياب في منصة مدرستي الآن
        </button>

        <!-- أزرار الطباعة -->
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
          <button id="sa-pr-all" type="button" style="background:#ffffff;border:1.5px solid #cbd5e1;color:#1e293b;padding:9px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">🖨️ الكشف كاملاً</button>
          <button id="sa-pr-pres" type="button" style="background:#ecfdf5;border:1.5px solid #a7f3d0;color:#065f46;padding:9px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">✅ الحاضرون فقط</button>
          <button id="sa-pr-abs" type="button" style="background:#fef2f2;border:1.5px solid #fecaca;color:#991b1b;padding:9px;border-radius:10px;font-weight:bold;font-size:12.5px;cursor:pointer;">❌ الغائبون فقط</button>
        </div>
      </div>
    `;

    document.body.appendChild(app);

    // زر التصغير والتكبير اليدوي (ثابت لا يُعكس تلقائياً)
    document.getElementById('sa-min-toggle-btn').onclick = (e) => {
      e.stopPropagation();
      setWindowMinimized(!isMinimized);
    };

    document.getElementById('sa-install-pwa-btn').onclick = () => {
      alert(
        'لإضافة أداة التحضير الذكي إلى الشاشة الرئيسية في جوالك كتطبيق مستقل:\n\n' +
        '• على أندرويد (متصفح Kiwi أو Chrome): اضغط على النقاط الثلاث (⋮) في أعلى المتصفح ← اختر "الإضافة إلى الشاشة الرئيسية" (Add to Home screen).\n' +
        '• على آيفون (Safari): اضغط على زر المشاركة (مربع يخرج منه سهم) ← اختر "إضافة إلى الصفحة الرئيسية".'
      );
    };

    document.getElementById('sa-go-schedule-btn').onclick = () => {
      setWindowMinimized(true);
      const scheduleLink = Array.from(document.querySelectorAll('a[href]')).find(a =>
        (a.innerText || '').includes('الجدول الدراسي') ||
        (a.getAttribute('href') || '').toLowerCase().includes('teacherschedule') ||
        (a.getAttribute('href') || '').toLowerCase().includes('schoolschedule')
      );
      if (scheduleLink && scheduleLink.href && !scheduleLink.href.endsWith('#')) {
        window.location.href = scheduleLink.href;
      } else if (scheduleLink) {
        scheduleLink.click();
      } else {
        window.location.href = 'https://schools.madrasati.sa/SchoolSchedule/Schedule/TeacherSchedule';
      }
    };

    document.getElementById('sa-save-madrasati-btn').onclick = commitAttendanceToMadrasati;
    document.getElementById('sa-pr-all').onclick = () => printSheet('all');
    document.getElementById('sa-pr-pres').onclick = () => printSheet('present');
    document.getElementById('sa-pr-abs').onclick = () => printSheet('absent');
  }

  // الفحص المستقر للصفحة دون تغيير حالة التصغير/التكبير إلا عند تغيّر المسار الفعلي
  function runStableAutomation() {
    purgeLegacyOverlays();

    const hrefLower = location.href.toLowerCase();
    const isSchedulePage = hrefLower.includes('teacherschedule') || hrefLower.includes('schoolschedule');
    const isLessonPage = !isSchedulePage
