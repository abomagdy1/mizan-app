/* MIZAN — النماذج: ديون، أهداف، حسابات، إعدادات، قفل، نسخ احتياطي */
(function () {
  'use strict';
  const E = window.MZ.engine;
  const C = window.MZ.core;
  const S = window.MZ.store;
  const ICON = C.ICON;
  const A = window.MZ.forms.actions;
  const F = window.MZ.forms.F;

  /* ---------------- الديون ---------------- */
  A['add-debt'] = function () {
    C.openSheet('<h2 id="sheet-title">دين جديد</h2>' +
      '<div class="sheet-sub">لو الدين قديم والفلوس اتاخدت واتصرفت قبل كده، التطبيق بيسجله التزام عليك بس — مش بيزوّد فلوسك الحالية. لو لسه مستلم الفلوس دلوقتي، سجّلها كاستلام.</div>' +
      F.field('اسم الدين', 'd-name', F.input('d-name', 'type="text" maxlength="60" placeholder="قرض بنكي، تقسيط موبايل…"')) +
      F.field('النوع', 'd-type', '<select class="input" id="d-type">' +
        ['personal', 'bank', 'card', 'installment', 'other'].map(function (t) {
          return '<option value="' + t + '">' + C.debtType(t) + '</option>';
        }).join('') + '</select>') +
      F.field('المبلغ الأصلي (ج.م)', 'd-amount', F.amountInput('d-amount')) +
      F.field('نسبة الفايدة السنوية %', 'd-rate', '<input class="input num" id="d-rate" type="text" inputmode="decimal" placeholder="0" value="0">') +
      F.field('القسط الشهري (ج.م)', 'd-inst', F.amountInput('d-inst'), 'اختياري — بيدخل في حساب خطة السداد') +
      F.field('عدد الأقساط', 'd-count', '<input class="input num" id="d-count" type="number" min="0" value="0">') +
      F.field('الدين ده إيه؟', 'd-mode', '<select class="input" id="d-mode">' +
        '<option value="new">استلمت الفلوس دلوقتي</option>' +
        '<option value="old">دين قديم — الفلوس اتاخدت واتصرفت قبل كده</option></select>',
        '«دين قديم» بيسجّل الالتزام بس من غير ما يزوّد رصيدك.') +
      F.field('عدد الأقساط اللي دفعتها قبل ما تسجله', 'd-paid', '<input class="input num" id="d-paid" type="number" min="0" value="0">',
        'بتتخصم من المتبقي على طول — مثال: دين 20 قسط دفعت منهم 10، المتبقي 10 أقساط بس.') +
      F.field('الحساب اللي استلمت فيه', 'd-acc', '<select class="input" id="d-acc">' + F.accountOptions('acc-cash') + '</select>',
        'بيتستخدم بس لو اخترت «استلمت الفلوس دلوقتي».') +
      F.field('تاريخ البداية', 'd-start', F.dateInput('d-start')) +
      F.field('تاريخ الاستحقاق القادم (اختياري)', 'd-due', '<input class="input" id="d-due" type="date">') +
      '<div class="sheet-actions"><button class="btn" data-action="close-sheet">إلغاء</button>' +
      '<button class="btn btn-primary" data-action="save-debt">حفظ</button></div>', function () {
      // لو التاريخ اللي اختاره فات بفترة، بنحوّل الاختيار لـ«دين قديم» ظاهر قدامه (ويقدر يرجّعه)
      const startEl = document.getElementById('d-start');
      const modeEl = document.getElementById('d-mode');
      let touched = false;
      if (modeEl) modeEl.addEventListener('change', function () { touched = true; });
      if (startEl && modeEl) {
        startEl.addEventListener('change', function () {
          if (touched) return;
          const v = startEl.value;
          if (!v) return;
          const days = (Date.now() - new Date(v + 'T00:00:00').getTime()) / 86400000;
          if (days > 45) modeEl.value = 'old';
        });
      }
    });
  };

  A['save-debt'] = function () {
    const amount = F.parseAmt('d-amount');
    if (amount === null) return;
    const mode = F.val('d-mode') || 'old';
    const inst = (function () { try { return E.toMinor(F.val('d-inst') || '0'); } catch (e) { return 0; } })();
    const paidCount = Math.max(0, Number(F.val('d-paid') || 0) || 0);
    try {
      const res = E.addDebt(C.state, {
        name: F.val('d-name') || 'دين',
        type: F.val('d-type'),
        originalAmount: amount,
        annualRate: Number(F.val('d-rate') || 0),
        installment: inst,
        installments: Number(F.val('d-count') || 0),
        accountId: F.val('d-acc'),
        startDate: F.val('d-start') || E.todayISO(),
        dueDate: F.val('d-due') || null,
        cashIn: mode === 'new',
        prepaid: mode === 'old' && inst > 0 ? Math.min(amount, paidCount * inst) : 0
      });
      C.closeSheet();
      const remaining = E.debtRemainingPrincipal(res.state, res.debt.id);
      C.commit(res.state, mode === 'new'
        ? 'تم تسجيل الدين ' + C.fmt(amount) + ' — اتضاف لرصيدك كالتزام'
        : 'تم تسجيل الدين — المتبقي ' + C.fmt(remaining) + '، من غير ما يتزوّد رصيدك');
    } catch (e) { C.toast(e.message, 'bad'); }
  };

  A['pay-debt'] = function (el, id) {
    const debts = C.state.debts.filter(function (d) { return !d.archived && E.debtRemainingPrincipal(C.state, d.id) > 0; });
    if (!debts.length) {
      C.toast('مفيش ديون مفتوحة تسددها. سجّل دين الأول.', 'bad');
      return;
    }
    const selected = id || debts[0].id;
    const debt = debts.filter(function (d) { return d.id === selected; })[0] || debts[0];
    const remaining = E.debtRemainingPrincipal(C.state, debt.id);
    C.openSheet('<h2 id="sheet-title">سداد دين</h2>' +
      '<div class="sheet-sub">المتبقي من الأصل: ' + C.fmt(remaining) + '</div>' +
      F.field('الدين', 'p-debt', '<select class="input" id="p-debt">' + debts.map(function (d) {
        return '<option value="' + d.id + '"' + (d.id === debt.id ? ' selected' : '') + '>' + C.esc(d.name) + ' · متبقي ' + C.bare(E.debtRemainingPrincipal(C.state, d.id)) + '</option>';
      }).join('') + '</select>') +
      F.field('من أصل الدين (ج.م)', 'p-principal', F.amountInput('p-principal', debt.installment ? C.plain(Math.min(debt.installment, remaining)) : C.plain(remaining)), 'بيقلل المتبقي من الدين') +
      F.field('فايدة (ج.م)', 'p-interest', F.amountInput('p-interest', ''), 'الفايدة بتتحسب مصروف') +
      F.field('رسوم (ج.م)', 'p-fees', F.amountInput('p-fees', '')) +
      F.field('من حساب', 'p-acc', '<select class="input" id="p-acc">' + F.accountOptions('acc-cash') + '</select>') +
      F.field('التاريخ', 'p-date', F.dateInput('p-date')) +
      '<div class="sheet-actions"><button class="btn" data-action="close-sheet">إلغاء</button>' +
      '<button class="btn btn-primary" data-action="save-payment">تسجيل السداد</button></div>');
  };

  A['save-payment'] = function () {
    const p = F.parseAmt('p-principal', true);
    const i = F.parseAmt('p-interest', true);
    const f = F.parseAmt('p-fees', true);
    if (p === null || i === null || f === null) return;
    try {
      const res = E.payDebt(C.state, {
        debtId: F.val('p-debt'), accountId: F.val('p-acc'), date: F.val('p-date') || E.todayISO(),
        principal: p, interest: i, fees: f
      });
      C.closeSheet();
      C.commit(res.state, 'تم تسجيل سداد ' + C.fmt(p + i + f));
    } catch (e) { C.toast(e.message, 'bad'); }
  };

  A['debt-menu'] = function (el, id) {
    const s = C.state;
    const debt = s.debts.filter(function (d) { return d.id === id; })[0];
    if (!debt) return;
    const pays = E.debtPayments(s, id).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    const remaining = E.debtRemainingPrincipal(s, id);
    C.openSheet('<h2 id="sheet-title">' + C.esc(debt.name) + '</h2>' +
      '<div class="sheet-sub">' + C.debtType(debt.type) + ' · متبقي ' + C.fmt(remaining) + ' من ' + C.fmt(debt.originalAmount) + '</div>' +
      '<div class="grid-2" style="margin-bottom:14px">' +
      '<div class="tile"><div class="k">القسط</div><div class="v num">' + C.bare(debt.installment) + '</div></div>' +
      '<div class="tile"><div class="k">فايدة سنوية</div><div class="v num">' + (debt.annualRate || 0) + '%</div></div>' +
      '<div class="tile"><div class="k">القسط الجاي</div><div class="v num" style="font-size:13px">' + (E.nextInstallmentDate(s, id) ? C.dayLabel(E.nextInstallmentDate(s, id)) : '—') + '</div></div>' +
      '<div class="tile"><div class="k">فوائد مدفوعة</div><div class="v num">' + C.bare(pays.reduce(function (x, t) { return x + t.interest + t.fees; }, 0)) + '</div></div>' +
      '</div>' +
      '<div class="card-sub" style="margin-bottom:6px">سجل السداد (' + pays.length + ')</div>' +
      (pays.length ? '<div class="list" style="margin-bottom:14px">' + pays.map(function (t) {
        return '<div class="list-item"><div class="li-body"><div class="li-title">' + C.dayLabel(t.date) + '</div>' +
          '<div class="li-sub">أصل ' + C.bare(t.principal) + ' · فايدة ' + C.bare(t.interest) + ' · رسوم ' + C.bare(t.fees) + '</div></div>' +
          '<div class="li-amount num">' + C.bare(t.principal + t.interest + t.fees) + '</div></div>';
      }).join('') + '</div>' : '<div class="empty">مفيش سدادات مسجلة.</div>') +
      (debt.installment ? '<div class="card" style="margin-bottom:14px"><div class="card-title" style="margin-bottom:8px">أقساط مدفوعة قبل التسجيل</div>' +
        '<div class="card-sub">لو دفعت أقساط قبل ما تسجّل الدين، دخّلها هنا عشان المتبقي يطلع صح.</div>' +
        F.field('عدد الأقساط المدفوعة', 'dp-count', '<input class="input num" id="dp-count" type="number" min="0" value="' +
          (debt.prepaid && debt.installment ? Math.floor(debt.prepaid / debt.installment) : 0) + '">') +
        '<button class="btn btn-sm btn-block" data-action="debt-prepaid" data-id="' + id + '">حفظ الأقساط المدفوعة</button></div>' : '') +
      (function () {
        // لو فيه حركة استلام ملغاة (بترحيل أو بتحويل يدوي) نسمح برجوعها
        const voided = (s.transactions || []).filter(function (t) {
          return t.voided && t.type === 'debt_create' && (t.debtId === id || t.note === 'استلام دين: ' + debt.name);
        })[0];
        if (!voided) return '';
        return '<div class="card" style="margin-bottom:14px"><div class="card-sub">حركة استلام ' + C.fmt(voided.amount) +
          ' بتاريخ ' + C.dayLabel(voided.date) + ' ملغاة حاليًا (مش محسوبة في رصيدك).</div>' +
          '<div style="margin-top:10px"><button class="btn btn-sm btn-block" data-action="txn-restore-debt" data-id="' + voided.id + '">رجّع حركة الاستلام</button></div></div>';
      })() +
      (function () {
        const cash = E.debtCashInTxn(s, id);
        if (!cash) return '';
        return '<div class="card" style="border-color:rgba(245,158,11,.35);margin-bottom:14px">' +
          '<div class="card-head"><div class="card-title">الدين ده متسجل كاستلام فلوس</div></div>' +
          '<div class="card-sub">فيه حركة استلام ' + C.fmt(cash.amount) + ' بتاريخ ' + C.dayLabel(cash.date) +
          ' بتزوّد رصيدك. لو الفلوس دي اتاخدت واتصرفت قبل كده (دين قديم)، الحركة دي بتخلي فلوسك المتاحة أعلى من الحقيقة.</div>' +
          '<div style="margin-top:12px"><button class="btn btn-sm btn-block" data-action="debt-old" data-id="' + id + '">اعتبرها دين قديم — شيل حركة الاستلام</button></div></div>';
      })() +
      '<button class="btn btn-primary btn-block" data-action="pay-debt" data-id="' + id + '">سداد جديد</button>');
  };

  A['txn-restore-debt'] = function (el, txnId) {
    try {
      const res = E.restoreVoidedTxn(C.state, txnId);
      const st = E.clone(res.state);
      const txn = st.transactions.filter(function (t) { return t.id === txnId; })[0];
      if (txn && txn.debtId) {
        const idx = st.debts.findIndex(function (d) { return d.id === txn.debtId; });
        if (idx !== -1) st.debts[idx] = Object.assign({}, st.debts[idx], { cashIn: true });
      }
      C.closeSheet();
      C.commit(st, 'رجّعت حركة الاستلام — الفلوس رجعت للرصيد');
    } catch (e) { C.toast(e.message, 'bad'); }
  };

  A['debt-prepaid'] = function (el, id) {
    const debt = C.state.debts.filter(function (d) { return d.id === id; })[0];
    if (!debt) return;
    const count = Math.max(0, Number(F.val('dp-count') || 0) || 0);
    const prepaid = Math.min(debt.originalAmount, count * (debt.installment || 0));
    const st = E.clone(C.state);
    const idx = st.debts.findIndex(function (d) { return d.id === id; });
    st.debts[idx] = Object.assign({}, st.debts[idx], { prepaid: prepaid });
    st.updatedAt = E.nowISO();
    C.closeSheet();
    C.commit(st, 'المتبقي بقى ' + C.fmt(E.debtRemainingPrincipal(st, id)));
  };

  A['migration-ok'] = function () {
    const st = E.clone(C.state);
    st.settings.migrations = Object.assign({}, st.settings.migrations || {}, { noticeSeen: true });
    C.commit(st);
  };

  A['debt-old'] = function (el, id) {
    const debt = C.state.debts.filter(function (d) { return d.id === id; })[0];
    if (!debt) return;
    C.openSheet('<h2 id="sheet-title">تحويل الدين لدين قديم</h2>' +
      '<div class="note bad" style="margin-bottom:14px">هيتم إلغاء حركة استلام ' + C.fmt(debt.originalAmount) +
      ' من رصيدك. الالتزام والمتبقي مش هيتغيروا — بس الفلوس المتاحة هترجع للواقع.</div>' +
      '<div class="sheet-actions"><button class="btn" data-action="debt-menu" data-id="' + id + '">رجوع</button>' +
      '<button class="btn btn-primary" data-action="debt-old-confirm" data-id="' + id + '">تأكيد</button></div>');
  };

  A['debt-old-confirm'] = function (el, id) {
    try {
      const res = E.markDebtAsExisting(C.state, id);
      C.closeSheet();
      C.commit(res.state, 'تم تحويل الدين لدين قديم — اتشالت حركة الاستلام');
    } catch (e) { C.toast(e.message, 'bad'); }
  };

  A['calc-strategy'] = function () {
    const inp = document.getElementById('extra-input');
    if (inp) {
      try { C._extra = E.toMinor(inp.value || '0'); } catch (e) { C._extra = 0; }
    }
    C.render();
    C.toast('تم الحساب على زيادة ' + C.fmt(C._extra || 0) + ' شهريًا');
  };

  /* ---------------- الأهداف ---------------- */
  A['add-goal'] = function () {
    C.openSheet('<h2 id="sheet-title">هدف جديد</h2>' +
      '<div class="sheet-sub">الادخار للهدف تحويل لحساب المدخرات، مش مصروف.</div>' +
      F.field('اسم الهدف', 'g-name', F.input('g-name', 'type="text" maxlength="60" placeholder="صندوق طوارئ، موبايل جديد…"')) +
      F.field('المبلغ المستهدف (ج.م)', 'g-target', F.amountInput('g-target')) +
      F.field('موعد مستهدف (اختياري)', 'g-deadline', '<input class="input" id="g-deadline" type="date">') +
      '<div class="sheet-actions"><button class="btn" data-action="close-sheet">إلغاء</button>' +
      '<button class="btn btn-primary" data-action="save-goal">حفظ</button></div>');
  };

  A['save-goal'] = function () {
    const target = F.parseAmt('g-target');
    if (target === null) return;
    try {
      const res = E.addGoal(C.state, { name: F.val('g-name') || 'هدف', target: target, deadline: F.val('g-deadline') || null });
      C.closeSheet();
      C.commit(res.state, 'تم إضافة الهدف');
    } catch (e) { C.toast(e.message, 'bad'); }
  };

  A['contribute-goal'] = function (el, id) {
    const goal = C.state.goals.filter(function (g) { return g.id === id; })[0];
    if (!goal) return;
    const savings = C.state.accounts.filter(function (a) { return a.type === 'savings'; })[0];
    C.openSheet('<h2 id="sheet-title">ادخار لـ ' + C.esc(goal.name) + '</h2>' +
      '<div class="sheet-sub">المبلغ بيتحول من حسابك لحساب المدخرات. مش مصروف، وإجمالي فلوسك ثابت.</div>' +
      F.field('المبلغ (ج.م)', 'gc-amount', F.amountInput('gc-amount')) +
      F.field('من حساب', 'gc-from', '<select class="input" id="gc-from">' + F.accountOptions('acc-cash') + '</select>') +
      F.field('إلى حساب', 'gc-to', '<select class="input" id="gc-to">' + F.accountOptions(savings ? savings.id : 'acc-savings') + '</select>') +
      F.field('التاريخ', 'gc-date', F.dateInput('gc-date')) +
      '<div class="sheet-actions"><button class="btn" data-action="close-sheet">إلغاء</button>' +
      '<button class="btn btn-primary" data-action="save-contribution" data-id="' + id + '">تحويل</button></div>');
  };

  A['save-contribution'] = function (el, id) {
    const amount = F.parseAmt('gc-amount');
    if (amount === null) return;
    try {
      const res = E.contributeGoal(C.state, {
        goalId: id, amount: amount, accountId: F.val('gc-from'), toAccountId: F.val('gc-to'), date: F.val('gc-date')
      });
      C.closeSheet();
      C.commit(res.state, 'تم ادخار ' + C.fmt(amount));
    } catch (e) { C.toast(e.message, 'bad'); }
  };

  /* ---------------- المتكررة ---------------- */
  A['add-recurring'] = function () {
    C.openSheet('<h2 id="sheet-title">معاملة متكررة</h2>' +
      '<div class="sheet-sub">بتتسجل بضغطة منك كل شهر، مفيش خصم تلقائي.</div>' +
      F.field('الاسم', 'r-title', F.input('r-title', 'type="text" maxlength="60" placeholder="إيجار، اشتراك نت…"')) +
      F.field('النوع', 'r-type', '<select class="input" id="r-type"><option value="expense">مصروف</option><option value="income">دخل</option></select>') +
      F.field('المبلغ (ج.م)', 'r-amount', F.amountInput('r-amount')) +
      F.field('الحساب', 'r-acc', '<select class="input" id="r-acc">' + F.accountOptions('acc-cash') + '</select>') +
      F.field('التصنيف', 'r-cat', '<select class="input" id="r-cat">' + F.categoryOptions('expense') + '</select>') +
      F.field('يوم الشهر', 'r-day', '<input class="input num" id="r-day" type="number" min="1" max="28" value="1">') +
      F.field('أول استحقاق', 'r-due', F.dateInput('r-due')) +
      '<div class="sheet-actions"><button class="btn" data-action="close-sheet">إلغاء</button>' +
      '<button class="btn btn-primary" data-action="save-recurring">حفظ</button></div>');
  };

  A['save-recurring'] = function () {
    const amount = F.parseAmt('r-amount');
    if (amount === null) return;
    const s = E.clone(C.state);
    s.recurring.push({
      id: E.uid('rec'), title: F.val('r-title') || 'متكررة', type: F.val('r-type') || 'expense',
      amount: amount, accountId: F.val('r-acc'), categoryId: F.val('r-cat'),
      day: Number(F.val('r-day') || 1), nextDue: F.val('r-due') || E.todayISO(), active: true
    });
    C.closeSheet();
    C.commit(s, 'تمت إضافة المتكررة');
  };

  A['log-recurring'] = function (el, id) {
    const s = C.state;
    const rec = s.recurring.filter(function (r) { return r.id === id; })[0];
    if (!rec) return;
    try {
      const res = E.addTransaction(s, {
        type: rec.type, date: rec.nextDue, amount: rec.amount, accountId: rec.accountId,
        categoryId: rec.categoryId, note: rec.title, opId: E.uid('op')
      });
      const st = res.state;
      const idx = st.recurring.findIndex(function (r) { return r.id === id; });
      if (idx !== -1) st.recurring[idx] = Object.assign({}, st.recurring[idx], { nextDue: E.addMonthsToDate(rec.nextDue, 1) });
      C.commit(st, 'تم تسجيل ' + rec.title);
    } catch (e) { C.toast(e.message, 'bad'); }
  };

  /* ---------------- الحسابات ---------------- */
  A['add-account'] = function () {
    C.openSheet('<h2 id="sheet-title">حساب جديد</h2>' +
      F.field('اسم الحساب', 'a-name', F.input('a-name', 'type="text" maxlength="40" placeholder="محفظة فودافون، حساب التوفير…"')) +
      F.field('النوع', 'a-type', '<select class="input" id="a-type">' +
        ['cash', 'bank', 'wallet', 'savings', 'custom'].map(function (t) {
          return '<option value="' + t + '">' + C.accType(t) + '</option>';
        }).join('') + '</select>') +
      F.field('الرصيد الحالي (ج.م)', 'a-opening', F.amountInput('a-opening'), 'الرصيد الافتتاحي مش دخل') +
      '<div class="sheet-actions"><button class="btn" data-action="close-sheet">إلغاء</button>' +
      '<button class="btn btn-primary" data-action="save-account">حفظ</button></div>');
  };

  A['save-account'] = function () {
    let opening = 0;
    try { opening = E.toMinor(F.val('a-opening') || '0'); } catch (e) { C.toast('رصيد غير صالح', 'bad'); return; }
    try {
      const res = E.addAccount(C.state, { name: F.val('a-name'), type: F.val('a-type'), opening: opening });
      C.closeSheet();
      C.commit(res.state, 'تم إضافة الحساب');
    } catch (e) { C.toast(e.message, 'bad'); }
  };

  A['account-menu'] = function (el, id) {
    const s = C.state;
    const acc = s.accounts.filter(function (a) { return a.id === id; })[0];
    if (!acc) return;
    const bal = E.accountBalance(s, id);
    C.openSheet('<h2 id="sheet-title">' + C.esc(acc.name) + '</h2>' +
      '<div class="sheet-sub">' + C.accType(acc.type) + ' · الرصيد الحالي ' + C.fmt(bal) + '</div>' +
      F.field('الرصيد الافتتاحي (ج.م)', 'o-amount', F.amountInput('o-amount', C.plain(acc.opening)), 'تعديله بيعيد حساب كل الأرصدة') +
      '<button class="btn btn-sm btn-block" style="margin-bottom:14px" data-action="save-opening" data-id="' + id + '">حفظ الرصيد الافتتاحي</button>' +
      F.field('تسوية: الرصيد الفعلي دلوقتي (ج.م)', 'rc-actual', F.amountInput('rc-actual'), 'الفرق بيتسجل كحركة تسوية في السجل') +
      '<button class="btn btn-sm btn-block" data-action="save-reconcile" data-id="' + id + '">تسوية الرصيد</button>' +
      '<div class="sheet-actions" style="margin-top:12px"><button class="btn" data-action="close-sheet">إغلاق</button></div>');
  };

  A['save-opening'] = function (el, id) {
    let v;
    try { v = E.toMinor(F.val('o-amount') || '0'); } catch (e) { C.toast('مبلغ غير صالح', 'bad'); return; }
    const res = E.setOpeningBalance(C.state, id, v);
    C.closeSheet();
    C.commit(res.state, 'تم تحديث الرصيد الافتتاحي');
  };

  A['save-reconcile'] = function (el, id) {
    let actual;
    try { actual = E.toMinor(F.val('rc-actual')); } catch (e) { C.toast('مبلغ غير صالح', 'bad'); return; }
    const current = E.accountBalance(C.state, id);
    const diff = actual - current;
    if (!diff) { C.toast('الرصيد مطابق، مفيش فرق'); C.closeSheet(); return; }
    try {
      const res = E.addTransaction(C.state, {
        type: 'adjustment', date: E.todayISO(), amount: diff, accountId: id,
        note: 'تسوية رصيد', opId: E.uid('op')
      });
      C.closeSheet();
      C.commit(res.state, 'تم تسجيل تسوية ' + C.fmt(diff));
    } catch (e) { C.toast(e.message, 'bad'); }
  };

  /* ---------------- الإعدادات ---------------- */
  A['set-theme'] = function (el, theme) {
    const s = E.clone(C.state);
    s.settings.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    C.commit(s, theme === 'light' ? 'المظهر الفاتح' : 'المظهر الداكن');
  };

  A['save-thresholds'] = function () {
    const a = Number(F.val('th1')), b = Number(F.val('th2'));
    if (!(a > 0 && b > a && b <= 100)) { C.toast('الحدود لازم تكون تصاعدية وأقل من 100', 'bad'); return; }
    const s = E.clone(C.state);
    s.settings.thresholds = [a, b, 100];
    C.commit(s, 'تم حفظ حدود التنبيه');
  };

  A['save-emergency'] = function () {
    const n = Number(F.val('em'));
    if (!(n >= 1 && n <= 24)) { C.toast('من 1 لـ 24 شهر', 'bad'); return; }
    const s = E.clone(C.state);
    s.settings.emergencyMonths = n;
    C.commit(s, 'تم الحفظ');
  };

  A['pin-set'] = function () {
    C.openSheet('<h2 id="sheet-title">تفعيل قفل PIN</h2>' +
      '<div class="sheet-sub">4 أرقام. القفل بيمنع فتح التطبيق، مش بيشفّر قاعدة البيانات.</div>' +
      F.field('PIN', 'pin1', '<input class="input num" id="pin1" type="password" inputmode="numeric" maxlength="4">') +
      F.field('تأكيد PIN', 'pin2', '<input class="input num" id="pin2" type="password" inputmode="numeric" maxlength="4">') +
      '<div class="sheet-actions"><button class="btn" data-action="close-sheet">إلغاء</button>' +
      '<button class="btn btn-primary" data-action="save-pin">تفعيل</button></div>');
  };

  A['save-pin'] = async function () {
    const p1 = F.val('pin1'), p2 = F.val('pin2');
    if (!/^\d{4}$/.test(p1)) { C.toast('PIN لازم 4 أرقام', 'bad'); return; }
    if (p1 !== p2) { C.toast('الرقمين مش متطابقين', 'bad'); return; }
    const hash = await S.hashPin(p1);
    const s = E.clone(C.state);
    s.settings.pinHash = hash;
    C.closeSheet();
    C.commit(s, 'تم تفعيل القفل');
  };

  A['pin-remove'] = function () {
    const s = E.clone(C.state);
    s.settings.pinHash = null;
    C.commit(s, 'تم إلغاء القفل');
  };

  A['wipe'] = function () {
    C.openSheet('<h2 id="sheet-title">مسح كل البيانات</h2>' +
      '<div class="note bad" style="margin-bottom:14px">هيتم مسح كل المعاملات والحسابات والديون والأهداف والميزانيات والملاحظات نهائيًا من الجهاز. مفيش رجوع إلا من نسخة احتياطية.</div>' +
      '<div class="card-sub" style="margin-bottom:14px">التطبيق مش فيه أي بيانات تجريبية — كل الأرقام اللي شايفها إنت اللي دخّلتها. بعد المسح هترجع لشاشة الإعداد الأول من الأول.</div>' +
      '<div class="sheet-actions"><button class="btn" data-action="close-sheet">إلغاء</button>' +
      '<button class="btn btn-danger" data-action="confirm-wipe">امسح نهائي</button></div>');
  };

  A['confirm-wipe'] = async function () {
    await S.clearAll();
    C.clearIntro();
    C.closeSheet();
    C.state = E.emptyState();
    C.month = E.monthKey(E.todayISO());
    C.assistantLog = [];
    S.save(C.state);
    C.render();
    C.toast('تم مسح كل البيانات');
  };

  /* ---------------- النسخ الاحتياطي ---------------- */
  A['backup-create'] = async function () {
    const p1 = F.val('bk-pass'), p2 = F.val('bk-pass2');
    if (p1.length < 6) { C.toast('كلمة السر 6 حروف على الأقل', 'bad'); return; }
    if (p1 !== p2) { C.toast('كلمتين السر مش متطابقين', 'bad'); return; }
    try {
      const text = await S.encryptBackup(C.state, p1);
      C.download('mizan-' + E.todayISO() + '.mizan', text);
      const s = E.clone(C.state);
      s.settings.lastBackupAt = E.nowISO();
      C.state = s;
      S.save(s);
      C.render();
      C.toast('تم تنزيل النسخة المشفّرة');
    } catch (e) { C.toast(e.message, 'bad'); }
  };

  A['backup-restore'] = function () {
    const fileEl = document.getElementById('rs-file');
    const pass = F.val('rs-pass');
    if (!fileEl || !fileEl.files || !fileEl.files[0]) { C.toast('اختار ملف النسخة الأول', 'bad'); return; }
    if (!pass) { C.toast('اكتب كلمة السر', 'bad'); return; }
    const reader = new FileReader();
    reader.onload = async function () {
      try {
        const restored = await S.decryptBackup(String(reader.result), pass);
        const st = E.ensureShape(restored);
        C.state = st;
        await S.saveNow(st);
        C.closeSheet();
        document.documentElement.setAttribute('data-theme', st.settings.theme || 'dark');
        C.render();
        C.toast('تم استرجاع النسخة (' + st.transactions.length + ' معاملة)');
      } catch (e) { C.toast(e.message, 'bad'); }
    };
    reader.readAsText(fileEl.files[0]);
  };

  /* ---------------- الإعداد الأول: 3 خطوات ببياناته الحقيقية ---------------- */
  const SETUP_STEPS = ['الأرصدة الحالية', 'الدخل والمصاريف الثابتة', 'الميزانية والأهداف'];

  function setupDraft() {
    if (!C._setup) C._setup = {};
    const d = C._setup;
    if (!d.openings) d.openings = {};
    ['income', 'fixed', 'budget', 'goalName', 'goalTarget', 'emergency'].forEach(function (k) {
      if (d[k] === undefined) d[k] = '';
    });
    return d;
  }

  function readStep(step) {
    const d = setupDraft();
    const val = function (id) { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
    if (step === 0) {
      C.state.accounts.forEach(function (a) { if (document.getElementById('ob-' + a.id)) d.openings[a.id] = val('ob-' + a.id); });
    } else if (step === 1) {
      d.income = val('su-income'); d.fixed = val('su-fixed');
    } else if (step === 2) {
      d.budget = val('su-budget'); d.goalName = val('su-goal-name'); d.goalTarget = val('su-goal-target'); d.emergency = val('su-emergency');
    }
    return d;
  }

  function stepHtml(step) {
    const s = C.state;
    const d = setupDraft();
    if (step === 0) {
      return '<div class="sheet-sub">دخّل أرصدتك الحقيقية دلوقتي. الأرقام دي مش دخل، هي نقطة البداية بس. سيبها فاضية لو مش عايز.</div>' +
        s.accounts.filter(function (a) { return ['cash', 'bank', 'wallet', 'savings'].indexOf(a.type) !== -1; }).map(function (a) {
          return F.field(a.name + ' (' + C.accType(a.type) + ')', 'ob-' + a.id,
            F.amountInput('ob-' + a.id, d.openings[a.id] !== undefined ? d.openings[a.id] : (a.opening ? C.plain(a.opening) : '')));
        }).join('');
    }
    if (step === 1) {
      const plan = (s.settings.plan || {});
      const inc = d.income !== '' ? d.income : (plan.income ? C.plain(plan.income) : '');
      const fx = d.fixed !== '' ? d.fixed : (plan.fixed ? C.plain(plan.fixed) : '');
      return '<div class="sheet-sub">الأرقام دي بتتسجل كخطة الشهر، مش كحركات — مش هتتحسب دخل أو مصروف لحد ما تسجلها بنفسك.</div>' +
        F.field('دخلك الشهري المتوقع (ج.م)', 'su-income', F.amountInput('su-income', inc)) +
        F.field('مصاريفك الثابتة في الشهر (إيجار، فواتير، أقساط)', 'su-fixed', F.amountInput('su-fixed', fx)) +
        '<div class="note" style="margin-top:8px">لو دخلك مش ثابت سيبها فاضية، أو اكتب المتوسط.</div>';
    }
    const inc2 = d.income !== '' ? d.income : ((s.settings.plan || {}).income ? C.plain(s.settings.plan.income) : '');
    const fx2 = d.fixed !== '' ? d.fixed : ((s.settings.plan || {}).fixed ? C.plain(s.settings.plan.fixed) : '');
    let suggested = '';
    try {
      if (inc2 && fx2) {
        const v = E.toMinor(inc2) - E.toMinor(fx2);
        if (v > 0) suggested = C.plain(v);
      }
    } catch (e) { suggested = ''; }
    const existingBudget = E.getBudget(s, C.month);
    const budgetVal = d.budget !== '' ? d.budget : (existingBudget && existingBudget.total ? C.plain(existingBudget.total) : suggested);
    return '<div class="sheet-sub">آخر خطوة: تحدد ميزانية الشهر وهدف ادخار وصندوق طوارئ. كله تقدر تعدله بعدين من الإعدادات.</div>' +
      F.field('ميزانية الشهر (ج.م)', 'su-budget', F.amountInput('su-budget', budgetVal),
        suggested ? 'المقترح: دخلك ناقص الثابت = ' + C.fmt(E.toMinor(suggested)) : '') +
      '<div class="row-2">' +
      F.field('هدف ادخار — الاسم', 'su-goal-name', F.input('su-goal-name', 'value="' + C.esc(d.goalName || '') + '" placeholder="مثال: لابتوب"')) +
      F.field('مبلغ الهدف (ج.م)', 'su-goal-target', F.amountInput('su-goal-target', d.goalTarget)) +
      '</div>' +
      F.field('شهور صندوق الطوارئ', 'su-emergency', '<input class="input num" id="su-emergency" type="number" min="1" max="24" value="' +
        C.esc(d.emergency !== '' ? d.emergency : String(s.settings.emergencyMonths || 3)) + '">',
        'كام شهر مصاريف تحب تكون متغطي لو الدخل وقف');
  }

  function paintSetup() {
    const step = C._setupStep || 0;
    const edit = C._setupMode === 'edit';
    const total = SETUP_STEPS.length;
    const dots = SETUP_STEPS.map(function (t, i) {
      return '<i style="flex:1;height:4px;border-radius:99px;background:' + (i <= step ? 'var(--accent)' : 'var(--elev)') + '"></i>';
    }).join('');
    const isLast = step === total - 1;
    C.openSheet('<div style="display:flex;gap:6px;margin-bottom:14px">' + dots + '</div>' +
      '<h2 id="sheet-title">' + (step === 0 && !edit ? 'أهلاً في ميزان' : SETUP_STEPS[step]) + '</h2>' +
      '<div class="card-sub" style="margin-bottom:12px">خطوة ' + (step + 1) + ' من ' + total + '</div>' +
      stepHtml(step) +
      '<div class="sheet-actions">' +
      (step > 0
        ? '<button class="btn" data-action="setup-back">رجوع</button>'
        : '<button class="btn" data-action="' + (edit ? 'close-sheet' : 'skip-onboarding') + '">' + (edit ? 'إلغاء' : 'ابدأ فاضي') + '</button>') +
      (isLast
        ? '<button class="btn btn-primary" data-action="save-onboarding">' + (edit ? 'حفظ' : 'حفظ وابدأ') + '</button>'
        : '<button class="btn btn-primary" data-action="setup-next">التالي</button>') +
      '</div>' +
      (isLast ? '' : '<button class="btn btn-sm btn-block" style="margin-top:8px;background:transparent;color:var(--muted)" data-action="skip-onboarding">تخطّي الباقي وابدأ</button>'));
  }

  window.MZ.forms.onboarding = function (mode) {
    C._setupMode = mode === 'edit' ? 'edit' : 'intro';
    C._introOpen = C._setupMode === 'intro';
    C._setupStep = 0;
    C._setup = {};
    paintSetup();
  };

  A['setup-next'] = function () {
    readStep(C._setupStep || 0);
    C._setupStep = Math.min(SETUP_STEPS.length - 1, (C._setupStep || 0) + 1);
    paintSetup();
  };

  A['setup-back'] = function () {
    readStep(C._setupStep || 0);
    C._setupStep = Math.max(0, (C._setupStep || 0) - 1);
    paintSetup();
  };

  function applySetup(d) {
    let st = E.clone(C.state);
    // 1) الأرصدة الافتتاحية
    st.accounts.forEach(function (a) {
      const raw = d.openings[a.id];
      if (raw !== undefined && String(raw).trim() !== '') {
        const v = E.toMinor(raw);
        const idx = st.accounts.findIndex(function (x) { return x.id === a.id; });
        st.accounts[idx] = Object.assign({}, st.accounts[idx], { opening: v });
      }
    });
    // 2) الخطة (أرقام متسجلة كخطة، مش حركات)
    const plan = { updatedAt: E.nowISO() };
    if (d.income && String(d.income).trim()) plan.income = E.toMinor(d.income);
    if (d.fixed && String(d.fixed).trim()) plan.fixed = E.toMinor(d.fixed);
    if (plan.income || plan.fixed) st.settings.plan = Object.assign({}, st.settings.plan || {}, plan);
    // 3) الميزانية
    if (d.budget && String(d.budget).trim()) {
      const total = E.toMinor(d.budget);
      if (total > 0) {
        const prev = E.getBudget(st, C.month);
        st = E.setBudget(st, C.month, { total: total, categories: (prev && prev.categories) || {} }).state;
      }
    }
    // 4) هدف الادخار
    if (d.goalTarget && String(d.goalTarget).trim()) {
      const target = E.toMinor(d.goalTarget);
      const gname = (d.goalName || 'هدف ادخار').slice(0, 60);
      const exists = (st.goals || []).some(function (g) { return g.name === gname && !g.archived; });
      if (target > 0 && !exists) st = E.addGoal(st, { name: gname, target: target }).state;
    }
    // 5) صندوق الطوارئ
    if (d.emergency && String(d.emergency).trim()) {
      const em = Number(d.emergency);
      if (em >= 1 && em <= 24) st.settings.emergencyMonths = Math.round(em);
    }
    st.settings.onboarded = true;
    return st;
  }

  A['save-onboarding'] = function () {
    const d = readStep(C._setupStep || 0);
    let st;
    try { st = applySetup(d); }
    catch (e) { C.toast('في رقم غير صالح — راجعه', 'bad'); return; }
    C.markIntro();
    C._introOpen = false;
    C._setupStep = 0;
    C.closeSheet();
    C.commit(st, 'جاهز. سجّل أول حركة من +');
  };

  A['skip-onboarding'] = function () {
    let st;
    try { st = applySetup(readStep(C._setupStep || 0)); }
    catch (e) { st = E.clone(C.state); st.settings.onboarded = true; }
    C.markIntro();
    C._introOpen = false;
    C._setupStep = 0;
    C.closeSheet();
    C.commit(st);
  };

  A['onboarding'] = function () { window.MZ.forms.onboarding(); };
  A['onboarding-edit'] = function () { window.MZ.forms.onboarding('edit'); };

  /* ---------------- القفل ---------------- */
  window.MZ.forms.showLock = function () {
    const lock = document.getElementById('lock');
    const KEY = 'mizan.pinlock.v1';
    const MAX_FREE = 5;
    let pin = '';

    function lsState() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
    function lsSet(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
    function blockedSecs() {
      const st = lsState();
      return st.until && st.until > Date.now() ? Math.ceil((st.until - Date.now()) / 1000) : 0;
    }
    function registerFail() {
      const st = lsState();
      const fails = (st.fails || 0) + 1;
      let until = 0;
      if (fails >= MAX_FREE) {
        const wait = Math.min(900, 30 * Math.pow(2, fails - MAX_FREE));
        until = Date.now() + wait * 1000;
      }
      lsSet({ fails: fails, until: until });
      return fails;
    }
    function clearFails() { lsSet({ fails: 0, until: 0 }); }

    function paint(msg) {
      const wait = blockedSecs();
      lock.hidden = false;
      lock.innerHTML = '<div class="lock-mark"><svg viewBox="0 0 24 24" fill="none" stroke="#04231d" stroke-width="2" stroke-linecap="round"><path d="M12 4v3M5 7h14M7 7l-3 6h6zM17 7l-3 6h6zM12 7v10M8 20h8"/></svg></div>' +
        '<div style="font-size:17px;font-weight:700">ميزان مقفول</div>' +
        '<div class="card-sub">ادخل الـ PIN</div>' +
        '<div class="pin-dots">' + [0, 1, 2, 3].map(function (i) { return '<i class="' + (i < pin.length ? 'on' : '') + '"></i>'; }).join('') + '</div>' +
        '<div class="pin-pad">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) {
          return '<button data-pin="' + n + '"' + (wait ? ' disabled' : '') + '>' + n + '</button>';
        }).join('') + '<button data-pin="del"' + (wait ? ' disabled' : '') + '>⌫</button>' +
        '<button data-pin="0"' + (wait ? ' disabled' : '') + '>0</button>' +
        '<button data-pin="ok"' + (wait ? ' disabled' : '') + '>✓</button></div>' +
        '<div id="pin-err" style="color:var(--neg);font-size:12.5px;min-height:18px;text-align:center">' +
        (wait ? 'محاولات كتير. استنى ' + wait + ' ثانية.' : (msg || '')) + '</div>';
      Array.prototype.forEach.call(lock.querySelectorAll('[data-pin]'), function (b) {
        b.addEventListener('click', async function () {
          const waitNow = blockedSecs();
          if (waitNow) { paint(); return; }
          const k = b.getAttribute('data-pin');
          if (k === 'del') { pin = pin.slice(0, -1); paint(); return; }
          if (k === 'ok') {
            if (pin.length < 4) { paint('PIN من 4 أرقام'); return; }
            const h = await S.hashPin(pin);
            if (h === C.state.settings.pinHash) {
              clearFails();
              lock.hidden = true;
              C.locked = false;
              C.render();
              return;
            }
            pin = '';
            const fails = registerFail();
            const w = blockedSecs();
            paint(w ? null : 'PIN غلط (' + fails + ' من ' + MAX_FREE + ')');
            return;
          }
          if (pin.length < 4) pin += k;
          paint();
        });
      });
    }
    paint();
  };
})();
