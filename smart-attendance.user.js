// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      16.0
// @description  الضغط التلقائي على زر (الحضور والتحفيز)، القراءة الدقيقة لسطر الحصة والصف والشعبة، واستيراد الطلاب وتحقيق التزامن الفعلي مع أزرار حاضر/غائب في منصة مدرستي. تصميم: عبد الرحمن الثقفي.
// @author       عبد الرحمن الثقفي
// @match        https://*.madrasati.sa/*
// @allFrames    true
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const IS_TOP = (window.top === window.self);

  // =========================================================================
  // الجزء الأول: يعمل داخل الإطارات الفرعية (iframes) إن وُجدت لالتقاط الطلاب وتنفيذ النقرات
  // =========================================================================
  if (!IS_TOP) {
    if (window.saFrameAgentV16) return;
    window.saFrameAgentV16 = true;

    function scanFrameStudents() {
      const rows = Array.from(document.querySelectorAll('table tbody tr, table tr, .row')).filter(r => {
        const btns = Array.from(r.querySelectorAll('button, a, input[type="radio"]'));
        return btns.some(b => (b.innerText || b.value || '').trim() === 'حاضر') &&
               btns.some(b => (b.innerText || b.value || '').trim() === 'غائب');
      });

      const list = [];
      rows.forEach((r, idx) => {
        r.setAttribute('data-sa-idx', String(idx));
        const name = extractNameFromElement(r);
        if (name) list.push({ idx, name });
      });

      if (list.length > 0) {
        window.top.postMessage({ type: 'SA_V16_STUDENTS', students: list }, '*');
      }
    }

    window.addEventListener('message', (ev) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'SA_V16_SET_STATE') {
        const row = document.querySelector(`[data-sa-idx="${ev.data.idx}"]`);
        if (row) {
          const targetWord = ev.data.present ? 'حاضر' : 'غائب';
          const btn = Array.from(row.querySelectorAll('button, a, input[type="radio"]'))
            .find(b => (b.innerText || b.value || '').trim() === targetWord);
          if (btn) btn.click();
          row.style.backgroundColor = ev.data.present ? '#ecfdf5' : '#fef2f2';
        }
      } else if (ev.data.type === 'SA_V16_SAVE') {
        const saveBtn = Array.from(document.querySelectorAll('button, input[type="submit"], a.btn')).find(el => {
          const t = (el.innerText || el.value || '').trim();
          return (t === 'حفظ' || t.includes('حفظ الغياب') || t.includes('حفظ ورصد') || (t.includes('حفظ') && t.length <= 20)) && el.offsetParent !== null;
        });
        if (saveBtn) saveBtn.click();
      } else if (ev.data.type === 'SA_V16_RESCAN') {
        scanFrameStudents();
      }
    });

    setInterval(scanFrameStudents, 1200);
    return;
  }

  // =========================================================================
  // الجزء الثاني: الواجهة الرئيسية والتحكم الذكي في الصفحة الرئيسية
  // =========================================================================
  if (window.smartAttendanceV16) return;
  window.smartAttendanceV16 = true;

  const STORAGE_KEY = 'madrasati_smart_db_v16';
  let smartDB = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{"classes":{}}');
  let activeStudentsList = []; // [{ name, present, presentBtn, absentBtn, rowEl, fromFrame, frameIdx }]
  let lastSignature = '';
  let autoClickedAttendanceBtn = false;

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

  // استقبال الطلاب من أي إطار فرعي (iframe) في حال وجودهم بداخله
  window.addEventListener('message', (ev) => {
    if (ev.data && ev.data.type === 'SA_V16_STUDENTS' && Array.isArray(ev.data.students)) {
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

      // تفعيل الحضور افتراضياً للجميع داخل الإطار
      mapped.forEach(st => broadcastFrameState(st.frameIdx, true));
      finalizeImportedStudents(mapped);
    }
  });

  function broadcastFrameState(idx, present) {
    document.querySelectorAll('iframe').forEach(f => {
      try { f.contentWindow.postMessage({ type: 'SA_V16_SET_STATE', idx, present }, '*'); } catch (e) {}
    });
  }

  // استخراج اسم الطالب النظيف من الصف
  function extractNameFromElement(row) {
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

  // قراءة سطر الحصة الفعلي الظاهر تحت "الحصة الأولى/الثانية/الثالثة/الرابعة..."
  function parseActualLessonBlock() {
    const visibleText = document.body.innerText || '';
    const lines = visibleText.split('\n').map(l => l.trim()).filter(Boolean);

    let periodName = '';
    let lessonAndGradeLine = '';

    for (let i = 0; i < lines.length; i++) {
      if (/^الحصة\s+(الأولى|الثانية|الثالثة|الرابعة|الخامسة|السادسة|السابعة|الثامنة)$/.test(lines[i])) {
        periodName = lines[i];
        if (lines[i + 1]) {
          lessonAndGradeLine = lines[i + 1];
        }
        break;
      }
    }

    const targetSearchText = lessonAndGradeLine || visibleText;
    const gradeMatch = targetSearchText.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)?/);

    const gradeName = gradeMatch ? gradeMatch[1].trim() : '';
    const sectionCode = (gradeMatch && gradeMatch[2] && !['ص', 'م', 'من', 'إلى'].includes(gradeMatch[2])) ? gradeMatch[2].trim() : '';

    let stage = '';
    if (gradeName.includes('ابتدائي')) stage = 'ابتدائي';
    else if (gradeName.includes('متوسط')) stage = 'متوسط';
    else if (gradeName.includes('ثانوي')) stage = 'ثانوي';

    let lessonTitle = '';
    if (lessonAndGradeLine) {
      lessonTitle = gradeMatch ? lessonAndGradeLine.replace(gradeMatch[0], '').trim() : lessonAndGradeLine.trim();
    }

    const detectedSubject = ALL_SAUDI_SUBJECTS.find(s => targetSearchText.includes(s)) || lessonTitle || '';

    return { periodName, gradeName, sectionCode, stage, lessonTitle, detectedSubject };
  }

  // بناء واجهة الأداة
  function buildFloatingUI() {
    if (document.getElementById('sa-v16-box')) return;
    if (location.pathname.toLowerCase().includes('login') || location.pathname.toLowerCase().includes('signin')) return;

    const box = document.createElement('div');
    box.id = 'sa-v16-box';
    box.style.cssText = `
      position: fixed; bottom: 72px; left: 12px; z-index: 999999;
      background: #ffffff; border: 2px solid #0d9488; border-radius: 16px;
      box-shadow: 0 12px 32px rgba(0,0,0,0.26); font-family: 'Segoe UI', Tahoma, sans-serif;
      width: min(385px, 92vw); max-height: 86vh; display: flex; flex-direction: column;
      direction: rtl; overflow: hidden;
    `;

    box.innerHTML = `
      <div id="sa-v16-head" style="background:linear-gradient(135deg,#0d9488,#0f766e);color:#fff;padding:11px 14px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;flex-shrink:0;">
        <div style="display:flex;align-items:center;gap:9px;">
          <svg width="28" height="28" viewBox="0 0 100 100" fill="#e2e8f0">
            <circle cx="50" cy="34" r="14"/><path d="M26 76c0-13 11-22 24-22s24 9 24 22z"/>
            <circle cx="23" cy="40" r="10" opacity="0.8"/><path d="M7 74c0-10 7-16 16-16 4 0 8 1 11 4-5 3-8 8-8 12H7z" opacity="0.8"/>
            <circle cx="77" cy="40" r="10" opacity="0.8"/><path d="M93 74c0-10-7-16-16-16-4 0-8 1-11 4 5 3 8 8 8 12h19z" opacity="0.8"/>
          </svg>
          <div>
            <div style="font-weight:bold;font-size:14px;">أداة التحضير الذكي</div>
            <div style="font-size:10px;opacity:0.9;">تصميم: عبد الرحمن الثقفي</div>
          </div>
        </div>
        <span id="sa-v16-toggle" style="font-weight:bold;font-size:18px;padding:0 6px;">—</span>
      </div>

      <div id="sa-v16-body" style="padding:11px;overflow-y:auto;flex:1;font-size:12px;">
        <button id="sa-go-schedule-btn" type="button" style="width:100%;background:linear-gradient(135deg,#0f766e,#115e59);color:#fff;border:none;padding:11px 10px;border-radius:10px;font-weight:bold;font-size:13px;cursor:pointer;margin-bottom:8px;box-shadow:0 4px 10px rgba(15,118,110,0.25);">
          📅 فتح الجدول الدراسي والذهاب للحصة
        </button>

        <div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:9px;padding:8px 9px;margin-bottom:8px;">
          <div id="sa-live-lesson-info" style="color:#0f766e;font-size:11.5px;font-weight:bold;text-align:center;line-height:1.5;">
            ⏳ بانتظار فتح الحصة من الجدول الدراسي...
          </div>
          <button id="sa-rescan-btn" type="button" style="width:100%;margin-top:6px;background:#0d9488;color:#fff;border:none;padding:6px;border-radius:7px;font-size:11.5px;font-weight:bold;cursor:pointer;">
            🔄 تحديث واستيراد طلاب الصفحة الحالية الآن
          </button>
        </div>

        <div style="display:grid;grid-template-columns:0.85fr 1.35fr 0.8fr;gap:5px;margin-bottom:7px;">
          <div>
            <label style="color:#475569;font-size:10px;font-weight:bold;">المرحلة:</label>
            <select id="sa-stage-sel" style="width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:6px;font-size:11px;margin-top:2px;">
              <option value="ابتدائي">ابتدائي</option>
              <option value="متوسط">متوسط</option>
              <option value="ثانوي" selected>ثانوي</option>
            </select>
          </div>
          <div>
            <label style="color:#475569;font-size:10px;font-weight:bold;">المادة / الدرس:</label>
            <input id="sa-subj-input" list="sa-subjects-datalist" value="الرياضيات" style="width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:6px;font-size:11px;margin-top:2px;font-weight:bold;color:#1e293b;">
            <datalist id="sa-subjects-datalist">
              ${ALL_SAUDI_SUBJECTS.map(s => `<option value="${s}">`).join('')}
            </datalist>
          </div>
          <div>
            <label style="color:#0f766e;font-size:10px;font-weight:bold;">رمز الفصل:</label>
            <input id="sa-section-code" type="text" placeholder="1 أو أ" value="1" style="width:100%;padding:5px;border:1.5px solid #0d9488;border-radius:6px;font-size:11px;font-weight:bold;text-align:center;margin-top:2px;background:#f0fdfa;color:#0f766e;">
          </div>
        </div>

        <div style="margin-bottom:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <label style="color:#64748b;font-size:10px;font-weight:bold;">الحصص والفصول المحفوظة:</label>
            <button id="sa-delete-cls" type="button" style="background:#fee2e2;color:#991b1b;border:none;padding:1px 6px;border-radius:4px;font-size:10px;font-weight:bold;cursor:pointer;">🗑️ حذف المحدد</button>
          </div>
          <select id="sa-class-sel" style="width:100%;padding:5px;border:1px solid #0d9488;border-radius:6px;font-size:11px;font-weight:bold;color:#0f766e;margin-top:2px;background:#f8fafc;"></select>
        </div>

        <div id="sa-stats-pill" style="background:#f8fafc;border:1px solid #e2e8f0;padding:7px;border-radius:8px;text-align:center;font-weight:bold;color:#0f766e;margin-bottom:8px;">
          الحضور: 0 طالب  |  الغياب: 0 طالب
        </div>

        <div id="sa-students-area" style="max-height:195px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:9px;padding:6px;margin-bottom:9px;background:#fff;">
          <div style="text-align:center;color:#64748b;padding:12px;line-height:1.6;">
            افتح الحصة من الجدول الدراسي؛ وستقوم الأداة بفتح <b>الحضور والتحفيز</b> تلقائياً وعرض الطلاب هنا (<b>الجميع حاضر ✅</b>) لتستبعد الغائب فقط ثم تضغط حفظ.
          </div>
        </div>

        <button id="sa-commit-madrasati" type="button" style="width:100%;background:#0d9488;color:#fff;border:none;padding:11px;border-radius:9px;font-weight:bold;font-size:13px;cursor:pointer;margin-bottom:7px;box-shadow:0 3px 8px rgba(13,148,136,0.25);">
          💾 حفظ الغياب في منصة مدرستي الآن
        </button>

        <div style="display:grid;grid-template-columns:1fr;gap:5px;">
          <button id="sa-pr-all" type="button" style="background:#f8fafc;border:1px solid #cbd5e1;color:#1e293b;padding:6px;border-radius:7px;font-weight:bold;font-size:11px;cursor:pointer;">🖨️ طباعة الكشف كاملاً</button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;">
            <button id="sa-pr-pres" type="button" style="background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;padding:6px;border-radius:7px;font-weight:bold;font-size:11px;cursor:pointer;">✅ الحاضرون فقط</button>
            <button id="sa-pr-abs" type="button" style="background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:6px;border-radius:7px;font-weight:bold;font-size:11px;cursor:pointer;">❌ الغائبون فقط</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(box);

    document.getElementById('sa-v16-head').onclick = () => {
      const b = document.getElementById('sa-v16-body');
      const t = document.getElementById('sa-v16-toggle');
      const hide = b.style.display !== 'none';
      b.style.display = hide ? 'none' : 'block';
      t.textContent = hide ? '+' : '—';
    };

    document.getElementById('sa-go-schedule-btn').onclick = navigateToSchedule;
    document.getElementById('sa-rescan-btn').onclick = () => {
      lastSignature = '';
      autoClickedAttendanceBtn = false;
      document.querySelectorAll('iframe').forEach(f => {
        try { f.contentWindow.postMessage({ type: 'SA_V16_RESCAN' }, '*'); } catch (e) {}
      });
      scanMainDocument(true);
    };
    document.getElementById('sa-class-sel').onchange = renderSelectedClassStudents;
    document.getElementById('sa-delete-cls').onclick = deleteCurrentClass;
    document.getElementById('sa-commit-madrasati').onclick = commitAttendanceToMadrasati;
    document.getElementById('sa-pr-all').onclick = () => printSheet('all');
    document.getElementById('sa-pr-pres').onclick = () => printSheet('present');
    document.getElementById('sa-pr-abs').onclick = () => printSheet('absent');

    refreshClassDropdown();
    scanMainDocument(false);
  }

  function navigateToSchedule() {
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
  }

  // المسح الرئيسي: الضغط التلقائي على زر "الحضور والتحفيز" + قراءة البيانات + سحب الطلاب
  function scanMainDocument(isManualClick) {
    const meta = parseActualLessonBlock();
    const infoBox = document.getElementById('sa-live-lesson-info');

    if (infoBox && activeStudentsList.length === 0) {
      const liveParts = [meta.periodName, meta.lessonTitle, meta.gradeName ? `${meta.gradeName} ${meta.sectionCode}` : ''].filter(Boolean);
      if (liveParts.length > 0) {
        infoBox.style.color = '#0f766e';
        infoBox.textContent = `📌 الحصة الحالية: ${liveParts.join(' • ')}`;
      } else {
        infoBox.style.color = '#475569';
        infoBox.textContent = 'افتح الحصة من الجدول الدراسي لعرض الطلاب وتحضيرهم';
      }
    }

    if (meta.stage && document.getElementById('sa-stage-sel')) {
      document.getElementById('sa-stage-sel').value = meta.stage;
    }
    if (meta.detectedSubject && document.getElementById('sa-subj-input')) {
      document.getElementById('sa-subj-input').value = meta.detectedSubject;
    }
    if (meta.sectionCode && document.getElementById('sa-section-code')) {
      document.getElementById('sa-section-code').value = meta.sectionCode;
    }

    // 1) إذا كنا في صفحة إدارة الحصص ولم يُضغط زر "الحضور والتحفيز" بعد، نضغطه تلقائياً ليظهر جدول الطلاب!
    if (!autoClickedAttendanceBtn) {
      const attendanceOpenBtn = Array.from(document.querySelectorAll('button, a')).find(el => {
        if (el.closest('#sa-v16-box')) return false;
        const txt = (el.innerText || '').trim();
        return (txt.includes('الحضور والتحفيز') || txt.includes('رصد الغياب')) && el.offsetParent !== null;
      });

      if (attendanceOpenBtn) {
        autoClickedAttendanceBtn = true;
        attendanceOpenBtn.click();
      }
    }

    // 2) البحث عن صفوف الطلاب في الصفحة الرئيسية أو في أي iframe من نفس النطاق
    const docsToScan = [document];
    document.querySelectorAll('iframe').forEach(f => {
      try { if (f.contentDocument && f.contentDocument.body) docsToScan.push(f.contentDocument); } catch (e) {}
    });

    let foundRows = [];
    for (const d of docsToScan) {
      const candidateRows = Array.from(d.querySelectorAll('table tbody tr, table tr, .row, .list-group-item')).filter(el => {
        if (el.closest('#sa-v16-box')) return false;
        const btns = Array.from(el.querySelectorAll('button, a, input[type="radio"]'));
        return btns.some(b => (b.innerText || b.value || '').trim() === 'حاضر') &&
               btns.some(b => (b.innerText || b.value || '').trim() === 'غائب');
      });

      for (const row of candidateRows) {
        const cleanName = extractNameFromElement(row);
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
      if (sig === lastSignature && !isManualClick) return;
      lastSignature = sig;

      foundRows.forEach(st => {
        if (st.rowEl) st.rowEl.style.backgroundColor = '#ecfdf5';
        if (st.presentBtn) st.presentBtn.click();
      });

      finalizeImportedStudents(foundRows);
    } else if (isManualClick && infoBox) {
      infoBox.style.color = '#b45309';
      infoBox.textContent = '⏳ جاري تحميل قائمة الطلاب بعد فتح الحضور والتحفيز... انتظر ثانية أو اضغط التحديث مجدداً.';
    }
  }

  function finalizeImportedStudents(studentsArray) {
    const meta = parseActualLessonBlock();
    const stageVal = document.getElementById('sa-stage-sel')?.value || meta.stage || 'ثانوي';
    const subjVal = document.getElementById('sa-subj-input')?.value || meta.detectedSubject || 'المادة';
    const codeVal = document.getElementById('sa-section-code')?.value || meta.sectionCode || '1';
    const labelPrefix = meta.gradeName || subjVal;
    const formattedKey = `${labelPrefix} - فصل (${codeVal})${meta.periodName ? ' - ' + meta.periodName : ''}`;

    smartDB.classes[formattedKey] = {
      students: studentsArray.map(s => s.name),
      stage: stageVal,
      subject: subjVal,
      sectionCode: codeVal
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(smartDB));

    activeStudentsList = studentsArray;
    refreshClassDropdown(formattedKey);
    drawStudentsUI();

    const infoBox = document.getElementById('sa-live-lesson-info');
    if (infoBox) {
      infoBox.style.color = '#065f46';
      infoBox.textContent = `✅ تم استيراد (${activeStudentsList.length}) طالب بنجاح وتحضيرهم آلياً`;
    }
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

  function refreshClassDropdown(selectTitle) {
    const sel = document.getElementById('sa-class-sel');
    if (!sel) return;
    const keys = Object.keys(smartDB.classes);
    if (keys.length === 0) {
      sel.innerHTML = '<option value="">-- يظهر تلقائياً عند فتح الحصة --</option>';
      return;
    }
    sel.innerHTML = keys.map(k => `<option value="${k}">${k}</option>`).join('');
    if (selectTitle && smartDB.classes[selectTitle]) sel.value = selectTitle;
  }

  function renderSelectedClassStudents() {
    const sel = document.getElementById('sa-class-sel');
    const className = sel?.value;
    if (!className || !smartDB.classes[className]) return;
    const entry = smartDB.classes[className];
    if (entry.stage && document.getElementById('sa-stage-sel')) document.getElementById('sa-stage-sel').value = entry.stage;
    if (entry.subject && document.getElementById('sa-subj-input')) document.getElementById('sa-subj-input').value = entry.subject;
    if (entry.sectionCode && document.getElementById('sa-section-code')) document.getElementById('sa-section-code').value = entry.sectionCode;

    const currentRefs = [...activeStudentsList];
    activeStudentsList = entry.students.map((name, i) => ({
      name,
      present: true,
      fromFrame: currentRefs[i]?.fromFrame || false,
      frameIdx: currentRefs[i]?.frameIdx ?? i,
      presentBtn: currentRefs[i]?.presentBtn || null,
      absentBtn: currentRefs[i]?.absentBtn || null,
      rowEl: currentRefs[i]?.rowEl || null
    }));
    activeStudentsList.forEach(st => setStudentState(st, true));
    drawStudentsUI();
  }

  function deleteCurrentClass() {
    const sel = document.getElementById('sa-class-sel');
    const current = sel?.value;
    if (!current || !smartDB.classes[current]) return;
    if (confirm(`هل تريد حذف "${current}" من قائمة الأداة؟`)) {
      delete smartDB.classes[current];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(smartDB));
      refreshClassDropdown();
    }
  }

  function drawStudentsUI() {
    const area = document.getElementById('sa-students-area');
    if (!area || activeStudentsList.length === 0) return;

    area.innerHTML = activeStudentsList.map((st, idx) => `
      <div class="sa-v16-row" data-i="${idx}" style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;margin-bottom:4px;border-radius:7px;background:${st.present ? '#ecfdf5' : '#fef2f2'};border:1px solid ${st.present ? '#a7f3d0' : '#fecaca'};cursor:pointer;">
        <span style="font-size:12px;font-weight:bold;color:#1e293b;">${idx + 1}. ${st.name}</span>
        <input type="checkbox" ${st.present ? 'checked' : ''} style="width:19px;height:19px;accent-color:#0d9488;cursor:pointer;">
      </div>
    `).join('');

    area.querySelectorAll('.sa-v16-row').forEach(el => {
      el.onclick = () => {
        const i = Number(el.getAttribute('data-i'));
        activeStudentsList[i].present = !activeStudentsList[i].present;
        setStudentState(activeStudentsList[i], activeStudentsList[i].present);
        drawStudentsUI();
      };
    });

    const p = activeStudentsList.filter(s => s.present).length;
    const a = activeStudentsList.length - p;
    document.getElementById('sa-stats-pill').textContent = `الحضور: ${p} طالب  |  الغياب: ${a} طالب`;
  }

  function commitAttendanceToMadrasati() {
    if (activeStudentsList.length === 0) {
      alert('الرجاء فتح الحصة أولاً ليظهر الطلاب في الأداة.');
      return;
    }

    activeStudentsList.forEach(st => setStudentState(st, st.present));

    // إرسال أمر الحفظ للإطارات الفرعية والبحث عن زر الحفظ في الصفحة الرئيسية
    document.querySelectorAll('iframe').forEach(f => {
      try { f.contentWindow.postMessage({ type: 'SA_V16_SAVE' }, '*'); } catch (e) {}
    });

    const docsToScan = [document];
    document.querySelectorAll('iframe').forEach(f => {
      try { if (f.contentDocument && f.contentDocument.body) docsToScan.push(f.contentDocument); } catch (e) {}
    });

    let saveBtn
