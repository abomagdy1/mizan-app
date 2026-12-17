/* MIZAN — النماذج: إضافة حركة، تحويل، ميزانية */
(function () {
  'use strict';
  const E = window.MZ.engine;
  const C = window.MZ.core;
  const S = window.MZ.store;
  const ICON = C.ICON;
  const A = (window.MZ.forms.actions = window.MZ.forms.actions || {});

  // أي نص جاي من المستخدم (اسم حساب، تصنيف، ملاحظة) بيتعمله escape قبل ما يدخل HTML
  function escHtml(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function escAttr(v) { return escHtml(v); }

  const F = {
    field: function (label, id, input, hint) {
      return '<div class="field"><label for="' + escAttr(id) + '">' + escHtml(label) + '</label>' + input +
        (hint ? '<div class="hint">' + escHtml(hint) + '</div>' : '') + '</div>';
    },
    input: function (id, attrs) {
      return '<input class="input" id="' + id + '" ' + (attrs || '') + '>';
    },
    amountInput: function (id, value) {
      return '<input class="input num" id="' + escAttr(id) + '" type="text" inputmode="decimal" autocomplete="off" placeholder="0.00" value="' + escAttr(value || '') + '">';
    },
    dateInput: function (id, value) {
      return '<input class="input" id="' + id + '" type="date" value="' + (value || E.todayISO()) + '">';
    },
    accountOptions: function (selected, filterFn) {
      return C.state.accounts.filter(function (a) { return !a.archived && (!filterFn || filterFn(a)); })
        .map(function (a) {
          return '<option value="' + a.id + '"' + (a.id === selected ? ' selected' : '') + '>' + C.esc(a.name) + ' · ' + C.accType(a.type) + '</option>';
        }).join('');
    },
    categoryOptions: function (kind, selected) {
      return C.state.categories.filter(function (c) { return c.kind === kind && !c.archived; })
        .map(function (c) {
          return '<option value="' + c.id + '"' + (c.id === selected ? ' selected' : '') + '>' + C.esc(c.name) + '</option>';
        }).join('');
    },
    parseAmt: function (id, allowEmpty) {
      const el = document.getElementById(id);
      const raw = el ? el.value : '';
      if (!raw && allowEmpty) return 0;
      try { return E.toMinor(raw); } catch (e) { C.toast(e.message || 'مبلغ غير صالح', 'bad'); return null; }
    },
    val: function (id) {
      const el = document.getElementById(id);
      return el ? el.value.trim() : '';
    },
    close: function () { C.closeSheet(); }
  };
  window.MZ.forms.F = F;

  /* ---------------- إضافة سريعة ---------------- */
  A['quick-add'] = function () {
    C.openSheet('<h2 id="sheet-title">إضافة حركة</h2><div class="sheet-sub">اختار نوع الحركة</div>' +
      '<button class="btn btn-block" style="margin-bottom:8px;justify-content:flex-start" data-action="new-txn" data-id="expense">' +
      '<span class="li-icon exp" style="width:30px;height:30px;border-radius:9px">↑</span> مصروف</button>' +
      '<button class="btn btn-block" style="margin-bottom:8px;justify-content:flex-start" data-action="new-txn" data-id="income">' +
      '<span class="li-icon inc" style="width:30px;height:30px;border-radius:9px">↓</span> دخل</button>' +
      '<button class="btn btn-block" style="margin-bottom:8px;justify-content:flex-start" data-action="new-txn" data-id="debt_payment">' +
      '<span class="li-icon" style="width:30px;height:30px;border-radius:9px">د</span> سداد دين</button>' +
      '<button class="btn btn-block" style="justify-content:flex-start" data-action="add-transfer">' +
      '<span class="li-icon trf" style="width:30px;height:30px;border-radius:9px">⇄</span> تحويل بين حسابين</button>');
  };

  A['new-txn'] = function (el, type) {
    if (type === 'debt_payment') return A['pay-debt'](el, null);
    const isExp = type === 'expense';
    C.openSheet('<h2 id="sheet-title">' + (isExp ? 'مصروف جديد' : 'دخل جديد') + '</h2>' +
      '<div class="sheet-sub">' + (isExp ? 'كل مبلغ بيتخصم من الحساب اللي تختاره' : 'كل مبلغ بيتضاف للحساب اللي تختاره') + '</div>' +
      F.field('المبلغ (ج.م)', 'f-amount', F.amountInput('f-amount')) +
      F.field('التاريخ', 'f-date', F.dateInput('f-date', C.prefillDate || E.todayISO())) +
      F.field('الحساب', 'f-acc', '<select class="input" id="f-acc">' + F.accountOptions(isExp ? 'acc-cash' : 'acc-cash') + '</select>') +
      F.field('التصنيف', 'f-cat', '<select class="input" id="f-cat">' + F.categoryOptions(isExp ? 'expense' : 'income') +
        '<option value="__new">+ تصنيف جديد…</option></select>') +
      '<div id="f-cat-new-wrap" style="display:none">' +
      F.field('اسم التصنيف الجديد', 'f-cat-new', F.input('f-cat-new', 'type="text" maxlength="40" placeholder="مثال: دخان، قهوة، مدرسة"'),
        'هيتسجل باسمه في كل التقارير والتحليلات') + '</div>' +
      F.field('ملاحظة (اختياري)', 'f-note', F.input('f-note', 'type="text" maxlength="120" placeholder="' + (isExp ? 'سوبرماركت، بنزين…' : 'راتب الشهر…') + '"')) +
      '<div class="sheet-actions"><button class="btn" data-action="close-sheet">إلغاء</button>' +
      '<button class="btn btn-primary" data-action="save-txn" data-id="' + type + '">حفظ</button></div>', function () {
      const sel = document.getElementById('f-cat');
      const wrap = document.getElementById('f-cat-new-wrap');
      if (sel && wrap) sel.addEventListener('change', function () {
        wrap.style.display = sel.value === '__new' ? '' : 'none';
        if (sel.value === '__new') { const i = document.getElementById('f-cat-new'); if (i) i.focus(); }
      });
    });
  };

  A['save-txn'] = function (el, type) {
    const amount = F.parseAmt('f-amount');
    if (amount === null) return;
    try {
      let base = C.state;
      let catId = F.val('f-cat') || null;
      if (catId === '__new') {
        const name = (F.val('f-cat-new') || '').trim();
        if (!name) { C.toast('اكتب اسم التصنيف الجديد', 'bad'); return; }
        const existing = (base.categories || []).filter(function (c) {
          return c.kind === (type === 'income' ? 'income' : 'expense') && c.name.trim() === name;
        })[0];
        if (existing) catId = existing.id;
        else {
          const created = E.addCategory(base, { name: name, kind: type === 'income' ? 'income' : 'expense' });
          base = created.state;
          catId = created.category.id;
        }
      }
      const res = E.addTransaction(base, {
        type: type,
        date: F.val('f-date') || E.todayISO(),
        amount: amount,
        accountId: F.val('f-acc'),
        categoryId: catId,
        note: F.val('f-note'),
        opId: E.uid('op')
      });
      C.closeSheet();
      C.prefillDate = null;
      C.commit(res.state, (type === 'expense' ? 'تم تسجيل مصروف ' : 'تم تسجيل دخل ') + C.fmt(amount));
    } catch (e) { C.toast(e.message, 'bad'); }
  };

  A['add-transfer'] = function () {
    C.openSheet('<h2 id="sheet-title">تحويل بين حسابين</h2>' +
      '<div class="sheet-sub">التحويل مش دخل ومش مصروف. إجمالي فلوسك ما بيتغيرش.</div>' +
      F.field('المبلغ (ج.م)', 't-amount', F.amountInput('t-amount')) +
      F.field('من حساب', 't-from', '<select class="input" id="t-from">' + F.accountOptions('acc-cash') + '</select>') +
      F.field('إلى حساب', 't-to', '<select class="input" id="t-to">' + F.accountOptions('acc-bank') + '</select>') +
      F.field('التاريخ', 't-date', F.dateInput('t-date')) +
      F.field('ملاحظة (اختياري)', 't-note', F.input('t-note', 'type="text" maxlength="120" placeholder="تحويل للبنك"')) +
      '<div class="sheet-actions"><button class="btn" data-action="close-sheet">إلغاء</button>' +
      '<button class="btn btn-primary" data-action="save-transfer">تحويل</button></div>');
  };

  A['save-transfer'] = function () {
    const amount = F.parseAmt('t-amount');
    if (amount === null) return;
    try {
      const res = E.addTransaction(C.state, {
        type: 'transfer', date: F.val('t-date') || E.todayISO(), amount: amount,
        accountId: F.val('t-from'), toAccountId: F.val('t-to'), note: F.val('t-note'), opId: E.uid('op')
      });
      C.closeSheet();
      C.commit(res.state, 'تم التحويل ' + C.fmt(amount));
    } catch (e) { C.toast(e.message, 'bad'); }
  };

  /* ---------------- قائمة المعاملة ---------------- */
  A['txn-menu'] = function (el, id) {
    const t = C.state.transactions.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    C.openSheet('<h2 id="sheet-title">' + C.esc(t.note || E.TX_LABEL[t.type]) + '</h2>' +
      '<div class="sheet-sub">' + E.TX_LABEL[t.type] + ' · ' + C.dayLabel(t.date) + ' · ' + C.bare(t.amount) + ' ج.م</div>' +
      '<div class="list" style="margin-bottom:14px">' +
      '<div class="list-item"><div class="li-body"><div class="li-sub">الحساب</div><div class="li-title">' + C.esc(C.accName(t.accountId)) +
      (t.toAccountId ? ' → ' + C.esc(C.accName(t.toAccountId)) : '') + '</div></div></div>' +
      (t.categoryId ? '<div class="list-item"><div class="li-body"><div class="li-sub">التصنيف</div><div class="li-title">' + C.esc(C.catName(t.categoryId)) + '</div></div></div>' : '') +
      (t.type === 'debt_payment' ? '<div class="list-item"><div class="li-body"><div class="li-sub">تفصيل السداد</div><div class="li-title">أصل ' + C.bare(t.principal) + ' · فايدة ' + C.bare(t.interest) + ' · رسوم ' + C.bare(t.fees) + '</div></div></div>' : '') +
      '<div class="list-item"><div class="li-body"><div class="li-sub">وقت التسجيل</div><div class="li-title">' + C.esc((t.createdAt || '').slice(0, 16).replace('T', ' ')) + '</div></div></div>' +
      '</div>' +
      '<button class="btn btn-block" style="margin-bottom:8px" data-action="edit-txn" data-id="' + t.id + '">' + ICON.edit + ' تعديل</button>' +
      '<button class="btn btn-danger btn-block" data-action="delete-txn" data-id="' + t.id + '">' + ICON.trash + ' إلغاء الحركة (بتفضل في السجل)</button>' +
      '<div class="sheet-actions" style="margin-top:10px"><button class="btn" data-action="close-sheet">إغلاق</button></div>');
  };

  A['edit-txn'] = function (el, id) {
    const t = C.state.transactions.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    if (t.type === 'debt_payment' || t.type === 'debt_create' || t.type === 'adjustment') {
      C.toast('الحركات المرتبطة بدين أو تسوية بتتعدل من صفحتها', 'bad');
      return;
    }
    const isExp = t.type === 'expense';
    C.openSheet('<h2 id="sheet-title">تعديل الحركة</h2>' +
      '<div class="sheet-sub">التعديل بيلغي القيد القديم ويسجل قيد جديد، والسجل بيفضل كامل.</div>' +
      F.field('المبلغ (ج.م)', 'e-amount', F.amountInput('e-amount', C.plain(t.amount))) +
      F.field('التاريخ', 'e-date', F.dateInput('e-date', t.date)) +
      (t.type === 'transfer' ? '' : F.field('الحساب', 'e-acc', '<select class="input" id="e-acc">' + F.accountOptions(t.accountId) + '</select>')) +
      (t.type === 'transfer' ? '' : F.field('التصنيف', 'e-cat', '<select class="input" id="e-cat">' + F.categoryOptions(isExp ? 'expense' : 'income', t.categoryId) + '</select>')) +
      F.field('ملاحظة', 'e-note', F.input('e-note', 'type="text" maxlength="120" value="' + C.esc(t.note || '') + '"')) +
      '<div class="sheet-actions"><button class="btn" data-action="close-sheet">إلغاء</button>' +
      '<button class="btn btn-primary" data-action="save-edit" data-id="' + t.id + '">حفظ</button></div>');
  };

  A['save-edit'] = function (el, id) {
    const amount = F.parseAmt('e-amount');
    if (amount === null) return;
    try {
      const patch = { amount: amount, date: F.val('e-date'), note: F.val('e-note') };
      if (document.getElementById('e-acc')) patch.accountId = F.val('e-acc');
      if (document.getElementById('e-cat')) patch.categoryId = F.val('e-cat');
      const res = E.updateTransaction(C.state, id, patch);
      C.closeSheet();
      C.commit(res.state, 'تم التعديل');
    } catch (e) { C.toast(e.message, 'bad'); }
  };

  A['delete-txn'] = function (el, id) {
    try {
      const res = E.voidTransaction(C.state, id, 'إلغاء من التطبيق');
      C.closeSheet();
      C.commit(res.state, 'تم إلغاء الحركة');
    } catch (e) { C.toast(e.message, 'bad'); }
  };

  /* ---------------- الميزانية ---------------- */
  A['set-budget'] = function () {
    const m = C.month;
    const cur = E.getBudget(C.state, m);
    const sum = E.monthSummary(C.state, m);
    const sug = E.suggestBudget(C.state, m, sum.income);
    const cats = C.state.categories.filter(function (c) { return c.kind === 'expense' && !c.archived; });
    const existing = cur ? cur.categories || {} : {};
    C.openSheet('<h2 id="sheet-title">ميزانية ' + C.monthLabel(m) + '</h2>' +
      '<div class="sheet-sub">سقف شهري كلي، وسقوف اختيارية لكل تصنيف.</div>' +
      F.field('السقف الشهري (ج.م)', 'b-total', F.amountInput('b-total', cur ? C.plain(cur.total) : (sug ? C.plain(sug['50-30-20'].total) : ''))) +
      (sug ? '<div class="chips" style="margin-bottom:12px">' + Object.keys(sug).map(function (k) {
        return '<button class="chip" data-action="fill-budget" data-id="' + k + '">' + C.esc(sug[k].label) + '</button>';
      }).join('') + '</div>' : '<div class="note warn" style="margin-bottom:12px">مفيش دخل مسجل الشهر ده، فمش في اقتراحات. حدد السقف يدوي.</div>') +
      '<div class="card-sub" style="margin-bottom:8px">سقف كل تصنيف (اختياري)</div>' +
      cats.map(function (c) {
        return '<div class="field" style="margin-bottom:8px"><label for="bc-' + c.id + '">' + C.esc(c.name) + '</label>' +
          '<input class="input num" id="bc-' + c.id + '" type="text" inputmode="decimal" placeholder="0" value="' +
          (existing[c.id] ? C.plain(existing[c.id]) : '') + '"></div>';
      }).join('') +
      '<div class="sheet-actions"><button class="btn" data-action="close-sheet">إلغاء</button>' +
      '<button class="btn btn-primary" data-action="save-budget">حفظ</button></div>');
  };

  A['fill-budget'] = function (el, key) {
    const sum = E.monthSummary(C.state, C.month);
    const sug = E.suggestBudget(C.state, C.month, sum.income);
    if (!sug || !sug[key]) return;
    const total = document.getElementById('b-total');
    if (total) total.value = C.plain(sug[key].total);
    Object.keys(sug[key].categories).forEach(function (cid) {
      const inp = document.getElementById('bc-' + cid);
      if (inp) inp.value = C.plain(sug[key].categories[cid]);
    });
    C.toast('تم تعبئة أرقام ' + sug[key].label + ' — عدّلها زي ما تحب');
  };

  A['save-budget'] = function () {
    const total = F.parseAmt('b-total');
    if (total === null) return;
    const cats = {};
    C.state.categories.filter(function (c) { return c.kind === 'expense'; }).forEach(function (c) {
      const inp = document.getElementById('bc-' + c.id);
      if (inp && inp.value.trim()) {
        try { const v = E.toMinor(inp.value); if (v > 0) cats[c.id] = v; } catch (e) {}
      }
    });
    const res = E.setBudget(C.state, C.month, { total: total, categories: cats });
    C.closeSheet();
    C.commit(res.state, 'تم حفظ الميزانية');
  };

  /* ---------------- تصدير ---------------- */
  A['ana-range'] = function (el, id) {
    C.anaMonths = Number(id) === 12 ? 12 : 6;
    C.render();
  };

  A['export-csv'] = function () {
    const m = C.month;
    const r = E.monthRange(m);
    const rows = [['التاريخ', 'النوع', 'المبلغ', 'الحساب', 'إلى حساب', 'التصنيف', 'ملاحظة', 'أصل', 'فايدة', 'رسوم']];
    E.activeTxns(C.state).filter(function (t) { return E.inRange(t.date, r.from, r.to); })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; })
      .forEach(function (t) {
        rows.push([t.date, E.TX_LABEL[t.type], E.toNumber(t.amount).toFixed(2), C.accName(t.accountId),
          t.toAccountId ? C.accName(t.toAccountId) : '', t.categoryId ? C.catName(t.categoryId) : '',
          (t.note || '').replace(/[\r\n,]/g, ' '), t.principal ? E.toNumber(t.principal).toFixed(2) : '',
          t.interest ? E.toNumber(t.interest).toFixed(2) : '', t.fees ? E.toNumber(t.fees).toFixed(2) : '']);
      });
    const csv = '\ufeff' + rows.map(function (r2) {
      return r2.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\r\n');
    C.download('mizan-' + m + '.csv', csv, 'text/csv;charset=utf-8');
    C.toast('تم تنزيل تقرير ' + C.monthLabel(m));
  };

  A['export-json'] = function () {
    C.download('mizan-export-' + E.todayISO() + '.json', JSON.stringify(C.state, null, 2));
    C.toast('تم تصدير نسخة JSON');
  };

  /* ---------------- المساعد ---------------- */
  A['ask'] = function (el, q) {
    if (q) sendQuestion(q);
  };
  A['ask-send'] = function () {
    const inp = document.getElementById('ask-input');
    const q = inp ? inp.value.trim() : '';
    if (q) sendQuestion(q);
  };
  function sendQuestion(q) {
    C.assistantLog.push({ role: 'me', text: q });
    let answer;
    try { answer = E.assistantAnswer(C.state, q).text; } catch (e) { answer = 'حصل خطأ في الحساب: ' + e.message; }
    C.assistantLog.push({ role: 'bot', text: answer });
    C.render();
  }

  /* ---------------- اليوميات ---------------- */
  A['pick-day'] = function (el, date) {
    C.journalDate = date;
    if (E.monthKey(date) !== C.month) C.month = E.monthKey(date);
    C.render();
  };
  A['journal-filter'] = function (el, id) { C.journalFilter = id; C.render(); };
  A['day-add'] = function (el, date) {
    C.prefillDate = date;
    C.openSheet('<h2 id="sheet-title">حركة في ' + C.dayLabel(date) + '</h2>' +
      '<div class="sheet-sub">اختار النوع — التاريخ هيتحدد على ' + date + '</div>' +
      '<button class="btn btn-block" style="margin-bottom:8px;justify-content:flex-start" data-action="new-txn" data-id="expense">' +
      '<span class="li-icon exp" style="width:30px;height:30px;border-radius:9px">↑</span> مصروف</button>' +
      '<button class="btn btn-block" style="margin-bottom:8px;justify-content:flex-start" data-action="new-txn" data-id="income">' +
      '<span class="li-icon inc" style="width:30px;height:30px;border-radius:9px">↓</span> دخل</button>' +
      '<button class="btn btn-block" style="justify-content:flex-start" data-action="add-transfer">' +
      '<span class="li-icon trf" style="width:30px;height:30px;border-radius:9px">⇄</span> تحويل</button>');
  };
  A['day-score'] = function (el, date) {
    const d = E.dayScore(C.state, date);
    C.openSheet('<h2 id="sheet-title">درجة يوم ' + C.dayLabel(date) + '</h2>' +
      '<div class="sheet-sub">' + d.score + ' من 100 — من 4 عوامل واضحة</div>' +
      d.parts.map(function (p) {
        const pct = p.score / p.max;
        return '<div style="margin-bottom:14px"><div class="progress-meta" style="margin:0 0 5px"><span>' + p.label + '</span><span class="num">' + p.score + ' / ' + p.max + '</span></div>' +
          '<div class="progress ' + (pct >= 0.7 ? '' : pct >= 0.4 ? 'watch' : 'over') + '"><i style="width:' + (pct * 100).toFixed(0) + '%"></i></div>' +
          '<div class="card-sub" style="margin-top:4px">' + C.esc(p.detail) + '</div></div>';
      }).join('') +
      '<div class="note">الدرجة دي أداة تعليمية بتاعتك انت، مش تقييم خارجي.</div>' +
      '<div class="sheet-actions" style="margin-top:10px"><button class="btn" data-action="close-sheet">إغلاق</button></div>');
  };
  A['save-note'] = function (el, date) {
    const t = document.getElementById('day-note');
    try {
      const res = E.setNote(C.state, date, t ? t.value : '');
      C.commit(res.state, res.note ? 'تم حفظ ملاحظة اليوم' : 'تم مسح الملاحظة');
    } catch (e) { C.toast(e.message, 'bad'); }
  };

  A['close-sheet'] = function () { C.closeSheet(); };
  A['back'] = function () { C.go('more'); };
  A['month'] = function (el, dir) {
    const next = E.addMonths(C.month, Number(dir));
    if (next > E.monthKey(E.todayISO())) return;
    C.month = next;
    C.render();
  };
  A['txn-restore'] = function (el, id) {
    try {
      const res = E.restoreVoidedTxn(C.state, id);
      C.commit(res.state, 'رجّعت الحركة');
    } catch (e) { C.toast(e.message, 'bad'); }
  };

  A['filter-type'] = function (el, id) {
    C.filters.type = id;
    C.render();
  };
})();
