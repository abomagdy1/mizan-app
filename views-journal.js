/* MIZAN — يومياتي المالية: تقويم الشهر + تفاصيل اليوم + الربط يوم/أسبوع/شهر/سنة */
(function () {
  'use strict';
  const E = window.MZ.engine;
  const C = window.MZ.core;
  const CH = window.MZ.charts;
  const ICON = C.ICON;

  const WEEKDAYS = ['أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'];
  const FILTERS = [['all', 'الكل'], ['expense', 'مصروف'], ['income', 'دخل'], ['transfer', 'تحويل']];

  function selectedDate() {
    if (!C.journalDate) C.journalDate = E.todayISO();
    return C.journalDate;
  }

  function ensureMonthOf(date) {
    const m = E.monthKey(date);
    if (m !== C.month) C.month = m;
  }

  function money(minor) { return C.bare(minor || 0); }

  function rollupStrip(date) {
    const r = E.rollups(C.state, date);
    const rows = [['اليوم', r.day], ['الأسبوع', r.week], ['الشهر', r.month], ['السنة', r.year]];
    return '<div class="grid-2">' + rows.map(function (x) {
      const v = x[1];
      const cls = v.net > 0 ? 'pos' : v.net < 0 ? 'neg' : '';
      return '<div class="tile"><div class="k">' + x[0] + '</div>' +
        '<div class="v num ' + cls + '">' + (v.net > 0 ? '+' : v.net < 0 ? '−' : '') + money(Math.abs(v.net)) + '</div>' +
        '<div class="card-sub" style="font-size:10.5px">دخل ' + money(v.income) + ' · مصروف ' + money(v.expenses) + '</div></div>';
    }).join('') + '</div>';
  }

  function calendar(month, days, selected) {
    const [y, m] = month.split('-').map(Number);
    const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0=أحد
    const byDate = {};
    days.forEach(function (d) { byDate[d.date] = d; });
    let cells = '';
    for (let i = 0; i < firstDow; i++) cells += '<div class="cal-cell empty"></div>';
    days.forEach(function (d) {
      const isSel = d.date === selected;
      const isToday = d.date === E.todayISO();
      const tone = !d.count ? '' : d.net > 0 ? 'in' : d.net < 0 ? 'out' : 'flat';
      cells += '<button class="cal-cell ' + tone + (isSel ? ' sel' : '') + (isToday ? ' today' : '') + '" data-action="pick-day" data-id="' + d.date + '" aria-label="' + d.date + '">' +
        '<span class="cal-num">' + Number(d.date.slice(8, 10)) + '</span>' +
        (d.count ? '<span class="cal-amt">' + money(d.expenses > 0 ? d.expenses : d.income) + '</span>' : '') +
        (d.note ? '<span class="cal-note" aria-hidden="true">•</span>' : '') +
        '</button>';
    });
    return '<div class="card"><div class="card-head"><div class="card-title">' + C.monthLabel(month) + '</div>' +
      '<div class="card-sub">اضغط على أي يوم</div></div>' +
      '<div class="cal-head">' + WEEKDAYS.map(function (w) { return '<span>' + w + '</span>'; }).join('') + '</div>' +
      '<div class="cal-grid">' + cells + '</div></div>';
  }

  function dayPanel(date) {
    const d = E.daySummary(C.state, date);
    const score = E.dayScore(C.state, date);
    const note = (C.state.notes && C.state.notes[date]) || '';
    const filter = C.journalFilter || 'all';
    let list = d.txns.slice().sort(function (a, b) { return (b.createdAt || '') < (a.createdAt || '') ? -1 : 1; });
    if (filter !== 'all') list = list.filter(function (t) { return t.type === filter; });
    const cats = Object.keys(d.byCategory || {}).map(function (id) {
      return { name: C.catName(id), amount: d.byCategory[id] };
    }).filter(function (c) { return c.amount < 0; }).sort(function (a, b) { return a.amount - b.amount; });
    const totalExp = cats.reduce(function (x, c) { return x + Math.abs(c.amount); }, 0) || 1;

    return '<div class="card"><div class="card-head"><div class="card-title">' + C.dayLabel(date) + '</div>' +
      '<div class="card-sub">' + d.count + ' حركة</div></div>' +
      '<div class="ring-wrap" style="margin-bottom:12px">' + CH.ring(score.score, 72) +
      '<div style="flex:1"><div class="ring-num num">' + score.score + '<span style="font-size:12px;color:var(--muted)"> / 100</span></div>' +
      '<div class="card-sub">' + C.esc(score.parts[0].detail) + '</div></div></div>' +
      '<div class="grid-3">' +
      '<div class="tile"><div class="k">دخل</div><div class="v pos num">' + money(d.income) + '</div></div>' +
      '<div class="tile"><div class="k">مصروف</div><div class="v neg num">' + money(d.expenses) + '</div></div>' +
      '<div class="tile"><div class="k">صافي</div><div class="v num ' + (d.net >= 0 ? 'pos' : 'neg') + '">' + (d.net >= 0 ? '+' : '−') + money(Math.abs(d.net)) + '</div></div>' +
      '</div>' +
      '<div style="margin-top:12px;display:flex;gap:8px">' +
      '<button class="btn btn-sm btn-primary" data-action="day-add" data-id="' + date + '">' + ICON.plus + ' حركة في اليوم ده</button>' +
      '<button class="btn btn-sm" data-action="day-score" data-id="' + date + '">تفصيل الدرجة</button></div>' +
      '</div>' +

      (cats.length ? '<div class="card"><div class="card-title" style="margin-bottom:8px">الصرف في اليوم ده</div>' +
        cats.map(function (c) {
          const p = Math.abs(c.amount) / totalExp;
          return '<div class="bar-row"><div class="br-name">' + C.esc(c.name) + '</div>' +
            '<div class="br-track"><i style="width:' + (p * 100).toFixed(0) + '%"></i></div>' +
            '<div class="br-val num">' + money(Math.abs(c.amount)) + '</div></div>';
        }).join('') + '</div>' : '') +

      '<div class="card"><div class="card-head"><div class="card-title">حركات اليوم</div></div>' +
      '<div class="chips" style="margin-bottom:8px">' + FILTERS.map(function (f) {
        return '<button class="chip" data-action="journal-filter" data-id="' + f[0] + '" aria-pressed="' + (filter === f[0]) + '">' + f[1] + '</button>';
      }).join('') + '</div>' +
      (list.length ? '<div class="list">' + list.map(function (t) { return window.MZ.ui.txnRow(t, true); }).join('') + '</div>'
        : C.emptyState('🗓', 'مفيش حركات في اليوم ده', 'سجّل أي مصروف أو دخل وهيتحسب في اليوم والأسبوع والشهر والسنة مرة واحدة.',
          '<button class="btn btn-primary btn-sm" data-action="day-add" data-id="' + date + '">إضافة حركة</button>')) +
      '</div>' +

      '<div class="card"><div class="card-title" style="margin-bottom:8px">ملاحظة اليوم</div>' +
      '<textarea class="input" id="day-note" rows="3" maxlength="2000" placeholder="اكتب حاجة عن يومك… (اختياري)">' + C.esc(note) + '</textarea>' +
      '<button class="btn btn-sm btn-block" style="margin-top:10px" data-action="save-note" data-id="' + date + '">حفظ الملاحظة</button></div>';
  }

  window.MZ.views.journal = {
    html: function () {
      const date = selectedDate();
      ensureMonthOf(date);
      const days = E.journalDays(C.state, C.month);
      const totals = E.rangeTotals(C.state, E.monthRange(C.month));
      return C.monthBar() +
        rollupStrip(date) +
        '<div class="grid-3">' +
        '<div class="tile"><div class="k">دخل الشهر</div><div class="v pos num">' + money(totals.income) + '</div></div>' +
        '<div class="tile"><div class="k">مصروف الشهر</div><div class="v neg num">' + money(totals.expenses) + '</div></div>' +
        '<div class="tile"><div class="k">أيام مسجلة</div><div class="v num">' + days.filter(function (d) { return d.count; }).length + '</div></div>' +
        '</div>' +
        calendar(C.month, days, date) +
        dayPanel(date);
    },
    mount: function () {}
  };
})();
