// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      7.0
// @description  استيراد آلي للفصول والطلاب والمواد من منصة مدرستي، وتحضير الطلاب بالاستثناء وحفظ الغياب بضغطة زر. تصميم: عبد الرحمن الثقفي.
// @author       عبد الرحمن الثقفي
// @match        https://schools.madrasati.sa/*
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  if (window.smartAttendanceV7) return;
  window.smartAttendanceV7 = true;

  // قاعدة بيانات محلية داخل متصفح المعلم لحفظ الفصول والطلاب المسحوبين من مدرستي
  const STORAGE_KEY = 'madrasati_smart_db_v7';
  let smartDB = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{"classes":{},"lastSync":""}');
  let livePageRows = []; // صفوف الطلاب في صفحة الحصة المفتوحة حالياً

  // قائمة مواد المتوسط والثانوي المعتمدة للاختيار السريع
  const SAUDI_SUBJECTS = [
    "القرآن الكريم وتفسيره", "الدراسات الإسلامية", "لغتي الخالدة", "الكفايات اللغوية",
    "الرياضيات", "العلوم", "الفيزياء", "الكيمياء", "الأحياء", "علم البيئة",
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

  // 2. بناء النافذة العائمة المتجاوبة (تعمل على الكمبيوتر والجوال معاً)
  function buildFloatingUI() {
    if (document.getElementById('sa-v7-box')) return;
    if (location.pathname.toLowerCase().includes('login') || location.pathname.toLowerCase().includes('signin')) return;

    const box = document.createElement('div');
    box.id = 'sa-v7-box';
    box.style.cssText = `
      position: fixed; bottom: 72px; left: 12px; z-index: 999999;
      background: #ffffff; border: 2px solid #0d9488; border-radius: 16px;
      box-shadow: 0 12px 32px rgba(0,0,0,0.26); font-family: 'Segoe UI', Tahoma, sans-serif;
      width: min(355px, 92vw); max-height: 80vh; display: flex; flex-direction: column;
      direction: rtl; overflow: hidden;
    `;

    box.innerHTML = `
      <div id="sa-v7-head" style="background:linear-gradient(135deg,#0d9488,#0f766e);color:#fff;padding:11px 14px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;flex-shrink:0;">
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
        <span id="sa-v7-toggle" style="font-weight:bold;font-size:18px;padding:0 6px;">—</span>
      </div>

      <div id="sa-v7-body" style="padding:11px;overflow-y:auto;flex:1;font-size:12px;">
        <!-- شريط المزامنة التلقائية لبيانات المعلم -->
        <div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:10px;padding:8px;margin-bottom:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <span style="font-weight:bold;color:#0f766e;">🔄 استيراد بيانات المعلم:</span>
            <button id="sa-sync-all-btn" type="button" style="background:#0d9488;color:#fff;border:none;padding:5px 10px;border-radius:7px;font-weight:bold;font-size:11px;cursor:pointer;">
              سحب الفصول والطلاب
            </button>
          </div>
          <div id="sa-sync-msg" style="color:#475569;font-size:11px;margin-top:4px;">
            ${smartDB.lastSync ? `آخر مزامنة: ${smartDB.lastSync}` : 'اضغط لسحب فصولك وطلابك من مدرستي تلقائياً'}
          </div>
        </div>

        <!-- اختيار المرحلة والمادة والفصل -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;">
          <div>
            <label style="color:#64748b;font-size:11px;font-weight:bold;">المرحلة:</label>
            <select id="sa-stage-sel" style="width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:7px;font-size:12px;margin-top:2px;">
              <option value="متوسط">المرحلة المتوسطة</option>
              <option value="ثانوي">المرحلة الثانوية</option>
            </select>
          </div>
          <div>
            <label style="color:#64748b;font-size:11px;font-weight:bold;">المادة التدريسية:</label>
            <select id="sa-subj-sel" style="width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:7px;font-size:12px;margin-top:2px;">
              ${SAUDI_SUBJECTS.map(s => `<option value="${s}">${s}</option>`).join('')}
            </select>
          </div>
        </div>

        <div style="margin-bottom:8px;">
          <label style="color:#64748b;font-size:11px;font-weight:bold;">الفصل الدراسي / الحصة:</label>
          <select id="sa-class-sel" style="width:100%;padding:6px;border:1px solid #cbd5e1;border-radius:7px;font-size:12px;margin-top:2px;"></select>
        </div>

        <!-- عدّاد الحضور والغياب -->
        <div id="sa-stats-pill" style="background:#f8fafc;border:1px solid #e2e8f0;padding:7px;border-radius:8px;text-align:center;font-weight:bold;color:#0f766e;margin-bottom:8px;">
          الحضور: 0 | الغياب: 0
        </div>

        <!-- قائمة الطلاب -->
        <div id="sa-students-area" style="max-height:200px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:9px;padding:6px;margin-bottom:9px;background:#fff;">
          <div style="text-align:center;color:#64748b;padding:12px;">
            اختر فصلاً من الأعلى أو افتح صفحة <b>رصد الغياب</b> للحصة وستظهر الأسماء هنا فوراً.
          </div>
        </div>

        <!-- زر الحفظ الرسمي في مدرستي -->
        <button id="sa-commit-madrasati" type="button" style="width:100%;background:#0d9488;color:#fff;border:none;padding:10px;border-radius:9px;font-weight:bold;font-size:13px;cursor:pointer;margin-bottom:7px;">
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

    // تصغير/تكبير
    document.getElementById('sa-v7-head').onclick = () => {
      const b = document.getElementById('sa-v7-body');
      const t = document.getElementById('sa-v7-toggle');
      const hide = b.style.display !== 'none';
      b.style.display = hide ? 'none' : 'block';
      t.textContent = hide ? '+' : '—';
    };

    document.getElementById('sa-sync-all-btn').onclick = autoCrawlMadrasatiData;
    document.getElementById('sa-class-sel').onchange = renderSelectedClassStudents;
    document.getElementById('sa-commit-madrasati').onclick = commitAttendanceToMadrasati;
    document.getElementById('sa-pr-all').onclick = () => printSheet('all');
    document.getElementById('sa-pr-pres').onclick = () => printSheet('present');
    document.getElementById('sa-pr-abs').onclick = () => printSheet('absent');

    refreshClassDropdown();
    scanCurrentPageForStudents();
  }

  // 3. الزاحف الذكي لاستخراج الفصول والطلاب من صفحات منصة مدرستي في الخلفية
  async function autoCrawlMadrasatiData() {
    const msgEl = document.getElementById('sa-sync-msg');
    msgEl.style.color = '#0f766e';
    msgEl.textContent = '⏳ جاري استكشاف فصولك وطلابك من مدرستي...';

    try {
      // البحث عن روابط الفصول والطلاب والجدول في الصفحة الحالية والقائمة الجانبية
      const candidateLinks = Array.from(document.querySelectorAll('a[href]')).filter(a => {
        const h = (a.getAttribute('href') || '').toLowerCase();
        const t = a.innerText || '';
        return h.includes('student') || h.includes('class') || h.includes('follow') || h.includes('schedule') ||
               t.includes('متابعة الفصول') || t.includes('الطلاب') || t.includes('الجدول');
      });

      const visited = new Set();
      let foundClassesCount = 0;

      for (const link of candidateLinks.slice(0, 6)) {
        const url = link.href;
        if (!url || visited.has(url) || !url.includes('schools.madrasati.sa')) continue;
        visited.add(url);

        const res = await fetch(url, { credentials: 'include' });
        const html = await res.text();
        const doc = new DOMParser().parseFromString(html, 'text/html');

        // استخراج أسماء الطلاب من أي جدول أو قائمة داخل الصفحة المسحوبة
        const tables = Array.from(doc.querySelectorAll('table'));
        tables.forEach((tbl, idx) => {
          const names = Array.from(tbl.querySelectorAll('tbody tr')).map(tr => {
            const cells = Array.from(tr.querySelectorAll('td'));
            return cells.map(c => c.innerText.trim()).find(txt => txt.split(' ').length >= 3 && !/\d{5,}/.test(txt));
          }).filter(Boolean);

          if (names.length >= 3) {
            const title = (doc.querySelector('h1, h2, h3, .card-title')?.innerText || link.innerText || `فصل ${idx + 1}`).trim().replace(/\s+/g, ' ');
            smartDB.classes[title] = [...new Set(names)];
            foundClassesCount++;
          }
        });
      }

      if (foundClassesCount > 0) {
        smartDB.lastSync = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
        localStorage.setItem(STORAGE_KEY, JSON.stringify(smartDB));
        refreshClassDropdown();
        msgEl.textContent = `✅ تم استيراد (${Object.keys(smartDB.classes).length}) فصل وقوائم الطلاب بنجاح!`;
      } else {
        msgEl.style.color = '#b45309';
        msgEl.textContent = 'افتح "سجلات متابعة الفصول" أو "رصد الغياب" وسيتم حفظ الفصول تلقائياً.';
      }
    } catch (e) {
      msgEl.style.color = '#dc2626';
      msgEl.textContent = '⚠️ افتح صفحة الحصة أو سجلات المتابعة لقراءة الأسماء مباشرة.';
    }
  }

  // 4. التقاط الطلاب تلقائياً من الصفحة المفتوحة حالياً (رصد الغياب / سجل المتابعة / الحصة)
  let activeStudentsList = [];

  function scanCurrentPageForStudents() {
    // البحث عن صفوف تحتوي على خيارات حضور/غياب أو أسماء طلاب رباعية
    const allRows = Array.from(document.querySelectorAll('table tbody tr'));
    const attendanceRows = allRows.filter(tr =>
      tr.querySelector('select, input[type="radio"], input[type="checkbox"]') ||
      (tr.innerText.includes('حاضر') || tr.innerText.includes('غائب'))
    );

    if (attendanceRows.length > 0) {
      livePageRows = attendanceRows;
      const extracted = attendanceRows.map((row, idx) => {
        const cells = Array.from(row.querySelectorAll('td'));
        const name = cells.map(c => c.innerText.trim()).find(t => t.split(' ').length >= 2 && t.length > 5 && !t.includes('حاضر')) || `طالب ${idx + 1}`;
        applyToMadrasatiRow(row, true);
        return { name, present: true, rowEl: row };
      });

      // حفظ الفصل تلقائياً في الذاكرة للمرات القادمة
      const pageTitle = (document.querySelector('h1, h2, h3, .breadcrumb li:last-child')?.innerText || 'الحصة الحالية').trim().replace(/\s+/g, ' ');
      smartDB.classes[pageTitle] = extracted.map(s => s.name);
      smartDB.lastSync = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(smartDB));

      refreshClassDropdown(pageTitle);
      activeStudentsList = extracted;
      drawStudentsUI();
    }
  }

  function refreshClassDropdown(selectTitle) {
    const sel = document.getElementById('sa-class-sel');
    if (!sel) return;
    const keys = Object.keys(smartDB.classes);
    if (keys.length === 0) {
      sel.innerHTML = '<option value="">-- لا توجد فصول محفوظة بعد --</option>';
      return;
    }
    sel.innerHTML = keys.map(k => `<option value="${k}">${k} (${smartDB.classes[k].length} طالب)</option>`).join('');
    if (selectTitle && smartDB.classes[selectTitle]) {
      sel.value = selectTitle;
    }
    renderSelectedClassStudents();
  }

  function renderSelectedClassStudents() {
    const sel = document.getElementById('sa-class-sel');
    const className = sel?.value;
    if (!className || !smartDB.classes[className]) return;

    const names = smartDB.classes[className];
    activeStudentsList = names.map((name, i) => ({
      name,
      present: true,
      rowEl: livePageRows[i] || null
    }));
    drawStudentsUI();
  }

  function drawStudentsUI() {
    const area = document.getElementById('sa-students-area');
    if (!area || activeStudentsList.length === 0) return;

    area.innerHTML = activeStudentsList.map((st, idx) => `
      <div class="sa-v7-row" data-i="${idx}" style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;margin-bottom:4px;border-radius:7px;background:${st.present ? '#ecfdf5' : '#fef2f2'};border:1px solid ${st.present ? '#a7f3d0' : '#fecaca'};cursor:pointer;">
        <span style="font-size:12px;font-weight:bold;color:#1e293b;">${idx + 1}. ${st.name}</span>
        <input type="checkbox" ${st.present ? 'checked' : ''} style="width:18px;height:18px;accent-color:#0d9488;cursor:pointer;">
      </div>
    `).join('');

    area.querySelectorAll('.sa-v7-row').forEach(el => {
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
    if (livePageRows.length === 0) {
      alert('تنبيه: أنت حالياً في الصفحة الرئيسية. ادخل إلى صفحة الحصة (رصد الغياب) واضغط "حفظ" ليُعتمد في سجل مدير المدرسة.');
      return;
    }
    const saveBtn = Array.from(document.querySelectorAll('button, input[type="submit"], a.btn')).find(
      el => (el.textContent || el.value || '').includes('حفظ') && !el.id.startsWith('sa-')
    );
    if (saveBtn) {
      saveBtn.click();
    } else {
      alert('تم ضبط حالات الطلاب بنجاح. اضغط زر الحفظ المعتمد أسفل صفحة مدرستي.');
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
        <div class="info">المرحلة: ${stage} • المادة: ${subj} • الفصل: ${cls}<br>التاريخ: ${today} • العدد: (${filtered.length})</div>
        <table><thead><tr><th style="width:45px;">م</th><th>اسم الطالب</th><th style="width:110px;">الحالة</th></tr></thead>
        <tbody>${filtered.map((s, i) => `<tr><td>${i + 1}</td><td>${s.name}</td><td>${s.present ? 'حاضر' : 'غائب'}</td></tr>`).join('')}</tbody></table>
        <div class="sig">أداة التحضير الذكي — تصميم: عبد الرحمن الثقفي</div>
        <script>window.onload=function(){window.print();};<\/script>
      </body></html>
    `);
    w.document.close();
  }

  window.addEventListener('load', buildFloatingUI);
  const domObserver = new MutationObserver(() => {
    buildFloatingUI();
    if (livePageRows.length === 0) scanCurrentPageForStudents();
  });
  domObserver.observe(document.body, { childList: true, subtree: true });
})();
