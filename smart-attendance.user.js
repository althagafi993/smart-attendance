// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      15.0
// @description  قراءة ديناميكية مباشرة من الصفحة وداخل الإطارات الفرعية (iframe)، ربط فعلي مع أزرار حاضر/غائب في منصة مدرستي، تحضير بالاستثناء وحفظ بضغطة زر. تصميم: عبد الرحمن الثقفي.
// @author       عبد الرحمن الثقفي
// @match        https://schools.madrasati.sa/*
// @allFrames    true
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  // منع التشغيل داخل الإطارات الفرعية كواجهة مستقلة، الواجهة تظهر في الإطار الرئيسي فقط
  if (window.top !== window.self) return;
  if (window.smartAttendanceV15) return;
  window.smartAttendanceV15 = true;

  const STORAGE_KEY = 'madrasati_smart_db_v15';
  let smartDB = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{"classes":{}}');
  let activeStudentsList = []; // [{ name, present, presentBtn, absentBtn, rowEl }]
  let lastSignature = '';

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

  // 2. الحصول على جميع المستندات (الصفحة الرئيسية + جميع إطارات iframe داخل مدرستي)
  function getAllAccessibleDocuments() {
    const docs = [document];
    const iframes = Array.from(document.querySelectorAll('iframe'));
    for (const frame of iframes) {
      try {
        if (frame.contentDocument && frame.contentDocument.body) {
          docs.push(frame.contentDocument);
        }
      } catch (e) {
        // تجاهل الإطارات الخارجية المحمية
      }
    }
    return docs;
  }

  // 3. قراءة ديناميكية مباشرة لبيانات الحصة الحالية من الصفحة فقط (دون تخزين نصوص قديمة)
  function readLiveLessonMetadata(docs) {
    let combinedText = '';
    for (const d of docs) {
      combinedText += '\n' + (d.body ? d.body.innerText : '');
    }

    // البحث عن سطر الحصة والدرس والصف مثل: "الحصة الثالثة ... حل نظام من معادلتين خطيتين بالتعويض الثالث متوسط"
    const periodMatch = combinedText.match(/(الحصة\s+(?:الأولى|الثانية|الثالثة|الرابعة|الخامسة|السادسة|السابعة|الثامنة))/);
    const gradeMatch = combinedText.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))(?:\s*[-/\\]?\s*([0-9أ-يA-Za-z]+))?/);

    const periodName = periodMatch ? periodMatch[1] : '';
    const gradeName = gradeMatch ? gradeMatch[1].trim() : '';
    const sectionCode = (gradeMatch && gradeMatch[2] && !['ص', 'م', 'من', 'إلى'].includes(gradeMatch[2])) ? gradeMatch[2].trim() : '';

    let stage = 'ثانوي';
    if (gradeName.includes('ابتدائي') || combinedText.includes('الابتدائية')) stage = 'ابتدائي';
    else if (gradeName.includes('متوسط') || combinedText.includes('المتوسطة')) stage = 'متوسط';

    // استخراج عنوان الدرس من ترويسة الصفحة
    let lessonTitle = '';
    for (const d of docs) {
      const headings = Array.from(d.querySelectorAll('h1, h2, h3, h4, .lesson-title, .card-title'));
      for (const h of headings) {
        const t = (h.innerText || '').trim().replace(/\s+/g, ' ');
        if (t.length >= 4 && t.length <= 70 && !t.includes('أداة التحضير') && !t.includes('مدرستي') && !t.includes('الجدول الدراسي')) {
          lessonTitle = t;
          break;
        }
      }
      if (lessonTitle) break;
    }

    const detectedSubject = ALL_SAUDI_SUBJECTS.find(s => combinedText.includes(s)) || '';

    return {
      periodName,
      gradeName,
      sectionCode,
      stage,
      lessonTitle,
      detectedSubject
    };
  }

  // 4. بناء واجهة الأداة العائمة
  function buildFloatingUI() {
    if (document.getElementById('sa-v15-box')) return;
    if (location.pathname.toLowerCase().includes('login') || location.pathname.toLowerCase().includes('signin')) return;

    const box = document.createElement('div');
    box.id = 'sa-v15-box';
    box.style.cssText = `
      position: fixed; bottom: 72px; left: 12px; z-index: 999999;
      background: #ffffff; border: 2px solid #0d9488; border-radius: 16px;
      box-shadow: 0 12px 32px rgba(0,0,0,0.26); font-family: 'Segoe UI', Tahoma, sans-serif;
      width: min(385px, 92vw); max-height: 86vh; display: flex; flex-direction: column;
      direction: rtl; overflow: hidden;
    `;

    box.innerHTML = `
      <div id="sa-v15-head" style="background:linear-gradient(135deg,#0d9488,#0f766e);color:#fff;padding:11px 14px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;flex-shrink:0;">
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
        <span id="sa-v15-toggle" style="font-weight:bold;font-size:18px;padding:0 6px;">—</span>
      </div>

      <div id="sa-v15-body" style="padding:11px;overflow-y:auto;flex:1;font-size:12px;">
        <!-- زر الذهاب للجدول الدراسي -->
        <button id="sa-go-schedule-btn" type="button" style="width:100%;background:linear-gradient(135deg,#0f766e,#115e59);color:#fff;border:none;padding:11px 10px;border-radius:10px;font-weight:bold;font-size:13px;cursor:pointer;margin-bottom:8px;box-shadow:0 4px 10px rgba(15,118,110,0.25);">
          📅 فتح الجدول الدراسي والذهاب للحصة
        </button>

        <!-- بطاقة البيانات الديناميكية للحصة المفتوحة حالياً -->
        <div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:9px;padding:8px 9px;margin-bottom:8px;">
          <div id="sa-live-lesson-info" style="color:#0f766e;font-size:11.5px;font-weight:bold;text-align:center;line-height:1.5;">
            ⏳ بانتظار فتح الحصة من الجدول الدراسي...
          </div>
          <button id="sa-rescan-btn" type="button" style="width:100%;margin-top:6px;background:#0d9488;color:#fff;border:none;padding:6px;border-radius:7px;font-size:11.5px;font-weight:bold;cursor:pointer;">
            🔄 تحديث واستيراد طلاب الصفحة الحالية الآن
          </button>
        </div>

        <!-- المرحلة والمادة ورمز الفصل -->
        <div style="display:grid;grid-template-columns:0.85fr 1.35fr 0.8fr;gap:5px;margin-bottom:7px;">
          <div>
            <label style="color:#475569;font-size:10px;font-weight:bold;">المرحلة:</label>
            <select id="sa-stage-sel" style="width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:6px;font-size:11px;margin-top:2px;">
              <option value="ابتدائي">ابتدائي</option>
              <option value="متوسط">متوسط</option>
              <option value="ثانوي">ثانوي</option>
            </select>
          </div>
          <div>
            <label style="color:#475569;font-size:10px;font-weight:bold;">المادة التدريسية:</label>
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
            افتح الحصة من الجدول الدراسي؛ وستظهر قائمة الطلاب هنا تلقائياً (<b>الجميع حاضر ✅</b>) لتستبعد الغائب فقط ثم تضغط حفظ.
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

    document.getElementById('sa-v15-head').onclick = () => {
      const b = document.getElementById('sa-v15-body');
      const t = document.getElementById('sa-v15-toggle');
      const hide = b.style.display !== 'none';
      b.style.display = hide ? 'none' : 'block';
      t.textContent = hide ? '+' : '—';
    };

    document.getElementById('sa-go-schedule-btn').onclick = navigateToSchedule;
    document.getElementById('sa-rescan-btn').onclick = () => {
      lastSignature = '';
      scanAndSyncMadrasati(true);
    };
    document.getElementById('sa-class-sel').onchange = renderSelectedClassStudents;
    document.getElementById('sa-delete-cls').onclick = deleteCurrentClass;
    document.getElementById('sa-commit-madrasati').onclick = commitAttendanceToMadrasati;
    document.getElementById('sa-pr-all').onclick = () => printSheet('all');
    document.getElementById('sa-pr-pres').onclick = () => printSheet('present');
    document.getElementById('sa-pr-abs').onclick = () => printSheet('absent');

    refreshClassDropdown();
    scanAndSyncMadrasati(false);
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

  // 5. المسح الشامل للصفحة والإطارات الفرعية (iframe) واستخراج الطلاب وأزرار الحضور الحقيقية
  function scanAndSyncMadrasati(isManualClick) {
    const docs = getAllAccessibleDocuments();
    const meta = readLiveLessonMetadata(docs);
    const infoBox = document.getElementById('sa-live-lesson-info');

    // تحديث شريط معلومات الحصة ديناميكياً من الصفحة المفتوحة حالياً فقط
    if (infoBox) {
      const liveParts = [meta.periodName, meta.lessonTitle, meta.gradeName].filter(Boolean);
      if (liveParts.length > 0) {
        infoBox.style.color = '#0f766e';
        infoBox.textContent = `📌 الصفحة الحالية: ${liveParts.join(' • ')}`;
      } else {
        infoBox.style.color = '#475569';
        infoBox.textContent = 'افتح الحصة من الجدول الدراسي لعرض الطلاب وتحضيرهم';
      }
    }

    // تحديث المرحلة والمادة ورمز الفصل تلقائياً من الصفحة المفتوحة
    if (meta.stage && document.getElementById('sa-stage-sel')) {
      document.getElementById('sa-stage-sel').value = meta.stage;
    }
    if (meta.detectedSubject && document.getElementById('sa-subj-input')) {
      document.getElementById('sa-subj-input').value = meta.detectedSubject;
    }
    if (meta.sectionCode && document.getElementById('sa-section-code')) {
      document.getElementById('sa-section-code').value = meta.sectionCode;
    }

    // البحث عن صفوف الطلاب في الصفحة الرئيسية وداخل جميع إطارات iframe
    let foundRows = [];

    for (const d of docs) {
      // البحث عن كل صف <tr> أو عنصر يحتوي على زر "حاضر" أو "غائب" أو عمود "اسم الطالب"
      const candidateRows = Array.from(d.querySelectorAll('table tbody tr, table tr, .row, .list-group-item')).filter(el => {
        if (el.closest('#sa-v15-box')) return false;
        const txt = el.innerText || '';
        // الصف المستهدف يحتوي على أزرار (حاضر / غائب) أو خلايا جدول فيها اسم طالب
        const hasButtons = Array.from(el.querySelectorAll('button, a, input[type="radio"]')).some(btn => {
          const bTxt = (btn.innerText || btn.value || '').trim();
          return bTxt === 'حاضر' || bTxt === 'غائب';
        });
        return hasButtons || (el.tagName === 'TR' && el.querySelectorAll('td').length >= 2);
      });

      for (const row of candidateRows) {
        const cleanName = extractStudentNameFromRow(row);
        if (!cleanName) continue;

        // العثور على زر "حاضر" وزر "غائب" الفعليين داخل نفس الصف في مدرستي
        const clickableControls = Array.from(row.querySelectorAll('button, a, label, input[type="radio"]'));
        const presentBtn = clickableControls.find(c => (c.innerText || c.value || '').trim() === 'حاضر');
        const absentBtn = clickableControls.find(c => (c.innerText || c.value || '').trim() === 'غائب');

        if (!foundRows.some(item => item.name === cleanName)) {
          foundRows.push({
            name: cleanName,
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

      const stageVal = document.getElementById('sa-stage-sel')?.value || meta.stage;
      const subjVal = document.getElementById('sa-subj-input')?.value || meta.detectedSubject || 'المادة';
      const codeVal = document.getElementById('sa-section-code')?.value || meta.sectionCode || '1';
      const labelPrefix = meta.gradeName || subjVal;
      const formattedKey = `${labelPrefix} - فصل (${codeVal})${meta.periodName ? ' - ' + meta.periodName : ''}`;

      smartDB.classes[formattedKey] = {
        students: foundRows.map(r => r.name),
        stage: stageVal,
        subject: subjVal,
        sectionCode: codeVal
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(smartDB));

      // التحضير بالاستثناء: تفعيل "حاضر" للجميع افتراضياً
      activeStudentsList = foundRows.map(r => {
        setStudentStateInMadrasati(r, true);
        return {
          name: r.name,
          present: true,
          presentBtn: r.presentBtn,
          absentBtn: r.absentBtn,
          rowEl: r.rowEl
        };
      });

      refreshClassDropdown(formattedKey);
      drawStudentsUI();

      if (infoBox) {
        infoBox.style.color = '#065f46';
        infoBox.textContent = `✅ تم استيراد (${activeStudentsList.length}) طالب من الصفحة الحالية وتحضيرهم آلياً`;
      }
    } else if (isManualClick && infoBox) {
      infoBox.style.color = '#b45309';
      infoBox.textContent = '⚠️ لم يظهر جدول الطلاب بعد؛ تأكد من فتح الحصة ثم اضغط التحديث مرة أخرى.';
    }
  }

  function extractStudentNameFromRow(row) {
    // إذا كان صف جدول <tr>، نفحص الخلايا <td> أولاً لأن عمود الاسم يكون واضحاً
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

  // 6. الضغط الفعلي على زر "حاضر" أو "غائب" في منصة مدرستي لكل طالب
  function setStudentStateInMadrasati(stObj, isPresent) {
    if (stObj.rowEl) {
      stObj.rowEl.style.backgroundColor = isPresent ? '#ecfdf5' : '#fef2f2';
    }

    if (isPresent && stObj.presentBtn) {
      stObj.presentBtn.click();
      return;
    }
    if (!isPresent && stObj.absentBtn) {
      stObj.absentBtn.click();
      return;
    }

    // بديل في حال كانت قائمة منسدلة Select
    if (stObj.rowEl) {
      const sel = stObj.rowEl.querySelector('select');
      const kw = isPresent ? 'حاضر' : 'غائب';
      if (sel) {
        for (const opt of sel.options) {
          if (opt.text.includes(kw)) {
            sel.value = opt.value;
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            return;
          }
        }
      }
    }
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
      presentBtn: currentRefs[i]?.presentBtn || null,
      absentBtn: currentRefs[i]?.absentBtn || null,
      rowEl: currentRefs[i]?.rowEl || null
    }));
    activeStudentsList.forEach(st => setStudentStateInMadrasati(st, true));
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
      <div class="sa-v15-row" data-i="${idx}" style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;margin-bottom:4px;border-radius:7px;background:${st.present ? '#ecfdf5' : '#fef2f2'};border:1px solid ${st.present ? '#a7f3d0' : '#fecaca'};cursor:pointer;">
        <span style="font-size:12px;font-weight:bold;color:#1e293b;">${idx + 1}. ${st.name}</span>
        <input type="checkbox" ${st.present ? 'checked' : ''} style="width:19px;height:19px;accent-color:#0d9488;cursor:pointer;">
      </div>
    `).join('');

    area.querySelectorAll('.sa-v15-row').forEach(el => {
      el.onclick = () => {
        const i = Number(el.getAttribute('data-i'));
        activeStudentsList[i].present = !activeStudentsList[i].present;
        setStudentStateInMadrasati(activeStudentsList[i], activeStudentsList[i].present);
        drawStudentsUI();
      };
    });

    const p = activeStudentsList.filter(s => s.present).length;
    const a = activeStudentsList.length - p;
    document.getElementById('sa-stats-pill').textContent = `الحضور: ${p} طالب  |  الغياب: ${a} طالب`;
  }

  // 7. الحفظ المتزامن داخل الصفحة أو الإطار الفرعي بضغطة زر
  function commitAttendanceToMadrasati() {
    if (activeStudentsList.length === 0) {
      alert('الرجاء فتح الحصة أولاً ليظهر الطلاب في الأداة.');
      return;
    }

    activeStudentsList.forEach(st => setStudentStateInMadrasati(st, st.present));

    const docs = getAllAccessibleDocuments();
    let saveButtonFound = null;

    for (const d of docs) {
      saveButtonFound = Array.from(d.querySelectorAll('button, input[type="submit"], a.btn')).find(el => {
        if (el.id && el.id.startsWith('sa-')) return false;
        const txt = (el.innerText || el.value || '').trim();
        return (txt === 'حفظ' || txt.includes('حفظ الغياب') || txt.includes('حفظ ورصد') || (txt.includes('حفظ') && txt.length <= 20)) && el.offsetParent !== null;
      });
      if (saveButtonFound) break;
    }

    if (saveButtonFound) {
      const infoBox = document.getElementById('sa-live-lesson-info');
      if (infoBox) {
        infoBox.style.color = '#065f46';
        infoBox.textContent = '⏳ جاري حفظ الغياب رسمياً في منصة مدرستي...';
      }
      setTimeout(() => saveButtonFound.click(), 250);
    } else {
      alert('تم تحديث أزرار (حاضر / غائب) لجميع الطلاب في المنصة بنجاح! انزل لأسفل صفحة الطلاب واضغط زر "حفظ" المعتمد.');
    }
  }

  // 8. طباعة الكشوف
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

  // مراقبة مستمرة للصفحة والإطارات الفرعية كل ثانية لالتقاط الطلاب فور تحميلهم
  window.addEventListener('load', buildFloatingUI);
  setInterval(() => {
    buildFloatingUI();
    scanAndSyncMadrasati(false);
  }, 1500);
})();
