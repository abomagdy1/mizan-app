/* MIZAN — الإعدادات والصحة المالية والمساعد والنسخ الاحتياطي */
(function () {
  'use strict';
  const E = window.MZ.engine;
  const C = window.MZ.core;
  const CH = window.MZ.charts;
  const ICON = C.ICON;

  window.MZ.views.settings = {
    html: function () {
      const s = C.state;
      const info = (window.MZ.store && window.MZ.store.info) ? window.MZ.store.info() : { backend: C.backend, lastWriteAt: null, mirrored: false };
      const plan = s.settings.plan || {};
      const planBits = [];
      if (plan.income) planBits.push('دخل ' + C.fmt(plan.income));
      if (plan.fixed) planBits.push('ثابت ' + C.fmt(plan.fixed));
      const planLine = planBits.length ? planBits.join(' · ') : 'أرصدتك ودخلك وميزانيتك وأهدافك';
      const th = (s.settings.thresholds || [70, 85, 100]);
      const bk = s.settings.lastBackupAt;
      const bkDays = bk ? Math.floor((Date.now() - new Date(bk).getTime()) / 86400000) : null;
      return '<div class="card"' + (bkDays === null || bkDays >= 7 ? ' style="border-color:rgba(245,158,11,.35)"' : '') + '>' +
        '<div class="card-head"><div class="card-title">' + ICON.shield + ' النسخة الاحتياطية</div></div>' +
        '<div class="card-sub">' + (bkDays === null ? 'لسه مفيش نسخة. البيانات كلها على الجهاز ده بس.'
          : bkDays === 0 ? 'آخر نسخة النهارده — تمام.' : 'آخر نسخة من ' + bkDays + ' يوم.') + '</div>' +
        '<div class="row-2" style="margin-top:12px"><button class="btn btn-primary" data-action="go" data-route="backup">اعمل نسخة</button>' +
        '<button class="btn" data-action="go" data-route="backup">استرجاع</button></div></div>' +
        '<div class="card"><div class="card-title" style="margin-bottom:12px">المظهر</div>' +
        '<div class="seg"><button data-action="set-theme" data-id="dark" aria-pressed="' + (s.settings.theme !== 'light') + '">داكن</button>' +
        '<button data-action="set-theme" data-id="light" aria-pressed="' + (s.settings.theme === 'light') + '">فاتح</button></div></div>' +

        '<div class="card"><div class="card-title" style="margin-bottom:12px">حدود تنبيه الميزانية</div>' +
        '<div class="row-2">' +
        '<div class="field"><label for="th1">تنبيه أول %</label><input class="input num" id="th1" type="number" min="10" max="99" value="' + th[0] + '"></div>' +
        '<div class="field"><label for="th2">تنبيه تاني %</label><input class="input num" id="th2" type="number" min="11" max="100" value="' + th[1] + '"></div>' +
        '</div>' +
        '<button class="btn btn-sm btn-block" data-action="save-thresholds">حفظ الحدود</button></div>' +

        '<div class="card"><div class="card-title" style="margin-bottom:12px">صندوق الطوارئ</div>' +
        '<div class="field"><label for="em">عدد شهور التغطية المستهدفة</label>' +
        '<input class="input num" id="em" type="number" min="1" max="24" value="' + (s.settings.emergencyMonths || 3) + '"></div>' +
        '<button class="btn btn-sm btn-block" data-action="save-emergency">حفظ</button></div>' +

        '<div class="card"><div class="card-title" style="margin-bottom:12px">القفل</div>' +
        '<div class="card-sub" style="margin-bottom:12px">' + (s.settings.pinHash ? 'قفل PIN مفعّل. هيتطلب الرقم كل مرة تفتح التطبيق.' : 'مفيش قفل. PIN بيحمي التطبيق لو حد فتح تليفونك.') + '</div>' +
        (s.settings.pinHash
          ? '<button class="btn btn-sm btn-danger btn-block" data-action="pin-remove">إلغاء القفل</button>'
          : '<button class="btn btn-sm btn-primary btn-block" data-action="pin-set">تفعيل قفل PIN</button>') + '</div>' +

        '<div class="card"><div class="card-title" style="margin-bottom:6px">البيانات</div>' +
        '<div class="list-item"><div class="li-icon">' + ICON.target + '</div><div class="li-body"><div class="li-title">إعداد الخطة المالية</div>' +
        '<div class="li-sub">' + planLine + '</div></div><button class="btn btn-sm" data-action="onboarding-edit">تعديل</button></div>' +
        '<div class="list-item"><div class="li-icon">' + ICON.lock + '</div><div class="li-body"><div class="li-title">النسخ الاحتياطي</div>' +
        '<div class="li-sub">نسخة مشفّرة واسترجاع</div></div><button class="btn btn-sm" data-action="go" data-route="backup">فتح</button></div>' +
        '<div class="list-item"><div class="li-icon">' + ICON.trash + '</div><div class="li-body"><div class="li-title">مسح كل البيانات</div>' +
        '<div class="li-sub">امسح كل حاجة وابدأ من جديد — لا يمكن الرجوع</div></div><button class="btn btn-sm btn-danger" data-action="wipe">مسح</button></div>' +
        '</div>' +

        '<div class="card"><div class="card-title" style="margin-bottom:8px">المساعد الخارجي</div>' +
        '<div class="note">مطفي ومقفول. مفيش مزود AI متصل بذاكرة التطبيق، ومفيش أي بيانات بتطلع من جهازك. المساعد الداخلي شغال محلي بالكامل.</div></div>' +

        '<div class="card"><div class="card-title" style="margin-bottom:8px">حالة التخزين</div>' +
        '<div class="card-sub">' +
        (C.backend === 'idb' ? 'التخزين الأساسي: IndexedDB على الجهاز' : C.backend === 'localStorage' ? 'التخزين الأساسي: localStorage على الجهاز (الوضع الاحتياطي)' : 'تحذير: التخزين مؤقت في الذاكرة — البيانات مش هتتحفظ') +
        ' · نسخة مرآة: ' + (info.mirrored ? 'موجودة' : 'مش موجودة') +
        ' · حفظ في الجلسة دي: ' + (info.lastWriteAt ? 'تم' : 'لسه محصلش') +
        '<br>المحفوظ دلوقتي: ' + (s.transactions || []).length + ' حركة · ' + (s.accounts || []).length + ' حساب · ' + (s.debts || []).length + ' دين · ' + (s.goals || []).length + ' هدف' +
        '<br>آخر تعديل على البيانات: ' + (s.updatedAt ? s.updatedAt.slice(0, 16).replace('T', ' ') : '—') +
        '</div></div>';
    },
    mount: function () {}
  };

  window.MZ.views.health = {
    html: function () {
      const s = C.state;
      const hs = E.healthScore(s, C.month);
      return '<div class="card"><div class="ring-wrap">' + CH.ring(hs.score, 96) +
        '<div style="flex:1"><div class="ring-num num">' + hs.score + '<span style="font-size:12px;color:var(--muted)"> / 100</span></div>' +
        '<div class="card-sub">' + C.monthLabel(C.month) + '</div></div></div>' +
        '<div class="note" style="margin-top:14px">' + C.esc(hs.note) + '</div></div>' +
        '<div class="card"><div class="card-title" style="margin-bottom:12px">العوامل</div>' +
        hs.parts.map(function (p) {
          const pct = p.score / p.max;
          return '<div style="margin-bottom:14px"><div class="progress-meta" style="margin:0 0 5px"><span>' + C.esc(p.label) + '</span>' +
            '<span class="num">' + p.score + ' / ' + p.max + '</span></div>' +
            CH.progressBar(pct, pct >= 0.7 ? '' : pct >= 0.4 ? 'watch' : 'over') +
            '<div class="card-sub" style="margin-top:5px">' + C.esc(p.detail) + '</div></div>';
        }).join('') + '</div>' +
        '<div class="card"><div class="card-title" style="margin-bottom:10px">إزاي تحسّنه</div>' +
        hs.advice.map(function (a) { return '<div class="note ok" style="margin-bottom:8px">' + C.esc(a) + '</div>'; }).join('') +
        '<div class="card-sub" style="margin-top:8px">المؤشر ده أداة تعليمية داخل التطبيق، مش تصنيف ائتماني رسمي ولا بيتبعت لأي جهة.</div></div>';
    },
    mount: function () {}
  };

  window.MZ.views.assistant = {
    html: function () {
      const log = C.assistantLog;
      const sugg = ['صرفت كام الشهر ده؟', 'أكتر حاجة بصرف عليها إيه؟', 'الفلوس بتروح فين؟', 'أقدر أوفر كام الشهر الجاي؟', 'إيه أفضل طريقة أسدد بيها ديوني؟', 'هل مصاريفي زادت؟', 'وضعي المالي بعد 6 شهور هيبقى عامل إزاي؟', 'إيه المصروفات اللي أقدر أقللها؟'];
      return '<div class="card"><div class="card-title">المساعد المالي</div>' +
        '<div class="card-sub" style="margin-top:4px">بيجاوب من معاملاتك المسجلة على الجهاز. مفيش أي سؤال بيطلع من التطبيق.</div>' +
        '<div class="chat" id="chat">' +
        (log.length ? log.map(function (m) {
          return '<div class="bubble ' + (m.role === 'me' ? 'me' : 'bot') + '">' + C.esc(m.text) + '</div>';
        }).join('') : '<div class="bubble bot">اسألني أي حاجة عن فلوسك. مثلاً: صرفت كام الشهر ده؟</div>') +
        '</div></div>' +
        '<div class="chips">' + sugg.map(function (q) {
          return '<button class="chip" data-action="ask" data-id="' + C.esc(q) + '">' + C.esc(q) + '</button>';
        }).join('') + '</div>' +
        '<div class="chat-input"><input class="input" id="ask-input" type="text" placeholder="اكتب سؤالك…" aria-label="سؤال للمساعد">' +
        '<button class="btn btn-primary" data-action="ask-send" aria-label="إرسال">' + ICON.send + '</button></div>';
    },
    mount: function () {
      const inp = document.getElementById('ask-input');
      if (inp) {
        inp.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); window.MZ.forms.actions['ask-send'](); }
        });
        if (C.assistantLog.length) {
          const chat = document.getElementById('chat');
          if (chat) chat.scrollTop = chat.scrollHeight;
        }
      }
    }
  };

  window.MZ.views.backup = {
    html: function () {
      const s = C.state;
      return '<div class="card"><div class="card-title">نسخة احتياطية مشفّرة</div>' +
        '<div class="card-sub" style="margin-top:6px">ملف واحد فيه كل بياناتك، مشفّر بـ AES-GCM-256 ومفتاح مشتق من كلمة سر بـ PBKDF2. من غير كلمة السر الملف مش مقروء.</div>' +
        '<div class="field" style="margin-top:14px"><label for="bk-pass">كلمة سر النسخة (6 حروف على الأقل)</label>' +
        '<input class="input" id="bk-pass" type="password" autocomplete="new-password" placeholder="••••••"></div>' +
        '<div class="field"><label for="bk-pass2">تأكيد كلمة السر</label><input class="input" id="bk-pass2" type="password" autocomplete="new-password"></div>' +
        '<button class="btn btn-primary btn-block" data-action="backup-create">' + ICON.download + ' تنزيل نسخة مشفّرة</button>' +
        (s.settings.lastBackupAt ? '<div class="card-sub" style="margin-top:8px">آخر نسخة: ' + C.dayLabel(s.settings.lastBackupAt.slice(0, 10)) + '</div>' : '') +
        '</div>' +
        '<div class="card"><div class="card-title">استرجاع</div>' +
        '<div class="card-sub" style="margin-top:6px">اختار ملف النسخة وكلمة السر. الاسترجاع بيستبدل البيانات الحالية بالكامل.</div>' +
        '<div class="field" style="margin-top:14px"><label for="rs-file">ملف النسخة</label><input class="input" id="rs-file" type="file" accept=".mizan,.json,application/json"></div>' +
        '<div class="field"><label for="rs-pass">كلمة السر</label><input class="input" id="rs-pass" type="password"></div>' +
        '<button class="btn btn-block" data-action="backup-restore">' + ICON.upload + ' استرجاع النسخة</button></div>' +
        '<div class="card"><div class="card-title">تصدير مقروء</div>' +
        '<div class="card-sub" style="margin-top:6px">ملف JSON بدون تشفير — خليه في مكان آمن، فيه كل بياناتك.</div>' +
        '<button class="btn btn-block" style="margin-top:12px" data-action="export-json">' + ICON.download + ' تصدير JSON</button></div>';
    },
    mount: function () {}
  };

  window.MZ.views.about = {
    html: function () {
      const s = C.state;
      return '<div class="card"><div class="card-title">ميزان 1.0</div>' +
        '<div class="card-sub" style="margin-top:6px">تطبيق ويب مثبّت على الشاشة الرئيسية، يشتغل أوفلاين، وكل بياناتك محفوظة على جهازك.</div>' +
        '<div class="list" style="margin-top:12px">' +
        ['محرك حسابات بقواعد المحاسبة العشرة، والمبالغ بالقرش بدون كسور عائمة',
          'قاعدة بيانات محلية مع حفظ تلقائي',
          'داشبورد ومعاملات وميزانية وتحليلات بالعربي RTL',
          'ديون وتقسيط مع مقارنة أفالانش وسنوبول',
          'أهداف ومدخرات وصندوق طوارئ',
          'مؤشر صحة مالية بعوامله وشرحه',
          'مساعد محلي بيجاوب من بياناتك',
          'نسخ احتياطي مشفّر واسترجاع'
        ].map(function (x) { return '<div class="list-item"><div class="li-icon" style="background:var(--accent-soft);color:var(--accent)">✓</div><div class="li-body"><div class="li-title" style="font-weight:500">' + x + '</div></div></div>'; }).join('') +
        '</div></div>' +
        '<div class="card"><div class="card-title">حدود معروفة</div>' +
        '<div class="card-sub" style="margin-top:6px">التطبيق مش بيبعت أي بيانات لأي سيرفر. مفيش ربط بنكي تلقائي — كل حركة بتتسجل يدوي. مفيش إشعارات نظام مجدولة من غير إذن المتصفح، والتنبيهات بتظهر جوه التطبيق.</div></div>' +
        '<div class="card"><div class="card-title">الأرقام</div>' +
        '<div class="grid-2" style="margin-top:10px">' +
        '<div class="tile"><div class="k">معاملات</div><div class="v num">' + s.transactions.filter(function (t) { return !t.voided; }).length + '</div></div>' +
        '<div class="tile"><div class="k">حسابات</div><div class="v num">' + s.accounts.length + '</div></div>' +
        '<div class="tile"><div class="k">ديون</div><div class="v num">' + s.debts.length + '</div></div>' +
        '<div class="tile"><div class="k">قيود تدقيق</div><div class="v num">' + s.audit.length + '</div></div>' +
        '</div></div>';
    },
    mount: function () {}
  };

  window.MZ.views.audit = {
    html: function () {
      const r = E.auditLedger(C.state);
      const badge = function (st) {
        return st === 'pass'
          ? '<span style="font-size:10.5px;font-weight:700;color:var(--pos);background:rgba(52,211,153,.14);padding:2px 8px;border-radius:999px">سليم</span>'
          : '<span style="font-size:10.5px;font-weight:700;color:var(--neg);background:rgba(248,113,113,.16);padding:2px 8px;border-radius:999px">مشكلة</span>';
      };
      return '<div class="card"><div class="card-head"><div class="card-title">تدقيق المحاسبة</div>' +
        '<div class="card-sub">' + (r.failed ? r.failed + ' مشكلة' : 'كله سليم') + '</div></div>' +
        '<div class="note ' + (r.failed ? 'bad' : 'ok') + '">' +
        (r.failed ? 'فيه ' + r.failed + ' فحص فاشل. الأرقام اللي تحت بتوضح الفرق بالظبط.' : 'كل الفحوصات ناجحة على بياناتك الحقيقية.') +
        '</div>' +
        '<div class="card-sub" style="margin-top:10px">الفحص بيتعاد في كل مرة تفتح الصفحة، على بياناتك انت — مش نتيجة محفوظة.</div></div>' +
        '<div class="card">' + r.checks.map(function (c) {
          return '<div style="padding:11px 0;border-bottom:1px solid var(--line)">' +
            '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center">' +
            '<div style="font-size:13px;font-weight:600;flex:1">' + C.esc(c.label) + '</div>' + badge(c.status) + '</div>' +
            '<div class="card-sub" style="margin-top:4px">' + C.esc(c.detail) + '</div></div>';
        }).join('') + '</div>';
    },
    mount: function () {}
  };
})();
