/* MIZAN — المعاملات والميزانية والتحليلات */
(function () {
  'use strict';
  const E = window.MZ.engine;
  const C = window.MZ.core;
  const CH = window.MZ.charts;
  const ICON = C.ICON;
  const txnRow = window.MZ.ui.txnRow;

  const TYPE_FILTERS = [
    ['all', 'الكل'], ['expense', 'مصروف'], ['income', 'دخل'], ['transfer', 'تحويل'], ['debt_payment', 'سداد دين'], ['voided', 'الملغاة']
  ];

  function filtered() {
    const f = C.filters;
    const range = E.monthRange(C.month);
    if (f.type === 'voided') {
      // كل الحركات الملغاة (مش مقصورة على الشهر) عشان يرجّع أي حاجة اتلغت غلط
      return (C.state.transactions || []).filter(function (t) { return t.voided; })
        .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    }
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
    if (C.filters.type === 'voided') {
      return '<div class="card-sub" style="margin:8px 0">كل الحركات الملغاة (' + list.length + ')</div>' + (list.map(function (t) {
        return '<div class="list-item"><div class="li-body"><div class="li-title">' + C.esc(t.note || E.TX_LABEL[t.type]) +
          ' <span style="color:var(--muted);font-size:11px">(ملغاة)</span></div>' +
          '<div class="li-sub">' + C.dayLabel(t.date) + ' · ' + C.esc(E.TX_LABEL[t.type]) + ' · ' + C.bare(t.amount) +
          (t.voidReason ? ' · ' + C.esc(t.voidReason) : '') + '</div></div>' +
          '<button class="btn btn-sm" data-action="txn-restore" data-id="' + t.id + '">رجّع</button></div>';
      }).join('') || C.emptyState('↩️', 'مفيش حركات ملغاة', 'أي حركة تتلغي هتظهر هنا وتقدر ترجّعها.'));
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
      const today = E.todayISO();
      const range = E.monthRange(m);
      const prevM = E.addMonths(m, -1);
      const prevRange = E.monthRange(prevM);
      const cur = E.monthSummary(s, m);
      const prev = E.monthSummary(s, prevM);
      const n = C.anaMonths || 6;
      const series = E.monthlySeries(s, m, n);
      const cats = E.categoryBreakdown(s, range.from, range.to, 'expense');
      const prevCats = E.categoryBreakdown(s, prevRange.from, prevRange.to, 'expense');
      const incCats = E.categoryBreakdown(s, range.from, range.to, 'income');
      const prevMap = {};
      prevCats.forEach(function (c) { prevMap[c.id] = Math.abs(c.amount); });
      const totalExp = cats.reduce(function (x, c) { return x + Math.abs(c.amount); }, 0);
      const avgDay = E.averageDailySpend(s, m, today);
      const rate = E.savingsRate(s, m);
      const prevRate = E.savingsRate(s, prevM);
      const monthTxns = E.activeTxns(s).filter(function (t) { return E.inRange(t.date, range.from, range.to); });
      const isCurrent = m === E.monthKey(today);
      const daysTotal = E.daysInMonth(m);
      const dayNow = Number(today.slice(8, 10));
      const projected = isCurrent && cur.expenses > 0 ? cur.expenses + Math.round(avgDay * Math.max(0, daysTotal - dayNow)) : null;

      function delta(a, b) {
        if (!b) return '';
        const d = (a - b) / Math.abs(b);
        return (d >= 0 ? '+' : '') + E.fmtPct(d);
      }
      function tile(k, v, cls, sub) {
        return '<div class="tile"><div class="k">' + k + '</div><div class="v ' + (cls || '') + '">' + v +
          (sub ? '<br><small>' + sub + '</small>' : '') + '</div></div>';
      }

      let html = C.monthBar();

      // 1) أربع خانات سريعة
      html += '<div class="grid-2">' +
        tile('الصافي', C.bare(cur.net), cur.net >= 0 ? 'pos' : 'neg', cur.net >= 0 ? 'دخل أكتر من الصرف' : 'صرفت أكتر من الدخل') +
        tile('نسبة الادخار', rate === null ? '—' : E.fmtPct(rate), rate === null ? '' : (rate >= 0 ? 'pos' : 'neg'),
          rate === null ? 'مفيش دخل مسجل' : (prevRate === null ? 'مقارنة غير متاحة' : 'الشهر اللي فات ' + E.fmtPct(prevRate))) +
        tile('متوسط الصرف اليومي', C.bare(avgDay), '', isCurrent ? 'على ' + dayNow + ' يوم' : 'على ' + daysTotal + ' يوم') +
        tile('عدد الحركات', String(monthTxns.length), '', (cats.length || 0) + ' بند صرف') +
        '</div>';

      // 2) توقع آخر الشهر — حساب من المعدل الفعلي، مش رقم مخترع
      if (projected !== null) {
        const remaining = Math.max(0, daysTotal - dayNow);
        html += '<div class="card"><div class="card-head"><div class="card-title">توقع آخر الشهر</div><div class="card-sub">تقدير</div></div>' +
          '<div class="list-item"><div class="li-body"><div class="li-title">صرفت لحد النهارده</div>' +
          '<div class="li-sub">' + dayNow + ' يوم من ' + daysTotal + '</div></div><div class="li-amount num">' + C.bare(cur.expenses) + '</div></div>' +
          '<div class="list-item"><div class="li-body"><div class="li-title">لو كمّلت بنفس المعدل</div>' +
          '<div class="li-sub">' + C.bare(avgDay) + ' × ' + remaining + ' يوم فاضل</div></div>' +
          '<div class="li-amount num ' + (projected > cur.income ? 'neg' : '') + '">' + C.bare(projected) + '</div></div>' +
          '<div class="note" style="margin-top:10px">ده تقدير حسابي من صرفك الفعلي في الشهر ده، مش رقم متوقع من أي جهة تانية. بيتغير كل يوم بتسجل فيه.</div></div>';
      }

      // 3) الشهر ضد اللي فات
      html += '<div class="card"><div class="card-head"><div class="card-title">' + C.monthLabel(m) + ' ضد ' + C.monthLabel(prevM) + '</div></div>' +
        [['الدخل', cur.income, prev.income, 'pos'], ['المصروف', cur.expenses, prev.expenses, 'neg'], ['الصافي', cur.net, prev.net, cur.net >= 0 ? 'pos' : 'neg']]
          .map(function (r) {
            return '<div class="list-item"><div class="li-body"><div class="li-title">' + r[0] + '</div>' +
              '<div class="li-sub">' + (r[2] ? 'الشهر اللي فات ' + C.bare(r[2]) : 'مفيش بيانات للشهر اللي فات') + '</div></div>' +
              '<div class="li-amount num ' + r[3] + '">' + C.bare(r[1]) + (delta(r[1], r[2]) ? ' <span style="font-size:11px;color:var(--muted)">' + delta(r[1], r[2]) + '</span>' : '') + '</div></div>';
          }).join('') + '</div>';

      // 4) اتجاه صافي التدفق + التراكمي
      let cum = 0;
      const cumSeries = series.map(function (x) { cum += x.net; return { month: x.month, net: x.net, cum: cum }; });
      html += '<div class="card"><div class="card-head"><div class="card-title">صافي التدفق الشهري</div><div class="card-sub">آخر ' + n + ' شهور</div></div>' +
        '<div class="chips" style="margin-bottom:10px">' +
        [6, 12].map(function (k) {
          return '<button class="chip" data-action="ana-range" data-id="' + k + '" aria-pressed="' + (n === k) + '">' + k + ' شهور</button>';
        }).join('') + '</div>' +
        CH.lineChart(cumSeries, 'net', { label: 'صافي التدفق الشهري' }) + '</div>';

      html += '<div class="card"><div class="card-head"><div class="card-title">التراكمي</div><div class="card-sub">مجموع صافي التدفق على ' + n + ' شهور</div></div>' +
        CH.lineChart(cumSeries, 'cum', { label: 'صافي التدفق التراكمي' }) +
        '<div class="card-sub" style="margin-top:8px">آخر نقطة: ' + C.bare(cum) + ' · ' + (cum >= 0 ? 'موجب' : 'سالب') + ' خلال الفترة دي</div></div>';

      // 5) بنود الصرف + التغير عن الشهر اللي فات
      html += '<div class="card"><div class="card-head"><div class="card-title">بنود الصرف</div><div class="card-sub">' + C.fmt(totalExp) + '</div></div>' +
        (cats.length ? cats.map(function (c, i) {
          const p = Math.abs(c.amount) / (totalExp || 1);
          const now = Math.abs(c.amount);
          const was = prevMap[c.id] || 0;
          let chg = '';
          if (was) {
            const d = (now - was) / was;
            chg = '<span style="color:' + (d > 0 ? 'var(--neg)' : 'var(--pos)') + '">' + (d >= 0 ? '▲ +' : '▼ ') + E.fmtPct(d) + '</span>';
          } else {
            chg = '<span style="color:var(--muted)">جديد</span>';
          }
          return '<div class="bar-row"><div class="br-name">' + C.esc(c.name) + '</div>' +
            '<div class="br-track"><i style="width:' + (p * 100).toFixed(1) + '%;background:' + CH.PALETTE[i % CH.PALETTE.length] + '"></i></div>' +
            '<div class="br-val num">' + C.bare(now) + ' · ' + E.fmtPct(p) + '<br><small style="font-size:10.5px">' + chg + '</small></div></div>';
        }).join('') : '<div class="empty">مفيش مصاريف في الشهر ده.</div>') + '</div>';

      // 6) نمط أيام الأسبوع
      const wd = [0, 0, 0, 0, 0, 0, 0];
      monthTxns.forEach(function (t) {
        if (t.type !== 'expense') return;
        const p = String(t.date).split('-').map(Number);
        wd[new Date(p[0], p[1] - 1, p[2]).getDay()] += t.amount;
      });
      const wdMax = Math.max.apply(null, wd.concat([1]));
      if (wd.some(function (v) { return v > 0; })) {
        const names = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
        html += '<div class="card"><div class="card-head"><div class="card-title">الصرف حسب يوم الأسبوع</div><div class="card-sub">' + C.monthLabel(m) + '</div></div>' +
          wd.map(function (v, i) {
            return '<div class="bar-row"><div class="br-name">' + names[i] + '</div>' +
              '<div class="br-track"><i style="width:' + ((v / wdMax) * 100).toFixed(1) + '%;background:var(--accent)"></i></div>' +
              '<div class="br-val num">' + C.bare(v) + '</div></div>';
          }).join('') + '</div>';
      }

      // 7) مصادر الدخل
      if (incCats.length) {
        const items = incCats.map(function (c, i) { return { name: c.name, amount: c.amount, color: CH.PALETTE[i] }; });
        html += '<div class="card"><div class="card-head"><div class="card-title">مصادر الدخل</div></div>' +
          CH.donut(items, 'إجمالي', C.bare(cur.income)) +
          '<div class="legend">' + items.map(function (it) {
            return '<span class="legend-item"><i class="legend-dot" style="background:' + it.color + '"></i>' + C.esc(it.name) + ' · ' + C.bare(it.amount) + '</span>';
          }).join('') + '</div></div>';
      }

      // 8) أكبر 5 مصاريف
      const big = monthTxns.filter(function (t) { return t.type === 'expense'; })
        .sort(function (a, b) { return b.amount - a.amount; }).slice(0, 5);
      if (big.length) {
        html += '<div class="card"><div class="card-head"><div class="card-title">أكبر 5 مصاريف</div></div><div class="list">' +
          big.map(function (t) {
            return '<div class="list-item"><div class="li-icon exp">↑</div><div class="li-body"><div class="li-title">' + C.esc(t.note || C.catName(t.categoryId)) + '</div>' +
              '<div class="li-sub">' + C.dayLabel(t.date) + ' · ' + C.esc(C.catName(t.categoryId)) + '</div></div>' +
              '<div class="li-amount neg num">−' + C.bare(t.amount) + '</div></div>';
          }).join('') + '</div></div>';
      }

      // 9) ملاحظات محسوبة من بياناته
      const ins = E.insights(s, m);
      const notes = ins.warnings.concat(ins.recommendations);
      if (notes.length) {
        html += '<div class="card"><div class="card-head"><div class="card-title">ملاحظات على الشهر</div></div>' +
          notes.map(function (t) {
            return '<div class="note ' + (ins.warnings.indexOf(t) !== -1 ? 'bad' : 'ok') + '" style="margin-bottom:8px">' + C.esc(t) + '</div>';
          }).join('') + '</div>';
      }

      // 10) تصدير
      html += '<div class="card"><div class="card-head"><div class="card-title">تصدير التقرير</div></div>' +
        '<div class="card-sub">ملف CSV بكل معاملات ' + C.monthLabel(m) + '، يفتح في Excel أو Google Sheets.</div>' +
        '<div style="margin-top:12px"><button class="btn btn-block" data-action="export-csv">' + ICON.download + ' تنزيل تقرير الشهر (CSV)</button></div></div>';

      return html;
    },
    mount: function () {}
  };
})();
