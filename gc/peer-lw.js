// 竞品页通用的「多层联动」交互图：几层图共用一条时间轴，一起缩放、拖动，悬停出浮动卡片。
// 依赖页面全局的 LightweightCharts（v4）；没有时调用方退回原来的 SVG。
export const LWC = typeof window !== 'undefined' ? window.LightweightCharts : null;
export const ymd = t => t == null ? null : typeof t === 'string' ? t : typeof t === 'object'
  ? t.year + '-' + String(t.month).padStart(2, '0') + '-' + String(t.day).padStart(2, '0')
  : new Date(t * 1000).toISOString().slice(0, 10);
export const month = d => d.slice(0, 7);
export const touchMode = () => matchMedia('(hover: none), (pointer: coarse)').matches;

// Touch users need to move a finger away and still see the selected month.
// Dock below all linked panes so switching panes does not move any chart.
export function dockTip(tip, lastPane, clear) {
  if (lastPane.nextElementSibling !== tip) lastPane.after(tip);
  tip.classList.add('tap-readout');
  const close = document.createElement('button');
  close.type = 'button'; close.className = 'tip-close'; close.textContent = '×';
  close.setAttribute('aria-label', '关闭当月读数');
  close.onclick = () => { tip.hidden = true; clear(); };
  tip.querySelector('.tt-h').append(close);
  tip.hidden = false;
}

// Series in one chart share the same dates. Give keyboard users one stop per
// chart group, with the same values and actions as the pointer readout.
export function chartKeys(box, chart, title, getDates, inspect, dismiss, choose) {
  box.tabIndex = 0;
  box.setAttribute('aria-label', title + '，左右方向键逐期查看' + (choose ? '，回车选中' : '') + '，Esc 关闭');
  let at = null;
  const clear = () => { if (at !== null) dismiss(); at = null; };
  box.addEventListener('blur', clear);
  box.addEventListener('pointerdown', clear);
  box.addEventListener('keydown', e => {
    if (e.target !== box) return;
    if (e.key === 'Escape') { clear(); return; }
    const select = choose && e.key === 'Enter' && at !== null;
    if (!select && !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const dates = getDates(), end = dates.length - 1;
    if (end < 0) return;
    if (!select) {
      const back = e.key === 'ArrowLeft';
      at = e.key === 'Home' ? 0 : e.key === 'End' ? end :
        Math.max(0, Math.min(end, (at ?? (back ? end + 1 : -1)) + (back ? -1 : 1)));
    }
    const time = dates[at], scale = chart.timeScale(), range = scale.getVisibleLogicalRange();
    if (!range || at < range.from || at > range.to) scale.fitContent();
    const point = {x: scale.timeToCoordinate(time) ?? 0, y: box.clientHeight / 2};
    if (select) choose({time, point}); else inspect({time, point});
  });
}

export function theme(el) {
  const cs = getComputedStyle(el), v = (n, f) => cs.getPropertyValue(n).trim() || f;
  return { ink: v('--ink', '#222'), mut: v('--mut', '#777'), line: v('--line', '#e5e5e5'), paper: v('--paper', '#fff'),
    green: v('--green', '#0a7'), red: v('--red', '#d44'), warn: v('--warn', '#c90'), tint: v('--tint', '#0a72') };
}

// panes: [{h, label?, hint?}]，返回 {charts, boxes, tip, setTimes, fit, show, hide, screenshot}
export function lwStack(host, panes, { onMove, onClick, onLeave } = {}) {
  host.replaceChildren(); host.classList.add('lw-stack'); host.style.position = 'relative';
  const T = theme(host), narrow = host.clientWidth < 560;
  const boxes = [], charts = [], axes = [];
  for (const p of panes) {
    if (p.label) {
      const h = document.createElement('div'); h.className = 'lw-pane-h';
      h.innerHTML = '<b></b><small></small>'; h.firstChild.textContent = p.label; h.lastChild.textContent = p.hint || '';
      host.append(h);
    }
    const box = document.createElement('div'); box.className = 'lw'; box.style.height = p.h + 'px'; host.append(box); boxes.push(box);
    const c = LWC.createChart(box, {
      autoSize: true,
      layout: { attributionLogo: false, background: { type: 'solid', color: 'transparent' }, textColor: T.mut, fontSize: 11, fontFamily: '-apple-system,"PingFang SC",sans-serif' },
      grid: { vertLines: { visible: false }, horzLines: { color: T.line } },
      rightPriceScale: { borderVisible: false, minimumWidth: narrow ? 52 : 64, scaleMargins: { top: .1, bottom: .08 } },
      timeScale: { borderColor: T.line, fixLeftEdge: true, fixRightEdge: true, rightOffset: 0, minBarSpacing: .5, visible: p === panes.at(-1) },
      crosshair: { mode: 0, vertLine: { color: T.mut, style: 3, width: 1, labelBackgroundColor: T.mut }, horzLine: { visible: false, labelVisible: false } },
      localization: { locale: 'zh-CN', dateFormat: 'yyyy-MM' },
      handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: { time: true, price: false }, axisDoubleClickReset: true },
    });
    // 每层都挂一条看不见的“时间轴”线，让所有层的时间点完全一致，左右才能对齐
    axes.push(c.addLineSeries({ lineVisible: false, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false, priceScaleId: 'axis' }));
    c.priceScale('axis').applyOptions({ visible: false });
    charts.push(c);
    box.addEventListener('wheel', e => {
      if (!e.ctrlKey && !e.metaKey) return; e.preventDefault();
      const ts = c.timeScale(), r = ts.getVisibleLogicalRange(); if (!r) return;
      const mid = ts.coordinateToLogical(e.clientX - box.getBoundingClientRect().left) ?? (r.from + r.to) / 2;
      const f = Math.exp(Math.max(-1, Math.min(1, e.deltaY / 120)) * .18);
      ts.setVisibleLogicalRange({ from: mid - (mid - r.from) * f, to: mid + (r.to - mid) * f });
    }, { passive: false });
    box.addEventListener('dblclick', () => fit());
    box.addEventListener('mouseleave', () => { if (!touchMode()) { tip.hidden = true; onLeave?.(); } });
  }
  const tip = document.createElement('div'); tip.className = 'lw-tip'; tip.hidden = true; host.append(tip);
  let lock = false, dates = [];
  const clear = () => { tip.hidden = true; onLeave?.(); charts.forEach(o => o.clearCrosshairPosition()); };
  charts.forEach((c, i) => {
    c.timeScale().subscribeVisibleLogicalRangeChange(r => {
      if (lock || !r) return; lock = true; charts.forEach((o, j) => j !== i && o.timeScale().setVisibleLogicalRange(r)); lock = false;
    });
    const read = (p, tapped, keyboard = false) => {
      const t = ymd(p.time);
      if (lock) return;
      lock = true;
      try {
        charts.forEach((o, j) => { if (j === i && !tapped && !keyboard) return; if (t) o.setCrosshairPosition(0, p.time, axes[j]); else o.clearCrosshairPosition(); });
      } finally { lock = false; }
      if (!t || !p.point) { tip.hidden = true; onLeave?.(); return; }
      const html = onMove && onMove(t, i);
      if (!html) { tip.hidden = true; return; }
      tip.innerHTML = html; tip.hidden = false;
      if (tapped) return dockTip(tip, boxes.at(-1), clear);
      tip.classList.remove('tap-readout');
      const box = boxes[i], x = box.offsetLeft + p.point.x, w = tip.offsetWidth, hw = host.clientWidth;
      tip.style.left = Math.max(4, Math.min(hw - w - 4, p.point.x > box.clientWidth / 2 ? x - w - 14 : x + 14)) + 'px';
      tip.style.top = (boxes[0].offsetTop + 4) + 'px';
    };
    if (i === 0) chartKeys(boxes[0], c, '案例价格、回撤与持仓', () => dates,
      p => read(p, false, true), clear, onClick && (p => onClick(ymd(p.time), i)));
    c.subscribeCrosshairMove(p => { if (!touchMode()) read(p, false); });
    c.subscribeClick(p => {
      const t = ymd(p.time);
      if (t && onClick) onClick(t, i, p.hoveredObjectId);
      if (touchMode()) read(p, true);
    });
  });
  zoomBar(boxes[0], charts);
  function setTimes(times) { dates = times; axes.forEach(a => a.setData(times.map(time => ({ time, value: 0 })))); }
  function fit() { charts.forEach(c => c.timeScale().fitContent()); }
  // 把几层拼成一张 PNG（标题由调用方给）
  async function screenshot(title, sub) {
    const shots = charts.map(c => c.takeScreenshot()), pad = 24, head = sub ? 64 : 44, w = Math.max(...shots.map(s => s.width));
    const H = head + shots.reduce((a, s) => a + s.height + 8, 0) + pad;
    const cv = document.createElement('canvas'); cv.width = w + pad * 2; cv.height = H;
    const g = cv.getContext('2d'); g.fillStyle = T.paper; g.fillRect(0, 0, cv.width, H);
    g.fillStyle = T.ink; g.font = '600 20px -apple-system,"PingFang SC",sans-serif'; g.fillText(title, pad, 32);
    if (sub) { g.fillStyle = T.mut; g.font = '13px -apple-system,"PingFang SC",sans-serif'; g.fillText(sub, pad, 54); }
    let y = head; for (const s of shots) { g.drawImage(s, pad, y); y += s.height + 8; }
    return new Promise((ok, fail) => cv.toBlob(b => b ? ok(b) : fail(new Error('png'))));
  }
  return { charts, boxes, tip, setTimes, fit, clear, screenshot, theme: T };
}

