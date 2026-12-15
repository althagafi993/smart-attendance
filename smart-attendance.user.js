// ==UserScript==
// @name         أداة التحضير الذكي الشاملة - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      6.0
// @description  استخراج الجدول والحصص وقوائم الطلاب في نافذة عائمة فور اختيار المدرسة في منصة مدرستي وحفظ الغياب بضغطة زر. تصميم: عبد الرحمن الثقفي.
// @author       عبد الرحمن الثقفي
// @match        https://schools.madrasati.sa/*
// @grant        none
// ==/UserScript==

(function() {
  'use strict';

  // تجنب التكرار
  if (window.smartAttendanceLoaded) return;
  window.smartAttendanceLoaded = true;

  // 1. منبه بداية الحصة التلقائي
  const classSchedule = [
    { name: "الحصة الأولى", hour: 7, minute: 0 },
    { name: "الحصة الثانية", hour: 7, minute: 50 },
    { name: "الحصة الثالثة", hour: 8, minute: 40 },
    { name: "الحصة الرابعة", hour: 9, minute: 50 },
    { name: "الحصة الخامسة", hour: 10, minute: 40 },
    { name: "الحصة السادسة", hour: 11, minute: 30 }
  ];
  const alertedPeriods = new Set();

  setInterval(() => {
    const now = new Date();
    const current = classSchedule.find(c => c.hour === now.getHours() && c.minute === now.getMinutes());
    if (current && !alertedPeriods.has(current.name)) {
      alertedPeriods.add(current.name);
      playAlertTone();
      showTopBanner(`🔔 تنبيه بداية الحصة: حان الآن موعد ${current.name}! (أداة التحضير الذكي - تصميم: عبد الرحمن الثقفي)`);
    }
  }, 15000);

  function playAlertTone() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(820, ctx.currentTime);
      osc.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch (e) {}
  }

  function showTopBanner(msg) {
    const b = document.createElement('div');
    b.style.cssText = 'position:fixed; top:15px; left:50%; transform:translateX(-50%); background:#0f766e; color:#fff; padding:12px 22px; border-radius:12px; z-index:9999999; font-family:Tahoma; font-size:14px; font-weight:bold; box-shadow:0 6px 20px rgba(0,0,0,0.28); direction:rtl;';
    b.textContent = msg;
    document.body.appendChild(b);
    setTimeout(() => b.remove(), 12000);
  }

  // 2. بناء النافذة العائمة الشاملة فور دخول المدرسة
  function createMasterFloatingWidget() {
    if (document.getElementById('sa-master-widget')) return;
    // لا تظهر في صفحة تسجيل الدخول قبل اختيار المدرسة
    if (location.pathname.toLowerCase().includes('signin') || location.pathname.toLowerCase().includes('login')) return;

    const widget = document.createElement('div');
    widget.id = 'sa-master-widget';
    widget.style.cssText = `
      position: fixed; bottom: 20px; left: 20px; z-index: 999999;
      background: #ffffff; border: 2px solid #0d9488; border-radius: 18px;
      box-shadow: 0 12px 32px rgba(0,0,0,0.24); font-family: 'Segoe UI', Tahoma, sans-serif;
      width: 350px; max-height: 82vh; display: flex; flex-direction: column;
      direction: rtl; overflow: hidden;
    `;

    widget.innerHTML = `
      <!-- رأس الأداة -->
      <div id="sa-header" style="background:linear-gradient(135deg,#0d9488,#0f766e); color:#fff; padding:12px 15px; display:flex; align-items:center; justify-content:space-between; cursor:pointer; flex-shrink:0;">
        <div style="display:flex; align-items:center; gap:10px;">
          <svg width="32" height="32" viewBox="0 0 100 100" fill="#e2e8f0">
            <circle cx="50" cy="34" r="14"/><path d="M26 76c0-13 11-22 24-22s24 9 24 22z"/>
            <circle cx="23" cy="40" r="10" opacity="0.8"/><path d="M7 74c0-10 7-16 16-16 4 0 8 1 11 4-5 3-8 8-8 12H7z" opacity="0.8"/>
            <circle cx="77" cy="40" r="10" opacity="0.8"/><path d="M93 74c0-10-7-16-16-16-4 0-8 1-11 4 5 3 8 8 8 12h19z" opacity="0.8"/>
          </svg>
          <div>
            <div style="font-weight:bold; font-size:15px;">أداة التحضير الذكي</div>
            <div style="font-size:10px; opacity:0.92;">تصميم: عبد الرحمن الثقفي</div>
          </div>
        </div>
        <span id="sa-min-btn" style="font-weight:bold; font-size:18px; padding:0 6px;">—</span>
      </div>

      <!-- جسم الأداة القابل للتمرير -->
      <div id="sa-body" style="padding:12px; overflow-y:auto; flex:1;">
        <!-- قسم الجدول والحصص المستخرجة تلقائياً -->
        <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:10px; margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <span style="font-weight:bold; font-size:13px; color:#0f766e;">📅 حصص الجدول الدراسي:</span>
            <button id="sa-refresh-schedule" type="button" style="background:#e2e8f0; border:none; padding:3px 8px; border-radius:6px; font-size:11px; font-weight:bold; cursor:pointer;">تحديث 🔄</button>
          </div>
          <div id="sa-schedule-slots" style="font-size:12px; color:#475569;">⏳ جاري استخراج الجدول والحصص آلياً...</div>
        </div>

        <!-- قسم قائمة طلاب الحصة الحالية -->
        <div id="sa-students-section" style="display:none;">
          <div id="sa-stats-bar" style="background:#ecfdf5; border:1px solid #a7f3d0; color:#065f46; padding:8px; border-radius:8px; text-align:center; font-weight:bold; font-size:13px; margin-bottom:8px;"></div>
          <div style="font-size:11px; color:#64748b; margin-bottom:6px;">الجميع حاضر افتراضياً — أزل علامة الصح عن الغائب فقط:</div>
          <div id="sa-students-list" style="max-height:220px; overflow-y:auto; border:1px solid #e2e8f0; border-radius:10px; padding:6px; margin-bottom:10px;"></div>

          <button id="sa-save-btn" type="button" style="width:100%; background:#0d9488; color:#fff; border:none; padding:11px; border-radius:10px; font-weight:bold; font-size:14px; cursor:pointer; margin-bottom:8px;">
            💾 حفظ الغياب في مدرستي الآن
          </button>

          <div style="font-size:11px; color:#64748b; font-weight:bold; margin:4px 0;">🖨️ خيارات الطباعة الفورية:</div>
          <div style="display:grid; grid-template-columns:1fr; gap:5px;">
            <button id="sa-p-all" type="button" style="background:#f8fafc; border:1px solid #cbd5e1; color:#1e293b; padding:7px; border-radius:8px; font-weight:bold; font-size:12px; cursor:pointer;">📄 طباعة الكشف كاملاً</button>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:5px;">
              <button id="sa-p-pres" type="button" style="background:#ecfdf5; border:1px solid #a7f3d0; color:#065f46; padding:7px; border-radius:8px; font-weight:bold; font-size:11px; cursor:pointer;">✅ الحاضرون فقط</button>
              <button id="sa-p-abs" type="button" style="background:#fef2f2; border:1px solid #fecaca; color:#991b1b; padding:7px; border-radius:8px; font-weight:bold; font-size:11px; cursor:pointer;">❌ الغائبون فقط</button>
            </div>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(widget);

    // تصغير وتكبير النافذة العائمة
    document.getElementById('sa-header').onclick = () => {
      const body = document.getElementById('sa-body');
      const btn = document.getElementById('sa-min-btn');
      const hidden = body.style.display === 'none';
      body.style.display = hidden ? 'block' : 'none';
      btn.textContent = hidden ? '—' : '+';
    };

    document.getElementById('sa-refresh-schedule').onclick = () => fetchScheduleInBackground();

    // بدء الاستخراج التلقائي للجدول فور تحميل الصفحة
    fetchScheduleInBackground();
    // فحص ما إذا كانت الصفحة المفتوحة حالياً هي صفحة رصد غياب مباشرة
    detectDirectAttendanceTable();
  }

  // 3. استخراج الجدول والحصص في الخلفية من رابط الجدول الدراسي في مدرستي
  async function fetchScheduleInBackground() {
    const slotsBox = document.getElementById('sa-schedule-slots');
    slotsBox.innerHTML = '⏳ جاري قراءة جدولك الدراسي من المنصة...';

    try {
      // البحث عن رابط الجدول الدراسي في الصفحة الرئيسية
      const scheduleAnchor = Array.from(document.querySelectorAll('a')).find(a =>
        (a.innerText || '').includes('الجدول الدراسي') || (a.href || '').includes('Schedule')
      );
      const scheduleUrl = scheduleAnchor ? scheduleAnchor.href : '/SchoolSchedule';

      const res = await fetch(scheduleUrl, { credentials: 'include' });
      const htmlText = await res.text();
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlText, 'text/html');

      // استخراج روابط الحصص الدراسية من صفحة الجدول
      const lessonLinks = Array.from(doc.querySelectorAll('a[href]')).filter(a => {
        const href = a.getAttribute('href') || '';
        const text = a.innerText.trim();
        return (href.includes('Lesson') || href.includes('Attendance') || href.includes('Lecture') || href.includes('Detail')) && text.length > 2;
      });

      if (lessonLinks.length === 0) {
        slotsBox.innerHTML = `
          <div style="margin-bottom:6px;">افتح <b>الجدول الدراسي</b> واختر الحصة؛ وستظهر قائمة الطلاب هنا مباشرة.</div>
          <a href="${scheduleUrl}" style="display:block; text-align:center; background:#0d9488; color:#fff; padding:7px; border-radius:8px; text-decoration:none; font-weight:bold;">فتح الجدول الدراسي الآن</a>
        `;
        return;
      }

      // عرض الحصص المستخرجة كأزرار سريعة داخل النافذة العائمة
      const uniqueLessons = [];
      const seenHrefs = new Set();
      lessonLinks.forEach(a => {
        const href = a.href;
        if (!seenHrefs.has(href)) {
          seenHrefs.add(href);
          uniqueLessons.push({ title: a.innerText.trim().replace(/\s+/g, ' '), url: href });
        }
      });

      slotsBox.innerHTML = uniqueLessons.slice(0, 8).map((lesson, i) => `
        <button type="button" class="sa-lesson-btn" data-url="${lesson.url}" style="width:100%; text-align:right; background:#fff; border:1px solid #cbd5e1; padding:7px 10px; border-radius:8px; margin-bottom:5px; font-size:12px; font-weight:bold; color:#0f766e; cursor:pointer; display:flex; justify-content:space-between;">
          <span>📘 ${lesson.title}</span>
          <span>تحضير ⬅️</span>
        </button>
      `).join('');

      document.querySelectorAll('.sa-lesson-btn').forEach(btn => {
        btn.onclick = () => {
          window.location.href = btn.getAttribute('data-url');
        };
      });

    } catch (err) {
      slotsBox.textContent = 'اضغط على "الجدول الدراسي" في الصفحة لتفعيل قائمة الحصص.';
    }
  }

  // 4. قراءة جدول طلاب الحصة وعرضهم داخل النافذة العائمة + الصفحة
  let currentStudentsData = [];

  function detectDirectAttendanceTable() {
    const rows = Array.from(document.querySelectorAll('table tbody tr')).filter(tr =>
      tr.querySelector('select, input[type="radio"]')
    );
    if (rows.length === 0) return;

    const section = document.getElementById('sa-students-section');
    const listContainer = document.getElementById('sa-students-list');
    section.style.display = 'block';

    currentStudentsData = rows.map((row, idx) => {
      const cells = Array.from(row.querySelectorAll('td'));
      const name = cells.map(c => c.innerText.trim()).find(t => t.length > 3 && !t.includes('حاضر')) || `طالب ${idx + 1}`;
      setRowInMadrasati(row, true);
      return { name, present: true, rowEl: row };
    });

    renderFloatingStudentsList();

    document.getElementById('sa-save-btn').onclick = () => {
      const saveBtn = Array.from(document.querySelectorAll('button, input[type="submit"]')).find(
        el => (el.textContent || el.value || '').includes('حفظ') && !el.id.startsWith('sa-')
      );
      if (saveBtn) {
        saveBtn.click();
      } else {
        alert('تم تحديث الحالات في المنصة. اضغط زر الحفظ الرسمي في أسفل صفحة مدرستي.');
      }
    };

    document.getElementById('sa-p-all').onclick = () => printPopup('all');
    document.getElementById('sa-p-pres').onclick = () => printPopup('present');
    document.getElementById('sa-p-abs').onclick = () => printPopup('absent');
  }

  function renderFloatingStudentsList() {
    const listContainer = document.getElementById('sa-students-list');
    listContainer.innerHTML = currentStudentsData.map((st, idx) => `
      <div class="sa-st-item" data-idx="${idx}" style="display:flex; justify-content:space-between; align-items:center; padding:7px 8px; margin-bottom:4px; border-radius:8px; background:${st.present ? '#ecfdf5' : '#fef2f2'}; border:1px solid ${st.present ? '#a7f3d0' : '#fecaca'}; cursor:pointer;">
        <span style="font-size:12px; font-weight:bold; color:#1e293b;">${idx + 1}. ${st.name}</span>
        <input type="checkbox" ${st.present ? 'checked' : ''} style="width:18px; height:18px; accent-color:#0d9488; cursor:pointer;">
      </div>
    `).join('');

    listContainer.querySelectorAll('.sa-st-item').forEach(item => {
      item.onclick = () => {
        const idx = Number(item.getAttribute('data-idx'));
        currentStudentsData[idx].present = !currentStudentsData[idx].present;
        setRowInMadrasati(currentStudentsData[idx].rowEl, currentStudentsData[idx].present);
        renderFloatingStudentsList();
      };
    });

    const p = currentStudentsData.filter(s => s.present).length;
    const a = currentStudentsData.length - p;
    document.getElementById('sa-stats-bar').textContent = `الحضور: ${p} طالب  |  الغياب: ${a} طالب`;
  }

  function setRowInMadrasati(row, isPresent) {
    row.style.backgroundColor = isPresent ? '#ecfdf5' : '#fef2f2';
    const kw = isPresent ? 'حاضر' : 'غائب';
    const select = row.querySelector('select');
    if (select) {
      for (let opt of select.options) {
        if (opt.text.includes(kw)) {
          select.value = opt.value;
          select.dispatchEvent(new Event('change', { bubbles: true }));
          return;
        }
      }
    }
    row.querySelectorAll('input[type="radio"]').forEach(r => {
      const lbl = document.querySelector(`label[for="${r.id}"]`) || r.parentElement;
      if (lbl && lbl.textContent.includes(kw)) r.click();
    });
  }

  function printPopup(mode) {
    const titles = { all: 'كشف الحضور والغياب الكامل', present: 'كشف الطلاب الحاضرين فقط', absent: 'كشف الطلاب الغائبين فقط' };
    const list = currentStudentsData.filter(s => mode === 'present' ? s.present : mode === 'absent' ? !s.present : true);
    const today = new Date().toLocaleDateString('ar-SA');
    const win = window.open('', '_blank', 'width=800,height=600');
    win.document.write(`
      <html lang="ar" dir="rtl">
      <head><title>${titles[mode]}</title>
      <style>
        body{font-family:Tahoma,sans-serif;padding:25px;} h2{text-align:center;color:#0f766e;}
        table{width:100%;border-collapse:collapse;margin-top:15px;} th,td{border:1px solid #cbd5e1;padding:8px;text-align:right;}
        th{background:#0f766e;color:#fff;} .sig{margin-top:20px;text-align:center;font-weight:bold;color:#0f766e;font-size:12px;}
      </style></head>
      <body>
        <h2>${titles[mode]}</h2>
        <div style="text-align:center;font-size:13px;">التاريخ: ${today} • العدد: (${list.length})</div>
        <table><thead><tr><th>م</th><th>اسم الطالب</th><th>الحالة</th></tr></thead>
        <tbody>${list.map((s, i) => `<tr><td>${i + 1}</td><td>${s.name}</td><td>${s.present ? 'حاضر' : 'غائب'}</td></tr>`).join('')}</tbody></table>
        <div class="sig">أداة التحضير الذكي — تصميم: عبد الرحمن الثقفي</div>
        <script>window.onload=function(){window.print();};<\/script>
      </body></html>
    `);
    win.document.close();
  }

  // تشغيل الأداة فور تحميل صفحة المدرسة ومراقبة التنقل الداخلي
  window.addEventListener('load', createMasterFloatingWidget);
  const obs = new MutationObserver(() => {
    createMasterFloatingWidget();
    if (!document.getElementById('sa-students-list')?.innerHTML) detectDirectAttendanceTable();
  });
  obs.observe(document.body, { childList: true, subtree: true });
})();
