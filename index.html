// ==UserScript==
// @name         أداة التحضير الذكي - منصة مدرستي
// @namespace    https://althagafi993.github.io/smart-attendance/
// @version      5.0
// @description  تحضير الطلاب وحفظ الغياب بضغطة زر داخل منصة مدرستي مع منبه بداية الحصة وطباعة الكشوف. تصميم: عبد الرحمن الثقفي.
// @author       عبد الرحمن الثقفي
// @match        https://schools.madrasati.sa/*
// @grant        none
// ==/UserScript==

(function() {
  'use strict';

  // 1. منبه بداية الحصة التلقائي داخل منصة مدرستي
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
      showTopNotification(`🔔 تنبيه بداية الحصة: حان الآن موعد ${current.name}! (أداة التحضير الذكي - تصميم: عبد الرحمن الثقفي)`);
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

  function showTopNotification(msg) {
    const banner = document.createElement('div');
    banner.style.cssText = 'position:fixed; top:15px; left:50%; transform:translateX(-50%); background:#0f766e; color:#fff; padding:12px 22px; border-radius:12px; z-index:999999; font-family:Tahoma; font-size:14px; font-weight:bold; box-shadow:0 6px 20px rgba(0,0,0,0.25); direction:rtl;';
    banner.textContent = msg;
    document.body.appendChild(banner);
    setTimeout(() => banner.remove(), 12000);
  }

  // 2. الأيقونة واللوحة العائمة داخل صفحة الحصة في منصة مدرستي
  function initFloatingSmartTool() {
    if (document.getElementById('sa-floating-widget')) return;

    const studentRows = Array.from(document.querySelectorAll('table tbody tr')).filter(tr =>
      tr.querySelector('select, input[type="radio"]')
    );
    if (studentRows.length === 0) return;

    // إضافة عمود علامة الصح للطلاب (الجميع حاضر افتراضياً)
    const headRow = studentRows[0].closest('table').querySelector('thead tr');
    if (headRow && !headRow.querySelector('.sa-th')) {
      const th = document.createElement('th');
      th.className = 'sa-th';
      th.textContent = 'حاضر';
      th.style.cssText = 'text-align:center; background:#0f766e; color:#fff; padding:8px;';
      headRow.prepend(th);
    }

    studentRows.forEach((row) => {
      const td = document.createElement('td');
      td.style.cssText = 'text-align:center; vertical-align:middle;';
      td.innerHTML = `<input type="checkbox" class="sa-cb" checked style="width:20px; height:20px; accent-color:#0d9488; cursor:pointer;">`;
      row.prepend(td);
      setRowAttendance(row, true);

      td.querySelector('.sa-cb').addEventListener('change', (e) => {
        setRowAttendance(row, e.target.checked);
        updateLiveStats();
      });
    });

    // إنشاء الأيقونة واللوحة العائمة في زاوية صفحة مدرستي
    const widget = document.createElement('div');
    widget.id = 'sa-floating-widget';
    widget.style.cssText = `
      position: fixed; bottom: 20px; left: 20px; z-index: 999999;
      background: #ffffff; border: 2px solid #0d9488; border-radius: 16px;
      box-shadow: 0 10px 28px rgba(0,0,0,0.22); font-family: Tahoma, sans-serif;
      width: 315px; direction: rtl; overflow: hidden;
    `;

    widget.innerHTML = `
      <div id="sa-widget-header" style="background:linear-gradient(135deg,#0d9488,#0f766e); color:#fff; padding:12px 14px; display:flex; align-items:center; justify-content:space-between; cursor:pointer;">
        <div style="display:flex; align-items:center; gap:8px;">
          <svg width="28" height="28" viewBox="0 0 100 100" fill="#e2e8f0">
            <circle cx="50" cy="34" r="14"/><path d="M26 76c0-13 11-22 24-22s24 9 24 22z"/>
            <circle cx="23" cy="40" r="10" opacity="0.8"/><path d="M7 74c0-10 7-16 16-16 4 0 8 1 11 4-5 3-8 8-8 12H7z" opacity="0.8"/>
            <circle cx="77" cy="40" r="10" opacity="0.8"/><path d="M93 74c0-10-7-16-16-16-4 0-8 1-11 4 5 3 8 8 8 12h19z" opacity="0.8"/>
          </svg>
          <div>
            <div style="font-weight:bold; font-size:14px;">أداة التحضير الذكي</div>
            <div style="font-size:10px; opacity:0.9;">تصميم: عبد الرحمن الثقفي</div>
          </div>
        </div>
        <span id="sa-toggle-icon" style="font-weight:bold; font-size:16px;">—</span>
      </div>

      <div id="sa-widget-body" style="padding:12px;">
        <div id="sa-stats" style="background:#f1f5f9; padding:8px; border-radius:8px; text-align:center; font-weight:bold; font-size:13px; color:#0f766e; margin-bottom:10px;"></div>

        <button id="sa-save-madrasati" type="button" style="width:100%; background:#0d9488; color:#fff; border:none; padding:11px; border-radius:10px; font-weight:bold; font-size:14px; cursor:pointer; margin-bottom:8px;">
          💾 حفظ الغياب في مدرستي الآن
        </button>

        <div style="font-size:11px; color:#64748b; font-weight:bold; margin:6px 0 4px;">🖨️ خيارات الطباعة الفورية:</div>
        <div style="display:grid; grid-template-columns:1fr; gap:5px;">
          <button id="sa-print-all" type="button" style="background:#f8fafc; border:1px solid #cbd5e1; color:#1e293b; padding:7px; border-radius:8px; font-weight:bold; font-size:12px; cursor:pointer;">📄 طباعة الكشف كاملاً</button>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:5px;">
            <button id="sa-print-present" type="button" style="background:#ecfdf5; border:1px solid #a7f3d0; color:#065f46; padding:7px; border-radius:8px; font-weight:bold; font-size:11px; cursor:pointer;">✅ الحاضرون فقط</button>
            <button id="sa-print-absent" type="button" style="background:#fef2f2; border:1px solid #fecaca; color:#991b1b; padding:7px; border-radius:8px; font-weight:bold; font-size:11px; cursor:pointer;">❌ الغائبون فقط</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(widget);

    document.getElementById('sa-widget-header').onclick = () => {
      const body = document.getElementById('sa-widget-body');
      const icon = document.getElementById('sa-toggle-icon');
      const isHidden = body.style.display === 'none';
      body.style.display = isHidden ? 'block' : 'none';
      icon.textContent = isHidden ? '—' : '+';
    };

    document.getElementById('sa-save-madrasati').onclick = () => {
      const saveBtn = Array.from(document.querySelectorAll('button, input[type="submit"]')).find(
        el => (el.textContent || el.value || '').includes('حفظ') && !el.id.startsWith('sa-')
      );
      if (saveBtn) {
        saveBtn.click();
      } else {
        alert('تم تحديث حالات الطلاب. اضغط زر الحفظ المعتمد في منصة مدرستي.');
      }
    };

    document.getElementById('sa-print-all').onclick = () => printFilteredList(studentRows, 'all');
    document.getElementById('sa-print-present').onclick = () => printFilteredList(studentRows, 'present');
    document.getElementById('sa-print-absent').onclick = () => printFilteredList(studentRows, 'absent');

    function updateLiveStats() {
      const p = document.querySelectorAll('.sa-cb:checked').length;
      const a = studentRows.length - p;
      document.getElementById('sa-stats').textContent = `الحضور: ${p} طالب  |  الغياب: ${a} طالب`;
    }
    updateLiveStats();
  }

  function setRowAttendance(row, isPresent) {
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
    row.querySelectorAll('input[type="radio"]').forEach((r) => {
      const lbl = document.querySelector(`label[for="${r.id}"]`) || r.parentElement;
      if (lbl && lbl.textContent.includes(kw)) r.click();
    });
  }

  function printFilteredList(rows, mode) {
    const titles = {
      all: 'كشف الحضور والغياب الكامل',
      present: 'كشف الطلاب الحاضرين فقط',
      absent: 'كشف الطلاب الغائبين فقط'
    };

    const filtered = rows.map((row, idx) => {
      const isPresent = row.querySelector('.sa-cb').checked;
      const cells = Array.from(row.querySelectorAll('td')).slice(1);
      const name = cells.map(c => c.innerText.trim()).find(t => t.length > 3) || `طالب ${idx + 1}`;
      return { name, isPresent };
    }).filter(item => {
      if (mode === 'present') return item.isPresent;
      if (mode === 'absent') return !item.isPresent;
      return true;
    });

    const today = new Date().toLocaleDateString('ar-SA');
    const printWin = window.open('', '_blank', 'width=800,height=600');
    printWin.document.write(`
      <html lang="ar" dir="rtl">
      <head>
        <title>${titles[mode]}</title>
        <style>
          body { font-family: Tahoma, sans-serif; padding: 25px; }
          h2 { text-align: center; color: #0f766e; margin-bottom: 5px; }
          .meta { text-align: center; font-size: 13px; color: #475569; margin-bottom: 18px; }
          table { width: 100%; border-collapse: collapse; font-size: 14px; }
          th, td { border: 1px solid #cbd5e1; padding: 9px; text-align: right; }
          th { background: #0f766e; color: #fff; }
          .footer { margin-top: 25px; text-align: center; font-size: 12px; color: #0f766e; font-weight: bold; }
        </style>
      </head>
      <body>
        <h2>${titles[mode]}</h2>
        <div class="meta">التاريخ: ${today} • العدد الإجمالي: (${filtered.length}) طالب</div>
        <table>
          <thead><tr><th style="width:50px;">م</th><th>اسم الطالب</th><th style="width:120px;">الحالة</th></tr></thead>
          <tbody>
            ${filtered.map((st, i) => `<tr><td>${i + 1}</td><td>${st.name}</td><td>${st.isPresent ? 'حاضر' : 'غائب'}</td></tr>`).join('')}
          </tbody>
        </table>
        <div class="footer">أداة التحضير الذكي — تصميم: عبد الرحمن الثقفي</div>
        <script>window.onload = function() { window.print(); };<\/script>
      </body>
      </html>
    `);
    printWin.document.close();
  }

  const observer = new MutationObserver(() => initFloatingSmartTool());
  observer.observe(document.body, { childList: true, subtree: true });
})();
