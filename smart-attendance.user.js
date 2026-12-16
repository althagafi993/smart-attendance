// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      11.0
// @description  مسار التحضير المباشر: زر فتح الجدول الدراسي وتحديد أقرب حصة، تحضير الطلاب بالاستثناء، وحفظ الغياب متزامناً مع منصة مدرستي بضغطة زر. تصميم: عبد الرحمن الثقفي.
// @author       عبد الرحمن الثقفي
// @match        https://schools.madrasati.sa/*
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  if (window.smartAttendanceV11) return;
  window.smartAttendanceV11 = true;

  const STORAGE_KEY = 'madrasati_smart_db_v11';
  let smartDB = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{"classes":{},"lastSync":""}');
  let livePageRows = [];
  let activeStudentsList = [];

  const SAUDI_SUBJECTS = [
    "الرياضيات", "القرآن الكريم وتفسيره", "الدراسات الإسلامية", "لغتي الخالدة", "الكفايات اللغوية",
    "العلوم", "الفيزياء", "الكيمياء", "الأحياء", "علم البيئة",
    "الدراسات الاجتماعية", "التاريخ", "الجغرافيا", "اللغة الإنجليزية",
    "المهارات الرقمية", "تقنية رقمية", "التربية الفنية", "التربية البدنية",
    "المهارات الحياتية والأسرية", "التفكير الناقد", "المعرفة المالية"
  ];

  // 1. جدول أوقات الحصص لاكتشاف أقرب حصة والتنبيه التلقائي
  const classSchedule = [
    { num: 1, name: "الحصة الأولى", hour: 7, minute: 0 },
    { num: 2, name: "الحصة الثانية", hour: 7, minute: 50 },
    { num: 3, name: "الحصة الثالثة", hour: 8, minute: 40 },
    { num: 4, name: "الحصة الرابعة", hour: 9, minute: 50 },
    { num: 5, name: "الحصة الخامسة", hour: 10, minute: 40 },
    { num: 6, name: "الحصة السادسة", hour: 11, minute: 30 },
    { num: 7, name: "الحصة السابعة", hour: 12, minute: 15 }
  ];
  const alertedSet = new Set();

  function getNearestPeriod() {
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    let nearest = classSchedule[0];
    let minDiff = Infinity;
    for (const c of classSchedule) {
      const cMins = c.hour * 60 + c.minute;
      const diff = Math.abs(nowMins - cMins);
      if (diff < minDiff) {
        minDiff = diff;
        nearest = c;
      }
    }
    return nearest;
  }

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

  // 2. بناء النافذة العائمة الانسيابية
  function buildFloatingUI() {
    if (document.getElementById('sa-v11-box')) return;
    if (location.pathname.toLowerCase().includes('login') || location.pathname.toLowerCase().includes('signin')) return;

    const nearest = getNearestPeriod();
    const box = document.createElement('div');
    box.id = 'sa-v11-box';
    box.style.cssText = `
      position: fixed; bottom: 72px; left: 12px; z-index: 999999;
      background: #ffffff; border: 2px solid #0d9488; border-radius: 16px;
      box-shadow: 0 12px 32px rgba(0,0,0,0.26); font-family: 'Segoe UI', Tahoma, sans-serif;
      width: min(375px, 92vw); max-height: 85vh; display: flex; flex-direction: column;
      direction: rtl; overflow: hidden;
    `;

    box.innerHTML = `
      <div id="sa-v11-head" style="background:linear-gradient(135deg,#0d9488,#0f766e);color:#fff;padding:11px 14px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;flex-shrink:0;">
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
        <span id="sa-v11-toggle" style="font-weight:bold;font-size:18px;padding:0 6px;">—</span>
      </div>

      <div id="sa-v11-body" style="padding:11px;overflow-y:auto;flex:1;font-size:12px;">
        <!-- الخطوة 1: زر التوجيه المباشر للجدول الدراسي وأقرب حصة -->
        <button id="sa-go-schedule-btn" type="button" style="width:100%;background:linear-gradient(135deg,#0f766e,#115e59);color:#fff;border:none;padding:11px 10px;border-radius:10px;font-weight:bold;font-size:13px;cursor:pointer;margin-bottom:8px;box-shadow:0 4px 10px rgba(15,118,110,0.25);">
          📅 فتح الجدول الدراسي (أقرب حصة: ${nearest.name})
        </button>

        <!-- شريط الحالة والتقاط طلاب الحصة تلقائياً -->
        <div id="sa-status-card" style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:9px;padding:7px 9px;margin-bottom:8px;text-align:center;">
          <div id="sa-sync-msg" style="color:#065f46;font-size:11px;font-weight:bold;">
            اضغط على زر الجدول الدراسي أعلاه واختر الحصة ليظهر الطلاب فوراً
          </div>
        </div>

        <!-- إعدادات المادة ورقم/رمز الفصل -->
        <div style="display:grid;grid-template-columns:1.2fr 0.7fr 1.1fr;gap:5px;margin-bottom:8px;">
          <div>
            <label style="color:#475569;font-size:10px;font-weight:bold;">المادة:</label>
            <select id="sa-subj-sel" style="width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:6px;font-size:11px;margin-top:2px;">
              ${SAUDI_SUBJECTS.map(s => `<option value="${s}">${s}</option>`).join('')}
            </select>
          </div>
          <div>
            <label style="color:#0f766e;font-size:10px;font-weight:bold;">رمز الفصل:</label>
            <input id="sa-section-code" type="text" placeholder="1 أو أ" value="1" style="width:100%;padding:5px;border:1.5px solid #0d9488;border-radius:6px;font-size:11px;font-weight:bold;text-align:center;margin-top:2px;background:#f0fdfa;color:#0f766e;">
          </div>
          <div>
            <label style="color:#475569;font-size:10px;font-weight:bold;">الفصول المحفوظة:</label>
            <select id="sa-class-sel" style="width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:6px;font-size:11px;margin-top:2px;"></select>
          </div>
        </div>

        <!-- عدّاد الحضور والغياب -->
        <div id="sa-stats-pill" style="background:#f8fafc;border:1px solid #e2e8f0;padding:7px;border-radius:8px;text-align:center;font-weight:bold;color:#0f766e;margin-bottom:8px;">
          الحضور: 0 طالب  |  الغياب: 0 طالب
        </div>

        <!-- قائمة طلاب الحصة (الجميع حاضر افتراضياً) -->
        <div id="sa-students-area" style="max-height:200px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:9px;padding:6px;margin-bottom:9px;background:#fff;">
          <div style="text-align:center;color:#64748b;padding:12px;line-height:1.6;">
            1. اضغط <b>فتح الجدول الدراسي</b> بالأعلى.<br>
            2. اختر الحصة ثم <b>رصد الغياب</b>.<br>
            3. سيظهر جميع الطلاب هنا (<b>حاضرين افتراضياً ✅</b>)؛ أزل الصح عن الغائب فقط ثم اضغط حفظ.
          </div>
        </div>

        <!-- زر الحفظ المتزامن مع منصة مدرستي -->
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

    document.getElementById('sa-v11-head').onclick = () => {
      const b = document.getElementById('sa-v11-body');
      const t = document.getElementById('sa-v11-toggle');
      const hide = b.style.display !== 'none';
      b.style.display = hide ? 'none' : 'block';
      t.textContent = hide ? '+' : '—';
    };

    document.getElementById('sa-go-schedule-btn').onclick = navigateToScheduleAndNearestLesson;
    document.getElementById('sa-class-sel').onchange = renderSelectedClassStudents;
    document.getElementById('sa-commit-madrasati').onclick = commitAttendanceToMadrasati;
    document.getElementById('sa-pr-all').onclick = () => printSheet('all');
    document.getElementById('sa-pr-pres').onclick = () => printSheet('present');
    document.getElementById('sa-pr-abs').onclick = () => printSheet('absent');

    refreshClassDropdown();
    autoDetectScheduleOrAttendance();
  }

  // 3. الانتقال الذكي إلى الجدول الدراسي وتمييز أقرب حصة
  function navigateToScheduleAndNearestLesson() {
    // إذا كنا بالفعل داخل صفحة الجدول الدراسي، نبحث عن أقرب حصة ونبرزها أو نفتحها
    const isAlreadyInSchedule = location.href.toLowerCase().includes('schedule') ||
      document.body.innerText.includes('الجدول الدراسي الأسبوعي') ||
      document.querySelectorAll('table td a[href*="Lesson"], table td a[href*="Lecture"], table td a[href*="Detail"]').length > 0;

    if (isAlreadyInSchedule) {
      highlightNearestLessonInSchedule(true);
      return;
    }

    // البحث عن رابط الجدول الدراسي في الصفحة الرئيسية أو القائمة الجانبية
    const scheduleLink = Array.from(document.querySelectorAll('a[href]')).find(a =>
      (a.innerText || '').includes('الجدول الدراسي') ||
      (a.getAttribute('href') || '').toLowerCase().includes('schoolschedule') ||
      (a.getAttribute('href') || '').toLowerCase().includes('teacherschedule')
    );

    if (scheduleLink && scheduleLink.href && !scheduleLink.href.endsWith('#')) {
      window.location.href = scheduleLink.href;
    } else if (scheduleLink) {
      scheduleLink.click();
    } else {
      // مسار مباشر احتياطي للجدول الدراسي في منصة مدرستي
      window.location.href = 'https://schools.madrasati.sa/SchoolSchedule';
    }
  }

  // تمييز أقرب حصة في صفحة الجدول الدراسي وتوجيه المعلم لها فوراً
  function highlightNearestLessonInSchedule(shouldScrollOrOpen) {
    const nearest = getNearestPeriod();
    const msgEl = document.getElementById('sa-sync-msg');

    // البحث عن جميع روابط الحصص داخل الجدول الدراسي
    const lessonAnchors = Array.from(document.querySelectorAll('table a[href], .fc-event, a[href*="Lesson"], a[href*="Attendance"]'))
      .filter(el => el.innerText && el.innerText.trim().length > 2 && !el.id.startsWith('sa-'));

    if (lessonAnchors.length > 0) {
      // محاولة مطابقة رقم الحصة الأقرب أو أخذ أقرب حصة متاحة لليوم
      let targetLesson = lessonAnchors.find(el => {
        const parentRowText = el.closest('tr')?.innerText || el.parentElement?.innerText || '';
        return parentRowText.includes(nearest.name) || parentRowText.includes(`(${nearest.num})`);
      }) || lessonAnchors[0];

      // تمييز الحصة المستهدفة بإطار أخضر واضح داخل الجدول
      targetLesson.style.outline = '3px solid #0d9488';
      targetLesson.style.backgroundColor = '#ccfbf1';
      targetLesson.style.borderRadius = '6px';
      targetLesson.style.padding = '3px 6px';

      if (msgEl) {
        msgEl.style.color = '#065f46';
        msgEl.textContent = `🎯 أقرب حصة محددة في الجدول: "${targetLesson.innerText.trim()}" — اضغط عليها لتحضير الطلاب`;
      }

      if (shouldScrollOrOpen) {
        targetLesson.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }

  // 4. التقاط طلاب الحصة تلقائياً وتحضيرهم بالاستثناء (الجميع حاضر افتراضياً)
  function autoDetectScheduleOrAttendance() {
    highlightNearestLessonInSchedule(false);

    // إذا كان هناك زر/تبويب "رصد الغياب" داخل صفحة الحصة ولم يُفتح جدوله بعد، ننبّه أو نكتشف الجدول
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
      // تجنب إعادة التعيين إذا تم تحميل نفس الطلاب بالفعل في هذه الجلسة
      if (livePageRows.length === matchedRows.length && livePageRows[0] === matchedRows[0]) return;

      const uniqueStudents = [...new Set(bestStudentList)];
      const subjVal = SAUDI_SUBJECTS.find(s => document.body.innerText.includes(s)) || document.getElementById('sa-subj-sel')?.value || 'الرياضيات';
      if (document.getElementById('sa-subj-sel')) document.getElementById('sa-subj-sel').value = subjVal;

      let codeVal = (document.getElementById('sa-section-code')?.value || '1').trim();
      const pageMatch = document.body.innerText.match(/(?:شعبة|فصل|الشعبة)\s*[:\-]?\s*([0-9أ-يA-Za-z]+)/);
      if (pageMatch) {
        codeVal = pageMatch[1];
        if (document.getElementById('sa-section-code')) document.getElementById('sa-section-code').value = codeVal;
      }

      const formattedKey = `${subjVal} - فصل (${codeVal})`;
      smartDB.classes[formattedKey] = {
        students: uniqueStudents,
        subject: subjVal,
        sectionCode: codeVal
      };
      smartDB.lastSync = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(smartDB));

      // ضبط جميع الطلاب في صفحة منصة مدرستي كـ "حاضر" افتراضياً (التحضير بالاستثناء)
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
        msgEl.textContent = `✅ تم تحضير (${uniqueStudents.length}) طالب تلقائياً — استبعد الغائب فقط ثم اضغط حفظ`;
      }
    }
  }

  function refreshClassDropdown(selectTitle) {
    const sel = document.getElementById('sa-class-sel');
    if (!sel) return;
    const keys = Object.keys(smartDB.classes);
    if (keys.length === 0) {
      sel.innerHTML = '<option value="">-- تلقائي عند فتح الحصة --</option>';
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
    if (entry.subject && document.getElementById('sa-subj-sel')) document.getElementById('sa-subj-sel').value = entry.subject;
    if (entry.sectionCode && document.getElementById('sa-section-code')) document.getElementById('sa-section-code').value = entry.sectionCode;

    activeStudentsList = entry.students.map((name, i) => ({
      name,
      present: true,
      rowEl: livePageRows[i] || null
    }));
    activeStudentsList.forEach(st => { if (st.rowEl) syncRowWithMadrasati(st.rowEl, true); });
    drawStudentsUI();
  }

  function drawStudentsUI() {
    const area = document.getElementById('sa-students-area');
    if (!area || activeStudentsList.length === 0) return;

    area.innerHTML = activeStudentsList.map((st, idx) => `
      <div class="sa-v11-row" data-i="${idx}" style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;margin-bottom:4px;border-radius:7px;background:${st.present ? '#ecfdf5' : '#fef2f2'};border:1px solid ${st.present ? '#a7f3d0' : '#fecaca'};cursor:pointer;">
        <span style="font-size:12px;font-weight:bold;color:#1e293b;">${idx + 1}. ${st.name}</span>
        <input type="checkbox" ${st.present ? 'checked' : ''} style="width:19px;height:19px;accent-color:#0d9488;cursor:pointer;">
      </div>
    `).join('');

    area.querySelectorAll('.sa-v11-row').forEach(el => {
      el.onclick = () => {
        const i = Number(el.getAttribute('data-i'));
        activeStudentsList[i].present = !activeStudentsList[i].present;
        // مزامنة فورية مع صف الطالب في منصة مدرستي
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

  // 5. مزامنة حالة الطالب (حاضر / غائب) مع عناصر الإدخال الرسمية في منصة مدرستي
  function syncRowWithMadrasati(row, isPresent) {
    if (!row) return;
    row.style.backgroundColor = isPresent ? '#ecfdf5' : '#fef2f2';
    const targetWord = isPresent ? 'حاضر' : 'غائب';

    // أ) إذا كانت قائمة منسدلة (Select)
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

    // ب) إذا كانت أزرار اختيار (Radio Buttons) أو ملصقات (Labels)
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

  // 6. الحفظ المتزامن والآلي للغياب داخل الحصة في منصة مدرستي بضغطة زر
  function commitAttendanceToMadrasati() {
    if (activeStudentsList.length === 0) {
      alert('الرجاء فتح الحصة من الجدول الدراسي أولاً لتظهر قائمة الطلاب.');
      return;
    }

    // إعادة تأكيد مزامنة جميع الطلاب مع حقول المنصة قبل الضغط على الحفظ
    activeStudentsList.forEach(st => {
      if (st.rowEl) syncRowWithMadrasati(st.rowEl, st.present);
    });

    // البحث عن زر الحفظ الرسمي داخل صفحة الحصة في منصة مدرستي
    const officialSaveBtn = Array.from(document.querySelectorAll('button, input[type="submit"], a.btn')).find(el => {
      if (el.id && el.id.startsWith('sa-')) return false;
      const txt = (el.textContent || el.value || '').trim();
      return txt === 'حفظ' || txt.includes('حفظ الغياب') || txt.includes('حفظ ورصد') || (txt.includes('حفظ') && txt.length <= 20);
    });

    if (officialSaveBtn) {
      const msgEl = document.getElementById('sa-sync-msg');
      if (msgEl) {
        msgEl.style.color = '#065f46';
        msgEl.textContent = '⏳ جاري اعتماد وحفظ الغياب رسمياً في منصة مدرستي...';
      }
      setTimeout(() => {
        officialSaveBtn.click();
      }, 250);
    } else {
      alert('تم ضبط حالات الحضور والغياب لجميع الطلاب في الصفحة. تأكد من فتح تبويب "رصد الغياب" داخل الحصة أو اضغط زر الحفظ المعتمد في المنصة.');
    }
  }

  // 7. الطباعة الفورية للكشوف
  function printSheet(mode) {
    if (activeStudentsList.length === 0) return alert('لا توجد قائمة طلاب محددة للطباعة حالياً.');
    const titles = { all: 'كشف الحضور والغياب الكامل', present: 'كشف الطلاب الحاضرين فقط', absent: 'كشف الطلاب الغائبين فقط' };
    const filtered = activeStudentsList.filter(s => mode === 'present' ? s.present : mode === 'absent' ? !s.present : true);
    const subj = document.getElementById('sa-subj-sel')?.value || '';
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
          المادة: <b>${subj}</b>  |  الفصل: <b>فصل (${code})</b>  |  التاريخ: ${today}  |  العدد: (${filtered.length}) طالب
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
    scanTimer = setTimeout(() => autoDetectScheduleOrAttendance(), 600);
  });
  domObserver.observe(document.body, { childList: true, subtree: true });
})();
