/* MIZAN — رسوم SVG بدون مكتبات */
(function () {
  'use strict';
  const E = window.MZ.engine;
  const PALETTE = ['#20B99A', '#38BDF8', '#A78BFA', '#FBBF24', '#F87171', '#34D399', '#F472B6', '#94A3B8', '#60A5FA', '#FB923C'];
  const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  function shortMonth(m) {
    const p = String(m).split('-');
    return AR_MONTHS[Number(p[1]) - 1].slice(0, 4);
  }

  function niceMax(v) {
    if (v <= 0) return 100;
    const mag = Math.pow(10, Math.floor(Math.log10(v)));
    const n = Math.ceil(v / mag);
    return n * mag;
  }

  function barChart(series) {
    const W = 320, H = 132, padB = 20, padT = 10;
    const max = niceMax(Math.max.apply(null, series.map(function (s) { return Math.max(s.income, s.expenses); }).concat([1])));
    const n = series.length || 1;
    const slot = W / n;
    const bw = Math.min(13, slot / 3.2);
    let bars = '';
    series.forEach(function (s, i) {
      const cx = slot * i + slot / 2;
      const hIn = Math.max(2, (s.income / max) * (H - padB - padT));
      const hEx = Math.max(2, (s.expenses / max) * (H - padB - padT));
      bars += '<rect x="' + (cx - bw - 2) + '" y="' + (H - padB - hIn) + '" width="' + bw + '" height="' + hIn + '" rx="3" fill="var(--accent)" opacity="0.92"/>';
      bars += '<rect x="' + (cx + 2) + '" y="' + (H - padB - hEx) + '" width="' + bw + '" height="' + hEx + '" rx="3" fill="var(--neg)" opacity="0.85"/>';
      bars += '<text x="' + cx + '" y="' + (H - 5) + '" text-anchor="middle" font-size="8.5" fill="var(--muted)">' + shortMonth(s.month) + '</text>';
    });
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="مقارنة الدخل والمصروف">' + bars + '</svg>';
  }

  function donut(items, centerLabel, centerValue) {
    const total = items.reduce(function (s, i) { return s + Math.abs(i.amount); }, 0);
    const size = 150, r = 54, cx = size / 2, cy = size / 2, circ = 2 * Math.PI * r;
    let off = 0;
    let arcs = '';
    if (!total) {
      arcs = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="var(--elev)" stroke-width="16"/>';
    } else {
      items.forEach(function (it, i) {
        const frac = Math.abs(it.amount) / total;
        const len = frac * circ;
        arcs += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + (it.color || PALETTE[i % PALETTE.length]) +
          '" stroke-width="16" stroke-dasharray="' + len + ' ' + (circ - len) + '" stroke-dashoffset="' + (-off) +
          '" transform="rotate(-90 ' + cx + ' ' + cy + ')" stroke-linecap="butt"/>';
        off += len;
      });
    }
    return '<svg class="chart" viewBox="0 0 ' + size + ' ' + size + '" style="max-width:150px;margin:0 auto" role="img" aria-label="توزيع">' + arcs +
      '<text x="' + cx + '" y="' + (cy - 2) + '" text-anchor="middle" font-size="11" fill="var(--muted)">' + (centerLabel || '') + '</text>' +
      '<text x="' + cx + '" y="' + (cy + 15) + '" text-anchor="middle" font-size="13" font-weight="800" fill="var(--text)">' + (centerValue || '') + '</text>' +
      '</svg>';
  }

  function lineChart(series, key, opts) {
    opts = opts || {};
    const W = 320, H = 110, padT = 12, padB = 18;
    const vals = series.map(function (s) { return s[key]; });
    const max = Math.max.apply(null, vals.concat([1]));
    const min = Math.min.apply(null, vals.concat([0]));
    const span = (max - min) || 1;
    const n = series.length;
    const pts = series.map(function (s, i) {
      const x = n === 1 ? W / 2 : (i / (n - 1)) * (W - 20) + 10;
      const y = padT + (1 - ((s[key] - min) / span)) * (H - padT - padB);
      return [x, y];
    });
    const path = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    const area = path + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + (H - padB) + ' L' + pts[0][0].toFixed(1) + ' ' + (H - padB) + ' Z';
    let dots = pts.map(function (p, i) {
      return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3" fill="' + (opts.color || 'var(--accent)') + '"/>' +
        '<text x="' + p[0].toFixed(1) + '" y="' + (H - 4) + '" text-anchor="middle" font-size="8" fill="var(--muted)">' + shortMonth(series[i].month) + '</text>';
    }).join('');
    const gid = 'g' + Math.random().toString(36).slice(2, 7);
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + (opts.label || '') + '">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="' + (opts.color || '#20B99A') + '" stop-opacity="0.32"/>' +
      '<stop offset="100%" stop-color="' + (opts.color || '#20B99A') + '" stop-opacity="0"/></linearGradient></defs>' +
      '<path d="' + area + '" fill="url(#' + gid + ')"/>' +
      '<path d="' + path + '" fill="none" stroke="' + (opts.color || 'var(--accent)') + '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>' +
      dots + '</svg>';
  }

  function ring(score, size) {
    const s = size || 84;
    const r = 34, c = 2 * Math.PI * r;
    const pct = Math.max(0, Math.min(1, (score || 0) / 100));
    const color = score >= 75 ? 'var(--pos)' : score >= 50 ? 'var(--warn)' : 'var(--neg)';
    return '<svg class="ring" viewBox="0 0 84 84" width="' + s + '" height="' + s + '" role="img" aria-label="مؤشر الصحة المالية ' + score + ' من 100">' +
      '<circle cx="42" cy="42" r="' + r + '" fill="none" stroke="var(--elev)" stroke-width="8"/>' +
      '<circle cx="42" cy="42" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + c + '" stroke-dashoffset="' + (c * (1 - pct)) + '" transform="rotate(-90 42 42)"/>' +
      '<text x="42" y="48" text-anchor="middle" font-size="21" font-weight="800" fill="var(--text)">' + Math.round(score || 0) + '</text>' +
      '</svg>';
  }

  function progressBar(pct, level) {
    const p = Math.max(0, Math.min(1, pct || 0));
    return '<div class="progress ' + (level || '') + '"><i style="width:' + (p * 100).toFixed(1) + '%"></i></div>';
  }

  window.MZ.charts = {
    barChart: barChart,
    donut: donut,
    lineChart: lineChart,
    ring: ring,
    progressBar: progressBar,
    PALETTE: PALETTE
  };
})();
