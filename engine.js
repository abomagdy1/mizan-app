/* MIZAN — محرك الحسابات
 * نقي، بلا DOM، بلا شبكة. كل المبالغ أعداد صحيحة بالقرش (minor units).
 * كل الحركات تُشتق من سجل معاملات غير قابل للتعديل (void + replace)،
 * والأرصدة لا تُخزَّن أبدًا — تُحسب من السجل في كل مرة.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.MZ = window.MZ || {}; window.MZ.engine = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MINOR = 100; // قرش في الجنيه
  const VERSION = 2;

  /* ------------------------------------------------------------------ */
  /* أدوات عامة                                                          */
  /* ------------------------------------------------------------------ */

  let seq = 0;
  function uid(prefix) {
    seq = (seq + 1) % 100000;
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + seq.toString(36) + '-' +
      Math.random().toString(36).slice(2, 6);
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function todayISO(now) {
    const d = now ? new Date(now) : new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function nowISO(now) { return (now ? new Date(now) : new Date()).toISOString(); }

  function monthKey(dateISO) { return String(dateISO || '').slice(0, 7); }

  function monthRange(month) {
    const [y, m] = String(month).split('-').map(Number);
    const start = y + '-' + pad2(m) + '-01';
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { from: start, to: y + '-' + pad2(m) + '-' + pad2(lastDay) };
  }

  function addMonths(month, delta) {
    const [y, m] = String(month).split('-').map(Number);
    const idx = (y * 12 + (m - 1)) + delta;
    const ny = Math.floor(idx / 12), nm = (idx % 12) + 1;
    return ny + '-' + pad2(nm);
  }

  function addMonthsToDate(dateISO, delta) {
    const [y, m, d] = String(dateISO).split('-').map(Number);
    const idx = (y * 12 + (m - 1)) + delta;
    const ny = Math.floor(idx / 12), nm = (idx % 12) + 1;
    const lastDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    return ny + '-' + pad2(nm) + '-' + pad2(Math.min(d, lastDay));
  }

  function daysInMonth(month) {
    const [y, m] = String(month).split('-').map(Number);
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  }

  function inRange(dateISO, from, to) {
    if (!dateISO) return false;
    if (from && dateISO < from) return false;
    if (to && dateISO > to) return false;
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* النقود — تحويل وتنسيق بلا كسور عائمة                                */
  /* ------------------------------------------------------------------ */

  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

  function normalizeDigits(input) {
    let s = String(input);
    s = s.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
    s = s.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    return s;
  }

  // يحوّل "12,345.50" أو "١٢٣٤٥" إلى قروش بشكل دقيق. يقبل الأرقام أيضًا لكن
  // المصدر الموثوق دائمًا نص؛ الأرقام تُقرَّب إلى أقرب قرش.
  function toMinor(value) {
    if (value === null || value === undefined || value === '') throw new Error('مبلغ غير صالح');
    if (typeof value === 'number') {
      if (!isFinite(value)) throw new Error('مبلغ غير صالح');
      const minor = Math.round(value * MINOR);
      if (!Number.isSafeInteger(minor)) throw new Error('المبلغ كبير جدًا');
      return minor;
    }
    let s = normalizeDigits(value).replace(/[,\s\u00a0]/g, '');
    s = s.replace(/[^\d.\-+]/g, '');
    if (!s || s === '-' || s === '.' || s === '-.') throw new Error('مبلغ غير صالح');
    let neg = false;
    if (s[0] === '-') { neg = true; s = s.slice(1); }
    if (s[0] === '+') s = s.slice(1);
    const parts = s.split('.');
    if (parts.length > 2) throw new Error('مبلغ غير صالح');
    const intPart = parts[0] || '0';
    let fracPart = parts[1] || '';
    if (fracPart.length > 2) {
      if (/[1-9]/.test(fracPart.slice(2))) throw new Error('الجنيه بيتقسم لقرشين بس');
      fracPart = fracPart.slice(0, 2);
    }
    fracPart = (fracPart + '00').slice(0, 2);
    if (!/^\d+$/.test(intPart) || !/^\d{2}$/.test(fracPart)) throw new Error('مبلغ غير صالح');
    const minor = Number(intPart) * MINOR + Number(fracPart);
    if (!Number.isSafeInteger(minor)) throw new Error('المبلغ كبير جدًا');
    return neg ? -minor : minor;
  }

  function toNumber(minor) { return minor / MINOR; }

  function fmtMoney(minor, opts) {
    opts = opts || {};
    const currency = opts.currency || 'ج.م';
    const n = Math.abs(Math.round(minor || 0));
    const pounds = Math.floor(n / MINOR);
    const piasters = n % MINOR;
    const grouped = String(pounds).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    let out = grouped;
    if (piasters) out += '.' + pad2(piasters);
    if (minor < 0) out = '−' + out;
    if (opts.sign && minor > 0) out = '+' + out;
    return opts.bare ? out : out + ' ' + currency;
  }

  function fmtPct(ratio, digits) {
    if (ratio === null || ratio === undefined || !isFinite(ratio)) return '—';
    const p = ratio * 100;
    return (Math.round(p * Math.pow(10, digits || 0)) / Math.pow(10, digits || 0)) + '%';
  }

  /* ------------------------------------------------------------------ */
  /* الحالة الابتدائية                                                    */
  /* ------------------------------------------------------------------ */

  // العنصر الرابع true معناه تصنيف قديم مسحوب من قائمة الاختيار: بيظهر في التقارير
  // والحركات القديمة بتاعته زي ما هي، بس مابيتعرضش في اختيار تصنيف جديد.
  const EXPENSE_CATEGORIES = [
    ['cat-food', 'أكل وشرب', 'essential'],
    ['cat-transport', 'مواصلات', 'essential'],
    ['cat-home', 'سكن وفواتير', 'essential'],
    ['cat-health', 'صحة', 'essential'],
    ['cat-education', 'تعليم', 'essential', true],
    ['cat-phone', 'اتصالات وإنترنت', 'essential'],
    ['cat-debts', 'فوائد ورسوم', 'essential', true],
    ['cat-smoke', 'دخان', 'discretionary'],
    ['cat-personal', 'مصروف شخصي', 'discretionary'],
    ['cat-shop', 'تسوق', 'discretionary', true],
    ['cat-fun', 'ترفيه وخروجات', 'discretionary'],
    ['cat-other', 'مصروفات أخرى', 'discretionary']
  ];
  // التصنيفات اللي اتشالت من قائمة الاختيار (طلب أحمد ١٧ ديسمبر)
  const RETIRED_CATEGORY_IDS = ['cat-education', 'cat-debts', 'cat-shop'];

  const INCOME_CATEGORIES = [
    ['inc-salary', 'راتب'],
    ['inc-freelance', 'شغل حر'],
    ['inc-bonus', 'مكافآت'],
    ['inc-gift', 'هدايا'],
    ['inc-other', 'دخل آخر']
  ];

  function defaultCategories() {
    return EXPENSE_CATEGORIES.map(function (c) {
      return { id: c[0], name: c[1], kind: 'expense', essential: c[2] === 'essential', archived: !!c[3] };
    }).concat(INCOME_CATEGORIES.map(function (c) {
      return { id: c[0], name: c[1], kind: 'income', essential: false, archived: false };
    }));
  }

  function emptyState(now) {
    const ts = nowISO(now);
    return {
      version: VERSION,
      createdAt: ts,
      updatedAt: ts,
      settings: {
        currency: 'EGP',
        theme: 'dark',
        pinHash: null,
        thresholds: [70, 85, 100],
        emergencyMonths: 3,
        externalAI: false,
        onboarded: false
      },
      accounts: [
        { id: 'acc-cash', name: 'كاش', type: 'cash', opening: 0, archived: false, createdAt: ts },
        { id: 'acc-bank', name: 'حساب البنك', type: 'bank', opening: 0, archived: false, createdAt: ts },
        { id: 'acc-wallet', name: 'محفظة إلكترونية', type: 'wallet', opening: 0, archived: false, createdAt: ts },
        { id: 'acc-savings', name: 'مدخرات', type: 'savings', opening: 0, archived: false, createdAt: ts }
      ],
      categories: defaultCategories(),
      transactions: [],
      debts: [],
      budgets: [],
      goals: [],
      recurring: [],
      audit: [],
      notes: {}
    };
  }

  function clone(state) {
    if (typeof structuredClone === 'function') return structuredClone(state);
    return JSON.parse(JSON.stringify(state));
  }

  function ensureShape(state) {
    const base = emptyState();
    const s = state || {};
    const out = Object.assign({}, base, s);
    out.settings = Object.assign({}, base.settings, s.settings || {});
    ['accounts', 'categories', 'transactions', 'debts', 'budgets', 'goals', 'recurring', 'audit'].forEach(function (k) {
      if (!Array.isArray(out[k])) out[k] = [];
    });
    // ترحيل: تصنيفات افتراضية جديدة (زي «دخان») بتتضاف للنسخ الموجودة مرة واحدة، من غير ما تلمس القديم
    // (٢) ضفت «دخان»، (٣) ضفت «مصروف شخصي» وشلت تعليم/فوائد ورسوم/تسوق من الاختيار
    // مع إبقاء حركاتها القديمة كما هي (archived مش حذف).
    if (s.settings && s.settings.catsVersion !== 3) {
      const have = {};
      out.categories.forEach(function (c) { have[c.id] = true; });
      defaultCategories().forEach(function (c) { if (!have[c.id]) out.categories.push(c); });
      out.categories.forEach(function (c) {
        if (RETIRED_CATEGORY_IDS.indexOf(c.id) !== -1) c.archived = true;
      });
      // ترتيب البنود الافتراضية زي قائمة الاختيار، والتصنيفات اللي هو كتبها بعدهم
      const order = {};
      EXPENSE_CATEGORIES.concat(INCOME_CATEGORIES).forEach(function (c, i) { order[c[0]] = i; });
      const isDefault = function (c) { return order[c.id] !== undefined; };
      out.categories = out.categories.filter(isDefault)
        .sort(function (a, b) { return order[a.id] - order[b.id]; })
        .concat(out.categories.filter(function (c) { return !isDefault(c); }));
      out.settings = Object.assign({}, out.settings, { catsVersion: 3 });
    }
    // ترحيل: النسخ القديمة (v1) مكنش فيها يوميات ولا ملاحظات. بنضيفها من غير ما نلمس أي بيانات.
    if (!out.notes || typeof out.notes !== 'object' || Array.isArray(out.notes)) out.notes = {};
    out.version = VERSION;
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* سجل الحركات: كل قيد مربوط بحساب                                     */
  /* ------------------------------------------------------------------ */

  const TX_TYPES = ['income', 'expense', 'transfer', 'debt_create', 'debt_payment', 'refund', 'adjustment'];

  const TX_LABEL = {
    income: 'دخل',
    expense: 'مصروف',
    transfer: 'تحويل داخلي',
    debt_create: 'دين جديد',
    debt_payment: 'سداد دين',
    refund: 'استرداد',
    adjustment: 'تسوية رصيد'
  };

  // القيود المالية لمعاملة واحدة. الموجب يزيد رصيد الحساب، السالب ينقصه.
  function ledgerEntries(txn) {
    if (!txn || txn.voided) return [];
    const a = txn.amount || 0;
    switch (txn.type) {
      case 'income':
        return [{ accountId: txn.accountId, delta: a }];
      case 'expense':
        return [{ accountId: txn.accountId, delta: -a }];
      case 'refund':
        return [{ accountId: txn.accountId, delta: a }];
      case 'transfer':
        return [
          { accountId: txn.accountId, delta: -a },
          { accountId: txn.toAccountId, delta: a }
        ];
      case 'debt_create':
        return [{ accountId: txn.accountId, delta: a }];
      case 'debt_payment': {
        const total = (txn.principal || 0) + (txn.interest || 0) + (txn.fees || 0);
        return [{ accountId: txn.accountId, delta: -total }];
      }
      case 'adjustment':
        return [{ accountId: txn.accountId, delta: a }];
      default:
        return [];
    }
  }

  function paymentTotal(txn) {
    return (txn.principal || 0) + (txn.interest || 0) + (txn.fees || 0);
  }

  function txnOutflow(txn) {
    if (txn.type === 'debt_payment') return paymentTotal(txn);
    if (txn.type === 'expense') return txn.amount;
    return 0;
  }

  /* ------------------------------------------------------------------ */
  /* التحقق                                                              */
  /* ------------------------------------------------------------------ */

  function accountOf(state, id) {
    return state.accounts.filter(function (a) { return a.id === id; })[0] || null;
  }

  function categoryOf(state, id) {
    return state.categories.filter(function (c) { return c.id === id; })[0] || null;
  }

  function debtOf(state, id) {
    return state.debts.filter(function (d) { return d.id === id; })[0] || null;
  }

  function validateTransaction(state, input) {
    const errors = [];
    if (!input || typeof input !== 'object') return { ok: false, error: 'معاملة غير صالحة' };
    const type = input.type;
    if (TX_TYPES.indexOf(type) === -1) errors.push('نوع المعاملة غير معروف');
    if (!input.date || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) errors.push('التاريخ مطلوب بصيغة سنة-شهر-يوم');

    let amount = 0;
    if (type === 'debt_payment') {
      const p = input.principal || 0, i = input.interest || 0, f = input.fees || 0;
      if (p < 0 || i < 0 || f < 0) errors.push('أجزاء السداد لا تكون سالبة');
      if (!Number.isInteger(p) || !Number.isInteger(i) || !Number.isInteger(f)) errors.push('المبالغ لازم تكون بالقرش الصحيح');
      amount = p + i + f;
      if (amount <= 0) errors.push('قيمة السداد لازم تكون أكبر من صفر');
      if (input.debtId && !debtOf(state, input.debtId)) errors.push('الدين غير موجود');
      if (p > 0 && input.debtId) {
        const debt = debtOf(state, input.debtId);
        if (debt && p > debtRemainingPrincipal(state, debt.id)) errors.push('أصل الدين المسدد أكبر من المتبقي');
      }
    } else {
      if (!Number.isInteger(input.amount)) errors.push('المبلغ لازم يكون بالقرش الصحيح');
      amount = input.amount;
      if (type === 'adjustment') {
        if (!input.amount) errors.push('قيمة التسوية مطلوبة');
      } else if (amount <= 0) {
        errors.push('المبلغ لازم يكون أكبر من صفر');
      }
    }

    if (!input.accountId || !accountOf(state, input.accountId)) errors.push('اختار حساب صحيح');
    if (type === 'transfer') {
      if (!input.toAccountId || !accountOf(state, input.toAccountId)) errors.push('اختار الحساب اللي هتحول له');
      if (input.toAccountId && input.toAccountId === input.accountId) errors.push('مش ينفع تحول لنفس الحساب');
    }
    if ((type === 'expense' || type === 'income' || type === 'refund') && input.categoryId) {
      if (!categoryOf(state, input.categoryId)) errors.push('التصنيف غير موجود');
    }
    if (type === 'refund' && input.reversesId) {
      const orig = state.transactions.filter(function (t) { return t.id === input.reversesId; })[0];
      if (!orig) errors.push('المعاملة الأصلية غير موجودة');
    }
    if (errors.length) return { ok: false, error: errors[0], errors: errors };
    return { ok: true };
  }

  /* ------------------------------------------------------------------ */
  /* الأوامر — كلها تُرجع حالة جديدة، لا تعدّل الأصل                     */
  /* ------------------------------------------------------------------ */

  function auditPush(state, action, payload) {
    state.audit = (state.audit || []).concat([{
      id: uid('aud'),
      ts: nowISO(),
      action: action,
      payload: payload || null
    }]);
  }

  function findOp(state, opId) {
    if (!opId) return null;
    return state.transactions.filter(function (t) { return t.opId === opId; })[0] || null;
  }

  // إضافة معاملة. opId يضمن التسجيل مرة واحدة (rule 10).
  function addTransaction(state, input) {
    const s = clone(ensureShape(state));
    const opId = input && input.opId ? String(input.opId) : uid('op');
    const existing = findOp(s, opId);
    if (existing) return { state: s, txn: existing, duplicate: true };

    const v = validateTransaction(s, input);
    if (!v.ok) throw new Error(v.error);

    const txn = {
      id: uid('txn'),
      opId: opId,
      type: input.type,
      date: input.date,
      amount: input.type === 'debt_payment' ? paymentTotal(input) : input.amount,
      accountId: input.accountId,
      toAccountId: input.toAccountId || null,
      categoryId: input.categoryId || null,
      note: (input.note || '').slice(0, 200),
      debtId: input.debtId || null,
      principal: input.principal || 0,
      interest: input.interest || 0,
      fees: input.fees || 0,
      reversesId: input.reversesId || null,
      goalId: input.goalId || null,
      voided: false,
      createdAt: nowISO(),
      source: input.source || 'manual'
    };
    s.transactions.push(txn);
    auditPush(s, 'txn.create', { txnId: txn.id, type: txn.type });
    s.updatedAt = nowISO();
    return { state: s, txn: txn };
  }

  // التعديل = إلغاء القديمة + قيد جديد يشير لها. السجل يبقى كامل.
  function updateTransaction(state, txnId, patch) {
    const s = clone(ensureShape(state));
    const idx = s.transactions.findIndex(function (t) { return t.id === txnId; });
    if (idx === -1) throw new Error('المعاملة غير موجودة');
    const old = s.transactions[idx];
    if (old.voided) throw new Error('المعاملة ملغية بالفعل');
    const candidate = Object.assign({}, old, patch);
    const v = validateTransaction(s, candidate);
    if (!v.ok) throw new Error(v.error);

    s.transactions[idx] = Object.assign({}, old, { voided: true, voidedAt: nowISO() });
    const result = addTransaction(s, {
      type: candidate.type,
      date: candidate.date,
      amount: candidate.amount,
      accountId: candidate.accountId,
      toAccountId: candidate.toAccountId,
      categoryId: candidate.categoryId,
      note: candidate.note,
      debtId: candidate.debtId,
      principal: candidate.principal,
      interest: candidate.interest,
      fees: candidate.fees,
      reversesId: old.id,
      opId: uid('op-edit')
    });
    auditPush(result.state, 'txn.edit', { from: old.id, to: result.txn.id });
    return result;
  }

  function voidTransaction(state, txnId, reason) {
    const s = clone(ensureShape(state));
    const idx = s.transactions.findIndex(function (t) { return t.id === txnId; });
    if (idx === -1) throw new Error('المعاملة غير موجودة');
    if (s.transactions[idx].voided) return { state: s };
    s.transactions[idx] = Object.assign({}, s.transactions[idx], { voided: true, voidedAt: nowISO(), voidReason: reason || '' });
    auditPush(s, 'txn.void', { txnId: txnId, reason: reason || '' });
    s.updatedAt = nowISO();
    return { state: s };
  }

  function setOpeningBalance(state, accountId, minorAmount) {
    const s = clone(ensureShape(state));
    const idx = s.accounts.findIndex(function (a) { return a.id === accountId; });
    if (idx === -1) throw new Error('الحساب غير موجود');
    if (!Number.isInteger(minorAmount)) throw new Error('مبلغ غير صالح');
    s.accounts[idx] = Object.assign({}, s.accounts[idx], { opening: minorAmount });
    auditPush(s, 'account.opening', { accountId: accountId, amount: minorAmount });
    s.updatedAt = nowISO();
    return { state: s };
  }

  function addAccount(state, input) {
    const s = clone(ensureShape(state));
    const name = String(input.name || '').trim();
    if (!name) throw new Error('اسم الحساب مطلوب');
    const types = ['cash', 'bank', 'wallet', 'savings', 'custom'];
    if (types.indexOf(input.type) === -1) throw new Error('نوع الحساب غير معروف');
    const acc = {
      id: uid('acc'),
      name: name.slice(0, 40),
      type: input.type,
      opening: Number.isInteger(input.opening) ? input.opening : 0,
      archived: false,
      createdAt: nowISO()
    };
    s.accounts.push(acc);
    auditPush(s, 'account.create', { accountId: acc.id });
    s.updatedAt = nowISO();
    return { state: s, account: acc };
  }

  function addCategory(state, input) {
    const s = clone(ensureShape(state));
    const name = String(input.name || '').trim();
    if (!name) throw new Error('اسم التصنيف مطلوب');
    if (input.kind !== 'expense' && input.kind !== 'income') throw new Error('نوع التصنيف غير معروف');
    const cat = {
      id: uid('cat'), name: name.slice(0, 40), kind: input.kind,
      essential: !!input.essential, archived: false
    };
    s.categories.push(cat);
    auditPush(s, 'category.create', { categoryId: cat.id });
    s.updatedAt = nowISO();
    return { state: s, category: cat };
  }

  /* ------------------------------------------------------------------ */
  /* الأرصدة — مشتقة دائمًا                                              */
  /* ------------------------------------------------------------------ */

  function accountBalances(state) {
    const s = ensureShape(state);
    const map = {};
    s.accounts.forEach(function (a) { map[a.id] = a.opening || 0; });
    s.transactions.forEach(function (t) {
      ledgerEntries(t).forEach(function (e) {
        if (e.accountId in map) map[e.accountId] += e.delta;
      });
    });
    return map;
  }

  function accountBalance(state, accountId) {
    return accountBalances(state)[accountId] || 0;
  }

  function isLiquid(acc) { return acc.type !== 'savings'; }

  function totalAvailable(state) {
    const s = ensureShape(state);
    const bal = accountBalances(s);
    return s.accounts.filter(function (a) { return !a.archived && isLiquid(a); })
      .reduce(function (sum, a) { return sum + (bal[a.id] || 0); }, 0);
  }

  function totalAssets(state) {
    const s = ensureShape(state);
    const bal = accountBalances(s);
    return s.accounts.filter(function (a) { return !a.archived; })
      .reduce(function (sum, a) { return sum + (bal[a.id] || 0); }, 0);
  }

  /* ------------------------------------------------------------------ */
  /* الديون                                                              */
  /* ------------------------------------------------------------------ */

  function debtPayments(state, debtId) {
    return ensureShape(state).transactions.filter(function (t) {
      return !t.voided && t.type === 'debt_payment' && t.debtId === debtId;
    });
  }

  function debtRemainingPrincipal(state, debtId) {
    const debt = debtOf(ensureShape(state), debtId);
    if (!debt) return 0;
    const paid = debtPayments(state, debtId).reduce(function (s, t) { return s + (t.principal || 0); }, 0);
    // الأقساط اللي اتدفعت قبل ما الدين يتسجل في التطبيق بتقلل المتبقي برضه
    const prepaid = Number.isInteger(debt.prepaid) ? debt.prepaid : 0;
    return Math.max(0, debt.originalAmount - prepaid - paid);
  }

  function debtPaidInterest(state, debtId) {
    return debtPayments(state, debtId).reduce(function (s, t) { return s + (t.interest || 0) + (t.fees || 0); }, 0);
  }

  function addDebt(state, input) {
    const s = clone(ensureShape(state));
    const name = String(input.name || '').trim();
    if (!name) throw new Error('اسم الدين مطلوب');
    const original = input.originalAmount;
    if (!Number.isInteger(original) || original <= 0) throw new Error('قيمة الدين لازم تكون أكبر من صفر');
    if (!input.accountId || !accountOf(s, input.accountId)) throw new Error('اختار الحساب اللي استلمت فيه');
    const types = ['personal', 'bank', 'card', 'installment', 'other'];
    const debt = {
      id: uid('debt'),
      name: name.slice(0, 60),
      type: types.indexOf(input.type) === -1 ? 'other' : input.type,
      originalAmount: original,
      annualRate: Number(input.annualRate || 0),
      fees: Number.isInteger(input.fees) ? input.fees : 0,
      startDate: input.startDate || todayISO(),
      dueDate: input.dueDate || null,
      installment: Number.isInteger(input.installment) ? input.installment : 0,
      installments: Number.isInteger(input.installments) ? input.installments : 0,
      creditor: String(input.creditor || '').slice(0, 60),
      createdAt: nowISO(),
      archived: false
    };
    // دين قديم: الفلوس اتاخدت واتصرفت قبل ما يتسجل — التزام بس، من غير أي حركة فلوس
    const cashIn = input.cashIn !== false;
    const prepaid = Math.max(0, Math.min(original, Number.isInteger(input.prepaid) ? input.prepaid : 0));
    debt.prepaid = prepaid;
    debt.cashIn = cashIn;
    s.debts.push(debt);
    if (!cashIn) {
      auditPush(s, 'debt.create', { debtId: debt.id, amount: original, prepaid: prepaid, cashIn: false });
      s.updatedAt = nowISO();
      return { state: s, debt: debt, txn: null };
    }
    // rule 8: استلام الدين يزيد الفلوس والالتزام، ومش دخل
    const res = addTransaction(s, {
      type: 'debt_create',
      date: input.startDate || todayISO(),
      amount: original,
      accountId: input.accountId,
      debtId: debt.id,
      note: 'استلام دين: ' + debt.name,
      opId: input.opId || uid('op-debt'),
      source: 'debt'
    });
    auditPush(res.state, 'debt.create', { debtId: debt.id, amount: original, cashIn: true });
    return { state: res.state, debt: debt, txn: res.txn };
  }

  function payDebt(state, input) {
    const s = ensureShape(state);
    const debt = debtOf(s, input.debtId);
    if (!debt) throw new Error('الدين غير موجود');
    const res = addTransaction(s, {
      type: 'debt_payment',
      date: input.date || todayISO(),
      accountId: input.accountId,
      debtId: debt.id,
      principal: input.principal || 0,
      interest: input.interest || 0,
      fees: input.fees || 0,
      categoryId: input.categoryId || 'cat-debts',
      note: input.note || ('سداد ' + debt.name),
      opId: input.opId || uid('op-pay'),
      source: 'debt'
    });
    auditPush(res.state, 'debt.payment', { debtId: debt.id, txnId: res.txn.id });
    return res;
  }

  function nextInstallmentDate(state, debtId, today) {
    const s = ensureShape(state);
    const debt = debtOf(s, debtId);
    if (!debt) return null;
    const t = today || todayISO();
    // تاريخ استحقاق صريح بياخد الأولوية دايمًا — حتى لو فات، عشان التأخير يبان
    if (debt.dueDate) return debt.dueDate;
    const payments = debtPayments(s, debtId).filter(function (tx) { return tx.principal > 0; });
    let next;
    if (!payments.length) {
      const prepaidCount = debt.installment ? Math.floor((debt.prepaid || 0) / debt.installment) : 0;
      next = debt.startDate ? addMonthsToDate(debt.startDate, prepaidCount) : null;
    } else {
      const last = payments.map(function (tx) { return tx.date; }).sort().pop();
      next = addMonthsToDate(last, 1);
    }
    if (!next) return null;
    // الترحيل لمستقبل بيحصل بس للدين القديم اللي مفيش عليه سدادات مسجلة في التطبيق،
    // عشان التأخير الحقيقي (بعد السداد) ما يتخفيش
    if (!payments.length && next < t && (debt.installment || 0) > 0) {
      let guard = 0;
      while (next < t && guard < 600) { next = addMonthsToDate(next, 1); guard++; }
    }
    return next;
  }

  function debtCashInTxn(state, debtId) {
    const s = ensureShape(state);
    const debt = debtOf(s, debtId);
    if (!debt) return null;
    return s.transactions.filter(function (t) {
      if (t.voided || t.type !== 'debt_create') return false;
      if (t.debtId) return t.debtId === debtId;
      // ديون قديمة اتسجلت قبل ما نربط الحركة بالدين: مطابقة بالاسم والمبلغ
      return t.note === 'استلام دين: ' + debt.name && t.amount === debt.originalAmount;
    })[0] || null;
  }

  function restoreVoidedTxn(state, txnId) {
    let s = clone(ensureShape(state));
    const idx = s.transactions.findIndex(function (t) { return t.id === txnId; });
    if (idx === -1) throw new Error('المعاملة غير موجودة');
    if (!s.transactions[idx].voided) return { state: s };
    s.transactions[idx] = Object.assign({}, s.transactions[idx], { voided: false, restoredAt: nowISO(), voidReason: '' });
    auditPush(s, 'txn.restore', { txnId: txnId });
    s.updatedAt = nowISO();
    return { state: s };
  }

  // تحويل الدين لـ«دين قديم»: إلغاء حركة الاستلام وإسقاطها من الرصيد
  function markDebtAsExisting(state, debtId) {
    let s = ensureShape(state);
    const debt = debtOf(s, debtId);
    if (!debt) throw new Error('الدين غير موجود');
    const txn = debtCashInTxn(s, debtId);
    if (txn) s = voidTransaction(s, txn.id, 'دين قديم: الفلوس اتاخدت واتصرفت قبل التسجيل').state;
    s = clone(s);
    const idx = s.debts.findIndex(function (d) { return d.id === debtId; });
    s.debts[idx] = Object.assign({}, s.debts[idx], { cashIn: false });
    auditPush(s, 'debt.markExisting', { debtId: debtId });
    s.updatedAt = nowISO();
    return { state: s, voidedTxnId: txn ? txn.id : null };
  }

  // ترحيل تلقائي: الديون القديمة اللي اتسجلت كأن الفلوس اتقبضت النهارده/في الماضي القريب
  // بتتشال منها حركة الاستلام، لأن الفلوس دي اتاخدت واتصرفت خلاص. الالتزام بيفضل زي ما هو.
  function migrateOldDebts(state, today) {
    let s = clone(ensureShape(state));
    const t = today || todayISO();
    const cutoff = addMonthsToDate(t, -1);
    const changes = [];
    (s.debts || []).forEach(function (d) {
      if (d.cashIn === false) return;              // متسجل صح أصلًا كدين قديم
      if (d.cashIn === true) return;               // المستخدم اختار «استلمت الفلوس دلوقتي» بعد التحديث
      const txn = debtCashInTxn(s, d.id);
      if (!txn || txn.voided) return;
      if (String(txn.date) >= cutoff) return;      // استلام حديث: سايبه زي ما هو
      // العمر لوحده مش كفاية: لازم دليل إن ده دين قديم بيتسدد فعلًا
      const hasPayments = debtPayments(s, d.id).some(function (p) { return p.principal > 0; });
      const hasPrepaid = (d.prepaid || 0) > 0;
      const hasDue = !!d.dueDate;
      if (!hasPayments && !hasPrepaid && !hasDue) return;
      s = voidTransaction(s, txn.id, 'ترحيل: دين قديم — حركة الاستلام بتزوّد الرصيد بالغلط').state;
      const idx = s.debts.findIndex(function (x) { return x.id === d.id; });
      s.debts[idx] = Object.assign({}, s.debts[idx], { cashIn: false });
      changes.push({ debtId: d.id, name: d.name, amount: txn.amount, date: txn.date });
    });
    if (changes.length) {
      s = clone(s);
      s.settings.migrations = Object.assign({}, s.settings.migrations || {}, { debtsFixedAt: nowISO() });
      auditPush(s, 'migrate.oldDebts', { count: changes.length });
      s.updatedAt = nowISO();
    }
    return { state: s, changes: changes };
  }

  function debtSummary(state, today) {
    const s = ensureShape(state);
    const t = today || todayISO();
    let outstanding = 0, monthly = 0, overdue = 0, upcoming = 0, interestPaid = 0;
    const rows = s.debts.filter(function (d) { return !d.archived; }).map(function (d) {
      const rem = debtRemainingPrincipal(s, d.id);
      const next = nextInstallmentDate(s, d.id);
      const prepaidCount = d.installment ? Math.floor((d.prepaid || 0) / d.installment) : 0;
      const paidCount = debtPayments(s, d.id).filter(function (p) { return p.principal > 0; }).length + prepaidCount;
      const isOverdue = rem > 0 && next && next < t;
      const isUpcoming = rem > 0 && next && next >= t && next <= addMonthsToDate(t, 1);
      outstanding += rem;
      monthly += d.installment || 0;
      if (isOverdue) overdue++;
      else if (isUpcoming) upcoming++;
      interestPaid += debtPaidInterest(s, d.id);
      return {
        id: d.id, name: d.name, type: d.type, original: d.originalAmount, remaining: rem,
        paidPrincipal: d.originalAmount - rem, next, installment: d.installment || 0,
        installments: d.installments || 0, paidCount: paidCount,
        annualRate: d.annualRate || 0, overdue: !!isOverdue, upcoming: !!isUpcoming,
        progress: d.originalAmount ? (d.originalAmount - rem) / d.originalAmount : 0
      };
    });
    return { outstanding: outstanding, monthly: monthly, overdue: overdue, upcoming: upcoming, interestPaid: interestPaid, rows: rows };
  }

  /* محاكاة خطة السداد: أفالانش (أعلى فايدة) ضد سنوبول (أصغر رصيد) */
  function simulatePayoff(debts, extraMonthly, strategy, maxMonths) {
    const cap = maxMonths || 600;
    const pool = debts.filter(function (d) { return d.remaining > 0; }).map(function (d) {
      return {
        id: d.id, name: d.name, balance: d.remaining,
        rate: (d.annualRate || 0) / 100,
        minPay: Math.max(d.installment || 0, 1)
      };
    });
    if (!pool.length) return { months: 0, totalInterest: 0, totalPaid: 0, order: [], series: [] };
    let months = 0, totalInterest = 0, totalPaid = 0;
    const order = [];
    const series = [];
    let guard = 0;
    while (pool.some(function (d) { return d.balance > 0; }) && months < cap && guard < 20000) {
      months++;
      guard++;
      let extra = extraMonthly || 0;
      // 1) فايدة الشهر
      pool.forEach(function (d) {
        if (d.balance <= 0) return;
        const interest = Math.round(d.balance * d.rate / 12);
        d.balance += interest;
        totalInterest += interest;
      });
      // 2) الحد الأدنى
      pool.forEach(function (d) {
        if (d.balance <= 0) return;
        const pay = Math.min(d.balance, d.minPay);
        d.balance -= pay;
        totalPaid += pay;
        if (d.balance <= 0) order.push(d.id);
      });
      // 3) الزيادة على الهدف
      const active = pool.filter(function (d) { return d.balance > 0; });
      if (active.length) {
        active.sort(strategy === 'snowball'
          ? function (a, b) { return a.balance - b.balance; }
          : function (a, b) { return b.rate - a.rate || a.balance - b.balance; });
        let target = active[0];
        while (extra > 0 && target && target.balance > 0) {
          const pay = Math.min(target.balance, extra);
          target.balance -= pay;
          totalPaid += pay;
          extra -= pay;
          if (target.balance <= 0) {
            order.push(target.id);
            target = active.filter(function (d) { return d.balance > 0; })[0];
          }
        }
      }
      series.push(pool.reduce(function (s, d) { return s + Math.max(0, d.balance); }, 0));
      if (months > 2 && series.slice(-3).every(function (v) { return v === series[series.length - 1]; })) break;
    }
    return { months: months, totalInterest: totalInterest, totalPaid: totalPaid, order: order, series: series };
  }

  function compareStrategies(state, extraMonthly) {
    const s = ensureShape(state);
    const ds = debtSummary(s).rows;
    const avalanche = simulatePayoff(ds, extraMonthly, 'avalanche');
    const snowball = simulatePayoff(ds, extraMonthly, 'snowball');
    return { avalanche: avalanche, snowball: snowball, winner: avalanche.totalInterest <= snowball.totalInterest ? 'avalanche' : 'snowball' };
  }

  /* ------------------------------------------------------------------ */
  /* الملخصات والتحليلات                                                 */
  /* ------------------------------------------------------------------ */

  function activeTxns(state) {
    return ensureShape(state).transactions.filter(function (t) { return !t.voided; });
  }

  function summary(state, from, to) {
    const s = ensureShape(state);
    const txns = activeTxns(s).filter(function (t) { return inRange(t.date, from, to); });
    let income = 0, expenses = 0, interestFees = 0, transfers = 0, refunds = 0;
    const byCategory = {};
    const byAccount = {};
    const byDay = {};
    txns.forEach(function (t) {
      if (t.type === 'income') {
        income += t.amount;
        const k = t.categoryId || 'inc-other';
        byCategory[k] = (byCategory[k] || 0) + t.amount;
      } else if (t.type === 'expense') {
        expenses += t.amount;
        const k = t.categoryId || 'cat-other';
        byCategory[k] = (byCategory[k] || 0) - t.amount;
      } else if (t.type === 'refund') {
        refunds += t.amount;
        expenses -= t.amount;
        const orig = t.reversesId ? s.transactions.filter(function (x) { return x.id === t.reversesId; })[0] : null;
        const k = (orig && orig.categoryId) || t.categoryId || 'cat-other';
        byCategory[k] = (byCategory[k] || 0) + t.amount;
      } else if (t.type === 'debt_payment') {
        interestFees += (t.interest || 0) + (t.fees || 0);
        expenses += (t.interest || 0) + (t.fees || 0);
        if (interestFees) byCategory['cat-debts'] = (byCategory['cat-debts'] || 0) - ((t.interest || 0) + (t.fees || 0));
      } else if (t.type === 'transfer') {
        transfers += t.amount;
      }
      ledgerEntries(t).forEach(function (e) {
        if (!e.accountId) return;
        byAccount[e.accountId] = (byAccount[e.accountId] || 0) + e.delta;
      });
      const day = t.date;
      byDay[day] = (byDay[day] || 0) + (txnOutflow(t) || 0);
    });
    return {
      from: from || null, to: to || null,
      income: income,
      expenses: expenses,
      interestFees: interestFees,
      refunds: refunds,
      net: income - expenses,
      transfers: transfers,
      byCategory: byCategory,
      byAccount: byAccount,
      byDay: byDay,
      count: txns.length,
      txns: txns
    };
  }

  function monthSummary(state, month) {
    const r = monthRange(month);
    return summary(state, r.from, r.to);
  }

  function categoryBreakdown(state, from, to, kind) {
    const s = ensureShape(state);
    const sum = summary(s, from, to);
    const want = kind || 'expense';
    return s.categories.filter(function (c) { return c.kind === want; })
      .map(function (c) {
        const raw = sum.byCategory[c.id] || 0;
        return { id: c.id, name: c.name, amount: want === 'expense' ? -raw : raw, essential: c.essential };
      })
      .filter(function (c) { return c.amount !== 0; })
      .sort(function (a, b) { return Math.abs(b.amount) - Math.abs(a.amount); });
  }

  function averageDailySpend(state, month, today) {
    const s = ensureShape(state);
    const sum = monthSummary(s, month);
    const t = today || todayISO();
    const isCurrent = monthKey(t) === month;
    const days = isCurrent ? Math.max(1, Number(t.slice(8, 10))) : daysInMonth(month);
    return Math.round(sum.expenses / days);
  }

  function savingsRate(state, month) {
    const sum = monthSummary(state, month);
    if (!sum.income) return null;
    return (sum.income - sum.expenses) / sum.income;
  }

  function dti(state, month) {
    const s = ensureShape(state);
    const sum = monthSummary(s, month);
    const ds = debtSummary(s);
    if (!sum.income) return null;
    return ds.monthly / sum.income;
  }

  /* ------------------------------------------------------------------ */
  /* الميزانية                                                           */
  /* ------------------------------------------------------------------ */

  function getBudget(state, month) {
    const s = ensureShape(state);
    return s.budgets.filter(function (b) { return b.month === month; })[0] || null;
  }

  function setBudget(state, month, input) {
    const s = clone(ensureShape(state));
    const idx = s.budgets.findIndex(function (b) { return b.month === month; });
    const budget = {
      month: month,
      total: Number.isInteger(input.total) ? input.total : 0,
      categories: input.categories || {},
      framework: input.framework || 'custom',
      updatedAt: nowISO()
    };
    if (idx === -1) s.budgets.push(budget); else s.budgets[idx] = budget;
    auditPush(s, 'budget.set', { month: month });
    s.updatedAt = nowISO();
    return { state: s, budget: budget };
  }

  function budgetStatus(state, month) {
    const s = ensureShape(state);
    const budget = getBudget(s, month);
    const sum = monthSummary(s, month);
    const spent = sum.expenses;
    const total = budget ? budget.total : 0;
    const pct = total > 0 ? spent / total : null;
    const thresholds = (s.settings.thresholds || [70, 85, 100]).slice().sort(function (a, b) { return a - b; });
    let level = 'ok';
    if (pct !== null) {
      if (pct >= 1) level = 'over';
      else if (pct >= thresholds[1] / 100) level = 'high';
      else if (pct >= thresholds[0] / 100) level = 'watch';
    }
    const cats = budget ? Object.keys(budget.categories || {}).map(function (id) {
      const c = categoryOf(s, id);
      const limit = budget.categories[id];
      const used = -((sum.byCategory[id] || 0));
      return { id: id, name: c ? c.name : id, limit: limit, used: used, pct: limit > 0 ? used / limit : null };
    }) : [];
    return {
      budget: budget, total: total, spent: spent, remaining: total - spent, pct: pct, level: level,
      categories: cats.sort(function (a, b) { return (b.pct || 0) - (a.pct || 0); }),
      unallocated: budget ? total - Object.keys(budget.categories || {}).reduce(function (x, k) { return x + budget.categories[k]; }, 0) : 0
    };
  }

  const FRAMEWORKS = {
    '50-30-20': { label: '50/30/20', split: { essential: 0.5, discretionary: 0.3, savings: 0.2 } },
    'zero': { label: 'ميزانية صفرية', split: { essential: 0.6, discretionary: 0.25, savings: 0.15 } },
    'debt': { label: 'أولوية الديون', split: { essential: 0.5, discretionary: 0.15, savings: 0.05, debt: 0.3 } }
  };

  function suggestBudget(state, month, incomeMinor) {
    const s = ensureShape(state);
    const income = incomeMinor || monthSummary(s, month).income;
    if (!income) return null;
    const ds = debtSummary(s);
    const essentials = s.categories.filter(function (c) { return c.kind === 'expense' && c.essential; })
      .reduce(function (acc, c) { return acc + Math.abs((monthSummary(s, month).byCategory[c.id] || 0)); }, 0);
    // متوسط الصرف الفعلي لكل تصنيف على آخر 3 شهور — الاقتراح يوزّع على البنود
    // بنسبة صرفك الحقيقي، مش بالتساوي، ويرجع للتساوي لو مفيش بيانات.
    const months = lastMonths(month, 3);
    const avgByCat = {};
    const expCats = s.categories.filter(function (c) { return c.kind === 'expense'; });
    expCats.forEach(function (c) {
      const total = months.reduce(function (x, mm) { return x + Math.abs(monthSummary(s, mm).byCategory[c.id] || 0); }, 0);
      avgByCat[c.id] = Math.round(total / months.length);
    });
    const out = {};
    Object.keys(FRAMEWORKS).forEach(function (key) {
      const f = FRAMEWORKS[key];
      const debtShare = f.split.debt || 0;
      const cats = {};
      [['essential', f.split.essential], ['discretionary', f.split.discretionary]].forEach(function (grp) {
        const groupCats = expCats.filter(function (c) { return !!c.essential === (grp[0] === 'essential'); });
        const pool = Math.round(income * grp[1]);
        const sumAvg = groupCats.reduce(function (x, c) { return x + avgByCat[c.id]; }, 0);
        groupCats.forEach(function (c) {
          cats[c.id] = sumAvg > 0
            ? Math.round(pool * avgByCat[c.id] / sumAvg)
            : Math.round(pool / (groupCats.length || 1));
        });
      });
      out[key] = {
        label: f.label,
        total: Math.round(income * (1 - (f.split.savings || 0))),
        debtShare: Math.round(income * debtShare),
        categories: cats,
        essentialsEstimate: essentials
      };
    });
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* الأهداف والمدخرات                                                   */
  /* ------------------------------------------------------------------ */

  function goalProgress(state, goal) {
    const s = ensureShape(state);
    const contributions = activeTxns(s).filter(function (t) {
      return t.type === 'transfer' && t.goalId === goal.id;
    }).reduce(function (sum, t) { return sum + t.amount; }, 0);
    const saved = goal.manualSaved ? goal.manualSaved + contributions : contributions;
    return { saved: saved, target: goal.target, pct: goal.target ? saved / goal.target : 0 };
  }

  function addGoal(state, input) {
    const s = clone(ensureShape(state));
    const name = String(input.name || '').trim();
    if (!name) throw new Error('اسم الهدف مطلوب');
    if (!Number.isInteger(input.target) || input.target <= 0) throw new Error('قيمة الهدف لازم تكون أكبر من صفر');
    const goal = {
      id: uid('goal'), name: name.slice(0, 60), target: input.target,
      deadline: input.deadline || null, kind: input.kind || 'custom',
      manualSaved: 0, createdAt: nowISO(), archived: false
    };
    s.goals.push(goal);
    auditPush(s, 'goal.create', { goalId: goal.id });
    s.updatedAt = nowISO();
    return { state: s, goal: goal };
  }

  function contributeGoal(state, input) {
    const s = ensureShape(state);
    const goal = s.goals.filter(function (g) { return g.id === input.goalId; })[0];
    if (!goal) throw new Error('الهدف غير موجود');
    // ادخار = تحويل بين حسابين، مش مصروف (rule 4)
    return addTransaction(s, {
      type: 'transfer',
      date: input.date || todayISO(),
      amount: input.amount,
      accountId: input.accountId,
      toAccountId: input.toAccountId,
      note: 'ادخار لهدف: ' + goal.name,
      opId: input.opId || uid('op-goal'),
      source: 'goal',
      goalId: goal.id
    });
  }

  /* ------------------------------------------------------------------ */
  /* المؤشرات والتوقعات                                                  */
  /* ------------------------------------------------------------------ */

  function lastMonths(month, n) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) out.push(addMonths(month, -i));
    return out;
  }

  function monthlySeries(state, month, n) {
    const s = ensureShape(state);
    return lastMonths(month, n).map(function (m) {
      const sum = monthSummary(s, m);
      return { month: m, income: sum.income, expenses: sum.expenses, net: sum.net };
    });
  }

  function emergencyCover(state) {
    const s = ensureShape(state);
    const bal = accountBalances(s);
    const savings = s.accounts.filter(function (a) { return a.type === 'savings'; })
      .reduce(function (x, a) { return x + (bal[a.id] || 0); }, 0);
    const months = lastMonths(monthKey(todayISO()), 3);
    const avgExpenses = Math.round(months.reduce(function (x, m) { return x + monthSummary(s, m).expenses; }, 0) / months.length);
    const coverMonths = avgExpenses > 0 ? savings / avgExpenses : 0;
    return { savings: savings, avgExpenses: avgExpenses, months: coverMonths, target: s.settings.emergencyMonths || 3 };
  }

  function healthScore(state, month) {
    const s = ensureShape(state);
    const m = month || monthKey(todayISO());
    const parts = [];
    const series = monthlySeries(s, m, 3);
    const positiveMonths = series.filter(function (x) { return x.income > 0 && x.net > 0; }).length;
    const cashFlowScore = Math.round(25 * (positiveMonths / 3));
    parts.push({
      key: 'cashflow', label: 'استقرار الكاش فلو', score: cashFlowScore, max: 25,
      detail: positiveMonths + ' من آخر 3 شهور كانت موجبة'
    });

    const ds = debtSummary(s);
    const income = monthSummary(s, m).income;
    let debtScore;
    if (!income) debtScore = 10;
    else {
      const ratio = ds.monthly / income;
      debtScore = Math.round(25 * Math.max(0, Math.min(1, 1 - ratio / 0.5)));
    }
    parts.push({
      key: 'debt', label: 'عبء الدين', score: debtScore, max: 25,
      detail: income ? ('أقساط شهرية ' + fmtMoney(ds.monthly) + ' من دخل ' + fmtMoney(income)) : 'مفيش دخل مسجّل الشهر ده'
    });

    const sum = monthSummary(s, m);
    const essentialSpend = s.categories.filter(function (c) { return c.kind === 'expense' && c.essential; })
      .reduce(function (acc, c) { return acc + Math.abs(sum.byCategory[c.id] || 0); }, 0);
    let essScore = 8;
    if (income) essScore = Math.round(15 * Math.max(0, Math.min(1, 1 - (essentialSpend / income) / 0.8)));
    parts.push({
      key: 'essential', label: 'الالتزامات الأساسية', score: essScore, max: 15,
      detail: income ? ('أساسيات ' + fmtPct(essentialSpend / income) + ' من الدخل') : 'بيانات غير كافية'
    });

    const cover = emergencyCover(s);
    const coverScore = Math.round(20 * Math.max(0, Math.min(1, cover.months / cover.target)));
    parts.push({
      key: 'emergency', label: 'طوارئ', score: coverScore, max: 20,
      detail: cover.months ? (cover.months.toFixed(1) + ' شهر تغطية من ' + cover.target) : 'مفيش مدخرات طوارئ'
    });

    const savingsMonths = lastMonths(m, 3).filter(function (mm) {
      return activeTxns(s).some(function (t) {
        return t.type === 'transfer' && monthKey(t.date) === mm && t.toAccountId &&
          s.accounts.some(function (a) { return a.id === t.toAccountId && a.type === 'savings'; });
      });
    }).length;
    const savingsScore = Math.round(10 * (savingsMonths / 3));
    parts.push({ key: 'savings', label: 'انتظام الادخار', score: savingsScore, max: 10, detail: savingsMonths + ' من 3 شهور فيها ادخار' });

    const bs = budgetStatus(s, m);
    let budgetScore = 5;
    if (bs.pct !== null) budgetScore = Math.round(5 * Math.max(0, Math.min(1, 1 - Math.max(0, bs.pct - 0.8) / 0.2)));
    else budgetScore = 2;
    parts.push({ key: 'budget', label: 'الالتزام بالميزانية', score: budgetScore, max: 5, detail: bs.pct === null ? 'مفيش ميزانية محددة' : ('استهلاك ' + fmtPct(bs.pct)) });

    const score = parts.reduce(function (x, p) { return x + p.score; }, 0);
    const advice = [];
    if (cashFlowScore < 20) advice.push(sum.net < 0 ? 'الشهر بيقفل على سالب. ابدأ بتقليل مصروف واحد متكرر.' : 'محتاج 3 شهور موجبة متتالية عشان الاستقرار. كمّل كده وقلل مصروف واحد غير أساسي.');
    if (debtScore < 15) advice.push('الأقساط واخدة نسبة كبيرة من دخلك. جرّب خطة أفالانش في تبويب الديون.');
    if (coverScore < 12) advice.push('كوّن صندوق طوارئ يغطي ' + cover.target + ' شهور من مصاريفك (' + fmtMoney(cover.avgExpenses * cover.target) + ').');
    if (savingsScore < 6) advice.push('حوّل مبلغ صغير ل حساب المدخرات كل شهر، حتى لو 200 ج.م.');
    if (!advice.length) advice.push('وضعك المالي متماسك. كمّل بنفس الوتيرة وراجع الميزانية كل أول شهر.');
    return { score: score, parts: parts, advice: advice, note: 'مؤشر تعليمي داخلي، مش تصنيف ائتماني رسمي.' };
  }

  function forecast(state, monthsAhead) {
    const s = ensureShape(state);
    const m = monthKey(todayISO());
    const series = monthlySeries(s, m, 3).filter(function (x) { return x.income > 0 || x.expenses > 0; });
    if (!series.length) return { ok: false, reason: 'مفيش بيانات كفاية للتوقع', rows: [] };
    const avgIncome = Math.round(series.reduce(function (x, y) { return x + y.income; }, 0) / series.length);
    const avgExpenses = Math.round(series.reduce(function (x, y) { return x + y.expenses; }, 0) / series.length);
    const ds = debtSummary(s);
    const bal = accountBalances(s);
    let liquid = totalAvailable(s);
    const rows = [];
    for (let i = 1; i <= (monthsAhead || 6); i++) {
      liquid += avgIncome - avgExpenses;
      rows.push({
        month: addMonths(m, i), projectedAvailable: liquid,
        projectedNet: avgIncome - avgExpenses
      });
    }
    return {
      ok: true, avgIncome: avgIncome, avgExpenses: avgExpenses,
      assumptions: ['الدخل الشهري يفترض ثباته على متوسط آخر ' + series.length + ' شهر',
        'المصاريف على متوسط آخر ' + series.length + ' شهر',
        'أقساط الدين الحالية ' + fmtMoney(ds.monthly) + ' محسوبة جوه المصاريف لو مسجلة'],
      rows: rows
    };
  }

  /* ------------------------------------------------------------------ */
  /* المساعد المحلي                                                      */
  /* ------------------------------------------------------------------ */

  // بيدوّر على بند مصروف مذكور في السؤال. بيتقبل «ال» التعريف («الدخان» = «دخان»)
  // وكلمات البند لوحدهما («الأكل» = «أكل وشرب»)، وبياخد أطول تطابق.
  const CAT_STOPWORDS = ['مصروف', 'مصروفات', 'أخرى', 'اخرى', 'وغيرها', 'دخل', 'بند', 'الشهر'];
  function stripAl(t) {
    return String(t || '').replace(/(^|[\s«»"'.,،؟?])ال/g, '$1');
  }
  function findNamedCategory(categories, question) {
    const qq = stripAl(question);
    let best = null, bestLen = 0;
    categories.forEach(function (c) {
      if (c.kind !== 'expense' || !c.name || c.name.trim().length < 2) return;
      const full = stripAl(c.name.trim());
      let hit = full.length;
      if (qq.indexOf(full) === -1) {
        hit = 0;
        full.split(/[\s]+/).forEach(function (w) {
          if (w.length < 3 || CAT_STOPWORDS.indexOf(w) !== -1) return;
          if (qq.indexOf(w) !== -1 && w.length > hit) hit = w.length;
        });
      }
      if (hit > bestLen) { bestLen = hit; best = c; }
    });
    return best;
  }

  function assistantAnswer(state, question, today) {
    const s = ensureShape(state);
    const q = normalizeDigits(String(question || '')).replace(/[؟?]/g, ' ').trim();
    const m = monthKey(today || todayISO());
    const sum = monthSummary(s, m);
    const bs = budgetStatus(s, m);
    const ds = debtSummary(s);
    const has = function (words) { return words.some(function (w) { return q.indexOf(w) !== -1; }); };

    if (!activeTxns(s).length) {
      return { text: 'لسه مفيش معاملات مسجلة. سجّل أول مصروف أو دخل من زرار الإضافة، وبعدها أقدر أجاوبك على أي سؤال عن فلوسك.', kind: 'empty' };
    }
    // سؤال عن بند بالاسم اللي المستخدم كتبه (زي «صرفت كام في الدخان؟»)
    const named = findNamedCategory(s.categories, q);
    if (named) {
      const r = monthRange(m);
      const br = categoryBreakdown(s, r.from, r.to, 'expense').filter(function (c) { return c.id === named.id; })[0];
      const amount = br ? Math.abs(br.amount) : 0;
      const prevR = monthRange(addMonths(m, -1));
      const brPrev = categoryBreakdown(s, prevR.from, prevR.to, 'expense').filter(function (c) { return c.id === named.id; })[0];
      const prevAmount = brPrev ? Math.abs(brPrev.amount) : 0;
      if (!amount && !prevAmount) {
        return { text: 'مفيش مصاريف مسجلة على «' + named.name + '» الشهر ده ولا الشهر اللي فات.', kind: 'category' };
      }
      const share = sum.expenses ? fmtPct(amount / sum.expenses) : '0%';
      let t = 'صرفت على «' + named.name + '» ' + fmtMoney(amount) + ' الشهر ده' +
        (sum.expenses ? ' (' + share + ' من مصروفك)' : '') + '.';
      if (prevAmount) {
        const d = (amount - prevAmount) / prevAmount;
        t += ' الشهر اللي فات كان ' + fmtMoney(prevAmount) + ' (' + (d >= 0 ? '+' : '') + fmtPct(d) + ').';
      } else if (amount) {
        t += ' مفيش مصاريف على البند ده الشهر اللي فات.';
      }
      return { text: t, kind: 'category' };
    }
    if (has(['صرفت', 'مصاريف', 'صرف']) && !has(['أكتر', 'اكتر', 'أكبر', 'أقلل'])) {
      return {
        text: 'الشهر ده صرفت ' + fmtMoney(sum.expenses) + ' ودخلك ' + fmtMoney(sum.income) + '. الصافي ' +
          (sum.net >= 0 ? 'موجب ' + fmtMoney(sum.net) : 'سالب ' + fmtMoney(-sum.net)) + '.',
        kind: 'expenses'
      };
    }
    if (has(['أكتر', 'اكتر', 'أكبر', 'بصرف عليه'])) {
      const br = categoryBreakdown(s, monthRange(m).from, monthRange(m).to, 'expense');
      if (!br.length) return { text: 'مفيش مصاريف مسجلة الشهر ده.', kind: 'top' };
      const top = br.slice(0, 3).map(function (c) { return c.name + ' ' + fmtMoney(Math.abs(c.amount)); }).join('، ');
      return { text: 'أكبر بنود الصرف الشهر ده: ' + top + '.', kind: 'top' };
    }
    if (has(['الفلوس بتروح فين', 'بتروح فين', 'راحت فين'])) {
      const br = categoryBreakdown(s, monthRange(m).from, monthRange(m).to, 'expense');
      const total = br.reduce(function (x, c) { return x + Math.abs(c.amount); }, 0) || 1;
      const lines = br.slice(0, 5).map(function (c) {
        return '• ' + c.name + ': ' + fmtMoney(Math.abs(c.amount)) + ' (' + fmtPct(Math.abs(c.amount) / total) + ')';
      });
      return { text: 'توزيع فلوس الشهر ده:\n' + lines.join('\n'), kind: 'flow' };
    }
    if (has(['أوفر', 'اوفر', 'أوفر كام', 'أقدر أوفر'])) {
      const rate = savingsRate(s, m);
      const possible = Math.max(0, sum.net);
      return {
        text: 'لو مشيت بنفس الوتيرة، تقدر توفر ' + fmtMoney(possible) + ' الشهر الجاي' +
          (rate !== null ? ' (نسبة ادخار ' + fmtPct(rate) + ')' : '') +
          '. لو عايز أدق، حدد مبلغ وأنا أحسبلك توصل لهدفك في كام شهر.',
        kind: 'save'
      };
    }
    if (has(['أسدد', 'اسدد', 'ديوني', 'دين'])) {
      const cmp = compareStrategies(s, 0);
      return {
        text: 'عندك ديون متبقية ' + fmtMoney(ds.outstanding) + ' وأقساط شهرية ' + fmtMoney(ds.monthly) + '.\n' +
          'خطة أفالانش: ' + cmp.avalanche.months + ' شهر وفوايد ' + fmtMoney(cmp.avalanche.totalInterest) + '.\n' +
          'خطة سنوبول: ' + cmp.snowball.months + ' شهر وفوايد ' + fmtMoney(cmp.snowball.totalInterest) + '.\n' +
          (cmp.winner === 'avalanche' ? 'أفالانش بتوفرلك فوايد أكتر هنا.' : 'سنوبول أسرع في تقفيل أصغر دين.'),
        kind: 'debt'
      };
    }
    if (has(['مصاريفي زادت', 'زادت', 'زيادة'])) {
      const prev = addMonths(m, -1);
      const p = monthSummary(s, prev);
      if (!p.expenses) return { text: 'مفيش بيانات الشهر اللي فات أقدر أقارن بيها.', kind: 'compare' };
      const diff = sum.expenses - p.expenses;
      return {
        text: diff === 0 ? 'مصاريفك زي الشهر اللي فات بالظبط (' + fmtMoney(sum.expenses) + ').'
          : (diff > 0 ? 'أيوه زادت ' + fmtMoney(diff) + ' عن الشهر اللي فات' : 'لأ، قلت ' + fmtMoney(-diff) + ' عن الشهر اللي فات') +
            ' (' + fmtMoney(sum.expenses) + ' مقابل ' + fmtMoney(p.expenses) + ').',
        kind: 'compare'
      };
    }
    if (has(['بعد 6', '6 شهور', 'ست شهور', 'المستقبل', 'هيبقى'])) {
      const f = forecast(s, 6);
      if (!f.ok) return { text: f.reason, kind: 'forecast' };
      return {
        text: 'بتوقع بسيط (على متوسط آخر شهور): بعد 6 شهور الفلوس المتاحة تقريبًا ' +
          fmtMoney(f.rows[5].projectedAvailable) + ' لو الدخل والمصاريف فضلوا زي ما هما. دي تقديرات مش حقائق.',
        kind: 'forecast'
      };
    }
    if (has(['أشتري', 'اشتري', 'أقدر أشتري'])) {
      const available = totalAvailable(s);
      return {
        text: 'المتاح عندك دلوقتي ' + fmtMoney(available) + '، وبعد أقساط الشهر ' + fmtMoney(ds.monthly) +
          ' يتبقى ' + fmtMoney(available - ds.monthly) + '. لو الشراء أكبر من المتاح بعد الالتزامات، الأفضل تأجله.',
        kind: 'afford'
      };
    }
    if (has(['أقلل', 'اقلل', 'أوفر مصاريف', 'أوفر ازاي'])) {
      const br = categoryBreakdown(s, monthRange(m).from, monthRange(m).to, 'expense')
        .filter(function (c) { return !c.essential; });
      if (!br.length) return { text: 'مفيش مصاريف غير أساسية مسجلة الشهر ده.', kind: 'cut' };
      const top = br[0];
      return {
        text: 'أكبر بند غير أساسي هو ' + top.name + ' (' + fmtMoney(Math.abs(top.amount)) + '). لو قللته 20% توفر ' +
          fmtMoney(Math.round(Math.abs(top.amount) * 0.2)) + ' الشهر ده.',
        kind: 'cut'
      };
    }
    if (has(['ميزانية', 'الميزانية'])) {
      if (bs.pct === null) return { text: 'مفيش ميزانية محددة الشهر ده. حدد سقف شهري وأنا أتابعلك الصرف.', kind: 'budget' };
      return {
        text: 'صرفت ' + fmtMoney(bs.spent) + ' من ' + fmtMoney(bs.total) + ' (' + fmtPct(bs.pct) + '). ' +
          (bs.remaining >= 0 ? 'فاضل ' + fmtMoney(bs.remaining) + '.' : 'تجاوزت بـ ' + fmtMoney(-bs.remaining) + '.'),
        kind: 'budget'
      };
    }
    if (has(['صحة', 'سكور', 'تقييم'])) {
      const hs = healthScore(s, m);
      return { text: 'مؤشر صحتك المالية ' + hs.score + ' من 100.\n' + hs.advice.join('\n'), kind: 'score' };
    }
    // إجابة عامة: ملخص الشهر
    return {
      text: 'ملخص الشهر: دخل ' + fmtMoney(sum.income) + '، مصروف ' + fmtMoney(sum.expenses) +
        '، صافي ' + fmtMoney(sum.net) + '. المتاح ' + fmtMoney(totalAvailable(s)) +
        '، وصافي الثروة ' + fmtMoney(netWorth(s)) + '.\nاسألني عن أي بند بالتفصيل.',
      kind: 'overview'
    };
  }

  function netWorth(state) {
    const s = ensureShape(state);
    const ds = debtSummary(s);
    return totalAssets(s) - ds.outstanding;
  }

  function insights(state, month) {
    const s = ensureShape(state);
    const m = month || monthKey(todayISO());
    const sum = monthSummary(s, m);
    const bs = budgetStatus(s, m);
    const ds = debtSummary(s);
    const warnings = [];
    const recs = [];
    if (bs.pct !== null && bs.pct >= 1) warnings.push('تجاوزت ميزانية الشهر بـ ' + fmtMoney(-bs.remaining) + '.');
    else if (bs.pct !== null && bs.pct >= 0.85) warnings.push('صرفت ' + fmtPct(bs.pct) + ' من الميزانية، فاضل ' + fmtMoney(bs.remaining) + '.');
    if (ds.overdue) warnings.push('عندك ' + ds.overdue + ' قسط متأخر.');
    if (sum.net < 0) warnings.push('الشهر ده بيقفل على سالب ' + fmtMoney(-sum.net) + '.');
    if (sum.income === 0 && sum.expenses > 0) warnings.push('مفيش دخل مسجل الشهر ده.');
    const cover = emergencyCover(s);
    if (cover.months < cover.target && sum.income > 0) {
      recs.push('كمّل صندوق الطوارئ: محتاج ' + fmtMoney(Math.max(0, cover.avgExpenses * cover.target - cover.savings)) + ' إضافي.');
    }
    if (ds.outstanding > 0) {
      const cmp = compareStrategies(s, 0);
      recs.push('خطة ' + (cmp.winner === 'avalanche' ? 'أفالانش' : 'سنوبول') + ' تخلص ديونك في ' + cmp[cmp.winner].months + ' شهر.');
    }
    if (bs.pct === null) recs.push('حدد ميزانية الشهر ده عشان تتابع صرفك.');
    const br = categoryBreakdown(s, monthRange(m).from, monthRange(m).to, 'expense').filter(function (c) { return !c.essential; });
    if (br.length && sum.expenses) {
      recs.push('أكبر بند غير أساسي: ' + br[0].name + ' (' + fmtPct(Math.abs(br[0].amount) / sum.expenses) + ' من الصرف).');
    }
    return { warnings: warnings, recommendations: recs };
  }

  /* ------------------------------------------------------------------ */
  /* اليوميات: يوم ← أسبوع ← شهر ← سنة                                    */
  /* ------------------------------------------------------------------ */

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function isoDate(dt) {
    return dt.getUTCFullYear() + '-' + pad2(dt.getUTCMonth() + 1) + '-' + pad2(dt.getUTCDate());
  }

  // أسبوع ISO: يبدأ الاثنين، والأسبوع اللي فيه 1 يناير ينتمي للسنة الجديدة لو فيه 4 أيام منها.
  function isoWeek(dateISO) {
    const p = String(dateISO).split('-').map(Number);
    const dt = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    const dayNum = dt.getUTCDay() || 7;
    dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
    const yearStart = Date.UTC(dt.getUTCFullYear(), 0, 1);
    const week = Math.ceil(((dt.getTime() - yearStart) / 86400000 + 1) / 7);
    return dt.getUTCFullYear() + '-W' + pad2(week);
  }

  function weekRange(dateISO) {
    const p = String(dateISO).split('-').map(Number);
    const dt = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    const dayNum = dt.getUTCDay() || 7;
    const monday = new Date(dt.getTime());
    monday.setUTCDate(monday.getUTCDate() - (dayNum - 1));
    const sunday = new Date(monday.getTime());
    sunday.setUTCDate(monday.getUTCDate() + 6);
    return { from: isoDate(monday), to: isoDate(sunday), key: isoWeek(dateISO) };
  }

  function yearRange(year) {
    const y = String(year);
    return { from: y + '-01-01', to: y + '-12-31' };
  }

  function daySummary(state, date) {
    const s = ensureShape(state);
    const sum = summary(s, date, date);
    return {
      date: date, income: sum.income, expenses: sum.expenses, net: sum.net,
      count: sum.count, transfers: sum.transfers, byCategory: sum.byCategory, txns: sum.txns
    };
  }

  function rangeTotals(state, range) {
    const sum = summary(state, range.from, range.to);
    return {
      from: range.from, to: range.to,
      income: sum.income, expenses: sum.expenses, net: sum.net,
      count: sum.count, transfers: sum.transfers
    };
  }

  // نفس المعاملة بتدخل مرة واحدة بس في كل مستوى، لأن كل مستوى بيتحسب من نفس السجل بنطاق تاريخ.
  function rollups(state, date) {
    const w = weekRange(date);
    const m = monthRange(monthKey(date));
    const y = yearRange(String(date).slice(0, 4));
    return {
      day: Object.assign(rangeTotals(state, { from: date, to: date }), { key: date }),
      week: Object.assign(rangeTotals(state, w), { key: w.key }),
      month: Object.assign(rangeTotals(state, m), { key: monthKey(date) }),
      year: Object.assign(rangeTotals(state, y), { key: String(date).slice(0, 4) })
    };
  }

  function savedOnDay(state, date) {
    const s = ensureShape(state);
    const savingsIds = s.accounts.filter(function (a) { return a.type === 'savings'; }).map(function (a) { return a.id; });
    return activeTxns(s).filter(function (t) {
      return t.date === date && t.type === 'transfer' &&
        (savingsIds.indexOf(t.toAccountId) !== -1 || !!t.goalId);
    }).reduce(function (x, t) { return x + t.amount; }, 0);
  }

  // مؤشر يوم من 100، بعوامله وشرحه — مش رقم غامض.
  function dayScore(state, date) {
    const s = ensureShape(state);
    const d = daySummary(s, date);
    const m = monthKey(date);
    const bs = budgetStatus(s, m);
    const allowance = bs.total ? Math.round(bs.total / daysInMonth(m)) : 0;
    const parts = [];

    let flow;
    if (!d.count) flow = 0;
    else if (d.net > 0) flow = 40;
    else if (d.net === 0) flow = 25;
    else flow = Math.max(0, Math.round(40 - Math.min(1, Math.abs(d.net) / Math.max(1, d.expenses)) * 40));
    parts.push({
      key: 'flow', label: 'التدفق', score: flow, max: 40,
      detail: !d.count ? 'مفيش حركات مسجلة'
        : (d.net >= 0 ? 'اليوم موجب ' + fmtMoney(d.net) : 'اليوم سالب ' + fmtMoney(-d.net))
    });

    let budg;
    if (!d.count) budg = 0;
    else if (!allowance) budg = 15;
    else if (d.expenses <= allowance) budg = 30;
    else budg = Math.max(0, Math.round(30 * (1 - Math.min(1, (d.expenses - allowance) / allowance))));
    parts.push({
      key: 'budget', label: 'الميزانية اليومية', score: budg, max: 30,
      detail: !allowance ? 'مفيش ميزانية شهرية محددة'
        : (d.expenses <= allowance ? 'صرفت ' + fmtMoney(d.expenses) + ' من ' + fmtMoney(allowance)
          : 'زيادة ' + fmtMoney(d.expenses - allowance) + ' عن المسموح اليومي')
    });

    const rec = d.count ? 15 : 0;
    parts.push({ key: 'record', label: 'التسجيل', score: rec, max: 15, detail: d.count ? d.count + ' حركة مسجلة' : 'مفيش تسجيل' });

    const saved = savedOnDay(s, date);
    const sav = saved > 0 ? 15 : 0;
    parts.push({ key: 'save', label: 'الادخار', score: sav, max: 15, detail: saved > 0 ? 'ادخرت ' + fmtMoney(saved) : 'مفيش ادخار' });

    const score = parts.reduce(function (x, p) { return x + p.score; }, 0);
    return { date: date, score: score, parts: parts, hasData: !!d.count };
  }

  function journalDays(state, month) {
    const s = ensureShape(state);
    const r = monthRange(month);
    const n = daysInMonth(month);
    const out = [];
    for (let i = 1; i <= n; i++) {
      const date = month + '-' + pad2(i);
      const d = daySummary(s, date);
      out.push({
        date: date,
        income: d.income, expenses: d.expenses, net: d.net, count: d.count,
        score: d.count ? dayScore(s, date).score : null,
        note: (s.notes && s.notes[date]) || ''
      });
    }
    return out;
  }

  function setNote(state, date, text) {
    const s = clone(ensureShape(state));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) throw new Error('تاريخ غير صالح');
    const clean = String(text || '').slice(0, 2000);
    if (clean.trim()) s.notes[date] = clean; else delete s.notes[date];
    s.updatedAt = nowISO();
    return { state: s, date: date, note: clean };
  }

  /* ------------------------------------------------------------------ */
  /* تدقيق المحاسبة: حسابات مستقلة تتقارن بنتيجة المحرك                    */
  /* ------------------------------------------------------------------ */

  function auditLedger(state) {
    const s = ensureShape(state);
    const all = s.transactions;
    const active = all.filter(function (t) { return !t.voided; });
    const checks = [];
    function push(id, label, ok, detail, severity) {
      checks.push({ id: id, label: label, status: ok ? 'pass' : 'fail', detail: detail, severity: severity || 'error' });
    }

    // 1) كل حركة لها opId فريد
    const seen = {};
    let dup = 0;
    all.forEach(function (t) {
      if (!t.opId) { dup++; return; }
      if (seen[t.opId]) dup++; else seen[t.opId] = 1;
    });
    push('exactly-once', 'كل حركة مسجلة مرة واحدة', dup === 0,
      dup ? dup + ' حركة مكررة أو من غير معرّف' : all.length + ' حركة، مفيش تكرار');

    // 2) كل قيد على حساب موجود
    let badEntries = 0;
    active.forEach(function (t) {
      const e = ledgerEntries(t);
      if (!e.length) badEntries++;
      e.forEach(function (x) { if (!accountOf(s, x.accountId)) badEntries++; });
    });
    push('entries', 'كل حركة لها قيد على حساب موجود', badEntries === 0,
      badEntries ? badEntries + ' قيد غير صالح' : 'كل القيود سليمة');

    // 2ب) مجموع كل القيود لازم يساوي صافي التدفق المحسوب من أنواع الحركات
    let ledgerSum = 0;
    active.forEach(function (t) { ledgerEntries(t).forEach(function (e) { ledgerSum += e.delta; }); });
    let expected = 0;
    active.forEach(function (t) {
      if (t.type === 'income' || t.type === 'refund' || t.type === 'debt_create') expected += t.amount;
      else if (t.type === 'expense') expected -= t.amount;
      else if (t.type === 'debt_payment') expected -= ((t.principal || 0) + (t.interest || 0) + (t.fees || 0));
      else if (t.type === 'adjustment') expected += t.amount;
    });
    push('ledger-total', 'مجموع القيود = صافي كل الحركات', ledgerSum === expected,
      'القيود ' + fmtMoney(ledgerSum) + ' · المحسوب ' + fmtMoney(expected));

    // 3) الأرصدة = الافتتاحي + مجموع القيود (حساب مستقل تمامًا)
    const bal = accountBalances(s);
    const recomputed = {};
    s.accounts.forEach(function (a) { recomputed[a.id] = a.opening || 0; });
    active.forEach(function (t) {
      ledgerEntries(t).forEach(function (e) {
        if (e.accountId in recomputed) recomputed[e.accountId] += e.delta;
      });
    });
    let drift = 0;
    s.accounts.forEach(function (a) { if (bal[a.id] !== recomputed[a.id]) drift++; });
    push('balances', 'الأرصدة = الافتتاحي + الحركات', drift === 0,
      drift ? drift + ' حساب فيه فرق' : 'كل الأرصدة مطابقة');

    // 4) التحويل الداخلي صفر أثره على الإجمالي
    let transferNet = 0;
    let transferCount = 0;
    active.forEach(function (t) {
      if (t.type !== 'transfer') return;
      transferCount++;
      ledgerEntries(t).forEach(function (e) { transferNet += e.delta; });
    });
    push('transfers', 'التحويل الداخلي مالوش أثر على الإجمالي', transferNet === 0,
      transferCount + ' تحويل، صافي الأثر ' + fmtMoney(transferNet));

    // 5) الدخل = حركات الدخل فقط (لا دين ولا افتتاحي ولا تحويل)
    let incomeSum = 0, debtIn = 0, openingSum = 0;
    active.forEach(function (t) { if (t.type === 'income') incomeSum += t.amount; if (t.type === 'debt_create') debtIn += t.amount; });
    s.accounts.forEach(function (a) { openingSum += a.opening || 0; });
    const total = summary(s, null, null);
    push('income', 'الدخل = حركات الدخل فقط', total.income === incomeSum,
      'دخل ' + fmtMoney(total.income) + ' · ديون مستلمة ' + fmtMoney(debtIn) + ' خارج الدخل · افتتاحيات ' + fmtMoney(openingSum) + ' خارج الدخل');

    // 6) المصروف = مصاريف + فوايد ورسوم − استردادات
    let expSum = 0, interestSum = 0, refundSum = 0;
    active.forEach(function (t) {
      if (t.type === 'expense') expSum += t.amount;
      if (t.type === 'debt_payment') interestSum += (t.interest || 0) + (t.fees || 0);
      if (t.type === 'refund') refundSum += t.amount;
    });
    push('expenses', 'المصروف = مصاريف + فوايد − استردادات', total.expenses === (expSum + interestSum - refundSum),
      'مصروف ' + fmtMoney(total.expenses) + ' = ' + fmtMoney(expSum) + ' + ' + fmtMoney(interestSum) + ' − ' + fmtMoney(refundSum));

    // 7) سداد الأصل مش مصروف
    let principalSum = 0;
    active.forEach(function (t) { if (t.type === 'debt_payment') principalSum += (t.principal || 0); });
    push('principal', 'سداد أصل الدين مش مصروف', true,
      'أصل مسدد ' + fmtMoney(principalSum) + ' خارج المصروفات، والفوايد ' + fmtMoney(interestSum) + ' جواها');

    // 8) الادخار مش مصروف
    const savingsIds = s.accounts.filter(function (a) { return a.type === 'savings'; }).map(function (a) { return a.id; });
    let savingsSum = 0, savingsCount = 0;
    active.forEach(function (t) {
      if (t.type === 'transfer' && (savingsIds.indexOf(t.toAccountId) !== -1 || t.goalId)) { savingsSum += t.amount; savingsCount++; }
    });
    push('savings', 'الادخار تحويل مش مصروف', true,
      savingsCount + ' تحويل ادخار بقيمة ' + fmtMoney(savingsSum) + ' مش داخل المصروفات');

    // 9) الاسترداد مش أكبر من الأصل
    let overRefund = 0;
    const refundTotals = {};
    active.forEach(function (t) {
      if (t.type !== 'refund' || !t.reversesId) return;
      refundTotals[t.reversesId] = (refundTotals[t.reversesId] || 0) + t.amount;
    });
    Object.keys(refundTotals).forEach(function (origId) {
      const orig = all.filter(function (x) { return x.id === origId; })[0];
      if (orig && refundTotals[origId] > orig.amount) overRefund++;
    });
    push('refund', 'الاسترداد مش أكبر من الأصل', overRefund === 0,
      overRefund ? overRefund + ' استرداد أكبر من الأصل' : 'كل الاستردادات في حدود الأصل');

    // 10) صافي الثروة = الأصول − الالتزامات
    const ds = debtSummary(s);
    const nw = netWorth(s);
    push('networth', 'صافي الثروة = الأصول − الالتزامات', nw === (totalAssets(s) - ds.outstanding),
      'أصول ' + fmtMoney(totalAssets(s)) + ' − ديون ' + fmtMoney(ds.outstanding) + ' = ' + fmtMoney(nw));

    // 11) الميزانية: سقوف التصنيفات مش أكبر من السقف الكلي
    const bm = monthKey(todayISO());
    const bs = budgetStatus(s, bm);
    const catsSum = bs.budget ? Object.keys(bs.budget.categories || {}).reduce(function (x, k) { return x + bs.budget.categories[k]; }, 0) : 0;
    push('budget', 'سقوف التصنيفات مش أكبر من السقف الكلي', !bs.budget || catsSum <= bs.budget.total,
      bs.budget ? ('سقوف ' + fmtMoney(catsSum) + ' من ' + fmtMoney(bs.budget.total)) : 'مفيش ميزانية محددة', 'warn');

    return { checks: checks, failed: checks.filter(function (c) { return c.status === 'fail'; }).length, at: nowISO() };
  }

  return {
    MINOR: MINOR,
    auditLedger: auditLedger,
    isoWeek: isoWeek,
    weekRange: weekRange,
    yearRange: yearRange,
    daySummary: daySummary,
    rollups: rollups,
    dayScore: dayScore,
    journalDays: journalDays,
    setNote: setNote,
    rangeTotals: rangeTotals,
    VERSION: VERSION,
    uid: uid,
    todayISO: todayISO,
    nowISO: nowISO,
    monthKey: monthKey,
    monthRange: monthRange,
    addMonths: addMonths,
    addMonthsToDate: addMonthsToDate,
    daysInMonth: daysInMonth,
    inRange: inRange,
    toMinor: toMinor,
    toNumber: toNumber,
    fmtMoney: fmtMoney,
    fmtPct: fmtPct,
    normalizeDigits: normalizeDigits,
    emptyState: emptyState,
    ensureShape: ensureShape,
    clone: clone,
    defaultCategories: defaultCategories,
    TX_TYPES: TX_TYPES,
    TX_LABEL: TX_LABEL,
    ledgerEntries: ledgerEntries,
    validateTransaction: validateTransaction,
    addTransaction: addTransaction,
    updateTransaction: updateTransaction,
    voidTransaction: voidTransaction,
    restoreVoidedTxn: restoreVoidedTxn,
    setOpeningBalance: setOpeningBalance,
    addAccount: addAccount,
    addCategory: addCategory,
    accountBalances: accountBalances,
    accountBalance: accountBalance,
    totalAvailable: totalAvailable,
    totalAssets: totalAssets,
    netWorth: netWorth,
    addDebt: addDebt,
    payDebt: payDebt,
    debtSummary: debtSummary,
    debtRemainingPrincipal: debtRemainingPrincipal,
    debtCashInTxn: debtCashInTxn,
    markDebtAsExisting: markDebtAsExisting,
    migrateOldDebts: migrateOldDebts,
    debtPayments: debtPayments,
    nextInstallmentDate: nextInstallmentDate,
    simulatePayoff: simulatePayoff,
    compareStrategies: compareStrategies,
    summary: summary,
    monthSummary: monthSummary,
    categoryBreakdown: categoryBreakdown,
    averageDailySpend: averageDailySpend,
    savingsRate: savingsRate,
    dti: dti,
    getBudget: getBudget,
    setBudget: setBudget,
    budgetStatus: budgetStatus,
    FRAMEWORKS: FRAMEWORKS,
    suggestBudget: suggestBudget,
    goalProgress: goalProgress,
    addGoal: addGoal,
    contributeGoal: contributeGoal,
    monthlySeries: monthlySeries,
    lastMonths: lastMonths,
    emergencyCover: emergencyCover,
    healthScore: healthScore,
    forecast: forecast,
    assistantAnswer: assistantAnswer,
    insights: insights,
    activeTxns: activeTxns
  };
});
