/* MIZAN — المزيد: الحسابات والديون والأهداف والمتكررة */
(function () {
  'use strict';
  const E = window.MZ.engine;
  const C = window.MZ.core;
  const CH = window.MZ.charts;
  const ICON = C.ICON;

  function row(icon, title, sub, route, value) {
    return '<button class="list-item" style="width:100%;text-align:right;background:none" data-action="go" data-route="' + route + '">' +
      '<div class="li-icon">' + icon + '</div>' +
      '<div class="li-body"><div class="li-title">' + C.esc(title) + '</div>' + (sub ? '<div class="li-sub">' + C.esc(sub) + '</div>' : '') + '</div>' +
      (value ? '<div class="li-amount num">' + value + '</div>' : '') +
      '<span style="color:var(--muted)">' + ICON.back + '</span></button>';
  }

  window.MZ.views.more = {
    html: function () {
      const s = C.state;
      const ds = E.debtSummary(s);
      const goals = s.goals.filter(function (g) { return !g.archived; });
      const rec = s.recurring.filter(function (r) { return r.active !== false; });
      return '<div class="card"><div class="card-title" style="margin-bottom:6px">إدارة فلوسك</div>' +
        row(ICON.wallet, 'الحسابات', s.accounts.length + ' حساب · تحويلات وتسويات', 'accounts', C.bare(E.totalAvailable(s))) +
        row(ICON.debt, 'الديون', ds.rows.length + ' التزام · أفالانش وسنوبول', 'debts', C.bare(ds.outstanding)) +
        row(ICON.target, 'الأهداف والمدخرات', goals.length + ' هدف', 'goals') +
        row(ICON.repeat, 'المعاملات المتكررة', rec.length + ' متكررة', 'recurring') +
        '</div>' +
        '<div class="card"><div class="card-title" style="margin-bottom:6px">تحليل ومساعدة</div>' +
        row(ICON.shield, 'الصحة المالية', 'المؤشر وعوامله', 'health', String(E.healthScore(s, C.month).score)) +
        row(ICON.spark, 'المساعد المالي', 'أسئلة عن فلوسك · محلي بالكامل', 'assistant') +
        row(ICON.check, 'تدقيق المحاسبة', 'قواعد الحساب على بياناتك الحقيقية', 'audit') +
        '</div>' +
        '<div class="card"><div class="card-title" style="margin-bottom:6px">البيانات</div>' +
        row(ICON.lock, 'النسخ الاحتياطي والاسترجاع', 'نسخة مشفّرة بكلمة سر', 'backup') +
        row(ICON.gear, 'الإعدادات', 'المظهر والتنبيهات والقفل', 'settings') +
        row(ICON.spark, 'عن ميزان', 'الإصدار وما تم تنفيذه', 'about') +
        '</div>';
    },
    mount: function () {}
  };

  /* ---------------- الحسابات ---------------- */
  window.MZ.views.accounts = {
    html: function () {
      const s = C.state;
      const bal = E.accountBalances(s);
      const ds = E.debtSummary(s);
      return '<div class="card"><div class="card-head"><div class="card-title">الحسابات</div>' +
        '<button class="card-link" data-action="add-account">+ حساب</button></div>' +
        s.accounts.filter(function (a) { return !a.archived; }).map(function (a) {
          return '<div class="list-item"><div class="li-icon">' + (a.type === 'savings' ? '🏦' : a.type === 'cash' ? '💵' : a.type === 'wallet' ? '📱' : '🏛') + '</div>' +
            '<div class="li-body"><div class="li-title">' + C.esc(a.name) + '</div>' +
            '<div class="li-sub">' + C.accType(a.type) + ' · افتتاحي ' + C.bare(a.opening) + '</div></div>' +
            '<div class="li-amount num">' + C.bare(bal[a.id] || 0) + '</div>' +
            '<button class="li-act" data-action="account-menu" data-id="' + a.id + '" aria-label="خيارات الحساب">⋯</button></div>';
        }).join('') + '</div>' +
        '<div class="grid-2">' +
        '<div class="tile"><div class="k">إجمالي المتاح</div><div class="v num">' + C.bare(E.totalAvailable(s)) + '</div></div>' +
        '<div class="tile"><div class="k">صافي الثروة</div><div class="v num">' + C.bare(E.netWorth(s)) + '</div></div>' +
        '</div>' +
        '<div class="card"><div class="card-title" style="margin-bottom:8px">قواعد محاسبية مطبقة</div>' +
        '<div class="card-sub">التحويل بين حسابين مش دخل ومش مصروف. الادخار تحويل. سداد أصل الدين مش مصروف، الفوايد والرسوم بس مصروف. الرصيد الافتتاحي مش دخل. كل حركة تتسجل مرة واحدة.</div></div>' +
        '<button class="btn btn-primary btn-block" data-action="add-transfer">' + ICON.transfer + ' تحويل بين حسابين</button>';
    },
    mount: function () {}
  };

  /* ---------------- الديون ---------------- */
  window.MZ.views.debts = {
    html: function () {
      const s = C.state;
      const ds = E.debtSummary(s);
      let html = '';
      const mig = (s.settings.migrations || {});
      if (mig.debtsFixedAt && !mig.noticeSeen) {
        html += '<div class="card" style="border-color:rgba(32,185,154,.35)">' +
          '<div class="card-head"><div class="card-title">اتصلح حساب دين قديم</div></div>' +
          '<div class="card-sub">الديون اللي سجّلتها قبل التحديث وكانت بتزوّد رصيدك اتصلحت تلقائي: اتشالت حركة استلام الفلوس، والالتزام والمتبقي زي ما هما. الفلوس المتاحة بقت تعكس الواقع.</div>' +
          '<div style="margin-top:12px"><button class="btn btn-sm btn-block" data-action="migration-ok">تمام، فهمت</button></div></div>';
      }
      html += '<div class="grid-3">' +
        '<div class="tile"><div class="k">متبقي</div><div class="v num neg">' + C.bare(ds.outstanding) + '</div></div>' +
        '<div class="tile"><div class="k">أقساط/شهر</div><div class="v num">' + C.bare(ds.monthly) + '</div></div>' +
        '<div class="tile"><div class="k">فوائد مدفوعة</div><div class="v num">' + C.bare(ds.interestPaid) + '</div></div>' +
        '</div>';

      if (!ds.rows.length) {
        html += '<div class="card">' + C.emptyState('💳', 'مفيش ديون مسجلة', 'سجّل أي قرض أو تقسيط أو فلوس عليك، وميزان يبني خطة سداد.',
          '<button class="btn btn-primary btn-sm" data-action="add-debt">إضافة دين</button>') + '</div>';
        return html;
      }

      html += '<div class="card"><div class="card-head"><div class="card-title">ديونك</div>' +
        '<button class="card-link" data-action="add-debt">+ دين</button></div>' +
        ds.rows.map(function (d) {
          const p = d.progress;
          return '<div style="padding:12px 0;border-bottom:1px solid var(--line)">' +
            '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">' +
            '<div style="font-size:13.5px;font-weight:700">' + C.esc(d.name) + (d.overdue ? ' <span style="color:var(--neg);font-size:11px">متأخر</span>' : '') + '</div>' +
            '<div class="num" style="font-size:13.5px;font-weight:700">' + C.bare(d.remaining) + '</div></div>' +
            '<div class="li-sub">' + C.debtType(d.type) + ' · من ' + C.bare(d.original) + ' · فايدة ' + (d.annualRate || 0) + '%' +
            (d.next ? ' · القسط الجاي ' + C.dayLabel(d.next) : '') + '</div>' +
            '<div style="margin-top:8px">' + CH.progressBar(p) + '</div>' +
            '<div class="progress-meta"><span>اتسدد ' + E.fmtPct(p) + ' من الأصل</span>' +
            '<span>' + (d.installment ? 'قسط ' + C.bare(d.installment) : 'بدون قسط') + '</span></div>' +
            '<div style="display:flex;gap:8px;margin-top:10px">' +
            '<button class="btn btn-sm btn-primary" data-action="pay-debt" data-id="' + d.id + '">سداد</button>' +
            '<button class="btn btn-sm" data-action="debt-menu" data-id="' + d.id + '">تفاصيل</button></div>' +
            '</div>';
        }).join('') + '</div>';

      // مقارنة الخطط
      const extra = C._extra || 0;
      const cmp = E.compareStrategies(s, extra);
      const av = cmp.avalanche, sn = cmp.snowball;
      html += '<div class="card"><div class="card-head"><div class="card-title">خطة السداد</div><div class="card-sub">أفالانش ضد سنوبول</div></div>' +
        '<div class="field"><label for="extra-input">مبلغ زيادة شهري تقدر تحطه على الدين</label>' +
        '<input class="input num" id="extra-input" inputmode="decimal" type="text" value="' + (extra ? C.bare(extra) : '') + '" placeholder="مثال: 500"></div>' +
        '<button class="btn btn-sm btn-block" data-action="calc-strategy">احسب بالزيادة دي</button>' +
        '<div class="grid-2" style="margin-top:14px">' +
        '<div class="tile"><div class="k">أفالانش (أعلى فايدة)</div><div class="v num lg">' + av.months + ' شهر</div>' +
        '<div class="card-sub">فوايد ' + C.bare(av.totalInterest) + '</div></div>' +
        '<div class="tile"><div class="k">سنوبول (أصغر رصيد)</div><div class="v num lg">' + sn.months + ' شهر</div>' +
        '<div class="card-sub">فوايد ' + C.bare(sn.totalInterest) + '</div></div></div>' +
        '<div class="note ok" style="margin-top:12px">' + (av.totalInterest <= sn.totalInterest
          ? 'أفالانش بتوفر ' + C.fmt(sn.totalInterest - av.totalInterest) + ' فوايد في الحالة دي.'
          : 'سنوبول بتوفر ' + C.fmt(av.totalInterest - sn.totalInterest) + ' فوايد في الحالة دي.') +
        ' الحساب على أساس نسبة الفايدة السنوية المسجلة والحد الأدنى للأقساط.</div>' +
        '<div class="card-sub" style="margin-top:8px">دي محاكاة رياضية على بياناتك، مش عرض من جهة التمويل. الأرقام الحقيقية بتحتاج تأكيد من المُقرض.</div>' +
        '</div>';
      return html;
    },
    mount: function () {
      const inp = document.getElementById('extra-input');
      if (inp) inp.addEventListener('change', function () {
        try { C._extra = E.toMinor(inp.value || '0'); } catch (e) { C._extra = 0; }
      });
    }
  };

  /* ---------------- الأهداف ---------------- */
  window.MZ.views.goals = {
    html: function () {
      const s = C.state;
      const goals = s.goals.filter(function (g) { return !g.archived; });
      let html = '<div class="card"><div class="card-head"><div class="card-title">الأهداف</div>' +
        '<button class="card-link" data-action="add-goal">+ هدف</button></div>';
      if (!goals.length) {
        html += C.emptyState('🎯', 'مفيش أهداف بعد', 'هدف زي صندوق طوارئ أو شراء حاجة، وميزان يتابع نسبة الإنجاز.',
          '<button class="btn btn-primary btn-sm" data-action="add-goal">أضف هدف</button>');
      } else {
        html += goals.map(function (g) {
          const p = E.goalProgress(s, g);
          return '<div style="padding:12px 0;border-bottom:1px solid var(--line)">' +
            '<div style="display:flex;justify-content:space-between;gap:8px"><div style="font-weight:700;font-size:13.5px">' + C.esc(g.name) + '</div>' +
            '<div class="num" style="font-size:13px">' + C.bare(p.saved) + ' / ' + C.bare(p.target) + '</div></div>' +
            '<div style="margin-top:8px">' + CH.progressBar(p.pct) + '</div>' +
            '<div class="progress-meta"><span>' + E.fmtPct(p.pct) + '</span><span>' + (g.deadline ? 'الموعد ' + C.dayLabel(g.deadline) : 'بدون موعد') + '</span></div>' +
            '<div style="margin-top:10px"><button class="btn btn-sm btn-primary" data-action="contribute-goal" data-id="' + g.id + '">حوّل مبلغ للهدف</button></div>' +
            '</div>';
        }).join('');
      }
      html += '</div>';
      const cover = E.emergencyCover(s);
      html += '<div class="card"><div class="card-title">صندوق الطوارئ</div>' +
        '<div class="card-sub" style="margin-top:6px">التغطية الحالية ' + cover.months.toFixed(1) + ' شهر من مصاريفك. المستهدف ' + cover.target + ' شهور.</div>' +
        '<div style="margin-top:12px">' + CH.progressBar(Math.min(1, cover.months / (cover.target || 3))) + '</div>' +
        '<div class="progress-meta"><span>عندك ' + C.fmt(cover.savings) + '</span><span>محتاج ' + C.fmt(cover.avgExpenses * cover.target) + '</span></div></div>';
      return html;
    },
    mount: function () {}
  };

  /* ---------------- المتكررة ---------------- */
  window.MZ.views.recurring = {
    html: function () {
      const s = C.state;
      const list = s.recurring.filter(function (r) { return r.active !== false; });
      let html = '<div class="card"><div class="card-head"><div class="card-title">معاملات متكررة</div>' +
        '<button class="card-link" data-action="add-recurring">+ متكررة</button></div>';
      if (!list.length) {
        html += C.emptyState('🔁', 'مفيش متكررة', 'إيجار، اشتراكات، راتب… سجّلها مرة وميزان يفكّرك تسجلها كل شهر.',
          '<button class="btn btn-primary btn-sm" data-action="add-recurring">أضف متكررة</button>');
      } else {
        html += list.map(function (r) {
          return '<div class="list-item"><div class="li-icon ' + (r.type === 'income' ? 'inc' : 'exp') + '">' + (r.type === 'income' ? '↓' : '↑') + '</div>' +
            '<div class="li-body"><div class="li-title">' + C.esc(r.title) + '</div>' +
            '<div class="li-sub">' + E.TX_LABEL[r.type] + ' · يوم ' + r.day + ' · الاستحقاق ' + C.dayLabel(r.nextDue) + '</div></div>' +
            '<div class="li-amount num">' + C.bare(r.amount) + '</div>' +
            '<button class="btn btn-sm" data-action="log-recurring" data-id="' + r.id + '">سجّل</button></div>';
        }).join('');
      }
      html += '</div><div class="card-sub">التسجيل يدوي بضغطة، مفيش خصم تلقائي من غير علمك.</div>';
      return html;
    },
    mount: function () {}
  };
})();
