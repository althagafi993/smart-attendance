// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      20.0
// @description  واجهة تطبيق كاملة (98% من الشاشة) مع حجب أي نافذة قديمة متراكبة، تصغير صارم عند الذهاب للجدول الدراسي حتى اختيار الحصة، واستيراد آلي لبيانات الحصة والصف والفصل والطلاب وتحضيرهم وحفظ الغياب في منصة مدرستي. تصميم: عبد الرحمن الثقفي.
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
    if (window.saFrameAgentV20) return;
    window.saFrameAgentV20 = true;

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
        window.top.postMessage({ type: 'SA_V20_STUDENTS', students: list }, '*');
      }
    }

    window.addEventListener('message', (ev) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'SA_V20_SET_STATE') {
        const row = document.querySelector(`[data-sa-idx="${ev.data.idx}"]`);
        if (row) {
          const targetWord = ev.data.present ? 'حاضر' : 'غائب';
          const btn = Array.from(row.querySelectorAll('button, a, input[type="radio"]'))
            .find(b => (b.innerText || b.value || '').trim() === targetWord);
          if (btn) btn.click();
          row.style.backgroundColor = ev.data.present ? '#ecfdf5' : '#fef2f2';
        }
      } else if (ev.data.type === 'SA_V20_SAVE') {
        const saveBtn = Array.from(document.querySelectorAll('button, input[type="submit"], a.btn')).find(el => {
          const t = (el.innerText || el.value || '').trim();
          return (t === 'حفظ' || t.includes('حفظ الغياب') || t.includes('حفظ ورصد') || (t.includes('حفظ') && t.length <= 20)) && el.offsetParent !== null;
        });
        if (saveBtn) saveBtn.click();
      }
    });

    setInterval(scanFrameStudents, 900);
    return;
  }

  // =========================================================================
  // 2. واجهة التطبيق الرئيسية (98% من الشاشة + حجب النوافذ القديمة + قفل التصغير)
  // =========================================================================
  if (window.smartAttendanceV20) return;
  window.smartAttendanceV20 = true;

  const LOCK_MIN_KEY = 'sa_v20_waiting_for_lesson';
  let activeStudentsList = [];
  let lastSignature = '';
  let attendanceClickAttempts = 0;
  let isMinimized = false;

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

  // حجب وإزالة أي نافذة قديمة مكررة فوراً بمجرد ظهورها في الصفحة
  function destroyDuplicateLegacyWindows() {
    Array.from(document.body.children).forEach(el => {
      if (el.id === 'sa-v20-app') return;
      const txt = el.innerText || '';
      if (txt.includes('أداة التحضير الذكي') || txt.includes('استيراد طلاب الفصل الحالي وحفظه')) {
        el.style.setProperty('display', 'none', 'important');
        el.remove();
      }
    });
  }

  // مراقب فوري لمنع ظهور أي نسخة قديمة في أي جزء من الثانية
  const antiDuplicateObserver = new MutationObserver(() => {
    destroyDuplicateLegacyWindows();
  });
  if (document.body) {
    antiDuplicateObserver.observe(document.body, { childList: true });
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
    if (ev.data && ev.data.type === 'SA_V20_STUDENTS' && Array.isArray(ev.data.students)) {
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
      try { f.contentWindow.postMessage({ type: 'SA_V20_SET_STATE', idx, present }, '*'); } catch (e) {}
    });
  }

  function setWindowMinimized(minimize) {
    const app = document.getElementById('sa-v20-app');
    const body = document.getElementById('sa-v20-body');
    const header = document.getElementById('sa-v20-header');
    const btn = document.getElementById('sa-min-toggle-btn');
    const pwaBtn = document.getElementById('sa-install-pwa-btn');
    if (!app || !body || !btn || !header) return;

    isMinimized = Boolean(minimize);
    if (isMinimized) {
      // شريط صغير جداً في أسفل الشاشة أثناء اختيار الحصة من الجدول
      body.style.display = 'none';
      if (pwaBtn) pwaBtn.style.display = 'none';
      header.style.padding = '8px 14px';
      app.style.top = 'auto';
      app.style.left = '12px';
      app.style.bottom = '12px';
      app.style.transform = 'none';
      app.style.width = '250px';
      app.style.height = 'auto';
      app.style.borderRadius = '14px';
      btn.textContent = '⛶';
      btn.title = 'تكبير التطبيق';
    } else {
      // وضع التطبيق الكامل: يغطي 98% عرضاً × 97% ارتفاعاً
      body.style.display = 'flex';
      if (pwaBtn) pwaBtn.style.display = 'inline-block';
      header.style.padding = '16px 24px';
      app.style.top = '50%';
      app.style.left = '50%';
      app.style.bottom = 'auto';
      app.style.transform = 'translate(-50%, -50%)';
      app.style.width = '98vw';
      app.style.height = '97vh';
      app.style.borderRadius = '18px';
      btn.textContent = '—';
      btn.title = 'تصغير إلى شريط سفلي';
    }
  }

  function buildAppUI() {
    destroyDuplicateLegacyWindows();
    if (document.getElementById('sa-v20-app')) return;
    if (location.pathname.toLowerCase().includes('login') || location.pathname.toLowerCase().includes('signin')) return;

    const app = document.createElement('div');
    app.id = 'sa-v20-app';
    app.style.cssText = `
      position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
      z-index: 2147483647; width: 98vw; height: 97vh;
      background: #f8fafc; border: 2.5px solid #0d9488; border-radius: 18px;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.38);
      font-family: 'Segoe UI', Tahoma, sans-serif; direction: rtl;
      display: flex; flex-direction: column; overflow: hidden;
    `;

    app.innerHTML = `
      <div id="sa-v20-header" style="background:linear-gradient(135deg,#0d9488,#0f766e);color:#fff;padding:16px 24px;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
        <div style="display:flex;align-items:center;gap:14px;">
          <div style="background:rgba(255,255,255,0.18);padding:8px;border-radius:14px;display:flex;">
            <svg width="36" height="36" viewBox="0 0 100 100" fill="#ffffff">
              <circle cx="50" cy="34" r="14"/><path d="M26 76c0-13 11-22 24-22s24 9 24 22z"/>
              <circle cx="23" cy="40" r="10" opacity="0.85"/><path d="M7 74c0-10 7-16 16-16 4 0 8 1 11 4-5 3-8 8-8 12H7z" opacity="0.85"/>
              <circle cx="77" cy="40" r="10" opacity="0.85"/><path d="M93 74c0-10-7-16-16-16-4 0-8 1-11 4 5 3 8 8 8 12h19z" opacity="0.85"/>
            </svg>
          </div>
          <div>
            <div style="font-weight:bold;font-size:21px;line-height:1.2;">أداة التحضير الذكي</div>
            <div style="font-size:13px;opacity:0.95;margin-top:2px;">تصميم: عبد الرحمن الثقفي</div>
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:10px;">
          <button id="sa-install-pwa-btn" type="button" style="background:rgba(255,255,255,0.2);color:#fff;border:1.5px solid rgba(255,255,255,0.55);padding:9px 15px;border-radius:11px;font-size:13.5px;font-weight:bold;cursor:pointer;">
            📲 إضافة للشاشة الرئيسية
          </button>
          <button id="sa-min-toggle-btn" type="button" title="تصغير إلى شريط سفلي" style="background:#ffffff;color:#0f766e;border:none;width:42px;height:42px;border-radius:11px;font-size:22px;font-weight:bold;cursor:pointer;display:flex;align-items:center;justify-content:center;">
            —
          </button>
        </div>
      </div>

      <div id="sa-v20-body" style="padding:18px 24px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:14px;">
        
        <button id="sa-go-schedule-btn" type="button" style="width:100%;background:linear-gradient(135deg,#0f766e,#115e59);color:#fff;border:none;padding:16px;border-radius:14px;font-weight:bold;font-size:18px;cursor:pointer;box-shadow:0 5px 16px rgba(15,118,110,0.3);">
          📅 فتح الجدول الدراسي والذهاب للحصة
        </button>

        <div style="background:#ffffff;border:2px solid #99f6e4;border-radius:16px;padding:16px;box-shadow:0 3px 10px rgba(0,0,0,0.04);">
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:12px;text-align:center;">
            <div style="background:#f0fdfa;padding:12px;border-radius:12px;">
              <div style="font-size:13px;color:#64748b;font-weight:bold;">الحصة</div>
              <div id="sa-disp-period" style="font-size:17px;color:#0f766e;font-weight:bold;margin-top:4px;">—</div>
            </div>
            <div style="background:#f0fdfa;padding:12px;border-radius:12px;">
              <div style="font-size:13px;color:#64748b;font-weight:bold;">المرحلة والمادة</div>
              <div id="sa-disp-subject" style="font-size:17px;color:#0f766e;font-weight:bold;margin-top:4px;">—</div>
            </div>
            <div style="background:#f0fdfa;padding:12px;border-radius:12px;">
              <div style="font-size:13px;color:#64748b;font-weight:bold;">الصف ورمز الفصل</div>
              <div id="sa-disp-section" style="font-size:17px;color:#0f766e;font-weight:bold;margin-top:4px;">—</div>
            </div>
            <div style="background:#f0fdfa;padding:12px;border-radius:12px;">
              <div style="font-size:13px;color:#64748b;font-weight:bold;">عدد الطلاب</div>
              <div id="sa-disp-count" style="font-size:17px;color:#0f766e;font-weight:bold;margin-top:4px;">0 طالب</div>
            </div>
          </div>

          <div id="sa-auto-status" style="margin-top:12px;text-align:center;font-size:15px;font-weight:bold;color:#065f46;">
            اضغط على «فتح الجدول الدراسي والذهاب للحصة»؛ وستتصغر الأداة حتى تختار الحصة ثم تعود تلقائياً بالطلاب.
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div style="background:#ecfdf5;border:2px solid #6ee7b7;color:#065f46;padding:12px;border-radius:14px;text-align:center;font-size:18px;font-weight:bold;">
            ✅ الحاضرون: <span id="sa-present-num">0</span>
          </div>
          <div style="background:#fef2f2;border:2px solid #fca5a5;color:#991b1b;padding:12px;border-radius:14px;text-align:center;font-size:18px;font-weight:bold;">
            ❌ الغائبون: <span id="sa-absent-num">0</span>
          </div>
        </div>

        <div id="sa-students-list-box" style="flex:1;min-height:240px;overflow-y:auto;background:#ffffff;border:2px solid #cbd5e1;border-radius:16px;padding:12px;">
          <div style="text-align:center;color:#64748b;padding:42px 20px;font-size:17px;line-height:1.9;">
            بمجرد اختيار الحصة من الجدول الدراسي:<br>
            ستُفتح قائمة الحضور تلقائياً وتُستورد أسماء الطلاب هنا بعبارة (<b>✅ حاضر</b>)؛<br>
            أزل علامة الصح من بجانب الطالب الغائب فقط ثم اضغط زر الحفظ بالأسفل.
          </div>
        </div>

        <button id="sa-save-madrasati-btn" type="button" style="width:100%;background:#0d9488;color:#fff;border:none;padding:17px;border-radius:14px;font-weight:bold;font-size:18px;cursor:pointer;box-shadow:0 6px 18px rgba(13,148,136,0.32);">
          💾 حفظ الغياب في منصة مدرستي الآن
        </button>

        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;">
          <button id="sa-pr-all" type="button" style="background:#ffffff;border:2px solid #cbd5e1;color:#1e293b;padding:11px;border-radius:12px;font-weight:bold;font-size:14px;cursor:pointer;">🖨️ الكشف كاملاً</button>
          <button id="sa-pr-pres" type="button" style="background:#ecfdf5;border:2px solid #a7f3d0;color:#065f46;padding:11px;border-radius:12px;font-weight:bold;font-size:14px;cursor:pointer;">✅ الحاضرون فقط</button>
          <button id="sa-pr-abs" type="button" style="background:#fef2f2;border:2px solid #fecaca;color:#991b1b;padding:11px;border-radius:12px;font-weight:bold;font-size:14px;cursor:pointer;">❌ الغائبون فقط</button>
        </div>
      </div>
    `;

    document.body.appendChild(app);

    // إذا كان المعلم في وضع انتظار اختيار الحصة، تظل الأداة مصغّرة فور تحميل الصفحة
    if (sessionStorage.getItem(LOCK_MIN_KEY) === '1') {
      setWindowMinimized(true);
    }

    document.getElementById('sa-min-toggle-btn').onclick = (e) => {
      e.stopPropagation();
      const nextState = !isMinimized;
      if (!nextState) sessionStorage.removeItem(LOCK_MIN_KEY);
      setWindowMinimized(nextState);
    };

    document.getElementById('sa-install-pwa-btn').onclick = () => {
      alert(
        'لإضافة أداة التحضير الذكي إلى الشاشة الرئيسية في جوالك كتطبيق مستقل:\n\n' +
        '• على أندرويد (متصفح Kiwi أو Chrome): اضغط على النقاط الثلاث (⋮) في أعلى المتصفح ← اختر "الإضافة إلى الشاشة الرئيسية" (Add to Home screen).\n' +
        '• على آيفون (Safari): اضغط على زر المشاركة (مربع يخرج منه سهم) ← اختر "إضافة إلى الصفحة الرئيسية".'
      );
    };

    document.getElementById('sa-go-schedule-btn').onclick = () => {
      // تفعيل قفل التصغير: تظل مصغّرة طوال التصفح حتى يتم اختيار حصة فعلية
      sessionStorage.setItem(LOCK_MIN_KEY, '1');
      setWindowMinimized(true);

      // البحث عن رابط "الجدول الدراسي" الفعلي الموجود في قائمة منصة مدرستي للمدرسة الحالية
      const scheduleLink = Array.from(document.querySelectorAll('a[href]')).find(a => {
        if (a.closest('#sa-v20-app')) return false;
        const txt = (a.innerText || '').trim();
        const href = (a.getAttribute('href') || '').toLowerCase();
        return txt === 'الجدول الدراسي' || txt.includes('الجدول الدراسي') || href.includes('schedule');
      });

      if (scheduleLink) {
        scheduleLink.click();
      } else {
        // العودة للرئيسية لفتح القائمة الجانبية إذا لم يكن الرابط ظاهراً
        window.location.href = 'https://schools.madrasati.sa/Home/Index';
      }
    };

    document.getElementById('sa-save-madrasati-btn').onclick = commitAttendanceToMadrasati;
    document.getElementById('sa-pr-all').onclick = () => printSheet('all');
    document.getElementById('sa-pr-pres').onclick = () => printSheet('present');
    document.getElementById('sa-pr-abs').onclick = () => printSheet('absent');
  }

  function runZeroTouchAutomation() {
    destroyDuplicateLegacyWindows();

    const hrefLower = location.href.toLowerCase();
    const pageText = document.body.innerText || '';
    const isSchedulePage = hrefLower.includes('schedule');

    // اكتشاف الدخول الفعلي لصفحة الحصة (إدارة الحصص أو وجود زر الحضور والتحفيز)
    const isActualLessonPage = !isSchedulePage && !hrefLower.includes('notpermitted') && (
      pageText.includes('الحضور والتحفيز') ||
      pageText.includes('إدارة الحصص') ||
      /الحصة\s+(الأولى|الثانية|الثالثة|الرابعة|الخامسة|السادسة|السابعة|الثامنة)/.test(pageText)
    );

    if (isSchedulePage) {
      // في الجدول الدراسي: تبقى مصغّرة دائماً
      if (!isMinimized) setWindowMinimized(true);
    } else if (isActualLessonPage) {
      // بمجرد اختيار الحصة والدخول لصفحتها: نفك قفل التصغير ونكبر الأداة لـ 98% فوراً!
      if (sessionStorage.getItem(LOCK_MIN_KEY) === '1') {
        sessionStorage.removeItem(LOCK_MIN_KEY);
        setWindowMinimized(false);
      }
    }

    // تحديث بيانات الحصة والصف والفصل والمادة تلقائياً
    const meta = readLiveLessonFromPage();
    if (document.getElementById('sa-disp-period')) {
      document.getElementById('sa-disp-period').textContent = meta.periodName;
      document.getElementById('sa-disp-subject').textContent = `${meta.stage} • ${meta.subject}`;
      document.getElementById('sa-disp-section').textContent = meta.gradeName ? `${meta.gradeName} (${meta.sectionCode})` : `فصل (${meta.sectionCode})`;
    }

    // اكتشاف زر الحضور والتحفيز والضغط عليه تلقائياً حتى يظهر جدول الطلاب
    if (isActualLessonPage && activeStudentsList.length === 0 && attendanceClickAttempts < 6) {
      const openBtn = Array.from(document.querySelectorAll('button, a')).find(el => {
        if (el.closest('#sa-v20-app')) return false;
        const txt = (el.innerText || '').trim();
        return (txt.includes('الحضور والتحفيز') || txt.includes('رصد الغياب')) && el.offsetParent !== null;
      });
      if (openBtn) {
        attendanceClickAttempts++;
        openBtn.click();
      }
    }

    // استخراج الطلاب من الصفحة أو من أي إطار فرعي
    const docsToScan = [document];
    document.querySelectorAll('iframe').forEach(f => {
      try { if (f.contentDocument && f.contentDocument.body) docsToScan.push(f.contentDocument); } catch (e) {}
    });

    let foundRows = [];
    for (const d of docsToScan) {
      const candidateRows = Array.from(d.querySelectorAll('table tbody tr, table tr, .row, .list-group-item')).filter(el => {
        if (el.closest('#sa-v20-app')) return false;
        const btns = Array.from(el.querySelectorAll('button, a, input[type="radio"]'));
        return btns.some(b => (b.innerText || b.value || '').trim() === 'حاضر') &&
               btns.some(b => (b.innerText || b.value || '').trim() === 'غائب');
      });

      for (const row of candidateRows) {
        const cleanName = extractCleanName(row);
        if (!cleanName) continue;

        const controls = Array.from(row.querySelectorAll('button, a, input[type="radio"]'));
        const presentBtn = controls.find(c => (c.innerText || c.value || '').trim() === 'حاضر');
        const absentBtn = controls.find(c => (c.innerText || c.value || '').trim() === 'غائب');

        if (!foundRows.some(item => item.name === cleanName)) {
          foundRows.push({
            name: cleanName,
            present: true,
            fromFrame: false,
            presentBtn: presentBtn || null,
            absentBtn: absentBtn || null,
            rowEl: row
          });
        }
      }
    }

    if (foundRows.length >= 1) {
      const sig = foundRows.map(r => r.name).join('|');
      if (sig === lastSignature) return;
      lastSignature = sig;

      foundRows.forEach(st => {
        if (st.rowEl) st.rowEl.style.backgroundColor = '#ecfdf5';
        if (st.presentBtn) st.presentBtn.click();
      });

      populateStudentsAutomatically(foundRows);
    }
  }

  function populateStudentsAutomatically(studentsArray) {
    activeStudentsList = studentsArray;
    sessionStorage.removeItem(LOCK_MIN_KEY);
    if (isMinimized) setWindowMinimized(false);

    if (document.getElementById('sa-disp-count')) {
      document.getElementById('sa-disp-count').textContent = `${activeStudentsList.length} طالب`;
    }
    const statusEl = document.getElementById('sa-auto-status');
    if (statusEl) {
      statusEl.style.color = '#065f46';
      statusEl.textContent = `✅ تم استيراد (${activeStudentsList.length}) طالب وتحضيرهم آلياً — استبعد الغائب فقط ثم اضغط حفظ`;
    }
    renderStudentsCards();
  }

  function setStudentState(stObj, isPresent) {
    if (stObj.fromFrame) {
      broadcastFrameState(stObj.frameIdx, isPresent);
      return;
    }
    if (stObj.rowEl) stObj.rowEl.style.backgroundColor = isPresent ? '#ecfdf5' : '#fef2f2';
    if (isPresent && stObj.presentBtn) stObj.presentBtn.click();
    if (!isPresent && stObj.absentBtn) stObj.absentBtn.click();
  }

  function renderStudentsCards() {
    const box = document.getElementById('sa-students-list-box');
    if (!box || activeStudentsList.length === 0) return;

    box.innerHTML = activeStudentsList.map((st, idx) => `
      <div class="sa-v20-student-card" data-i="${idx}" style="display:flex;justify-content:space-between;align-items:center;padding:14px 16px;margin-bottom:9px;border-radius:13px;background:${st.present ? '#ecfdf5' : '#fef2f2'};border:2px solid ${st.present ? '#6ee7b7' : '#fca5a5'};cursor:pointer;">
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

    box.querySelectorAll('.sa-v20-student-card').forEach(card => {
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
      alert('الرجاء اختيار الحصة من الجدول الدراسي أولاً ليظهر الطلاب.');
      return;
    }

    activeStudentsList.forEach(st => setStudentState(st, st.present));

    document.querySelectorAll('iframe').forEach(f => {
      try { f.contentWindow.postMessage({ type: 'SA_V20_SAVE' }, '*'); } catch (e) {}
    });

    const docsToScan = [document];
    document.querySelectorAll('iframe').forEach(f => {
      try { if (f.contentDocument && f.contentDocument.body) docsToScan.push(f.contentDocument); } catch (e) {}
    });

    let saveBtn = null;
    for (const d of docsToScan) {
      saveBtn = Array.from(d.querySelectorAll('button, input[type="submit"], a.btn')).find(el => {
        if (el.closest('#sa-v20-app')) return false;
        const txt = (el.innerText || el.value || '').trim();
        return (txt === 'حفظ' || txt.includes('حفظ الغياب') || txt.includes('حفظ ورصد') || (txt.includes('حفظ') && txt.length <= 20)) && el.offsetParent !== null;
      });
      if (saveBtn) break;
    }

    if (saveBtn) {
      const statusEl = document.getElementById('sa-auto-status');
      if (statusEl) {
        statusEl.style.color = '#065f46';
        statusEl.textContent = '⏳ جاري حفظ الغياب رسمياً في منصة مدرستي...';
      }
      setTimeout(() => saveBtn.click(), 250);
    } else {
      alert('تم ضبط حالات الحضور والغياب لجميع الطلاب بنجاح!');
    }
  }

  function printSheet(mode) {
    if (activeStudentsList.length === 0) return alert('لا توجد قائمة طلاب للطباعة حالياً.');
    const titles = { all: 'كشف الحضور والغياب الكامل', present: 'كشف الطلاب الحاضرين فقط', absent: 'كشف الطلاب الغائبين فقط' };
    const filtered = activeStudentsList.filter(s => mode === 'present' ? s.present : mode === 'absent' ? !s.present : true);
    const period = document.getElementById('sa-disp-period')?.textContent || '';
    const subj = document.getElementById('sa-disp-subject')?.textContent || '';
    const section = document.getElementById('sa-disp-section')?.textContent || '';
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
          <b>${period}</b>  |  <b>${subj}</b>  |  <b>${section}</b><br>
          التاريخ: ${today}  |  العدد: (${filtered.length}) طالب
        </div>
        <table><thead><tr><th style="width:50px;">م</th><th>اسم الطالب</th><th style="width:120px;">الحالة</th></tr></thead>
        <tbody>${filtered.map((s, i) => `<tr><td>${i + 1}</td><td>${s.name}</td><td>${s.present ? 'حاضر' : 'غائب'}</td></tr>`).join('')}</tbody></table>
        <div class="sig">أداة التحضير الذكي — تصميم: عبد الرحمن الثقفي</div>
        <script>window.onload=function(){window.print();};<\/script>
      </body></html>
    `);
    w.document.close();
  }

  window.addEventListener('load', buildAppUI);
  setInterval(() => {
    buildAppUI();
    runZeroTouchAutomation();
  }, 900);
})();
