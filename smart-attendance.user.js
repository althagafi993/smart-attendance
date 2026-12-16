// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      9.0
// @description  تمييز تلقائي للشعب الدراسية (1، 2، 3...) ومنع تعارض الطلاب بين الفصول، مع التحضير بالاستثناء وحفظ الغياب والطباعة. تصميم: عبد الرحمن الثقفي.
// @author       عبد الرحمن الثقفي
// @match        https://schools.madrasati.sa/*
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  if (window.smartAttendanceV9) return;
  window.smartAttendanceV9 = true;

  const STORAGE_KEY = 'madrasati_smart_db_v9';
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

  // 1. منبه بداية الحصة التلقائي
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

  // 2. بناء النافذة العائمة المتجاوبة
  function buildFloatingUI() {
    if (document.getElementById('sa-v9-box')) return;
    if (location.pathname.toLowerCase().includes('login') || location.pathname.toLowerCase().includes('signin')) return;

    const box = document.createElement('div');
    box.id = 'sa-v9-box';
    box.style.cssText = `
      position: fixed; bottom: 72px; left: 12px; z-index: 999999;
      background: #ffffff; border: 2px solid #0d9488; border-radius: 16px;
      box-shadow: 0 12px 32px rgba(0,0,0,0.26); font-family: 'Segoe UI', Tahoma, sans-serif;
      width: min(368px, 92vw); max-height: 84vh; display: flex; flex-direction: column;
      direction: rtl; overflow: hidden;
    `;

    box.innerHTML = `
      <div id="sa-v9-head" style="background:linear-gradient(135deg,#0d9488,#0f766e);color:#fff;padding:11px 14px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;flex-shrink:0;">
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
        <span id="sa-v9-toggle" style="font-weight:bold;font-size:18px;padding:0 6px;">—</span>
      </div>

      <div id="sa-v9-body" style="padding:11px;overflow-y:auto;flex:1;font-size:12px;">
        <!-- شريط الالتقاط الذكي للشعب -->
        <div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:10px;padding:8px;margin-bottom:8px;">
          <button id="sa-grab-now-btn" type="button" style="width:100%;background:#0d9488;color:#fff;border:none;padding:8px;border-radius:8px;font-weight:bold;font-size:12px;cursor:pointer;">
            📥 استيراد طلاب الشعبة الحالية من الصفحة
          </button>
          <div id="sa-sync-msg" style="color:#065f46;font-size:11px;margin-top:5px;text-align:center;font-weight:bold;">
            ${smartDB.lastSync ? `الشعب المحفوظة: (${Object.keys(smartDB.classes).length}) • آخر تحديث: ${smartDB.lastSync}` : 'افتح الشعبة في مدرستي وسيتعرّف الكود على رقمها (1، 2، 3...)'}
          </div>
        </div>

        <!-- اختيار المرحلة والمادة -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:7px;">
          <div>
            <label style="color:#64748b;font-size:11px;font-weight:bold;">المرحلة:</label>
            <select id="sa-stage-sel" style="width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:7px;font-size:12px;margin-top:2px;">
              <option value="ثانوي">المرحلة الثانوية</option>
              <option value="متوسط">المرحلة المتوسطة</option>
            </select>
          </div>
          <div>
            <label style="color:#64748b;font-size:11px;font-weight:bold;">المادة التدريسية:</label>
            <select id="sa-subj-sel" style="width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:7px;font-size:12px;margin-top:2px;">
              ${SAUDI_SUBJECTS.map(s => `<option value="${s}">${s}</option>`).join('')}
            </select>
          </div>
        </div>

        <!-- اختيار الشعبة المميزة مع زر الحذف والتسمية -->
        <div style="margin-bottom:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <label style="color:#64748b;font-size:11px;font-weight:bold;">الصف والشعبة (مفصولة تلقائياً):</label>
            <div style="display:flex;gap:4px;">
              <button id="sa-rename-cls" type="button" title="تعديل اسم الشعبة" style="background:#e2e8f0;border:none;padding:2px 6px;border-radius:5px;font-size:10px;font-weight:bold;cursor:pointer;">✏️ تسمية</button>
              <button id="sa-delete-cls" type="button" title="حذف هذه الشعبة" style="background:#fee2e2;color:#991b1b;border:none;padding:2px 6px;border-radius:5px;font-size:10px;font-weight:bold;cursor:pointer;">🗑️ حذف</button>
            </div>
          </div>
          <select id="sa-class-sel" style="width:100%;padding:6px;border:1px solid #0d9488;border-radius:7px;font-size:12px;font-weight:bold;color:#0f766e;margin-top:3px;background:#f8fafc;"></select>
        </div>

        <!-- عدّاد الحضور والغياب -->
        <div id="sa-stats-pill" style="background:#f8fafc;border:1px solid #e2e8f0;padding:7px;border-radius:8px;text-align:center;font-weight:bold;color:#0f766e;margin-bottom:8px;">
          الحضور: 0 | الغياب: 0
        </div>

        <!-- قائمة الطلاب -->
        <div id="sa-students-area" style="max-height:190px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:9px;padding:6px;margin-bottom:9px;background:#fff;">
          <div style="text-align:center;color:#64748b;padding:12px;">
            افتح <b>سجلات متابعة الفصول</b> أو <b>رصد الغياب</b> لأي شعبة (1 أو 2 أو 3) وسيتم حفظها باسمها المستقل.
          </div>
        </div>

        <!-- زر الحفظ الرسمي في مدرستي -->
        <button id="sa-commit-madrasati" type="button" style="width:100%;background:#0f766e;color:#fff;border:none;padding:10px;border-radius:9px;font-weight:bold;font-size:13px;cursor:pointer;margin-bottom:7px;">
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

    document.getElementById('sa-v9-head').onclick = () => {
      const b = document.getElementById('sa-v9-body');
      const t = document.getElementById('sa-v9-toggle');
      const hide = b.style.display !== 'none';
      b.style.display = hide ? 'none' : 'block';
      t.textContent = hide ? '+' : '—';
    };

    document.getElementById('sa-grab-now-btn').onclick = () => smartExtractFromCurrentScreen(true);
    document.getElementById('sa-class-sel').onchange = renderSelectedClassStudents;
    document.getElementById('sa-rename-cls').onclick = renameCurrentClass;
    document.getElementById('sa-delete-cls').onclick = deleteCurrentClass;
    document.getElementById('sa-commit-madrasati').onclick = commitAttendanceToMadrasati;
    document.getElementById('sa-pr-all').onclick = () => printSheet('all');
    document.getElementById('sa-pr-pres').onclick = () => printSheet('present');
    document.getElementById('sa-pr-abs').onclick = () => printSheet('absent');

    refreshClassDropdown();
    smartExtractFromCurrentScreen(false);
  }

  // 3. دالة ذكية لاستخراج اسم الصف ورقم الشعبة بدقة (ثالث ثانوي 1، ثالث ثانوي 2، ثالث ثانوي 3...)
  function detectExactSectionTitle(studentCount, firstStudentName) {
    // أ) جمع كافة الخيارات المحددة في جميع القوائم المنسدلة بالصفحة (المرحلة + الصف + رقم الشعبة)
    const activeDropdowns = Array.from(document.querySelectorAll('select'))
      .filter(s => !s.id.startsWith('sa-') && s.options.length > 0)
      .map(s => s.options[s.selectedIndex]?.textContent.trim())
      .filter(t => t && !t.includes('اختر') && !t.includes('الكل') && !t.includes('حاضر') && !t.includes('غائب') && !t.includes('متأخر'));

    // ب) البحث في عناوين الصفحة وشاراتها عن نصوص مثل: "ثالث ثانوي 1" أو "شعبة 2" أو "فصل 3"
    const headerCandidates = Array.from(document.querySelectorAll('h1, h2, h3, h4, .card-title, .page-title, .badge, .breadcrumb li, label, span'))
      .map(el => el.innerText?.trim().replace(/\s+/g, ' '))
      .filter(t => t && t.length >= 4 && t.length <= 55 && (
        /(أول|ثاني|ثالث)\s*(متوسط|ثانوي)\s*[-/\\]?\s*\d+/.test(t) ||
        /(شعبة|فصل|الشعبة)\s*[:\-]?\s*\d+/.test(t)
      ));

    let rawLabel = '';
    if (headerCandidates.length > 0) {
      rawLabel = headerCandidates[0];
    } else if (activeDropdowns.length > 0) {
      // دمج جميع القوائم المنسدلة (بما فيها القائمة الثالثة الخاصة برقم الشعبة 1 أو 2 أو 3)
      rawLabel = activeDropdowns.join(' - ');
    } else {
      rawLabel = (document.querySelector('h1, h2, h3, .card-title')?.innerText || 'فصل دراسي').trim().replace(/\s+/g, ' ');
    }

    // ج) إذا لم يحتوي العنوان على رقم شعبة صريح وكان هناك فصل محفوظ بنفس الاسم لطلاب مختلفين، نميّزه تلقائياً برقم تسلسلي
    const existingKeys = Object.keys(smartDB.classes);
    for (const key of existingKeys) {
      const savedObj = smartDB.classes[key];
      const savedStudents = Array.isArray(savedObj) ? savedObj : savedObj.students;
      // إذا تطابق أول طالب تماماً فهذه هي نفس الشعبة، نحدّثها بنفس المفتاح
      if (savedStudents && savedStudents[0] === firstStudentName && savedStudents.length === studentCount) {
        return key;
      }
    }

    // إذا كان الاسم مكرراً لطلاب مختلفين (شعبة جديدة بدون رقم ظاهر)، نضيف رقم الشعبة تلقائياً (شعبة 1، شعبة 2...)
    if (smartDB.classes[rawLabel]) {
      let counter = 2;
      while (smartDB.classes[`${rawLabel} (شعبة ${counter})`]) {
        counter++;
      }
      return `${rawLabel} (شعبة ${counter})`;
    }

    return rawLabel;
  }

  // 4. المحرك الذكي لاستخراج أسماء الطلاب من الصفحة الحالية
  function smartExtractFromCurrentScreen(isManualClick) {
    const msgEl = document.getElementById('sa-sync-msg');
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
      const uniqueStudents = [...new Set(bestStudentList)];
      const exactClassTitle = detectExactSectionTitle(uniqueStudents.length, uniqueStudents[0]);

      // اكتشاف المرحلة والمادة تلقائياً
      const pageText = document.body.innerText;
      const detectedStage = (exactClassTitle.includes('متوسط') || pageText.includes('المتوسطة')) ? 'متوسط' : 'ثانوي';
      const detectedSubj = SAUDI_SUBJECTS.find(s => exactClassTitle.includes(s) || pageText.includes(s)) || document.getElementById('sa-subj-sel')?.value || 'الرياضيات';

      smartDB.classes[exactClassTitle] = {
        students: uniqueStudents,
        stage: detectedStage,
        subject: detectedSubj
      };
      smartDB.lastSync = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(smartDB));

      livePageRows = matchedRows;
      matchedRows.forEach(r => applyToMadrasatiRow(r, true));

      refreshClassDropdown(exactClassTitle);
      if (msgEl) {
        msgEl.style.color = '#065f46';
        msgEl.textContent = `✅ تم حفظ "${exactClassTitle}" (${uniqueStudents.length} طالب) دون تعارض!`;
      }
    } else if (isManualClick && msgEl) {
      msgEl.style.color = '#b45309';
      msgEl.textContent = '⚠️ اختر الشعبة أولاً ليظهر جدول الطلاب في الصفحة ثم اضغط الزر.';
    }
  }

  function refreshClassDropdown(selectTitle) {
    const sel = document.getElementById('sa-class-sel');
    if (!sel) return;
    const keys = Object.keys(smartDB.classes);
    if (keys.length === 0) {
      sel.innerHTML = '<option value="">-- بانتظار فتح أي شعبة لسحب الطلاب --</option>';
      return;
    }
    sel.innerHTML = keys.map(k => {
      const entry = smartDB.classes[k];
      const count = Array.isArray(entry) ? entry.length : entry.students.length;
      return `<option value="${k}">${k} (${count} طالب)</option>`;
    }).join('');

    if (selectTitle && smartDB.classes[selectTitle]) {
      sel.value = selectTitle;
    }
    renderSelectedClassStudents();
  }

  function renderSelectedClassStudents() {
    const sel = document.getElementById('sa-class-sel');
    const className = sel?.value;
    if (!className || !smartDB.classes[className]) return;

    const entry = smartDB.classes[className];
    const names = Array.isArray(entry) ? entry : entry.students;

    if (!Array.isArray(entry)) {
      if (entry.stage && document.getElementById('sa-stage-sel')) document.getElementById('sa-stage-sel').value = entry.stage;
      if (entry.subject && document.getElementById('sa-subj-sel')) document.getElementById('sa-subj-sel').value = entry.subject;
    }

    activeStudentsList = names.map((name, i) => ({
      name,
      present: true,
      rowEl: livePageRows[i] || null
    }));
    drawStudentsUI();
  }

  function renameCurrentClass() {
    const sel = document.getElementById('sa-class-sel');
    const oldName = sel?.value;
    if (!oldName || !smartDB.classes[oldName]) return;
    const newName = prompt('اكتب الاسم المميّز لهذه الشعبة (مثال: ثالث ثانوي 1 - رياضيات):', oldName);
    if (newName && newName.trim() && newName.trim() !== oldName) {
      smartDB.classes[newName.trim()] = smartDB.classes[oldName];
      delete smartDB.classes[oldName];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(smartDB));
      refreshClassDropdown(newName.trim());
    }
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
      <div class="sa-v9-row" data-i="${idx}" style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;margin-bottom:4px;border-radius:7px;background:${st.present ? '#ecfdf5' : '#fef2f2'};border:1px solid ${st.present ? '#a7f3d0' : '#fecaca'};cursor:pointer;">
        <span style="font-size:12px;font-weight:bold;color:#1e293b;">${idx + 1}. ${st.name}</span>
        <input type="checkbox" ${st.present ? 'checked' : ''} style="width:18px;height:18px;accent-color:#0d9488;cursor:pointer;">
      </div>
    `).join('');

    area.querySelectorAll('.sa-v9-row').forEach(el => {
      el.onclick = () => {
        const i = Number(el.getAttribute('data-i'));
        activeStudentsList[i].present = !activeStudentsList[i].present;
        if (activeStudentsList[i].rowEl) {
          applyToMadrasatiRow(activeStudentsList[i].rowEl, activeStudentsList[i].present);
        }
        drawStudentsUI();
      };
    });

    const p = activeStudentsList.filter(s => s.present).length;
    const a = activeStudentsList.length - p;
    document.getElementById('sa-stats-pill').textContent = `الحضور: ${p} طالب  |  الغياب: ${a} طالب`;
  }

  function applyToMadrasatiRow(row, isPresent) {
    if (!row) return;
    const hasAttendanceControl = row.querySelector('select, input[type="radio"]');
    if (!hasAttendanceControl) return;

    row.style.backgroundColor = isPresent ? '#ecfdf5' : '#fef2f2';
    const kw = isPresent ? 'حاضر' : 'غائب';

    const sel = row.querySelector('select');
    if (sel) {
      for (const opt of sel.options) {
        if (opt.text.includes(kw)) {
          sel.value = opt.value;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
          return;
        }
      }
    }
    row.querySelectorAll('input[type="radio"], label').forEach(el => {
      if ((el.textContent || '').includes(kw)) el.click();
    });
  }

  function commitAttendanceToMadrasati() {
    const hasLiveControls = livePageRows.some(r => r && r.querySelector('select, input[type="radio"]'));
    if (!hasLiveControls) {
      alert('تم حفظ الشعبة وطلابها بنجاح! لإثبات الغياب رسمياً في مدرستي، افتح الحصة من "الجدول الدراسي" ← "رصد الغياب" واضغط هذا الزر.');
      return;
    }
    const saveBtn = Array.from(document.querySelectorAll('button, input[type="submit"], a.btn')).find(
      el => (el.textContent || el.value || '').includes('حفظ') && !el.id.startsWith('sa-')
    );
    if (saveBtn) {
      saveBtn.click();
    } else {
      alert('تم تحديث حالات الطلاب في الصفحة. اضغط زر الحفظ المعتمد أسفل صفحة مدرستي.');
    }
  }

  function printSheet(mode) {
    if (activeStudentsList.length === 0) return alert('لا توجد قائمة طلاب محددة للطباعة حالياً.');
    const titles = { all: 'كشف الحضور والغياب الكامل', present: 'كشف الطلاب الحاضرين فقط', absent: 'كشف الطلاب الغائبين فقط' };
    const filtered = activeStudentsList.filter(s => mode === 'present' ? s.present : mode === 'absent' ? !s.present : true);
    const stage = document.getElementById('sa-stage-sel')?.value || '';
    const subj = document.getElementById('sa-subj-sel')?.value || '';
    const cls = document.getElementById('sa-class-sel')?.value || '';
    const today = new Date().toLocaleDateString('ar-SA');

    const w = window.open('', '_blank', 'width=800,height=600');
    w.document.write(`
      <html lang="ar" dir="rtl">
      <head><title>${titles[mode]}</title>
      <style>
        body{font-family:Tahoma,sans-serif;padding:22px;} h2{text-align:center;color:#0f766e;margin-bottom:4px;}
        .info{text-align:center;font-size:13px;color:#334155;margin-bottom:14px;}
        table{width:100%;border-collapse:collapse;} th,td{border:1px solid #cbd5e1;padding:8px;text-align:right;font-size:13px;}
        th{background:#0f766e;color:#fff;} .sig{margin-top:20px;text-align:center;font-weight:bold;color:#0f766e;font-size:12px;}
      </style></head>
      <body>
        <h2>${titles[mode]}</h2>
        <div class="info">المرحلة: ${stage} • المادة: ${subj} • الصف والشعبة: <b>${cls}</b><br>التاريخ: ${today} • العدد: (${filtered.length})</div>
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
    scanTimer = setTimeout(() => smartExtractFromCurrentScreen(false), 900);
  });
  domObserver.observe(document.body, { childList: true, subtree: true });
})();
