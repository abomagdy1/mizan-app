/* MIZAN — الرئيسية */
(function () {
  'use strict';
  const E = window.MZ.engine;
  const C = window.MZ.core;
  const CH = window.MZ.charts;
  const ICON = C.ICON;

  function txnIcon(t) {
    if (t.type === 'income') return { cls: 'inc', ch: '↓' };
    if (t.type === 'expense') return { cls: 'exp', ch: '↑' };
    if (t.type === 'transfer') return { cls: 'trf', ch: '⇄' };
    if (t.type === 'debt_payment') return { cls: 'exp', ch: 'د' };
    if (t.type === 'debt_create') return { cls: 'inc', ch: 'د' };
    return { cls: '', ch: '•' };
  }

  function amountHtml(t) {
    if (t.type === 'income') return '<div class="li-amount pos num">+' + C.bare(t.amount) + '</div>';
    if (t.type === 'expense') return '<div class="li-amount neg num">−' + C.bare(t.amount) + '</div>';
    if (t.type === 'debt_payment') return '<div class="li-amount neg num">−' + C.bare(t.amount) + '</div>';
    if (t.type === 'refund') return '<div class="li-amount pos num">+' + C.bare(t.amount) + '</div>';
    if (t.type === 'debt_create') return '<div class="li-amount pos num">+' + C.bare(t.amount) + '</div>';
    if (t.type === 'adjustment') return '<div class="li-amount num">' + (t.amount < 0 ? '−' : '+') + C.bare(Math.abs(t.amount)) + '</div>';
    return '<div class="li-amount num">' + C.bare(t.amount) + '</div>';
  }

  function txnRow(t, withActions) {
    const ic = txnIcon(t);
    let title = t.note || E.TX_LABEL[t.type];
    if (t.type === 'transfer') title = t.note || ('تحويل إلى ' + C.accName(t.toAccountId));
    const catPart = t.categoryId ? C.catName(t.categoryId) + ' · ' : '';
    const sub = t.type === 'debt_payment'
      ? ('أصل ' + C.bare(t.principal) + (t.interest ? ' + فايدة ' + C.bare(t.interest) : '') + (t.fees ? ' + رسوم ' + C.bare(t.fees) : ''))
      : (E.TX_LABEL[t.type] + ' · ' + catPart + (t.type === 'transfer' ? C.accName(t.accountId) + ' → ' + C.accName(t.toAccountId) : C.accName(t.accountId)));
    return '<div class="list-item">' +
      '<div class="li-icon ' + ic.cls + '">' + ic.ch + '</div>' +
      '<div class="li-body"><div class="li-title">' + C.esc(title) + '</div><div class="li-sub">' + C.esc(sub) + '</div></div>' +
      amountHtml(t) +
      (withActions ? '<button class="li-act" data-action="txn-menu" data-id="' + t.id + '" aria-label="خيارات">⋯</button>' : '') +
      '</div>';
  }

  window.MZ.ui.txnRow = txnRow;
  window.MZ.ui.txnIcon = txnIcon;
  window.MZ.ui.amountHtml = amountHtml;

  function journalCard(s) {
    const today = E.todayISO();
    const d = E.daySummary(s, today);
    const sc = E.dayScore(s, today);
    return '<div class="card"><div class="card-head"><div class="card-title">يومياتي المالية</div>' +
      '<button class="card-link" data-action="go" data-route="journal">التقويم</button></div>' +
      '<div class="grid-3">' +
      '<div class="tile"><div class="k">النهارده دخل</div><div class="v pos num">' + C.bare(d.income) + '</div></div>' +
      '<div class="tile"><div class="k">النهارده مصروف</div><div class="v neg num">' + C.bare(d.expenses) + '</div></div>' +
      '<div class="tile"><div class="k">درجة اليوم</div><div class="v num">' + sc.score + '</div></div>' +
      '</div></div>';
  }

  window.MZ.views.home = {
    html: function () {
      const s = C.state;
      const m = C.month;
      const range = E.monthRange(m);
      const sum = E.monthSummary(s, m);
      const bal = E.accountBalances(s);
      const bs = E.budgetStatus(s, m);
      const ds = E.debtSummary(s);
      const hs = E.healthScore(s, m);
      const ins = E.insights(s, m);
      const series = E.monthlySeries(s, m, 6);
      const cats = E.categoryBreakdown(s, range.from, range.to, 'expense');
      const cover = E.emergencyCover(s);
      const all = E.activeTxns(s);
      const recent = all.slice().sort(function (a, b) { return b.date < a.date ? -1 : b.date > a.date ? 1 : (b.createdAt || '') < (a.createdAt || '') ? -1 : 1; }).slice(0, 5);

      const liquid = s.accounts.filter(function (a) { return !a.archived && a.type !== 'savings'; });
      const savingsBal = s.accounts.filter(function (a) { return a.type === 'savings'; })
        .reduce(function (x, a) { return x + (bal[a.id] || 0); }, 0);

      let html = C.monthBar();

      // تنبيه هادي للنسخة الاحتياطية: بس لو فيه بيانات فعلية ومفيش نسخة حديثة
      const backupDays = (function () {
        if (!s.settings.lastBackupAt) return null;
        const t = new Date(s.settings.lastBackupAt).getTime();
        if (isNaN(t)) return null;
        return Math.floor((Date.now() - t) / 86400000);
      })();
      const hasData = all.length > 0 || (s.debts || []).length > 0 || (s.goals || []).length > 0;
      if (hasData && (backupDays === null || backupDays >= 7)) {
        html += '<div class="card" style="border-color:rgba(245,158,11,.35)">' +
          '<div class="card-head"><div class="card-title">' + ICON.shield + ' نسخة احتياطية</div></div>' +
          '<div class="card-sub">' + (backupDays === null
            ? 'بياناتك على الجهاز ده بس. لو المتصفح اتمسح أو التليفون اتغير، مفيش طريقة ترجعها من غير نسخة مشفّرة.'
            : 'آخر نسخة احتياطية من ' + backupDays + ' يوم. خد نسخة جديدة عشان تضمن بياناتك.') + '</div>' +
          '<div style="margin-top:12px"><button class="btn btn-sm btn-primary btn-block" data-action="go" data-route="backup">' +
          ICON.download + ' اعمل نسخة مشفّرة الآن</button></div></div>';
      }

      const setupDone = !!(s.settings.onboarded || (s.settings.plan && (s.settings.plan.income || s.settings.plan.fixed)));
      const hasOpening = (s.accounts || []).some(function (a) { return (a.opening || 0) !== 0; });
      if (!all.length && (!setupDone || !hasOpening)) {
        html += '<div class="card hero"><div class="label">ابدأ من هنا</div>' +
          '<div class="big" style="font-size:24px">سجّل أرصدتك الحالية</div>' +
          '<div class="card-sub" style="margin-top:6px">ميزان مش بيفترض أرقام. دخّل فلوسك الحقيقية في كل حساب، وبعدها كل رقم في التطبيق يتحسب منها.</div>' +
          '<div style="margin-top:14px"><button class="btn btn-primary btn-block" data-action="onboarding">ابدأ الإعداد (دقيقة واحدة)</button></div></div>';
      }

      html += '<div class="card hero">' +
        '<div class="label">الفلوس المتاحة</div>' +
        '<div class="big num"><span>' + C.bare(E.totalAvailable(s)) + '</span><span class="cur">ج.م</span></div>' +
        '<div class="hero-split">' +
        liquid.map(function (a) {
          return '<div class="hero-chip"><div class="k">' + C.esc(a.name) + '</div><div class="v num">' + C.bare(bal[a.id] || 0) + '</div></div>';
        }).join('') +
        '</div></div>';

      html += '<div class="grid-3">' +
        '<div class="tile"><div class="k">دخل الشهر</div><div class="v pos num">' + C.bare(sum.income) + '</div></div>' +
        '<div class="tile"><div class="k">مصروف الشهر</div><div class="v neg num">' + C.bare(sum.expenses) + '</div></div>' +
        '<div class="tile"><div class="k">الصافي</div><div class="v num ' + (sum.net >= 0 ? 'pos' : 'neg') + '">' + (sum.net >= 0 ? '+' : '−') + C.bare(Math.abs(sum.net)) + '</div></div>' +
        '</div>';

      // الميزانية
      if (bs.budget) {
        const pct = bs.pct || 0;
        html += '<div class="card"><div class="card-head"><div class="card-title">ميزانية ' + C.monthLabel(m) + '</div>' +
          '<button class="card-link" data-action="go" data-route="budget">التفاصيل</button></div>' +
          CH.progressBar(pct, bs.level) +
          '<div class="progress-meta"><span>صرفت ' + C.fmt(bs.spent) + ' من ' + C.fmt(bs.total) + '</span>' +
          '<span>' + E.fmtPct(pct) + '</span></div>' +
          '<div class="progress-meta"><span>' + (bs.remaining >= 0 ? 'فاضل ' + C.fmt(bs.remaining) : 'تجاوزت ' + C.fmt(-bs.remaining)) + '</span>' +
          '<span>متوسط الصرف اليومي ' + C.fmt(E.averageDailySpend(s, m)) + '</span></div></div>';
      } else {
        html += '<div class="card"><div class="card-head"><div class="card-title">ميزانية الشهر</div></div>' +
          '<div class="card-sub">مفيش سقف محدد للشهر ده. حدد مبلغ وأنا أتابع الصرف وأحذرك عند 70% و85% و100%.</div>' +
          '<div style="margin-top:12px"><button class="btn btn-block" data-action="set-budget">حدد ميزانية الشهر</button></div></div>';
      }

      html += journalCard(s);

      // الصحة المالية
      html += '<div class="card"><div class="card-head"><div class="card-title">الصحة المالية</div>' +
        '<button class="card-link" data-action="go" data-route="health">التفصيل</button></div>' +
        '<div class="ring-wrap">' + CH.ring(hs.score) +
        '<div style="flex:1"><div class="ring-num num">' + hs.score + '<span style="font-size:12px;color:var(--muted)">/100</span></div>' +
        '<div class="card-sub">' + C.esc(hs.advice[0]) + '</div></div></div></div>';

      // تنبيهات
      if (ins.warnings.length) {
        html += '<div class="card"><div class="card-title" style="margin-bottom:10px">تنبيهات</div>' +
          ins.warnings.map(function (w) {
            return '<div class="note ' + (w.indexOf('تجاوزت') !== -1 || w.indexOf('سالب') !== -1 ? 'bad' : 'warn') + '" style="margin-bottom:8px">' + C.esc(w) + '</div>';
          }).join('') + '</div>';
      }

      // دخل ضد مصروف
      html += '<div class="card"><div class="card-head"><div class="card-title">الدخل ضد المصروف</div><div class="card-sub">آخر 6 شهور</div></div>' +
        CH.barChart(series) +
        '<div class="legend"><span class="legend-item"><i class="legend-dot" style="background:var(--accent)"></i>دخل</span>' +
        '<span class="legend-item"><i class="legend-dot" style="background:var(--neg)"></i>مصروف</span></div></div>';

      // توزيع الصرف
      if (cats.length) {
        const top = cats.slice(0, 5);
        const rest = cats.slice(5).reduce(function (x, c) { return x + Math.abs(c.amount); }, 0);
        const items = top.map(function (c, i) { return { name: c.name, amount: Math.abs(c.amount), color: CH.PALETTE[i] }; });
        if (rest) items.push({ name: 'باقي البنود', amount: rest, color: '#64748B' });
        html += '<div class="card"><div class="card-head"><div class="card-title">الصرف راح فين</div><div class="card-sub">' + C.monthLabel(m) + '</div></div>' +
          CH.donut(items, 'إجمالي', C.bare(sum.expenses)) +
          '<div class="legend">' + items.map(function (it, i) {
            return '<span class="legend-item"><i class="legend-dot" style="background:' + it.color + '"></i>' + C.esc(it.name) + ' · ' + C.bare(it.amount) + '</span>';
          }).join('') + '</div></div>';
      }

      // الالتزامات
      html += '<div class="card"><div class="card-head"><div class="card-title">الالتزامات</div>' +
        '<button class="card-link" data-action="go" data-route="debts">الديون</button></div>' +
        '<div class="grid-2">' +
        '<div class="tile"><div class="k">ديون متبقية</div><div class="v num">' + C.bare(ds.outstanding) + '</div></div>' +
        '<div class="tile"><div class="k">أقساط الشهر</div><div class="v num">' + C.bare(ds.monthly) + '</div></div>' +
        '<div class="tile"><div class="k">أقساط متأخرة</div><div class="v num ' + (ds.overdue ? 'neg' : '') + '">' + ds.overdue + '</div></div>' +
        '<div class="tile"><div class="k">فوائد مدفوعة</div><div class="v num">' + C.bare(ds.interestPaid) + '</div></div>' +
        '</div></div>';

      // المدخرات والثروة
      html += '<div class="card"><div class="card-head"><div class="card-title">المدخرات والثروة</div>' +
        '<button class="card-link" data-action="go" data-route="goals">الأهداف</button></div>' +
        '<div class="grid-2">' +
        '<div class="tile"><div class="k">مدخرات</div><div class="v num pos">' + C.bare(savingsBal) + '</div></div>' +
        '<div class="tile"><div class="k">صافي الثروة</div><div class="v num ' + (E.netWorth(s) >= 0 ? 'pos' : 'neg') + '">' + C.bare(E.netWorth(s)) + '</div></div>' +
        '</div>' +
        '<div style="margin-top:12px"><div class="progress-meta" style="margin-bottom:6px"><span>صندوق الطوارئ</span>' +
        '<span>' + cover.months.toFixed(1) + ' من ' + cover.target + ' شهور</span></div>' +
        CH.progressBar(Math.min(1, cover.months / (cover.target || 3)), cover.months >= cover.target ? '' : 'watch') +
        '<div class="progress-meta"><span>الهدف ' + C.fmt(cover.avgExpenses * cover.target) + '</span><span>عندك ' + C.fmt(cover.savings) + '</span></div></div>' +
        '</div>';

      // توصيات
      if (ins.recommendations.length) {
        html += '<div class="card"><div class="card-title" style="margin-bottom:10px">توصيات</div>' +
          ins.recommendations.slice(0, 3).map(function (r) {
            return '<div class="note" style="margin-bottom:8px">' + C.esc(r) + '</div>';
          }).join('') + '</div>';
      }

      // آخر الحركات
      html += '<div class="card"><div class="card-head"><div class="card-title">آخر الحركات</div>' +
        '<button class="card-link" data-action="go" data-route="txns">كل المعاملات</button></div>' +
        (recent.length ? '<div class="list">' + recent.map(function (t) { return txnRow(t, false); }).join('') + '</div>'
          : '<div class="empty">مفيش حركات لسه. اضغط + وسجّل أول مصروف.</div>') +
        '</div>';

      html += '<div class="card-sub" style="text-align:center;padding:6px 0 10px">البيانات محفوظة على جهازك · ' +
        (C.backend === 'idb' ? 'IndexedDB' : C.backend === 'localStorage' ? 'التخزين المحلي' : 'الذاكرة فقط (مفيش تخزين دائم)') + '</div>';

      return html;
    },
    mount: function () {}
  };
})();
