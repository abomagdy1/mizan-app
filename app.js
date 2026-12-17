/* MIZAN — النواة: الحالة، التوجيه، الواجهة العامة */
(function () {
  'use strict';
  const E = window.MZ.engine;
  const S = window.MZ.store;
  window.MZ.ui = window.MZ.ui || {};
  window.MZ.views = window.MZ.views || {};
  window.MZ.forms = window.MZ.forms || {};

  const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  const ICON = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.6V20a1 1 0 0 0 1 1h4v-6.4h4V21h4a1 1 0 0 0 1-1V9.6"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.6" cy="6" r="1.1" fill="currentColor" stroke="none"/><circle cx="3.6" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="3.6" cy="18" r="1.1" fill="currentColor" stroke="none"/></svg>',
    pie: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M12 3v9h9A9 9 0 0 0 12 3z"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20V11M10 20V5M16 20v-6M22 20H2"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>',
    right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 9.5h17M8 3.5v3M16 3.5v3"/><circle cx="8.5" cy="13.5" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="13.5" r="1" fill="currentColor" stroke="none"/><circle cx="15.5" cy="13.5" r="1" fill="currentColor" stroke="none"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2 2 2 0 1 1-4 0 1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15a2 2 0 1 1 0-4 1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 4a2 2 0 1 1 4 0 1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 11a2 2 0 1 1 0 4 1.7 1.7 0 0 0-1.6 0z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.9 13h9.2l.9-13"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
    transfer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 7.5h16a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 7.5 5.5 4h12L20 7.5"/><circle cx="17" cy="13.5" r="1.2" fill="currentColor" stroke="none"/></svg>',
    debt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 7h18M3 12h18M3 17h11"/></svg>',
    target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>',
    repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3l7 3v6c0 4.5-3 7.7-7 9-4-1.3-7-4.5-7-9V6z"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7.5 11l4.5 4.5L16.5 11M4 19h16"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V9M7.5 13.5 12 9l4.5 4.5M4 5h16"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 10 17l9-10"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="4.5" y="10" width="15" height="10" rx="2.4"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 12l16-8-6 16-3-6z"/></svg>'
  };

  const core = {
    E: E,
    S: S,
    ICON: ICON,
    AR_MONTHS: AR_MONTHS,
    state: null,
    month: E.monthKey(E.todayISO()),
    route: 'home',
    filters: { type: 'all', q: '' },
    assistantLog: [],
    anaMonths: 6,
    backend: 'memory',
    locked: false,
    _introOpen: false,
    INTRO_KEY: 'mizan.intro.v1',
    seenIntro: function () { try { return localStorage.getItem('mizan.intro.v1') === '1'; } catch (e) { return false; } },
    markIntro: function () { try { localStorage.setItem('mizan.intro.v1', '1'); } catch (e) {} },
    clearIntro: function () { try { localStorage.removeItem('mizan.intro.v1'); } catch (e) {} },
    dismissIntro: function () {
      core._introOpen = false;
      core.markIntro();
      const st = E.clone(core.state);
      st.settings.onboarded = true;
      core.commit(st);
    },

    esc: function (s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
      });
    },
    fmt: function (m, opts) { return E.fmtMoney(m || 0, opts); },
    bare: function (m) { return E.fmtMoney(m || 0, { bare: true }); },
    plain: function (m) { const n = (m || 0) / 100; return Number.isInteger(n) ? String(n) : n.toFixed(2); },
    monthLabel: function (m) {
      const p = String(m).split('-');
      return AR_MONTHS[Number(p[1]) - 1] + ' ' + p[0];
    },
    monthShort: function (m) {
      const p = String(m).split('-');
      return AR_MONTHS[Number(p[1]) - 1].slice(0, 4);
    },
    dayLabel: function (d) {
      const today = E.todayISO();
      if (d === today) return 'النهارده';
      const y = new Date(Date.now() - 86400000);
      if (d === E.todayISO(y)) return 'أمس';
      const p = d.split('-');
      const dt = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
      return AR_DAYS[dt.getDay()] + ' ' + Number(p[2]) + ' ' + AR_MONTHS[Number(p[1]) - 1];
    },
    catName: function (id) {
      const c = (core.state.categories || []).filter(function (x) { return x.id === id; })[0];
      return c ? c.name : 'بدون تصنيف';
    },
    accName: function (id) {
      const a = (core.state.accounts || []).filter(function (x) { return x.id === id; })[0];
      return a ? a.name : '—';
    },
    accType: function (t) {
      return ({ cash: 'كاش', bank: 'بنك', wallet: 'محفظة', savings: 'مدخرات', custom: 'حساب' })[t] || 'حساب';
    },
    debtType: function (t) {
      return ({ personal: 'دين شخصي', bank: 'قرض بنكي', card: 'كارت ائتمان', installment: 'تقسيط', other: 'التزام آخر' })[t] || 'التزام';
    },
    toast: function (msg, kind) {
      const t = document.getElementById('toast');
      t.textContent = msg;
      t.className = 'toast show' + (kind === 'bad' ? ' bad' : '');
      const fab = document.getElementById('fab');
      if (fab) fab.style.opacity = '0';
      clearTimeout(core._toastT);
      core._toastT = setTimeout(function () {
        t.className = 'toast';
        if (fab) fab.style.opacity = '';
      }, 3200);
    },
    commit: function (newState, msg, kind) {
      core.state = E.ensureShape(newState);
      S.save(core.state);
      if (msg) core.toast(msg, kind);
      core.render();
    },
    go: function (route) {
      core.route = route;
      if (location.hash !== '#/' + route) location.hash = '#/' + route;
      core.render();
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    download: function (filename, text, mime) {
      const blob = new Blob([text], { type: mime || 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
    },
    openSheet: function (html, onMount) {
      const sheet = document.getElementById('sheet');
      const bd = document.getElementById('backdrop');
      sheet.innerHTML = '<div class="sheet-handle"></div>' + html;
      bd.classList.add('open');
      sheet.classList.add('open');
      core._sheetOpen = true;
      if (onMount) onMount(sheet);
      const first = sheet.querySelector('input,select,textarea,button');
      if (first && first.tagName === 'INPUT') setTimeout(function () { first.focus(); }, 260);
    },
    closeSheet: function () {
      document.getElementById('sheet').classList.remove('open');
      document.getElementById('backdrop').classList.remove('open');
      core._sheetOpen = false;
    },
    render: function () {
      const view = document.getElementById('view');
      const fn = window.MZ.views[core.route] || window.MZ.views.home;
      view.innerHTML = fn.html();
      if (fn.mount) fn.mount();
      core.renderChrome();
    },
    renderChrome: function () {
      const header = document.getElementById('header');
      const isSub = ['accounts', 'debts', 'goals', 'recurring', 'settings', 'health', 'assistant', 'backup', 'about', 'audit'].indexOf(core.route) !== -1;
      header.innerHTML =
        '<div class="brand">' +
          (isSub
            ? '<button class="icon-btn" data-action="back" aria-label="رجوع">' + ICON.back + '</button>'
            : '<div class="brand-mark">' + '<svg viewBox="0 0 24 24" fill="none" stroke="#04231d" stroke-width="2" stroke-linecap="round"><path d="M12 4v3M5 7h14M7 7l-3 6h6zM17 7l-3 6h6zM12 7v10M8 20h8"/></svg>' + '</div>') +
          '<div><div class="brand-name">' + (isSub ? core.subTitle() : 'ميزان') + '</div>' +
          '<div class="brand-sub">' + (isSub ? 'MIZAN' : 'فلوسك تحت السيطرة') + '</div></div>' +
        '</div>' +
        '<button class="icon-btn" data-action="go" data-route="settings" aria-label="الإعدادات">' + ICON.gear + '</button>';

      const nav = document.getElementById('nav');
      const items = [['home', 'الرئيسية', ICON.home], ['journal', 'يومياتي', ICON.calendar], ['txns', 'المعاملات', ICON.list], ['budget', 'الميزانية', ICON.pie], ['analytics', 'التحليلات', ICON.chart], ['more', 'المزيد', ICON.more]];
      nav.innerHTML = items.map(function (it) {
        const active = core.route === it[0] || (it[0] === 'more' && isSub);
        return '<button class="nav-item" data-action="go" data-route="' + it[0] + '"' + (active ? ' aria-current="page"' : '') + '>' +
          it[2] + '<span>' + it[1] + '</span></button>';
      }).join('');

      const fab = document.getElementById('fab');
      fab.innerHTML = ICON.plus;
      const noFab = ['assistant', 'settings', 'backup', 'about', 'health', 'analytics', 'journal'].indexOf(core.route) !== -1;
      fab.style.display = noFab ? 'none' : 'grid';
    },
    subTitle: function () {
      return ({
        accounts: 'الحسابات', debts: 'الديون', goals: 'الأهداف', recurring: 'المتكررة', journal: 'يومياتي المالية',
        settings: 'الإعدادات', health: 'الصحة المالية', assistant: 'المساعد', backup: 'النسخ الاحتياطي', about: 'عن ميزان', audit: 'تدقيق المحاسبة'
      })[core.route] || 'ميزان';
    },
    monthBar: function (opts) {
      opts = opts || {};
      const cur = core.month;
      const isNow = cur === E.monthKey(E.todayISO());
      return '<div class="month-bar">' +
        '<button class="mb-btn" data-action="month" data-dir="-1" aria-label="الشهر السابق">' + ICON.right + '</button>' +
        '<div class="mb-label">' + core.monthLabel(cur) + (isNow ? '<span class="mb-now"> · الشهر الحالي</span>' : '') + '</div>' +
        '<button class="mb-btn" data-action="month" data-dir="1" aria-label="الشهر التالي"' + (isNow ? ' disabled' : '') + '>' + ICON.left + '</button>' +
        '</div>';
    },
    emptyState: function (icon, title, sub, actionHtml) {
      return '<div class="empty"><div class="em-ico">' + icon + '</div><div>' + core.esc(title) + '</div>' +
        (sub ? '<div style="font-size:12px;margin-top:4px">' + core.esc(sub) + '</div>' : '') +
        (actionHtml ? '<div style="margin-top:14px">' + actionHtml + '</div>' : '') + '</div>';
    }
  };

  window.MZ.core = core;

  /* ---------------- الأحداث ---------------- */
  document.addEventListener('click', function (ev) {
    const target = ev.target.closest('[data-action]');
    if (!target) return;
    const action = target.getAttribute('data-action');
    const id = target.getAttribute('data-id');
    const route = target.getAttribute('data-route');
    const handler = window.MZ.forms.actions[action];
    if (handler) {
      ev.preventDefault();
      handler(target, id);
    } else if (action === 'go' && route) {
      ev.preventDefault();
      core.go(route);
    }
  });

  document.getElementById('backdrop').addEventListener('click', function () {
    if (core._introOpen) { core.dismissIntro(); }
    core.closeSheet();
  });

  window.addEventListener('hashchange', function () {
    const r = (location.hash || '').replace('#/', '');
    if (r && r !== core.route && window.MZ.views[r]) {
      core.closeSheet();
      core.route = r;
      core.render();
    }
  });

  /* ---------------- الإقلاع ---------------- */
  async function boot() {
    const res = await S.init();
    core.backend = res.backend;
    let st = res.state;
    if (!st) st = E.emptyState();
    st = E.ensureShape(st);
    // ترحيل تلقائي عند الفتح: تصحيح الديون القديمة اللي كانت بتزوّد الرصيد
    let migrated = null;
    try {
      const mig = E.migrateOldDebts(st);
      if (mig.changes && mig.changes.length) { st = mig.state; migrated = mig.changes; S.saveNow(st).catch(function () {}); }
    } catch (e) { /* الترحيل ميفشّلش فتح التطبيق */ }
    core.state = st;
    document.documentElement.setAttribute('data-theme', st.settings.theme || 'dark');
    const r = (location.hash || '').replace('#/', '');
    if (r && window.MZ.views[r]) core.route = r;
    if (st.settings.pinHash) {
      core.locked = true;
      window.MZ.forms.showLock();
    }
    core.render();
    if (!st.settings.onboarded && !core.seenIntro()) window.MZ.forms.onboarding();
    if (res.recovered) {
      core.toast('رجّعت بياناتك المحفوظة (' + (st.transactions || []).length + ' حركة)');
    }
    if (migrated && migrated.length) {
      const first = migrated[0];
      setTimeout(function () {
        core.toast('اتصلح حساب ' + (migrated.length === 1 ? ('دين «' + first.name + '»') : (migrated.length + ' ديون قديمة')) +
          ': اتشالت حركة استلام ' + E.fmtMoney(first.amount) + ' من الرصيد');
      }, 900);
      core.migrationNotice = migrated;
    }
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  }

  window.MZ.boot = boot;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
