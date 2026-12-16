// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      13.0
// @description  التقاط تلقائي للمادة والصف والشعبة لحظة النقر على الحصة في الجدول الدراسي، فتح رصد الغياب آلياً، تحضير الطلاب بالاستثناء وحفظ الغياب بضغطة زر. تصميم: عبد الرحمن الثقفي.
// @author       عبد الرحمن الثقفي
// @match        https://schools.madrasati.sa/*
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  if (window.smartAttendanceV13) return;
  window.smartAttendanceV13 = true;

  const STORAGE_KEY = 'madrasati_smart_db_v13';
  const ACTIVE_SLOT_KEY = 'madrasati_active_clicked_slot';
  let smartDB = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{"classes":{},"lastSync":""}');
  let livePageRows = [];
  let activeStudentsList = [];
  let autoClickedAttendanceTab = false;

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

  // 1. منبه بداية الحصص
  const classSchedule = [
    { name: "الحصة الأولى", hour: 7, minute: 0 },
    { name: "الحصة الثانية", hour: 7, minute: 50 },
    { name: "الحصة الثالثة", hour: 8, minute: 40 },
    { name: "الحصة الرابعة", hour: 9, minute: 50 },
    { name: "الحصة الخامسة", hour: 10, minute: 40 },
    { name: "الحصة السادسة", hour: 11, minute: 30 },
    { name: "الحصة السابعة", hour: 12, minute: 15 }
  ];
  const alertedSet = new Set();

  setInterval(() => {
    const now = new Date();
    const hit = classSchedule.find(c => c.hour === now.getHours() && c.minute === now.getMinutes());
    if (hit && !alertedSet.has(hit.name)) {
      alertedSet.add(hit.name);
      playBeep();
      showBanner(`🔔 تنبيه بداية الحصة: حان الآن موعد ${hit.name}! (أداة التحضير الذكي - تصميم: عبد الرحمن الثقفي)`);
    }
  }, 15000);

  function playBeep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(840, ctx.currentTime);
      osc.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch (e) {}
  }

  function showBanner(msg) {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);background:#0f766e;color:#fff;padding:12px 20px;border-radius:12px;z-index:9999999;font-family:Tahoma;font-size:13px;font-weight:bold;box-shadow:0 6px 20px rgba(0,0,0,0.28);direction:rtl;text-align:center;max-width:92vw;';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 12000);
  }

  // 2. مستمع ذكي يلتقط بيانات المادة والصف والشعبة لحظة ضغط المعلم على مربع الحصة في الجدول الدراسي
  document.addEventListener('click', function (e) {
    const clickedEl = e.target;
    if (!clickedEl || clickedEl.closest('#sa-v13-box')) return;

    // البحث عن بطاقة/مربع الحصة في صفحة الجدول الدراسي
    const card = clickedEl.closest('td, .fc-event, [class*="schedule"], [class*="lesson"], a');
    if (!card) return;

    const cardText = (card.innerText || '').trim().replace(/\s+/g, ' ');
    // التحقق من أن العنصر المضغوط هو مربع حصة يحتوي على صف دراسي (مثل: الثالث ثانوي 1 أو ثالث ثانوي2)
    const gradeSectionMatch = cardText.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)/);

    if (gradeSectionMatch) {
      const fullGrade = gradeSectionMatch[1].trim();
      const sectionCode = gradeSectionMatch[2].trim();
      const stage = fullGrade.includes('ابتدائي') ? 'ابتدائي' : fullGrade.includes('متوسط') ? 'متوسط' : 'ثانوي';

      // استخراج اسم المادة من نفس مربع الحصة (بتنظيف عبارة لم يتم رصد الحضور واسم الصف)
      let subjectName = cardText
        .replace(/لم يتم رصد الحضور/g, '')
        .replace(/تم رصد الحضور/g, '')
        .replace(gradeSectionMatch[0], '')
        .replace(/[!•✓✔]/g, '')
        .trim();

      if (!subjectName || subjectName.length < 2) {
        subjectName = ALL_SAUDI_SUBJECTS.find(s => cardText.includes(s)) || 'الرياضيات';
      }

      const slotPayload = {
        stage,
        subject: subjectName,
        grade: fullGrade,
        sectionCode,
        fullLabel: `${subjectName} - ${fullGrade} (${sectionCode})`,
        timestamp: Date.now()
      };

      sessionStorage.setItem(ACTIVE_SLOT_KEY, JSON.stringify(slotPayload));
    }
  }, true);

  // 3. بناء النافذة العائمة
  function buildFloatingUI() {
    if (document.getElementById('sa-v13-box')) return;
    if (location.pathname.toLowerCase().includes('login') || location.pathname.toLowerCase().includes('signin')) return;

    const savedSlot = JSON.parse(sessionStorage.getItem(ACTIVE_SLOT_KEY) || 'null');

    const box = document.createElement('div');
    box.id = 'sa-v13-box';
    box.style.cssText = `
      position: fixed; bottom: 72px; left: 12px; z-index: 999999;
      background: #ffffff; border: 2px solid #0d9488; border-radius: 16px;
      box-shadow: 0 12px 32px rgba(0,0,0,0.26); font-family: 'Segoe UI', Tahoma, sans-serif;
      width: min(380px, 92vw); max-height: 86vh; display: flex; flex-direction: column;
      direction: rtl; overflow: hidden;
    `;

    box.innerHTML = `
      <div id="sa-v13-head" style="background:linear-gradient(135deg,#0d9488,#0f766e);color:#fff;padding:11px 14px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;flex-shrink:0;">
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
        <span id="sa-v13-toggle" style="font-weight:bold;font-size:18px;padding:0 6px;">—</span>
      </div>

      <div id="sa-v13-body" style="padding:11px;overflow-y:auto;flex:1;font-size:12px;">
        <!-- زر الذهاب للجدول الدراسي -->
        <button id="sa-go-schedule-btn" type="button" style="width:100%;background:linear-gradient(135deg,#0f766e,#115e59);color:#fff;border:none;padding:11px 10px;border-radius:10px;font-weight:bold;font-size:13px;cursor:pointer;margin-bottom:8px;box-shadow:0 4px 10px rgba(15,118,110,0.25);">
          📅 فتح الجدول الدراسي والذهاب للحصة
        </button>

        <!-- شريط الحالة الآلي -->
        <div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:9px;padding:7px 9px;margin-bottom:8px;text-align:center;">
          <div id="sa-sync-msg" style="color:#065f46;font-size:11px;font-weight:bold;">
            ${savedSlot ? `📌 الحصة المختارة: ${savedSlot.fullLabel}` : 'اضغط على أي حصة في الجدول وسيتم جلب طلابها وتحضيرهم تلقائياً'}
          </div>
        </div>

        <!-- المرحلة والمادة ورمز الفصل -->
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
            <label style="color:#475569;font-size:10px;font-weight:bold;">المادة التدريسية:</label>
            <input id="sa-subj-input" list="sa-subjects-datalist" value="${savedSlot ? savedSlot.subject : 'الرياضيات 3'}" style="width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:6px;font-size:11px;margin-top:2px;font-weight:bold;color:#1e293b;">
            <datalist id="sa-subjects-datalist">
              ${ALL_SAUDI_SUBJECTS.map(s => `<option value="${s}">`).join('')}
            </datalist>
          </div>
          <div>
            <label style="color:#0f766e;font-size:10px;font-weight:bold;">رمز الفصل:</label>
            <input id="sa-section-code" type="text" placeholder="1 أو أ" value="${savedSlot ? savedSlot.sectionCode : '1'}" style="width:100%;padding:5px;border:1.5px solid #0d9488;border-radius:6px;font-size:11px;font-weight:bold;text-align:center;margin-top:2px;background:#f0fdfa;color:#0f766e;">
          </div>
        </div>

        <!-- الحصص والفصول المحفوظة -->
        <div style="margin-bottom:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <label style="color:#64748b;font-size:10px;font-weight:bold;">الحصص والفصول المحفوظة:</label>
            <button id="sa-delete-cls" type="button" style="background:#fee2e2;color:#991b1b;border:none;padding:1px 6px;border-radius:4px;font-size:10px;font-weight:bold;cursor:pointer;">🗑️ حذف المحدد</button>
          </div>
          <select id="sa-class-sel" style="width:100%;padding:5px;border:1px solid #0d9488;border-radius:6px;font-size:11px;font-weight:bold;color:#0f766e;margin-top:2px;background:#f8fafc;"></select>
        </div>

        <!-- عدّاد الحضور والغياب -->
        <div id="sa-stats-pill" style="background:#f8fafc;border:1px solid #e2e8f0;padding:7px;border-radius:8px;text-align:center;font-weight:bold;color:#0f766e;margin-bottom:8px;">
          الحضور: 0 طالب  |  الغياب: 0 طالب
        </div>

        <!-- قائمة طلاب الحصة -->
        <div id="sa-students-area" style="max-height:195px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:9px;padding:6px;margin-bottom:9px;background:#fff;">
          <div style="text-align:center;color:#64748b;padding:12px;line-height:1.6;">
            اضغط على مربع الحصة في الجدول الدراسي؛ وستفتح الأداة قائمة الطلاب تلقائياً (<b>الجميع حاضر ✅</b>) لتستبعد الغائب فقط ثم تضغط حفظ.
          </div>
        </div>

        <!-- زر الحفظ المتزامن -->
        <button id="sa-commit-madrasati" type="button" style="width:100%;background:#0d9488;color:#fff;border:none;padding:11px;border-radius:9px;font-weight:bold;font-size:13px;cursor:pointer;margin-bottom:7px;box-shadow:0 3px 8px rgba(13,148,136,0.25);">
          💾 حفظ الغياب في منصة مدرستي الآن
        </button>

        <!-- أزرار الطباعة الثلاثة -->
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

    if (savedSlot && document.getElementById('sa-stage-sel')) {
      document.getElementById('sa-stage-sel').value = savedSlot.stage;
    }

    document.getElementById('sa-v13-head').onclick = () => {
      const b = document.getElementById('sa-v13-body');
      const t = document.getElementById('sa-v13-toggle');
      const hide = b.style.display !== 'none';
      b.style.display = hide ? 'none' : 'block';
      t.textContent = hide ? '+' : '—';
    };

    document.getElementById('sa-go-schedule-btn').onclick = navigateToSchedule;
    document.getElementById('sa-class-sel').onchange = renderSelectedClassStudents;
    document.getElementById('sa-delete-cls').onclick = deleteCurrentClass;
    document.getElementById('sa-commit-madrasati').onclick = commitAttendanceToMadrasati;
    document.getElementById('sa-pr-all').onclick = () => printSheet('all');
    document.getElementById('sa-pr-pres').onclick = () => printSheet('present');
    document.getElementById('sa-pr-abs').onclick = () => printSheet('absent');

    refreshClassDropdown();
    autoProgressWorkflow();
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

  // 4. التقدم التلقائي: فتح تبويب "رصد الغياب" داخل الحصة ثم سحب الطلاب وتحضيرهم آلياً
  function autoProgressWorkflow() {
    const isSchedulePage = location.href.toLowerCase().includes('schedule');

    // أ) إذا انتقلنا لصفحة الحصة ولم يُفتح جدول الطلاب بعد، نضغط تلقائياً على زر/تبويب "رصد الغياب"
    if (!isSchedulePage && !autoClickedAttendanceTab) {
      const attendanceTab = Array.from(document.querySelectorAll('a, button, li, span')).find(el => {
        if (el.closest('#sa-v13-box')) return false;
        const txt = (el.innerText || '').trim();
        return (txt === 'رصد الغياب' || txt === 'الحضور والغياب' || txt === 'رصد الحضور والغياب') && el.offsetParent !== null;
      });

      if (attendanceTab) {
        autoClickedAttendanceTab = true;
        attendanceTab.click();
      }
    }

    // ب) استخراج جدول طلاب الحصة بمجرد ظهوره
    const allTables = Array.from(document.querySelectorAll('table'));
    let bestStudentList = [];
    let matchedRows = [];

    for (const tbl of allTables) {
      const rows = Array.from(tbl.querySelectorAll('tbody tr, tr')).filter(tr => tr.querySelectorAll('td').length >= 2);
      const tempStudents = [];
      const tempRows = [];

      rows.forEach(tr => {
        const cells = Array.from(tr.querySelectorAll('td'));
        const nameCell = cells.map(c => c.innerText.trim().replace(/\s+/g, ' ')).find(txt => {
          const words = txt.split(' ').filter(Boolean);
          const isArabicOrName = /^[\u0600-\u06FFa-zA-Z\s]+$/.test(txt);
          const notHeader = !['اسم الطالب', 'م', 'الرقم', 'الحالة', 'حاضر', 'غائب', 'متأخر', 'الإجراءات'].includes(txt);
          return words.length >= 2 && words.length <= 6 && txt.length >= 6 && isArabicOrName && notHeader;
        });

        if (nameCell) {
          tempStudents.push(nameCell);
          tempRows.push(tr);
        }
      });

      if (tempStudents.length > bestStudentList.length) {
        bestStudentList = tempStudents;
        matchedRows = tempRows;
      }
    }

    if (bestStudentList.length >= 2) {
      if (livePageRows.length === matchedRows.length && livePageRows[0] === matchedRows[0]) return;

      const uniqueStudents = [...new Set(bestStudentList)];
      const savedSlot = JSON.parse(sessionStorage.getItem(ACTIVE_SLOT_KEY) || 'null');

      const stageVal = savedSlot?.stage || document.getElementById('sa-stage-sel')?.value || 'ثانوي';
      const subjVal = savedSlot?.subject || document.getElementById('sa-subj-input')?.value || 'الرياضيات 3';
      const codeVal = savedSlot?.sectionCode || document.getElementById('sa-section-code')?.value || '1';
      const gradeVal = savedSlot?.grade || '';

      if (document.getElementById('sa-stage-sel')) document.getElementById('sa-stage-sel').value = stageVal;
      if (document.getElementById('sa-subj-input')) document.getElementById('sa-subj-input').value = subjVal;
      if (document.getElementById('sa-section-code')) document.getElementById('sa-section-code').value = codeVal;

      const formattedKey = gradeVal ? `${subjVal} - ${gradeVal} (${codeVal})` : `${subjVal} - فصل (${codeVal})`;
      smartDB.classes[formattedKey] = {
        students: uniqueStudents,
        stage: stageVal,
        subject: subjVal,
        sectionCode: codeVal,
        grade: gradeVal
      };
      smartDB.lastSync = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(smartDB));

      // ضبط جميع الطلاب في منصة مدرستي كحاضرين افتراضياً
      livePageRows = matchedRows;
      matchedRows.forEach(r => syncRowWithMadrasati(r, true));

      activeStudentsList = uniqueStudents.map((name, i) => ({
        name,
        present: true,
        rowEl: matchedRows[i] || null
      }));

      refreshClassDropdown(formattedKey);
      drawStudentsUI();

      const msgEl = document.getElementById('sa-sync-msg');
      if (msgEl) {
        msgEl.style.color = '#065f46';
        msgEl.textContent = `✅ تم استيراد (${uniqueStudents.length}) طالب لـ "${formattedKey}" — استبعد الغائب فقط ثم اضغط حفظ`;
      }
    }
  }

  function refreshClassDropdown(selectTitle) {
    const sel = document.getElementById('sa-class-sel');
    if (!sel) return;
    const keys = Object.keys(smartDB.classes);
    if (keys.length === 0) {
      sel.innerHTML = '<option value="">-- يظهر تلقائياً عند اختيار الحصة --</option>';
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

    activeStudentsList = entry.students.map((name, i) => ({
      name,
      present: true,
      rowEl: livePageRows[i] || null
    }));
    activeStudentsList.forEach(st => { if (st.rowEl) syncRowWithMadrasati(st.rowEl, true); });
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
      <div class="sa-v13-row" data-i="${idx}" style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;margin-bottom:4px;border-radius:7px;background:${st.present ? '#ecfdf5' : '#fef2f2'};border:1px solid ${st.present ? '#a7f3d0' : '#fecaca'};cursor:pointer;">
        <span style="font-size:12px;font-weight:bold;color:#1e293b;">${idx + 1}. ${st.name}</span>
        <input type="checkbox" ${st.present ? 'checked' : ''} style="width:19px;height:19px;accent-color:#0d9488;cursor:pointer;">
      </div>
    `).join('');

    area.querySelectorAll('.sa-v13-row').forEach(el => {
      el.onclick = () => {
        const i = Number(el.getAttribute('data-i'));
        activeStudentsList[i].present = !activeStudentsList[i].present;
        if (activeStudentsList[i].rowEl) {
          syncRowWithMadrasati(activeStudentsList[i].rowEl, activeStudentsList[i].present);
        }
        drawStudentsUI();
      };
    });

    const p = activeStudentsList.filter(s => s.present).length;
    const a = activeStudentsList.length - p;
    document.getElementById('sa-stats-pill').textContent = `الحضور: ${p} طالب  |  الغياب: ${a} طالب`;
  }

  function syncRowWithMadrasati(row, isPresent) {
    if (!row) return;
    row.style.backgroundColor = isPresent ? '#ecfdf5' : '#fef2f2';
    const targetWord = isPresent ? 'حاضر' : 'غائب';

    const sel = row.querySelector('select');
    if (sel) {
      for (const opt of sel.options) {
        if (opt.text.includes(targetWord)) {
          sel.value = opt.value;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
          return;
        }
      }
    }

    const radios = Array.from(row.querySelectorAll('input[type="radio"]'));
    for (const r of radios) {
      const lbl = document.querySelector(`label[for="${r.id}"]`) || r.closest('label') || r.parentElement;
      if (lbl && lbl.textContent.includes(targetWord)) {
        if (!r.checked) {
          r.checked = true;
          r.click();
          r.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return;
      }
    }
  }

  function commitAttendanceToMadrasati() {
    if (activeStudentsList.length === 0) {
      alert('الرجاء الضغط على مربع الحصة في الجدول الدراسي أولاً لتظهر قائمة الطلاب.');
      return;
    }

    activeStudentsList.forEach(st => {
      if (st.rowEl) syncRowWithMadrasati(st.rowEl, st.present);
    });

    const officialSaveBtn = Array.from(document.querySelectorAll('button, input[type="submit"], a.btn')).find(el => {
      if (el.id && el.id.startsWith('sa-')) return false;
      const txt = (el.textContent || el.value || '').trim();
      return txt === 'حفظ' || txt.includes('حفظ الغياب') || txt.includes('حفظ ورصد') || (txt.includes('حفظ') && txt.length <= 20);
    });

    if (officialSaveBtn) {
      const msgEl = document.getElementById('sa-sync-msg');
      if (msgEl) {
        msgEl.style.color = '#065f46';
        msgEl.textContent = '⏳ جاري حفظ الغياب رسمياً في منصة مدرستي...';
      }
      setTimeout(() => officialSaveBtn.click(), 250);
    } else {
      alert('تم ضبط حالات الحضور والغياب لجميع الطلاب. اضغط زر الحفظ المعتمد أسفل صفحة الحصة.');
    }
  }

  function printSheet(mode) {
    if (activeStudentsList.length === 0) return alert('لا توجد قائمة طلاب محددة للطباعة حالياً.');
    const titles = { all: 'كشف الحضور والغياب الكامل', present: 'كشف الطلاب الحاضرين فقط', absent: 'كشف الطلاب الغائبين فقط' };
    const filtered = activeStudentsList.filter(s => mode === 'present' ? s.present : mode === 'absent' ? !s.present : true);
    const stage = document.getElementById('sa-stage-sel')?.value || '';
    const subj = document.getElementById('sa-subj-input')?.value || '';
    const code = document.getElementById('sa-section-code')?.value || '';
    const today = new Date().toLocaleDateString('ar-SA');

    const w = window.open('', '_blank', 'width=800,height=600');
    w.document.write(`
      <html lang="ar" dir="rtl">
      <head><title>${titles[mode]}</title>
      <style>
        body{font-family:Tahoma,sans-serif;padding:22px;} h2{text-align:center;color:#0f766e;margin-bottom:6px;}
        .info{text-align:center;font-size:14px;color:#1e293b;margin-bottom:14px;background:#f8fafc;padding:8px;border:1px solid #cbd5e1;border-radius:8px;}
        table{width:100%;border-collapse:collapse;} th,td{border:1px solid #cbd5e1;padding:8px;text-align:right;font-size:13px;}
        th{background:#0f766e;color:#fff;} .sig{margin-top:20px;text-align:center;font-weight:bold;color:#0f766e;font-size:12px;}
      </style></head>
      <body>
        <h2>${titles[mode]}</h2>
        <div class="info">
          المرحلة: <b>${stage}</b>  |  المادة: <b>${subj}</b>  |  الفصل: <b>فصل (${code})</b><br>
          التاريخ: ${today}  |  العدد: (${filtered.length}) طالب
        </div>
        <table><thead><tr><th style="width:45px;">م</th><th>اسم الطالب</th><th style="width:110px;">الحالة</th></tr></thead>
        <tbody>${filtered.map((s, i) => `<tr><td>${i + 1}</td><td>${s.name}</td><td>${s.present ? 'حاضر' : 'غائب'}</td></tr>`).join('')}</tbody></table>
        <div class="sig">أداة التحضير الذكي — تصميم: عبد الرحمن الثقفي</div>
        <script>window.onload=function(){window.print();};<\/script>
      </body></html>
    `);
    w.document.close();
  }

  let scanTimer = null;
  window.addEventListener('load', buildFloatingUI);
  const domObserver = new MutationObserver(() => {
    buildFloatingUI();
    clearTimeout(scanTimer);
    scanTimer = setTimeout(() => autoProgressWorkflow(), 550);
  });
  domObserver.observe(document.body, { childList: true, subtree: true });
})();