// 图左上角的缩放按钮：缩小 / 放大 / 复位（第一张图带动其他联动图）
const ICON = { out: '<path d="M5 12h14"/>', in: '<path d="M5 12h14"/><path d="M12 5v14"/>', fit: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>' };
export function zoomBar(el, charts) {
  const box = document.createElement('div'); box.className = 'lw-zoom'; box.setAttribute('aria-label', '缩放');
  box.innerHTML = [['1.6', 'out', '缩小'], ['0.6', 'in', '放大'], ['fit', 'fit', '复位（双击图表也可以）']].map(([z, i, t]) =>
    '<button type="button" data-z="' + z + '" title="' + t + '" aria-label="' + t + '"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICON[i] + '</svg></button>').join('');
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.z === 'fit') return charts.forEach(c => c.timeScale().fitContent());
    const ts = charts[0].timeScale(), r = ts.getVisibleLogicalRange(); if (!r) return;
    const c = (r.from + r.to) / 2, h = Math.max(3, (r.to - r.from) / 2 * +b.dataset.z);
    ts.setVisibleLogicalRange({ from: c - h, to: c + h });
  };
  el.style.position = 'relative'; el.append(box); return box;
}

// 浮动卡片里的小表
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function tipHtml(head, sub, rows, foot) {
  return '<div class="tt-h">' + esc(head) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>'
    + (rows.length ? '<table>' + rows.map(([k, v, cls, dot]) => '<tr><td>' + (dot ? '<i style="background:' + dot + '"></i>' : '') + esc(k) + '</td><td class="' + (cls || '') + '">' + v + '</td></tr>').join('') + '</table>' : '')
    + (foot ? '<div class="tt-ev">' + foot + '</div>' : '');
}
