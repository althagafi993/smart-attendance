// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      21.0
// @description  تسلسل حالات ذكي: أيقونة عائمة صغيرة عند الدخول وقبل اختيار المدرسة، تكبير تلقائي بعد اختيار المدرسة للذهاب للجدول، تصغير تلقائي في الجدول لاختيار الحصة، وتكبير تلقائي بعد اختيار الحصة مع استيراد رقم الحصة واسمها والمادة والصف والفصل والطلاب وتحضيرهم. تصميم: عبد الرحمن الثقفي.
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
    if (window.saFrameAgentV21) return;
    window.saFrameAgentV21 = true;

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
        window.top.postMessage({ type: 'SA_V21_STUDENTS', students: list }, '*');
      }
    }

    window.addEventListener('message', (ev) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'SA_V21_SET_STATE') {
        const row = document.querySelector(`[data-sa-idx="${ev.data.idx}"]`);
        if (row) {
          const targetWord = ev.data.present ? 'حاضر' : 'غائب';
          const btn = Array.from(row.querySelectorAll('button, a, input[type="radio"]'))
            .find(b => (b.innerText || b.value || '').trim() === targetWord);
          if (btn) btn.click();
          row.style.backgroundColor = ev.data.present ? '#ecfdf5' : '#fef2f2';
        }
      } else if (ev.data.type === 'SA_V21_SAVE') {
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
  // 2. واجهة التطبيق الرئيسية (آلة الحالات الخمس للتنقل السلس)
  // =========================================================================
  if (window.smartAttendanceV21) return;
  window.smartAttendanceV21 = true;

  const SCHOOL_SELECTED_KEY = 'sa_v21_school_selected';
  const WAITING_LESSON_KEY = 'sa_v21_waiting_lesson';

  let activeStudentsList = [];
  let lastSignature = '';
  let attendanceClickAttempts = 0;
  let currentUiMode = ''; // 'bubble' | 'bar' | 'full'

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

  // حجب أي نافذة مكررة قديمة فوراً
  function destroyDuplicateLegacyWindows() {
    Array.from(document.body.children).forEach(el => {
      if (el.id === 'sa-v21-app') return;
      const txt = el.innerText || '';
      if (txt.includes('أداة التحضير الذكي') || txt.includes('استيراد طلاب الفصل الحالي وحفظه')) {
        el.style.setProperty('display', 'none', 'important');
        el.remove();
      }
    });
  }

  new MutationObserver(() => destroyDuplicateLegacyWindows())
    .observe(document.documentElement, { childList: true, subtree: true });

  // مراقبة اختيار المدرسة/المرحلة من قبل المعلم في صفحة اختيار المدارس
  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!target || target.closest('#sa-v21-app')) return;
    const clickable = target.closest('a, button, .card, [onclick]');
    if (!clickable) return;

    const txt = (clickable.innerText || '').trim();
    const href = (clickable.getAttribute('href') || '').toLowerCase();
    // إذا ضغط المعلم على بطاقة مدرسة (ابتدائية / متوسطة / ثانوية / مدرسة)
    if (
      (txt.includes('ابتدائية') || txt.includes('متوسطة') || txt.includes('ثانوية') || txt.includes('مدرسة') || href.includes('selectschool') || href.includes('changeschool')) &&
      !txt.includes('الجدول الدراسي')
    ) {
      sessionStorage.setItem(SCHOOL_SELECTED_KEY, '1');
      sessionStorage.removeItem(WAITING_LESSON_KEY);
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

  // استخراج رقم الحصة واسم الحصة واسم المادة والصف ورمز الفصل بدقة من صفحة الحصة
  function readLiveLessonFromPage() {
    const visibleText = document.body.innerText || '';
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

    let periodNumber = '—';
    let lessonAndGradeLine = '';

    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^الحصة\s+(الأولى|الثانية|الثالثة|الرابعة|الخامسة|السادسة|السابعة|الثامنة)$/);
      if (m) {
        periodNumber = periodMap[m[1]] || m[1];
        if (lines[i + 1]) lessonAndGradeLine = lines[i + 1];
        break;
      }
    }

    const searchTarget = lessonAndGradeLine || visibleText;
    const gradeMatch = searchTarget.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)?/);

    const gradeName = gradeMatch ? gradeMatch[1].trim() : '—';
    const sectionCode = (gradeMatch && gradeMatch[2] && !['ص', 'م', 'من', 'إلى'].includes(gradeMatch[2])) ? gradeMatch[2].trim() : '1';

    let lessonName = '—';
    if (lessonAndGradeLine) {
      lessonName = gradeMatch ? lessonAndGradeLine.replace(gradeMatch[0], '').trim() : lessonAndGradeLine.trim();
    }

    const subjectName = ALL_SAUDI_SUBJECTS.find(s => searchTarget.includes(s)) || (lessonName !== '—' ? lessonName : '—');

    return {
      periodNumber,
      lessonName: lessonName || '—',
      subjectName,
      gradeName,
      sectionCode
    };
  }

  window.addEventListener('message', (ev) => {
    if (ev.data && ev.data.type === 'SA_V21_STUDENTS' && Array.isArray(ev.data.students)) {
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
      try { f.contentWindow.postMessage({ type: 'SA_V21_SET_STATE', idx, present }, '*'); } catch (e) {}
    });
  }

  // تطبيق وضع العرض المناسب:
  // 'bubble' = أيقونة عائمة صغيرة جداً في أسفل الشاشة (قبل اختيار المدرسة)
  // 'bar'    = شريط سفلي صغير جداً (أثناء تصفح الجدول الدراسي لاختيار الحصة)
  // 'full'   = واجهة التطبيق الكاملة 98% (بعد اختيار المدرسة، وبعد اختيار الحصة)
  function applyUiMode(mode) {
    const app = document.getElementById('sa-v21-app');
    const bubble = document.getElementById('sa-v21-bubble');
    const fullWrap = document.getElementById('sa-v21-full-wrap');
    const body = document.getElementById('sa-v21-body');
    const header = document.getElementById('sa-v21-header');
    const btn = document.getElementById('sa-min-toggle-btn');
    const pwaBtn = document.getElementById('sa-install-pwa-btn');
    if (!app || !bubble || !fullWrap) return;

    currentUiMode = mode;

    if (mode === 'bubble') {
      // 1. شكل أيقوني عائم صغير في أسفل الشاشة (أثناء الدخول واختيار المدرسة)
      fullWrap.style.display = 'none';
      bubble.style.display = 'flex';
      app.style.top = 'auto';
      app.style.left = '16px';
      app.style.bottom = '16px';
      app.style.transform = 'none';
      app.style.width = '58px';
      app.style.height = '58px';
      app.style.borderRadius = '50%';
      app.style.background = 'linear-gradient(135deg,#0d9488,#0f766e)';
      app.style.border = '2.5px solid #ffffff';
    } else if (mode === 'bar') {
      // 2. شريط سفلي صغير جداً في الجدول الدراسي لاختيار الحصة بوضوح
      bubble.style.display = 'none';
      fullWrap.style.display = 'flex';
      body.style.display = 'none';
      if (pwaBtn) pwaBtn.style.display = 'none';
      header.style.padding = '8px 14px';
      app.style.top = 'auto';
      app.style.left = '12px';
      app.style.bottom = '12px';
      app.style.transform = 'none';
      app.style.width = '245px';
      app.style.height = 'auto';
      app.style.borderRadius = '14px';
      app.style.background = '#f8fafc';
      app.style.border = '2px solid #0d9488';
      btn.textContent = '⛶';
      btn.title = 'تكبير التطبيق';
    } else {
      // 3. وضع التطبيق الكامل (98% من الشاشة) بعد اختيار المدرسة وبعد اختيار الحصة
      bubble.style.display = 'none';
      fullWrap.style.display = 'flex';
      body.style.display = 'flex';
      if (pwaBtn) pwaBtn.style.display = 'inline-block';
      header.style.padding = '15px 22px';
      app.style.top = '50%';
      app.style.left = '50%';
      app.style.bottom = 'auto';
      app.style.transform = 'translate(-50%, -50%)';
      app.style.width = '98vw';
      app.style.height = '97vh';
      app.style.borderRadius = '18px';
      app.style.background = '#f8fafc';
      app.style.border = '2.5px solid #0d9488';
      btn.textContent = '—';
      btn.title = 'تصغير الأداة';
    }
  }

  function buildAppUI() {
    destroyDuplicateLegacyWindows();
    if (document.getElementById('sa-v21-app')) return;

    const app = document.createElement('div');
    app.id = 'sa-v21-app';
    app.style.cssText = `
      position: fixed; bottom: 16px; left: 16px; z-index: 2147483647;
      width: 58px; height: 58px; border-radius: 50%;
      background: linear-gradient(135deg,#0d9488,#0f766e);
      border: 2.5px solid #ffffff; box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
      font-family: 'Segoe UI', Tahoma, sans-serif; direction: rtl;
      display: flex; flex-direction: column; overflow: hidden;
    `;

    app.innerHTML = `
      <!-- الوضع 1: الأيقونة العائمة الصغيرة أسفل الشاشة -->
      <div id="sa-v21-bubble" title="أداة التحضير الذكي - اضغط للفتح" style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;cursor:pointer;">
        <svg width="32" height="32" viewBox="0 0 100 100" fill="#ffffff">
          <circle cx="50" cy="34" r="14"/><path d="M26 76c0-13 11-22 24-22s24 9 24 22z"/>
          <circle cx="23" cy="40" r="10" opacity="0.85"/><path d="M7 74c0-10 7-16 16-16 4 0 8 1 11 4-5 3-8 8-8 12H7z" opacity="0.85"/>
          <circle cx="77" cy="40" r="10" opacity="0.85"/><path d="M93 74c0-10-7-16-16-16-4 0-8 1-11 4 5 3 8 8 8 12h19z" opacity="0.85"/>
        </svg>
      </div>

      <!-- الوضع 2 و 3: التطبيق الكامل والشريط المصغر -->
      <div id="sa-v21-full-wrap" style="display:none;flex-direction:column;width:100%;height:100%;">
        <div id="sa-v21-header" style="background:linear-gradient(135deg,#0d9488,#0f766e);color:#fff;padding:15px 22px;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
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
            <button id="sa-min-toggle-btn" type="button" title="تصغير الأداة" style="background:#ffffff;color:#0f766e;border:none;width:40px;height:40px;border-radius:10px;font-size:21px;font-weight:bold;cursor:pointer;display:flex;align-items:center;justify-content:center;">
              —
            </button>
          </div>
        </div>

        <div id="sa-v21-body" style="padding:16px 22px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:12px;">
          
          <button id="sa-go-schedule-btn" type="button" style="width:100%;background:linear-gradient(135deg,#0f766e,#115e59);color:#fff;border:none;padding:15px;border-radius:13px;font-weight:bold;font-size:18px;cursor:pointer;box-shadow:0 5px 15px rgba(15,118,110,0.3);">
            📅 الذهاب إلى الجدول المدرسي لاختيار الحصة
          </button>

          <!-- بطاقة معلومات الحصة الستة (رقم الحصة، اسم الحصة، المادة، الصف، الفصل، عدد الطلاب) -->
          <div style="background:#ffffff;border:2px solid #99f6e4;border-radius:15px;padding:14px;box-shadow:0 3px 10px rgba(0,0,0,0.04);">
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(150px, 1fr));gap:10px;text-align:center;">
              <div style="background:#f0fdfa;padding:10px;border-radius:11px;">
                <div style="font-size:12px;color:#64748b;font-weight:bold;">رقم الحصة</div>
                <div id="sa-disp-pnum" style="font-size:16px;color:#0f766e;font-weight:bold;margin-top:3px;">—</div>
              </div>
              <div style="background:#f0fdfa;padding:10px;border-radius:11px;">
                <div style="font-size:12px;color:#64748b;font-weight:bold;">اسم الحصة / الدرس</div>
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
                <div style="font-size:12px;color:#64748b;font-weight:bold;">الطلاب</div>
                <div id="sa-disp-count" style="font-size:16px;color:#0f766e;font-weight:bold;margin-top:3px;">0 طالب</div>
              </div>
            </div>

            <div id="sa-auto-status" style="margin-top:10px;text-align:center;font-size:14.5px;font-weight:bold;color:#065f46;">
              اضغط «الذهاب إلى الجدول المدرسي»؛ وستتصغر الأداة حتى تختار الحصة ثم تعود تلقائياً بكافة البيانات والطلاب.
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
              ستظهر هنا قائمة طلاب الحصة تلقائياً بعبارة (<b>✅ حاضر</b>)؛<br>
              فقط أزل علامة الصح من بجانب الطالب الغائب ثم اضغط حفظ الغياب.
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

    document.body.appendChild(app);

    // النقر على الأيقونة العائمة الصغيرة يفتح الواجهة الكبرى عند الرغبة
    document.getElementById('sa-v21-bubble').onclick = () => {
      sessionStorage.setItem(SCHOOL_SELECTED_KEY, '1');
      applyUiMode('full');
    };

    document.getElementById('sa-min-toggle-btn').onclick = (e) => {
      e.stopPropagation();
      if (currentUiMode === 'full') {
        applyUiMode('bar');
      } else {
        sessionStorage.removeItem(WAITING_LESSON_KEY);
        applyUiMode('full');
      }
    };

    document.getElementById('sa-install-pwa-btn').onclick = () => {
      alert(
        'لإضافة أداة التحضير الذكي إلى الشاشة الرئيسية في جوالك كتطبيق مستقل:\n\n' +
        '• على أندرويد (متصفح Kiwi أو Chrome): اضغط على النقاط الثلاث (⋮) في أعلى المتصفح ← اختر "الإضافة إلى الشاشة الرئيسية" (Add to Home screen).\n' +
        '• على آيفون (Safari): اضغط على زر المشاركة (مربع يخرج منه سهم) ← اختر "إضافة إلى الصفحة الرئيسية".'
      );
    };

    document.getElementById('sa-go-schedule-btn').onclick = () => {
      sessionStorage.setItem(WAITING_LESSON_KEY, '1');
      applyUiMode('bar');

      const scheduleLink = Array.from(document.querySelectorAll('a[href]')).find(a => {
        if (a.closest('#sa-v21-app')) return false;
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

    evaluateCurrentStageAndMode();
  }

  // تحديد المرحلة الحالية في رحلة المعلم وتطبيق حجم الأداة المناسب تلقائياً
  function evaluateCurrentStageAndMode() {
    destroyDuplicateLegacyWindows();

    const hrefLower = location.href.toLowerCase();
    const pageText = document.body.innerText || '';

    // 1) صفحة تسجيل الدخول أو صفحة قائمة المدارس لاختيار المدرسة/المرحلة
    const isLoginOrSchoolPicker =
      hrefLower.includes('login') ||
      hrefLower.includes('signin') ||
      hrefLower.includes('selectschool') ||
      (pageText.includes('اختر المدرسة') && !pageText.includes('الجدول الدراسي'));

    // 2) صفحة الجدول الدراسي
    const isSchedulePage = hrefLower.includes('schedule');

    // 3) صفحة الحصة الفعلية (بعد اختيار الحصة من الجدول)
    const isActualLessonPage = !isSchedulePage && !isLoginOrSchoolPicker && (
      pageText.includes('الحضور والتحفيز') ||
      pageText.includes('إدارة الحصص') ||
      /الحصة\s+(الأولى|الثانية|الثالثة|الرابعة|الخامسة|السادسة|السابعة|الثامنة)/.test(pageText)
    );

    // 4) التحقق هل تم اختيار المدرسة (وجود قائمة المدرسة الجانبية ورابط الجدول الدراسي)
    const hasSchoolDashboard = !isLoginOrSchoolPicker && (
      sessionStorage.getItem(SCHOOL_SELECTED_KEY) === '1' ||
      pageText.includes('الجدول الدراسي') ||
      pageText.includes('المقررات والمصادر')
    );

    if (isLoginOrSchoolPicker || !hasSchoolDashboard) {
      // قبل اختيار المدرسة: أيقونة عائمة صغيرة جداً أسفل الشاشة فقط
      if (currentUiMode !== 'bubble') applyUiMode('bubble');
    } else if (isSchedulePage || sessionStorage.getItem(WAITING_LESSON_KEY) === '1') {
      if (isActualLessonPage) {
        // وصلنا لصفحة الحصة! نفك قفل الانتظار ونكبر الأداة فوراً لـ 98%
        sessionStorage.removeItem(WAITING_LESSON_KEY);
        if (currentUiMode !== 'full') applyUiMode('full');
      } else {
        // لا زلنا في الجدول الدراسي نختار الحصة -> تبقى مصغّرة كشريط سفلي
        if (currentUiMode !== 'bar') applyUiMode('bar');
      }
    } else {
      // بعد اختيار المدرسة (في لوحة المدرسة الرئيسية) أو داخل الحصة -> تكبير كامل 98%
      if (currentUiMode !== 'full') applyUiMode('full');
    }

    // تحديث بطاقة بيانات الحصة الستة من الصفحة المفتوحة
    const meta = readLiveLessonFromPage();
    if (document.getElementById('sa-disp-pnum')) {
      document.getElementById('sa-disp-pnum').textContent = meta.periodNumber;
      document.getElementById('sa-disp-lname').textContent = meta.lessonName;
      document.getElementById('sa-disp-subj').textContent = meta.subjectName;
      document.getElementById('sa-disp-grade').textContent = meta.gradeName;
      document.getElementById('sa-disp-sec').textContent = meta.sectionCode;
    }

    // الضغط التلقائي على زر "الحضور والتحفيز" داخل صفحة الحصة لجلب الطلاب فوراً
    if (isActualLessonPage && activeStudentsList.length === 0 && attendanceClickAttempts < 6) {
      const openBtn = Array.from(document.querySelectorAll('button, a')).find(el => {
        if (el.closest('#sa-v21-app')) return false;
        const txt = (el.innerText || '').trim();
        return (txt.includes('الحضور والتحفيز') || txt.includes('رصد الغياب')) && el.offsetParent !== null;
      });
      if (openBtn) {
        attendanceClickAttempts++;
        openBtn.click();
      }
    }

    // استخراج الطلاب من الصفحة أو الإطار الفرعي
    const docsToScan = [document];
    document.querySelectorAll('iframe').forEach(f => {
      try { if (f.contentDocument && f.contentDocument.body) docsToScan.push(f.contentDocument); } catch (e) {}
    });

    let foundRows = [];
    for (const d of docsToScan) {
      const candidateRows = Array.from(d.querySelectorAll('table tbody tr, table tr, .row, .list-group-item')).filter(el => {
        if (el.closest('#sa-v21-app')) return false;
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
    sessionStorage.removeItem(WAITING_LESSON_KEY);
    if (currentUiMode !== 'full') applyUiMode('full');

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
      <div class="sa-v21-student-card" data-i="${idx}" style="display:flex;justify-content:space-between;align-items:center;padding:14px 16px;margin-bottom:9px;border-radius:13px;background:${st.present ? '#ecfdf5' : '#fef2f2'};border:2px solid ${st.present ? '#6ee7b7' : '#fca5a5'};cursor:pointer;">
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

    box.querySelectorAll('.sa-v21-student-card').forEach(card => {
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
      try { f.contentWindow.postMessage({ type: 'SA_V21_SAVE' }, '*'); } catch (e) {}
    });

    const docsToScan = [document];
    document.querySelectorAll('iframe').forEach(f => {
      try { if (f.contentDocument && f.contentDocument.body) docsToScan.push(f.contentDocument); } catch (e) {}
    });

    let saveBtn = null;
    for (const d of docsToScan) {
      saveBtn = Array.from(d.querySelectorAll('button, input[type="submit"], a.btn')).find(el => {
        if (el.closest('#sa-v21-app')) return false;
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

  window.addEventListener('load', buildAppUI);
  setInterval(() => {
    buildAppUI();
    evaluateCurrentStageAndMode();
  }, 850);
})();
