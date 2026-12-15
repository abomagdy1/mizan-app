/* MIZAN — المعاملات والميزانية والتحليلات */
(function () {
  'use strict';
  const E = window.MZ.engine;
  const C = window.MZ.core;
  const CH = window.MZ.charts;
  const ICON = C.ICON;
  const txnRow = window.MZ.ui.txnRow;

  const TYPE_FILTERS = [
    ['all', 'الكل'], ['expense', 'مصروف'], ['income', 'دخل'], ['transfer', 'تحويل'], ['debt_payment', 'سداد دين']
  ];

  function filtered() {
    const f = C.filters;
    const range = E.monthRange(C.month);
    let list = E.activeTxns(C.state).filter(function (t) { return E.inRange(t.date, range.from, range.to); });
    if (f.type !== 'all') list = list.filter(function (t) { return t.type === f.type; });
    if (f.q) {
      const q = f.q.trim();
      if (q) {
        list = list.filter(function (t) {
          const hay = [t.note, C.catName(t.categoryId), C.accName(t.accountId), E.TX_LABEL[t.type], C.bare(t.amount)].join(' ');
          return hay.indexOf(q) !== -1;
        });
      }
    }
    return list.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return (b.createdAt || '') < (a.createdAt || '') ? -1 : 1;
    });
  }

  function listHtml() {
    const list = filtered();
    if (!list.length) {
      return C.emptyState('📄', 'مفيش معاملات في الفترة دي', 'غيّر الشهر أو الفلتر، أو سجّل حركة جديدة من زر +',
        '<button class="btn btn-primary btn-sm" data-action="quick-add">إضافة حركة</button>');
    }
    const groups = {};
    list.forEach(function (t) { (groups[t.date] = groups[t.date] || []).push(t); });
    return Object.keys(groups).sort().reverse().map(function (d) {
      const items = groups[d];
      const dayOut = items.reduce(function (x, t) { return x + (t.type === 'expense' ? t.amount : t.type === 'debt_payment' ? t.amount : 0); }, 0);
      return '<div class="day-head"><span>' + C.dayLabel(d) + '</span><span>' + (dayOut ? '−' + C.bare(dayOut) : '') + '</span></div>' +
        '<div class="list">' + items.map(function (t) { return txnRow(t, true); }).join('') + '</div>';
    }).join('');
  }

  window.MZ.views.txns = {
    html: function () {
      const range = E.monthRange(C.month);
      const sum = E.summary(C.state, range.from, range.to);
      const f = C.filters;
      return C.monthBar() +
        '<div class="grid-3">' +
        '<div class="tile"><div class="k">دخل</div><div class="v pos num">' + C.bare(sum.income) + '</div></div>' +
        '<div class="tile"><div class="k">مصروف</div><div class="v neg num">' + C.bare(sum.expenses) + '</div></div>' +
        '<div class="tile"><div class="k">صافي</div><div class="v num ' + (sum.net >= 0 ? 'pos' : 'neg') + '">' + C.bare(sum.net) + '</div></div>' +
        '</div>' +
        '<div class="chips">' + TYPE_FILTERS.map(function (x) {
          return '<button class="chip" data-action="filter-type" data-id="' + x[0] + '" aria-pressed="' + (f.type === x[0]) + '">' + x[1] + '</button>';
        }).join('') + '</div>' +
        '<input class="input" id="txn-search" type="search" placeholder="دوّر باسم أو مبلغ…" value="' + C.esc(f.q) + '" aria-label="بحث في المعاملات">' +
        '<div class="card" id="txn-list">' + listHtml() + '</div>';
    },
    mount: function () {
      const input = document.getElementById('txn-search');
      if (input) {
        input.addEventListener('input', function () {
          C.filters.q = input.value;
          const box = document.getElementById('txn-list');
          if (box) box.innerHTML = listHtml();
        });
      }
    }
  };

  /* ---------------- الميزانية ---------------- */
  window.MZ.views.budget = {
    html: function () {
      const s = C.state;
      const m = C.month;
      const bs = E.budgetStatus(s, m);
      const sum = E.monthSummary(s, m);
      let html = C.monthBar();

      if (!bs.budget) {
        const sug = E.suggestBudget(s, m, sum.income);
        html += '<div class="card"><div class="card-title">مفيش ميزانية للشهر ده</div>' +
          '<div class="card-sub" style="margin-top:6px">الميزانية سقف اختياري بتحدده انت. ميزان بيقترح أرقام من دخلك الحقيقي، وانت تعدّل.</div>' +
          '<div style="margin-top:14px"><button class="btn btn-primary btn-block" data-action="set-budget">حدد ميزانية الشهر</button></div></div>';
        if (sug) {
          html += '<div class="card"><div class="card-title" style="margin-bottom:10px">اقتراحات على دخل ' + C.fmt(sum.income) + '</div>' +
            Object.keys(sug).map(function (k) {
              return '<div class="list-item"><div class="li-body"><div class="li-title">' + C.esc(sug[k].label) + '</div>' +
                '<div class="li-sub">سقف شهري مقترح</div></div><div class="li-amount num">' + C.bare(sug[k].total) + '</div></div>';
            }).join('') +
            '<div class="card-sub" style="margin-top:10px">دي أرقام إرشادية على دخل الشهر، مش قواعد ثابتة. عدّلها حسب واقعك.</div></div>';
        } else {
          html += '<div class="note warn">سجّل دخل الشهر الأول، وبعدها أقدر أقترح ميزانية على أرقامك.</div>';
        }
        return html;
      }

      const pct = bs.pct || 0;
      const daysLeft = Math.max(0, E.daysInMonth(m) - Number(E.todayISO().slice(8, 10)));
      const daily = daysLeft > 0 ? Math.round(bs.remaining / daysLeft) : 0;
      html += '<div class="card"><div class="card-head"><div class="card-title">ميزانية ' + C.monthLabel(m) + '</div>' +
        '<button class="card-link" data-action="set-budget">تعديل</button></div>' +
        '<div style="display:flex;align-items:baseline;gap:8px"><div style="font-size:26px;font-weight:800" class="num">' + C.bare(bs.spent) + '</div>' +
        '<div class="card-sub">من ' + C.bare(bs.total) + ' ج.م</div></div>' +
        '<div style="margin-top:10px">' + CH.progressBar(pct, bs.level) + '</div>' +
        '<div class="progress-meta"><span>' + E.fmtPct(pct) + ' مستهلك</span><span>' +
        (bs.remaining >= 0 ? 'فاضل ' + C.fmt(bs.remaining) : 'تجاوزت ' + C.fmt(-bs.remaining)) + '</span></div>' +
        (bs.remaining > 0 && daysLeft > 0 ? '<div class="note ok" style="margin-top:12px">لو مشيت على ' + C.fmt(daily) + ' في اليوم، الميزانية تكفي لآخر الشهر (' + daysLeft + ' يوم باقي).</div>' : '') +
        '</div>';

      html += '<div class="card"><div class="card-head"><div class="card-title">سقوف التصنيفات</div>' +
        '<div class="card-sub">' + (bs.unallocated > 0 ? 'غير موزّع ' + C.bare(bs.unallocated) : 'موزّع بالكامل') + '</div></div>' +
        (bs.categories.length ? bs.categories.map(function (c) {
          const p = c.pct === null ? 0 : c.pct;
          const lvl = p >= 1 ? 'over' : p >= 0.85 ? 'high' : p >= 0.7 ? 'watch' : '';
          const left = c.limit - c.used;
          return '<div style="margin-bottom:12px"><div class="progress-meta" style="margin:0 0 5px"><span>' + C.esc(c.name) + '</span>' +
            '<span>' + (left >= 0 ? 'فاضل ' + C.fmt(left) : 'زيادة ' + C.fmt(-left)) + '</span></div>' + CH.progressBar(p, lvl) +
            '<div class="progress-meta"><span>مصروف ' + C.fmt(c.used) + '</span><span>السقف ' + C.fmt(c.limit) + '</span></div></div>';
        }).join('') : '<div class="empty">لسه مفيش سقوف لكل تصنيف. اضغط تعديل وحدد سقف لكل بند.</div>') +
        '</div>';

      const sug = E.suggestBudget(C.state, m, sum.income);
      if (sug) {
        html += '<div class="card"><div class="card-title" style="margin-bottom:10px">مقارنة بأطر الميزانية الشائعة</div>' +
          Object.keys(sug).map(function (k) {
            return '<div class="list-item"><div class="li-body"><div class="li-title">' + C.esc(sug[k].label) + '</div>' +
              '<div class="li-sub">سقف مقترح على دخل الشهر</div></div><div class="li-amount num">' + C.bare(sug[k].total) + '</div></div>';
          }).join('') +
          '<div class="card-sub" style="margin-top:10px">مفيش إطار صح لكل الناس. دي نقط بداية للمقارنة بس.</div></div>';
      }
      return html;
    },
    mount: function () {}
  };

  /* ---------------- التحليلات ---------------- */
  window.MZ.views.analytics = {
    html: function () {
      const s = C.state;
      const m = C.month;
      const range = E.monthRange(m);
      const prevM = E.addMonths(m, -1);
      const prevRange = E.monthRange(prevM);
      const cur = E.monthSummary(s, m);
      const prev = E.monthSummary(s, prevM);
      const series = E.monthlySeries(s, m, 6);
      const cats = E.categoryBreakdown(s, range.from, range.to, 'expense');
      const incCats = E.categoryBreakdown(s, range.from, range.to, 'income');
      const totalExp = cats.reduce(function (x, c) { return x + Math.abs(c.amount); }, 0) || 1;
      const big = E.activeTxns(s)
        .filter(function (t) { return t.type === 'expense' && E.inRange(t.date, range.from, range.to); })
        .sort(function (a, b) { return b.amount - a.amount; }).slice(0, 5);

      function delta(a, b) {
        if (!b) return '';
        const d = (a - b) / Math.abs(b);
        return (d >= 0 ? '+' : '') + E.fmtPct(d);
      }

      let html = C.monthBar();
      html += '<div class="card"><div class="card-head"><div class="card-title">' + C.monthLabel(m) + ' ضد ' + C.monthLabel(prevM) + '</div></div>' +
        [['الدخل', cur.income, prev.income, 'pos'], ['المصروف', cur.expenses, prev.expenses, 'neg'], ['الصافي', cur.net, prev.net, cur.net >= 0 ? 'pos' : 'neg']]
          .map(function (r) {
            return '<div class="list-item"><div class="li-body"><div class="li-title">' + r[0] + '</div>' +
              '<div class="li-sub">' + (r[2] ? 'الشهر اللي فات ' + C.bare(r[2]) : 'مفيش بيانات للشهر اللي فات') + '</div></div>' +
              '<div class="li-amount num ' + r[3] + '">' + C.bare(r[1]) + (delta(r[1], r[2]) ? ' <span style="font-size:11px;color:var(--muted)">' + delta(r[1], r[2]) + '</span>' : '') + '</div></div>';
          }).join('') + '</div>';

      html += '<div class="card"><div class="card-head"><div class="card-title">صافي التدفق</div><div class="card-sub">آخر 6 شهور</div></div>' +
        CH.lineChart(series, 'net', { label: 'صافي التدفق الشهري' }) + '</div>';

      html += '<div class="card"><div class="card-head"><div class="card-title">بنود الصرف</div><div class="card-sub">' + C.fmt(totalExp) + '</div></div>' +
        (cats.length ? cats.map(function (c, i) {
          const p = Math.abs(c.amount) / totalExp;
          return '<div class="bar-row"><div class="br-name">' + C.esc(c.name) + '</div>' +
            '<div class="br-track"><i style="width:' + (p * 100).toFixed(1) + '%;background:' + CH.PALETTE[i % CH.PALETTE.length] + '"></i></div>' +
            '<div class="br-val num">' + C.bare(Math.abs(c.amount)) + ' · ' + E.fmtPct(p) + '</div></div>';
        }).join('') : '<div class="empty">مفيش مصاريف في الشهر ده.</div>') + '</div>';

      if (incCats.length) {
        const items = incCats.map(function (c, i) { return { name: c.name, amount: c.amount, color: CH.PALETTE[i] }; });
        html += '<div class="card"><div class="card-head"><div class="card-title">مصادر الدخل</div></div>' +
          CH.donut(items, 'إجمالي', C.bare(cur.income)) +
          '<div class="legend">' + items.map(function (it) {
            return '<span class="legend-item"><i class="legend-dot" style="background:' + it.color + '"></i>' + C.esc(it.name) + ' · ' + C.bare(it.amount) + '</span>';
          }).join('') + '</div></div>';
      }

      if (big.length) {
        html += '<div class="card"><div class="card-head"><div class="card-title">أكبر 5 مصاريف</div></div><div class="list">' +
          big.map(function (t) {
            return '<div class="list-item"><div class="li-icon exp">↑</div><div class="li-body"><div class="li-title">' + C.esc(t.note || C.catName(t.categoryId)) + '</div>' +
              '<div class="li-sub">' + C.dayLabel(t.date) + ' · ' + C.esc(C.catName(t.categoryId)) + '</div></div>' +
              '<div class="li-amount neg num">−' + C.bare(t.amount) + '</div></div>';
          }).join('') + '</div></div>';
      }

      html += '<div class="card"><div class="card-head"><div class="card-title">تصدير التقرير</div></div>' +
        '<div class="card-sub">ملف CSV بكل معاملات ' + C.monthLabel(m) + '، يفتح في Excel أو Google Sheets.</div>' +
        '<div style="margin-top:12px"><button class="btn btn-block" data-action="export-csv">' + ICON.download + ' تنزيل تقرير الشهر (CSV)</button></div></div>';

      return html;
    },
    mount: function () {}
  };
})();
