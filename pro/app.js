/* 衡策 Pro · 多资产看板
 * 市场概览：四个核心标的的行情、基本面与相关性
 * 组合配置：自由配比 → 回测 → 年化收益 / 回撤走势 + 基准对比
 */
(() => {
'use strict';
const LW = window.LightweightCharts;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ------------------------------------------------------------------ meta */
const CORE = ['btc', 'gold', 'csi500', 'sse50', 'sp'];
const META = {
  btc:    { name: '比特币',      code: 'BTC-USD',   ccy: 'USD', color: '#f7931a', icon: '₿',   group: '加密资产' },
  gold:   { name: '黄金',        code: 'COMEX GC',  ccy: 'USD', color: '#eab308', icon: 'Au',  group: '大宗商品' },
  csi:    { name: '沪深300',     code: '000300.SH', ccy: 'CNY', color: '#a78bfa', icon: '300', group: 'A股' },
  sp:     { name: '标普500',     code: 'SPX',       ccy: 'USD', color: '#4c8dff', icon: '500', group: '美股' },
  sse50:  { name: '上证50',      code: '000016.SH', icon:'50', ccy: 'CNY', color: '#f472b6', group: 'A股' },
  csi500: { name: '中证500',     code: '000905.SH', icon:'500', ccy: 'CNY', color: '#84cc16', group: 'A股' },
  cyb:    { name: '创业板指',    code: '399006.SZ', ccy: 'CNY', color: '#fb7185', group: 'A股' },
  shcomp: { name: '上证指数',    code: '000001.SH', ccy: 'CNY', color: '#e879f9', group: 'A股' },
  ndx:    { name: '纳斯达克100', code: 'NDX',       ccy: 'USD', color: '#38bdf8', group: '美股' },
  dji:    { name: '道琼斯',      code: 'DJI',       ccy: 'USD', color: '#94a3b8', group: '美股' },
  hsi:    { name: '恒生指数',    code: 'HSI',       ccy: 'HKD', color: '#14b8a6', group: '港股' },
  tlt:    { name: '美债20年+',   code: 'TLT',       ccy: 'USD', color: '#34d399', group: '债券' },
  eth:    { name: '以太坊',      code: 'ETH-USD',   ccy: 'USD', color: '#818cf8', group: '加密资产' },
};
const GROUPS = ['A股', '美股', '港股', '大宗商品', '债券', '加密资产'];
const PF_COLOR = '#ffffff';
const PLAN_COLORS = ['#fde68a', '#fdba74', '#93c5fd', '#c4b5fd', '#99f6e4'];
const PRESETS = [
  { id: 'steady',  name: '稳健',       w: { sp: 40, gold: 30, csi: 20, btc: 10 } },
  { id: 'balance', name: '四资产均衡', w: { btc: 25, gold: 25, csi: 25, sp: 25 } },
  { id: 'growth',  name: '进取',       w: { sp: 45, btc: 25, csi: 20, gold: 10 } },
  { id: 'sbg',     name: '股债金',     w: { sp: 30, csi: 20, tlt: 30, gold: 20 } },
  { id: 'usgold',  name: '美股+黄金',  w: { sp: 60, gold: 40 } },
];
const PERIODS = [['1M', '1月', 30], ['3M', '3月', 91], ['6M', '6月', 182], ['YTD', '今年'], ['1Y', '1年', 365], ['3Y', '3年', 1095], ['5Y', '5年', 1826], ['ALL', '全部']];
const RF = 0.02;

/* ----------------------------------------------------------------- state */
const STORE = 'hengce-pro-v1';
const DEFAULT = {
  active: 'csi500', period: '3M', ctype: 'kline', ma: true, relPeriod: '1Y', colorMode: 'cn',
  pf: { assets: ['sp', 'gold', 'csi', 'btc'], weights: { sp: 40, gold: 30, csi: 20, btc: 10 }, locks: {},
        range: '5Y', start: null, rebal: 'quarter', mode: 'lump', amount: 100000, ccy: 'CNY',
        benches: ['sp', 'sse50'], retMode: 'cum' },
  plans: [],
};
let S;
try { S = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { S = {}; }
S = { ...DEFAULT, ...S, pf: { ...DEFAULT.pf, ...(S.pf || {}) }, plans: S.plans || [] };
let saveTimer;
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => localStorage.setItem(STORE, JSON.stringify(S)), 200); };

/* ---------------------------------------------------------------- format */
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const cls = (v) => (!isNum(v) || Math.abs(v) < 1e-9 ? 'flat' : v > 0 ? 'up' : 'down');
const pct = (v, d = 2, sign = true) => (isNum(v) ? (sign && v > 0 ? '+' : '') + v.toFixed(d) + '%' : '—');
const fx = (v, d = 2) => (isNum(v) ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
const price = (v) => (isNum(v) ? fx(v, v >= 100 ? 2 : v >= 1 ? 3 : 4) : '—');
const diff = (v) => (isNum(v) ? (v > 0 ? '+' : '') + fx(v, Math.abs(v) >= 1 ? 2 : 4) : '—');
const big = (v) => (!isNum(v) ? '—' : v >= 1e8 ? (v / 1e8).toFixed(2) + '亿' : v >= 1e4 ? (v / 1e4).toFixed(2) + '万' : v.toFixed(0));
const money = (v, ccy) => (ccy === 'USD' ? '$' : '¥') + big(v);
const span = (v, d = 2, suffix = '') => `<span class="${cls(v)}">${pct(v, d)}${suffix}</span>`;
const bjTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
};
const toast = (msg) => { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2600); };

/* ------------------------------------------------------------------ dates */
const D = (s) => Date.parse(s + 'T00:00:00Z');
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const addDays = (s, n) => iso(D(s) + n * 864e5);
const days = (a, b) => (D(b) - D(a)) / 864e5;
const weekday = (s) => { const w = new Date(D(s)).getUTCDay(); return w !== 0 && w !== 6; };
function periodStart(p, last) {
  if (p === 'ALL') return '0000-00-00';
  if (p === 'YTD') return last.slice(0, 4) + '-01-01';
  const d = PERIODS.find((x) => x[0] === p)[2];
  return addDays(last, -d);
}
/** index of last element with dates[i] <= target (dates ascending) */
function idxAtOrBefore(dates, target) {
  let lo = 0, hi = dates.length - 1, ans = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (dates[m] <= target) { ans = m; lo = m + 1; } else hi = m - 1; }
  return ans;
}

/* ------------------------------------------------------------------- data */
const SERIES = {};
let marketsFallback;
function normalize(key, raw) {
  const rows = raw.rows;
  return { key, rows, dates: rows.map((r) => r[0]), close: rows.map((r) => r[4]), stale: !!raw.stale, source: raw.source, fetchedAt: raw.fetchedAt };
}
function loadScript(src) {
  return new Promise((ok, fail) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = fail; document.head.append(s); });
}
function loadSeries(key) {
  if (SERIES[key]) return SERIES[key];
  SERIES[key] = (async () => {
    try {
      const r = await fetch('/api/series/' + key);
      if (!r.ok) throw new Error(r.status);
      return normalize(key, await r.json());
    } catch (e) {
      // 离线兜底：使用工程里自带的 2020 年起快照
      const alias = { sse50: 'sse' }[key] || key;
      marketsFallback = marketsFallback || loadScript('data/markets.js');
      await marketsFallback;
      const snap = window.MARKETS && window.MARKETS[alias];
      if (!snap) { delete SERIES[key]; throw e; }
      const rows = snap.rows.map(([d, c, o, hi, lo, v]) => [d, o || c, hi || c, lo || c, c, v || 0]);
      return normalize(key, { rows, stale: true, source: snap.source + '（本地快照）' });
    }
  })();
  return SERIES[key];
}
const INDUSTRY = {};
function loadIndustry(key) {
  if (!INDUSTRY[key]) {
    INDUSTRY[key] = fetch('/api/industry/' + key).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((d) => d.rows)
      .catch(() => { const fb = window.RESEARCH_DATA && window.RESEARCH_DATA[key]; if (fb) return fb; delete INDUSTRY[key]; return null; });
  }
  return INDUSTRY[key];
}
const research = (key) => Promise.resolve((window.RESEARCH_DATA || {})[key] || null);

/* live quotes */
const LIVE = {};
const failedQuotes = new Set();
const pendingQuotes = new Set();
function publishQuote(k, q) {
  const timestamp = Date.parse(q.asOf);
  if (!Number.isFinite(timestamp) || timestamp > Date.now() + 5000 || !isNum(q.price) || q.price <= 0) throw Error('无效报价');
  if (LIVE[k] && timestamp < Date.parse(LIVE[k].asOf)) return;
  LIVE[k] = q;
  failedQuotes.delete(k);
}
function btcQuote(value, asOf, source, stale = false) {
  const date = asOf.slice(0, 10);
  const series = CACHE.btc;
  const i = series ? idxAtOrBefore(series.dates, addDays(date, -1)) : -1;
  const previous = i >= 0 && series.dates[i] === addDays(date, -1) ? series.close[i] : null;
  publishQuote('btc', {price: value, asOf, date, source, stale, mode: 'real',
    change: previous ? (value / previous - 1) * 100 : null});
}
function paintQuotes() {
  const count = CORE.filter(k => statusOf(k).open).length;
  const el = $('#live');
  el.className = 'live ' + (count ? 'ok' : 'warn');
  el.querySelector('span').textContent = count ? count + ' 个标的实时更新' : '行情概览 · 暂无实时更新';
  if (ready.overview) { updateCardsLive(); updateDetailLive(); renderReturns(); }
}
function pollQuotes() {
  for (const k of CORE) refreshQuote(k);
}
async function refreshQuote(k) {
  if (pendingQuotes.has(k)) return;
  if (k === 'btc' && LIVE.btc?.stream && Date.now() - Date.parse(LIVE.btc.asOf) < 15000) return;
  pendingQuotes.add(k);
  try {
    const res = await fetch(k === 'btc' ? '/api/btc/ticker' : (['sse50','csi500'].includes(k) ? '/api/series-quote/' : '/api/quote/') + k,
      {cache:'no-store', signal:AbortSignal.timeout(18000)});
    if (!res.ok) throw Error('报价不可用');
    const q = await res.json();
    if (k === 'btc') btcQuote(q.price, q.tradedAt, q.source, q.stale);
    else {
      if (q.asset !== k) throw Error('标的不匹配');
      publishQuote(k, {...q, date:q.asOf.slice(0,10)});
    }
  } catch { if (!(k === 'btc' && LIVE.btc?.stream && statusOf(k).open)) failedQuotes.add(k); }
  finally { pendingQuotes.delete(k); paintQuotes(); }
}
function connectBtc() {
  const socket = new WebSocket('wss://ws-feed.exchange.coinbase.com');
  socket.onopen = () => socket.send(JSON.stringify({type:'subscribe', product_ids:['BTC-USD'], channels:['ticker_batch']}));
  socket.onmessage = event => {
    const t = JSON.parse(event.data);
    if (t.type !== 'ticker' || t.product_id !== 'BTC-USD' || !t.time) return;
    btcQuote(Number(t.price), t.time, 'Coinbase Exchange · 成交推送');
    if (LIVE.btc?.asOf === t.time) LIVE.btc.stream = true;
    paintQuotes();
  };
  socket.onclose = () => {
    if (LIVE.btc?.stream) { LIVE.btc.stream = false; failedQuotes.add('btc'); }
    refreshQuote('btc');
    setTimeout(connectBtc, 15000);
  };
}

/* --------------------------------------------------------- chart helpers */
const css = (name) => getComputedStyle(document.body).getPropertyValue(name).trim();
const alpha = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const pctFmt = { type: 'custom', minMove: 0.01, formatter: (v) => v.toFixed(Math.abs(v) < 10 ? 2 : 1) + '%' };
const formatDate = time => typeof time === 'string' ? time : typeof time === 'number' ? iso(time * 1000) :
    [time.year, String(time.month).padStart(2,'0'), String(time.day).padStart(2,'0')].join('-');
function makeChart(el, extra = {}, resetView) {
  const chart = LW.createChart(el, {
    autoSize: true,
    layout: { attributionLogo: false, background: { type: 'solid', color: 'transparent' }, textColor: '#8b93a7', fontSize: 11, fontFamily: '-apple-system, "PingFang SC", sans-serif' },
    grid: { vertLines: { color: 'rgba(34,40,56,.55)' }, horzLines: { color: 'rgba(34,40,56,.55)' } },
    rightPriceScale: { borderColor: '#222838' },
    timeScale: { borderColor: '#222838', minBarSpacing: 0.01, rightOffset: 0, fixLeftEdge: true, fixRightEdge: true, rightBarStaysOnScroll: false },
    crosshair: { mode: LW.CrosshairMode.Normal, vertLine: { color: '#5d6579', labelBackgroundColor: '#2c3446' }, horzLine: { color: '#5d6579', labelBackgroundColor: '#2c3446' } },
    localization: { locale: 'zh-CN', dateFormat: 'yyyy-MM-dd' },
    handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
    handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: { time: true, price: false } },
    ...extra,
  });
  const scale = chart.timeScale();
  const controls = document.createElement('div');
  controls.className = 'chart-zoom';
  controls.innerHTML = '<small class="zoom-window"></small><button type="button" class="ghost sm brush-toggle" aria-pressed="false">框选放大</button><span class="seg mini"><button type="button" data-step="1.5" aria-label="缩小时间轴">−</button><button type="button" data-step="0.667" aria-label="放大时间轴">＋</button><button type="button" data-step="reset">复位</button></span>';
  controls.title = '滚轮或双指缩放，左右拖动平移，双击复位';
  el.before(controls);
  const brush = controls.querySelector('.brush-toggle');
  const overlay = document.createElement('div');
  overlay.className = 'chart-brush';
  overlay.hidden = true;
  const band = document.createElement('i');
  overlay.append(band);
  el.append(overlay);
  let drag = null;
  function setBrush(on) {
    if (drag && overlay.hasPointerCapture(drag.id)) overlay.releasePointerCapture(drag.id);
    drag = null;
    band.style.width = '0';
    overlay.hidden = !on;
    brush.setAttribute('aria-pressed', String(on));
    brush.textContent = on ? '取消框选' : '框选放大';
    if (on) overlay.style.width = scale.width() + 'px';
  }
  brush.onclick = () => setBrush(overlay.hidden);
  brush.onkeydown = event => { if (event.key === 'Escape') setBrush(false); };
  const xAt = event => Math.max(0, Math.min(scale.width()-1, event.clientX-overlay.getBoundingClientRect().left));
  overlay.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = {id:event.pointerId, x:xAt(event)};
    overlay.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  overlay.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    const x = xAt(event);
    band.style.left = Math.min(x,drag.x) + 'px';
    band.style.width = Math.abs(x-drag.x) + 'px';
  };
  overlay.onpointercancel = () => setBrush(false);
  overlay.onpointerup = event => {
    if (drag?.id !== event.pointerId) return;
    const start = drag.x, end = xAt(event);
    setBrush(false);
    if (Math.abs(end-start) < 6) return;
    const from = scale.coordinateToLogical(Math.min(start,end));
    const to = scale.coordinateToLogical(Math.max(start,end));
    if (from !== null && to !== null && to > from) scale.setVisibleLogicalRange({from,to});
  };
  scale.subscribeVisibleTimeRangeChange(range => {
    if (range) controls.firstElementChild.textContent = formatDate(range.from) + ' — ' + formatDate(range.to);
  });
  const reset = resetView || (() => scale.fitContent());
  controls.onclick = event => {
    const step = event.target.closest('button')?.dataset.step;
    const range = scale.getVisibleLogicalRange();
    if (!step || !range) return;
    if (step === 'reset') { setBrush(false); reset(); return; }
    const middle = (range.from + range.to) / 2;
    const half = Math.max(1, (range.to - range.from) * Number(step) / 2);
    scale.setVisibleLogicalRange({from:middle-half,to:middle+half});
  };
  el.addEventListener('dblclick', reset);
  return chart;
}
function spark(canvas, values, color) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, hgt = canvas.clientHeight;
  if (!w || !values.length) return;
  canvas.width = w * dpr; canvas.height = hgt * dpr;
  const c = canvas.getContext('2d');
  c.scale(dpr, dpr);
  const lo = Math.min(...values), hi = Math.max(...values), r = hi - lo || 1;
  const pts = values.map((v, i) => [i / (values.length - 1 || 1) * w, 3 + (1 - (v - lo) / r) * (hgt - 6)]);
  const g = c.createLinearGradient(0, 0, 0, hgt);
  g.addColorStop(0, alpha(color, 0.28)); g.addColorStop(1, alpha(color, 0));
  c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.strokeStyle = color; c.lineWidth = 1.4; c.lineJoin = 'round'; c.stroke();
  c.lineTo(w, hgt); c.lineTo(0, hgt); c.closePath(); c.fillStyle = g; c.fill();
}
function seg(el, items, value, onPick) {
  el.innerHTML = items.map(([v, label]) => `<button data-v="${v}" class="${v === value ? 'on' : ''}">${label}</button>`).join('');
  el.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $$('button', el).forEach((x) => x.classList.toggle('on', x === b)); onPick(b.dataset.v); };
}
const svgLock = (on) => on
  ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'
  : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg>';

/* ---------------------------------------------------------- statistics */
function retOver(s, nDays, annual = false) {
  const last = s.dates.length - 1;
  const i = idxAtOrBefore(s.dates, addDays(s.dates[last], -nDays));
  if (i < 0 || days(s.dates[0], addDays(s.dates[last], -nDays)) < -7) return null;
  const r = s.close[last] / s.close[i];
  return (annual ? Math.pow(r, 365 / days(s.dates[i], s.dates[last])) - 1 : r - 1) * 100;
}
function ytd(s) {
  const last = s.dates.length - 1;
  const i = idxAtOrBefore(s.dates, (+s.dates[last].slice(0, 4) - 1) + '-12-31');
  return i < 0 ? null : (s.close[last] / s.close[i] - 1) * 100;
}
function sliceFrom(s, from) { const i = Math.max(0, idxAtOrBefore(s.dates, from) + (s.dates.includes(from) ? 0 : 1)); return i; }
function volOf(closes) {
  const r = [];
  for (let i = 1; i < closes.length; i++) r.push(Math.log(closes[i] / closes[i - 1]));
  if (r.length < 10) return null;
  const m = r.reduce((a, b) => a + b, 0) / r.length;
  return Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1));
}
function annVol(s, from) {
  const i = sliceFrom(s, from);
  const c = s.close.slice(i), d = s.dates.slice(i);
  const sd = volOf(c);
  if (sd == null) return null;
  const ppy = (c.length - 1) / (days(d[0], d[d.length - 1]) / 365.25);
  return sd * Math.sqrt(ppy) * 100;
}
function maxDD(values) {
  let peak = -Infinity, mdd = 0;
  for (const v of values) { if (v > peak) peak = v; mdd = Math.min(mdd, v / peak - 1); }
  return mdd * 100;
}
const percentile = (vals, v) => vals.filter((x) => x <= v).length / vals.length;
function corr(a, b) {
  const n = a.length, ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; }
  return sab / Math.sqrt(saa * sbb);
}
const weekKey = (s) => { const t = D(s); const d = new Date(t); const day = (d.getUTCDay() + 6) % 7; return iso(t - day * 864e5); };

/* =================================================================
 *  市场概览
 * ================================================================= */
const ready = {};
let dChart, dArea, dCandle, dVol, dMa20, dMa60, dRows = [], relChart, relSeries = {};

function curPrice(k) { const s = CACHE[k]; return LIVE[k]?.price ?? s.close[s.close.length - 1]; }
function curChg(k) {
  if (LIVE[k]) return LIVE[k].change;
  const s = CACHE[k], n = s.close.length;
  return (s.close[n - 1] / s.close[n - 2] - 1) * 100;
}
const CACHE = {};

function renderCards() {
  $('#cards').innerHTML = CORE.map((k) => {
    const m = META[k];
    return `<button class="card ${k === S.active ? 'on' : ''}" data-k="${k}">
      <div class="c-name"><span class="badge" style="background:${m.color}">${m.icon}</span><b>${m.name}</b><small>${m.code}</small></div>
      <div class="c-price" data-f="price">—</div>
      <div class="c-chg" data-f="chg"></div>
      <canvas></canvas>
      <div class="c-foot"><span data-f="ytd"></span><span data-f="status"></span></div>
    </button>`;
  }).join('');
  $('#cards').onclick = (e) => {
    const c = e.target.closest('.card'); if (!c) return;
    S.active = c.dataset.k; save();
    $$('.card').forEach((x) => x.classList.toggle('on', x === c));
    renderDetail(); renderFund();
  };
  for (const k of CORE) {
    const s = CACHE[k], card = $(`.card[data-k="${k}"]`);
    const i = sliceFrom(s, addDays(s.dates[s.dates.length - 1], -91));
    spark($('canvas', card), s.close.slice(i), META[k].color);
    $('[data-f=ytd]', card).innerHTML = `今年 ${span(ytd(s))} · 1年 ${span(retOver(s, 365))}`;
  }
  updateCardsLive();
}
function statusOf(k) {
  const l = LIVE[k];
  if (!l) return { text: '收盘价', open: false };
  let text;
  if (l.stale || failedQuotes.has(k)) text = '上次报价';
  else if (l.off) text = '休市 · 最近报价';
  else if (l.mode === 'delayed') text = '延迟行情';
  else if (l.mode === 'old' || (l.mode === 'real' && Date.now() - Date.parse(l.asOf) > 90000)) text = '报价待更新';
  else if (l.mode === 'real') text = l.stream ? '实时推送' : '实时快照';
  else text = '公开报价 · 延迟未核实';
  return {text, open: text.startsWith('实时'), time:l.asOf};
}
function updateCardsLive() {
  for (const k of CORE) {
    const card = $(`.card[data-k="${k}"]`); if (!card) continue;
    const p = curPrice(k), c = curChg(k), prev = isNum(c) ? p / (1 + c / 100) : NaN;
    $('[data-f=price]', card).textContent = price(p);
    $('[data-f=price]', card).className = 'c-price ' + cls(c);
    $('[data-f=chg]', card).innerHTML = `<span class="${cls(c)}">${diff(p - prev)}</span>${span(c)}`;
    const st = statusOf(k);
    $('[data-f=status]', card).textContent = st.text + (st.time ? ' ' + bjTime(st.time).slice(6) : '');
  }
}

let pinnedDay = null;
function initDetailChart() {
  dChart = makeChart($('#d-chart'), {}, resetDetailWindow);
  dChart.timeScale().subscribeVisibleLogicalRangeChange(updateDetailStats);
  dArea = dChart.addAreaSeries({ lineWidth: 2, priceLineVisible: true, lastValueVisible: true, priceLineStyle: 2 });
  dCandle = dChart.addCandlestickSeries({ priceLineVisible: true, priceLineStyle: 2 });
  dVol = dChart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'vol', lastValueVisible: false, priceLineVisible: false });
  dChart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.76, bottom: 0.01 } });
  dChart.priceScale('right').applyOptions({ scaleMargins: { top: 0.08, bottom: 0.28 } });
  const ma = { lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };
  dMa20 = dChart.addLineSeries({ ...ma, color: '#eab308' });
  dMa60 = dChart.addLineSeries({ ...ma, color: '#c084fc' });
  dChart.subscribeCrosshairMove(p => {
    if (!pinnedDay) detailLegend(p.time ? dRows.findIndex(r => r[0] === p.time) : -1);
  });
  dChart.subscribeClick(p => {
    if (!p.time) return;
    pinnedDay = pinnedDay === p.time ? null : p.time;
    detailLegend(dRows.findIndex(r => r[0] === p.time));
  });
}
function ma(closes, n) { const out = []; let sum = 0; for (let i = 0; i < closes.length; i++) { sum += closes[i]; if (i >= n) sum -= closes[i - n]; out.push(i >= n - 1 ? sum / n : null); } return out; }

function resetDetailWindow() {
  const s = CACHE[S.active];
  if (!s) return;
  const start = sliceFrom(s, periodStart(S.period,s.dates.at(-1)));
  dChart.timeScale().setVisibleLogicalRange({from:start-0.5,to:s.rows.length-0.5});
}
function renderDetail(keepWindow = false) {
  const previousWindow = keepWindow && dChart.timeScale().getVisibleLogicalRange();
  pinnedDay = null;
  const k = S.active, s = CACHE[k], m = META[k];
  $('#d-icon').textContent = m.icon; $('#d-icon').style.background = m.color;
  $('#d-name').textContent = m.name; $('#d-code').textContent = `${m.code} · ${m.ccy} · ${m.group}`;
  seg($('#d-periods'), PERIODS, S.period, (v) => { S.period = v; save(); renderDetail(); });
  const up = css('--up'), down = css('--down');
  const from = periodStart(S.period, s.dates[s.dates.length - 1]);
  const i0 = sliceFrom(s, from);
  dRows = s.rows.slice();
  const ma20 = ma(s.close, 20), ma60 = ma(s.close, 60);
  const first = dRows[i0][4], lastC = dRows[dRows.length - 1][4], rise = lastC >= first;
  const col = rise ? up : down;
  const kline = S.ctype === 'kline';
  dArea.applyOptions({ lineColor: col, topColor: alpha(col, 0.22), bottomColor: alpha(col, 0.01), visible: !kline });
  dCandle.applyOptions({ upColor: up, downColor: down, borderUpColor: up, borderDownColor: down, wickUpColor: up, wickDownColor: down, visible: kline });
  dArea.setData(dRows.map((r) => ({ time: r[0], value: r[4] })));
  dCandle.setData(dRows.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] })));
  dVol.setData(dRows.map((r) => ({ time: r[0], value: r[5] || 0, color: alpha(r[4] >= r[1] ? up : down, 0.45) })));
  const maData = (arr) => dRows.map((r, i) => (arr[i] == null ? { time: r[0] } : { time: r[0], value: arr[i] }));
  dMa20.setData(maData(ma20)); dMa60.setData(maData(ma60));
  dMa20.applyOptions({ visible: S.ma }); dMa60.applyOptions({ visible: S.ma });
  dRows.ma20 = ma20; dRows.ma60 = ma60;
  if (previousWindow) dChart.timeScale().setVisibleLogicalRange(previousWindow);
  else resetDetailWindow();
  updateDetailStats(dChart.timeScale().getVisibleLogicalRange());
  detailLegend(-1);
  updateDetailLive();
}
function updateDetailStats(range) {
  if (!range || !dRows.length) return;
  const s = CACHE[S.active];
  const rows = dRows.slice(Math.max(0,Math.ceil(range.from)), Math.floor(range.to)+1);
  if (!rows.length) return;
  const closes = rows.map(r => r[4]), first = closes[0], lastC = closes.at(-1);
  const hi = Math.max(...rows.map(r => r[2])), lo = Math.min(...rows.map(r => r[3]));
  const sd = volOf(closes), spanDays = days(rows[0][0],rows.at(-1)[0]);
  const volatility = sd == null || !spanDays ? null : sd * Math.sqrt((rows.length-1)*365.25/spanDays)*100;
  $('#d-range').innerHTML = `
    <span>可见区间涨跌 <b class="${cls(lastC - first)}">${pct((lastC / first - 1) * 100)}</b></span>
    <span>区间最高 <b>${price(hi)}</b></span><span>区间最低 <b>${price(lo)}</b></span>
    <span>振幅 <b>${pct((hi / lo - 1) * 100, 2, false)}</b></span>
    <span>区间最大回撤 <b class="down">${pct(maxDD(closes))}</b></span>
    <span>年化波动 <b>${pct(volatility, 1, false)}</b></span>
    <span style="margin-left:auto">数据：${h(s.source)}${s.stale ? '（缓存）' : ''}</span>`;
}
function detailLegend(i) {
  if (!dRows.length) return;
  const idx = i < 0 ? dRows.length - 1 : i, r = dRows[idx], prev = dRows[idx - 1];
  const chg = prev ? (r[4] / prev[4] - 1) * 100 : null;
  const ma20 = dRows.ma20?.[idx], ma60 = dRows.ma60?.[idx];
  $('#d-legend').innerHTML = `<span>${r[0]}</span>
    <span>开 <b>${price(r[1])}</b></span><span>高 <b>${price(r[2])}</b></span><span>低 <b>${price(r[3])}</b></span>
    <span>收 <b class="${cls(chg)}">${price(r[4])}</b></span><span>涨跌 <b class="${cls(chg)}">${pct(chg)}</b></span>
    <span>成交量 <b>${big(r[5])}</b></span><small>${pinnedDay ? "已固定 · 再点同一天解除" : "点击固定日期"}</small>` +
    (S.ma ? `<span style="color:#eab308">MA20 ${price(ma20)}</span><span style="color:#c084fc">MA60 ${price(ma60)}</span>` : '');
}
function updateDetailLive() {
  const k = S.active; if (!CACHE[k]) return;
  const p = curPrice(k), c = curChg(k), prev = isNum(c) ? p / (1 + c / 100) : NaN;
  $('#d-price').textContent = price(p); $('#d-price').className = cls(c);
  $('#d-chg').innerHTML = `<span class="${cls(c)}">${diff(p - prev)}</span> &nbsp;${span(c)}`;
  const st = statusOf(k);
  $('#d-status').textContent = st.text; $('#d-status').className = 'pill' + (st.open ? ' open' : '');
  $('#d-time').textContent = st.time ? `${[LIVE[k].source,LIVE[k].feedNotice,LIVE[k].changeLabel].filter(Boolean).join(" · ")} · 北京时间 ${bjTime(st.time)}` : `收盘价 · ${CACHE[k].dates.at(-1)}`;
  const l = LIVE[k], last = dRows[dRows.length - 1];
  if (l && !l.stale && !failedQuotes.has(k) && !(k === 'gold' && l.source.startsWith('Massive')) && last && l.date === last[0]) {
    try {
      dArea.update({ time: last[0], value: l.price });
      dCandle.update({ time: last[0], open: last[1], high: Math.max(last[2], l.price), low: Math.min(last[3], l.price), close: l.price });
    } catch { /* ignore */ }
  }
}

/* --------------------------------------------------------- 基本面面板 */
const tagPE = (p) => (p < 0.3 ? ['低估', 'lo'] : p <= 0.7 ? ['合理', 'mid'] : ['高估', 'hi']);
const tagYield = (p) => (p > 0.7 ? ['性价比高', 'lo'] : p >= 0.3 ? ['中性', 'mid'] : ['性价比低', 'hi']);
const tagVol = (p) => (p < 0.3 ? ['平静', 'lo'] : p <= 0.7 ? ['正常', 'mid'] : ['紧张', 'hi']);
const tagFng = (_, v) => (v < 25 ? ['极度恐惧', 'lo'] : v < 45 ? ['恐惧', 'lo'] : v <= 55 ? ['中性', 'mid'] : v <= 75 ? ['贪婪', 'hi'] : ['极度贪婪', 'hi']);
const tagReal = (_, v) => (v > 2 ? ['高位·压制金价', 'hi'] : v < 1 ? ['低位·利好金价', 'lo'] : ['中性', 'mid']);
const tagAct = (p) => (p > 0.7 ? ['活跃', 'hi'] : p < 0.3 ? ['冷清', 'lo'] : ['正常', 'mid']);
async function derived(a, b, fn) {
  const [ra, rb] = await Promise.all([a, b]);
  if (!ra || !rb) return null;
  const da = ra.map((r) => r[0]);
  return rb.map(([d, v]) => { const i = idxAtOrBefore(da, d); return i < 0 ? null : [d, fn(ra[i][1], v)]; }).filter(Boolean);
}
const FUND = {
  btc: [
    { name: '恐惧与贪婪指数', load: () => research('fng'), unit: '/100', d: 0, tag: tagFng, desc: 'Alternative.me 情绪指数，极度恐惧往往是逆向关注区' },
    { name: '链上日交易笔数', load: () => loadIndustry('activity'), unit: '万笔', d: 1, tag: tagAct, desc: '30 日均值 · Blockchain.com，反映网络实际使用热度' },
    { name: '已发行数量', load: () => research('supply'), unit: '万枚', d: 1, noPct: true, extra: (v) => `占 2100 万上限 ${(v / 2100 * 100).toFixed(2)}%`, desc: '供应固定，减半后新增发行持续下降' },
  ],
  gold: [
    { name: '美国10年期实际利率', load: () => loadIndustry('real'), unit: '%', d: 2, tag: tagReal, desc: 'TIPS 收益率 · 美国财政部。实际利率越高，持有黄金的机会成本越高' },
    { name: '黄金波动率 GVZ', load: () => research('gvz'), d: 2, tag: tagVol, desc: 'Cboe 黄金 ETF 隐含波动率' },
    { name: '美元兑人民币', load: async () => { const s = await loadSeries('usdcny'); return s.rows.map((r) => [r[0], r[4]]); }, d: 4, desc: '人民币投资者持有黄金的汇率因素' },
  ],
  csi: [
    { name: '市盈率 PE-TTM', load: () => loadIndustry('csipe'), unit: '倍', d: 2, tag: tagPE, desc: '蛋卷基金 · 分位越低越便宜' },
    { name: '盈利收益率 1/PE', load: async () => (await loadIndustry('csipe'))?.map(([d, v]) => [d, 100 / v]), unit: '%', d: 2, tag: tagYield, desc: '买入指数对应的盈利回报，可与国债收益率比较' },
    { name: '净资产收益率 ROE', load: () => loadIndustry('csiroe'), unit: '%', d: 2, desc: '成分股整体盈利能力' },
    { name: '中国波指 QVIX', load: () => research('qvix'), d: 2, tag: tagVol, desc: '50ETF 期权隐含波动率，A 股的“恐慌指数”' },
  ],
  sp: [
    { name: '市盈率 PE-TTM', load: () => loadIndustry('sppe'), unit: '倍', d: 2, tag: tagPE, desc: '蛋卷基金 · 分位越低越便宜' },
    { name: '股权风险溢价 ERP', load: () => derived(loadIndustry('sppe'), loadIndustry('real'), (pe, real) => 100 / pe - real), unit: '%', d: 2, tag: tagYield, desc: '1/PE − 10 年期实际利率，越高股票相对债券越有吸引力' },
    { name: '净资产收益率 ROE', load: () => loadIndustry('sproe'), unit: '%', d: 2, desc: '成分股整体盈利能力' },
    { name: '恐慌指数 VIX', load: () => research('vix'), d: 2, tag: tagVol, desc: 'Cboe 标普 500 隐含波动率' },
  ],
};
const cnNames = {mid:'中证500', sse:'上证50', cnCash:'货币基金'};
for (const asset of ['csi500','sse50']) {
  FUND[asset] = [['mid','510500'],['sse','510050']].map(([id,code]) => ({
    name:cnNames[id] + ' · 月末价 / 36 月均价', unit:'倍', d:3,
    desc:code + ' ETF · 报告复权快照价 ' + fx(window.REPORT_PRICES[id]['2026-11'],3) + ' 元 · 36 月均价 ' + fx(window.REPORT_PRICES[id]['2026-11']/MonthlyReplay.chinaSignals(false).at(-1).ratios[id],6) + ' 元',
    load:() => MonthlyReplay.chinaSignals(false).filter(s => isNum(s.ratios[id])).map(s => [iso(Date.UTC(+s.month.slice(0,4), +s.month.slice(5), 0)),s.ratios[id]])
  }));
}
let fundToken = 0;
async function renderFund() {
  const k = S.active, s = CACHE[k], m = META[k], token = ++fundToken;
  const n = s.dates.length, last = s.rows[n - 1], prevC = s.close[n - 2];
  const y1 = sliceFrom(s, addDays(s.dates[n - 1], -365));
  const hi52 = Math.max(...s.rows.slice(y1).map((r) => r[2])), lo52 = Math.min(...s.rows.slice(y1).map((r) => r[3]));
  const cur = curPrice(k), pos = Math.min(1, Math.max(0, (cur - lo52) / (hi52 - lo52 || 1)));
  const ath = Math.max(...s.close);
  const st = {
    pos, vol1y: annVol(s, s.dates[y1]), dd1y: maxDD(s.close.slice(y1)), fromAth: (cur / ath - 1) * 100,
    ret1y: retOver(s, 365),
  };
  $('#fund').innerHTML = `
    <h3>基本面 <small>${m.name} · ${m.code}</small></h3>
    <div><h5>行情数据</h5><div class="stats">
      <div><span>今开</span><b>${price(last[1])}</b></div><div><span>昨收</span><b>${price(prevC)}</b></div>
      <div><span>最高</span><b class="up">${price(last[2])}</b></div><div><span>最低</span><b class="down">${price(last[3])}</b></div>
      <div><span>52周最高</span><b>${price(hi52)}</b></div><div><span>52周最低</span><b>${price(lo52)}</b></div>
      <div><span>距历史高点</span><b class="${cls(st.fromAth)}">${pct(st.fromAth)}</b></div><div><span>成交量</span><b>${big(last[5])}</b></div>
      <div><span>近1年波动</span><b>${pct(st.vol1y, 1, false)}</b></div><div><span>近1年最大回撤</span><b class="down">${pct(st.dd1y)}</b></div>
      <div class="pos52"><span>52 周区间位置 ${(pos * 100).toFixed(0)}%</span><div class="bar"><i style="left:${pos * 100}%"></i></div>
        <div class="ends"><span>${price(lo52)}</span><span>${price(hi52)}</span></div></div>
    </div></div>
    <div><h5>估值与驱动指标</h5><div id="metrics">${FUND[k].map((_, i) => `<div class="metric" data-i="${i}"><div class="m-name">${FUND[k][i].name}</div><div class="m-val"><small>加载中…</small></div><canvas></canvas></div>`).join('')}</div></div>
    <div class="insight" id="insight">正在汇总指标…</div>`;
  const results = await Promise.all(FUND[k].map(async (spec) => { try { return await spec.load(); } catch { return null; } }));
  if (token !== fundToken) return;
  const notes = [];
  FUND[k].forEach((spec, i) => {
    const el = $(`.metric[data-i="${i}"]`), rows = results[i];
    if (!rows || !rows.length) { $('.m-val', el).innerHTML = '<small>暂无数据</small>'; return; }
    const vals = rows.map((r) => r[1]), v = vals[vals.length - 1], date = rows[rows.length - 1][0];
    const p = percentile(vals, v), yrs = Math.max(1, Math.round(days(rows[0][0], date) / 365));
    const tg = spec.tag ? spec.tag(p, v) : null;
    $('.m-name', el).innerHTML = `${spec.name}${tg ? `<span class="tag ${tg[1]}">${tg[0]}</span>` : ''}<small style="margin-left:auto">${date.slice(5)}</small>`;
    $('.m-val', el).innerHTML = `${fx(v, spec.d)}<small>${spec.unit || ''}</small>`;
    el.insertAdjacentHTML('beforeend', spec.noPct
      ? `<div class="m-pct">${spec.extra(v)}</div>`
      : `<div class="m-pct"><span>近${yrs}年分位</span><div class="track"><i style="width:${(p * 100).toFixed(1)}%"></i></div><b>${(p * 100).toFixed(0)}%</b></div>`);
    el.insertAdjacentHTML('beforeend', `<div class="m-desc">${spec.desc}</div>`);
    const sliceIdx = Math.max(0, idxAtOrBefore(rows.map((r) => r[0]), addDays(date, -730)));
    spark($('canvas', el), vals.slice(sliceIdx), '#4c8dff');
    if (tg && notes.length < 2) notes.push(`${spec.name.replace(/ .*/, '')} ${fx(v, spec.d)}${spec.unit === '%' ? '%' : spec.unit || ''}${spec.noPct ? '' : `，近${yrs}年 ${(p * 100).toFixed(0)}% 分位`}（${tg[0]}）`);
  });
  $('#insight').innerHTML = `<b>${m.name}</b>：${notes.join('；') || '指标暂缺'}；当前价位于 52 周区间 ${(st.pos * 100).toFixed(0)}% 位置，近 1 年 ${pct(st.ret1y)}，距历史高点 ${pct(st.fromAth)}。<br><small>自动汇总，仅作研究参考。</small>`;
  if (k === 'sse50' || k === 'csi500') {
    const base = MonthlyReplay.chinaSignals(false).at(-1), swing = MonthlyReplay.chinaSignals(true).at(-1);
    $('#insight').textContent = base.month + ' 月末独立复算 · 新增资金 · 基础版投向' + cnNames[base.cn] + '，启用波段后投向' + cnNames[swing.cn] + '。报告 11 月快照对应 11 月 27 日收盘；上方行情图展示实际交易日。';
  }
}

/* ------------------------------------------------------- 对照表/相关性 */
function renderReturns() {
  const cols = [['最新价'], ['近1周', 7], ['近1月', 30], ['近3月', 91], ['今年'], ['近1年', 365], ['近3年年化', 1095, true], ['近5年年化', 1826, true], ['波动(1年)'], ['最大回撤(3年)']];
  const body = CORE.map((k) => {
    const s = CACHE[k], m = META[k], last = s.dates.at(-1);
    const cells = cols.map(([label, d, ann]) => {
      if (label === '最新价') return `<td>${price(curPrice(k))}</td>`;
      if (label === '今年') return `<td>${span(ytd(s))}</td>`;
      if (label.startsWith('波动')) return `<td>${pct(annVol(s, addDays(last, -365)), 1, false)}</td>`;
      if (label.startsWith('最大回撤')) return `<td class="down">${pct(maxDD(s.close.slice(sliceFrom(s, addDays(last, -1095)))))}</td>`;
      return `<td>${span(retOver(s, d, ann))}</td>`;
    }).join('');
    return `<tr><td><div class="nm"><i style="background:${m.color}"></i>${m.name}<small>${m.ccy}</small></div></td>${cells}</tr>`;
  }).join('');
  $('#ret-table').innerHTML = `<thead><tr><th>标的</th>${cols.map((c) => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${body}</tbody>`;
}
function renderCorr() {
  const weekly = {};
  for (const k of CORE) {
    const s = CACHE[k], from = addDays(s.dates.at(-1), -1095), map = new Map();
    for (let i = 0; i < s.dates.length; i++) if (s.dates[i] >= from) map.set(weekKey(s.dates[i]), s.close[i]);
    weekly[k] = map;
  }
  const keys = [...weekly.csi500.keys()].filter((w) => CORE.every((k) => weekly[k].has(w))).sort();
  const rets = {};
  for (const k of CORE) { rets[k] = []; for (let i = 1; i < keys.length; i++) rets[k].push(weekly[k].get(keys[i]) / weekly[k].get(keys[i - 1]) - 1); }
  let html = '<div class="h"></div>' + CORE.map((k) => `<div class="h">${META[k].name}</div>`).join('');
  for (const a of CORE) {
    html += `<div class="h" style="justify-content:start">${META[a].name}</div>`;
    for (const b of CORE) {
      const c = a === b ? 1 : corr(rets[a], rets[b]);
      const bg = a === b ? 'rgba(255,255,255,.04)' : c >= 0 ? `rgba(76,141,255,${0.08 + Math.abs(c) * 0.6})` : `rgba(245,165,36,${0.08 + Math.abs(c) * 0.6})`;
      html += `<div style="background:${bg}">${c.toFixed(2)}</div>`;
    }
  }
  $('#corr').innerHTML = `<div class="corr-grid" style="grid-template-columns:70px repeat(${CORE.length},1fr)">${html}</div>`;
}
function renderRel() {
  if (!relChart) {
    relChart = makeChart($('#rel-chart'), { rightPriceScale: { borderColor: '#222838' } });
    for (const k of CORE) relSeries[k] = relChart.addLineSeries({ color: META[k].color, lineWidth: 2, priceLineVisible: false, title: META[k].name, priceFormat: pctFmt });
  }
  seg($('#rel-periods'), [['3M', '3月'], ['YTD', '今年'], ['1Y', '1年'], ['3Y', '3年'], ['5Y', '5年']], S.relPeriod, (v) => { S.relPeriod = v; save(); renderRel(); });
  const last = CORE.map((k) => CACHE[k].dates.at(-1)).sort().at(-1);
  const from = periodStart(S.relPeriod, last);
  for (const k of CORE) {
    const s = CACHE[k], i0 = Math.max(0, idxAtOrBefore(s.dates, from)), base = s.close[i0];
    relSeries[k].setData(s.dates.slice(i0).filter(weekday).map((d) => ({ time: d, value: (s.close[s.dates.indexOf(d, i0)] / base - 1) * 100 })));
  }
  relChart.timeScale().fitContent();
}

async function initOverview() {
  const list = await Promise.all(CORE.map(loadSeries));
  list.forEach((s) => (CACHE[s.key] = s));
  if (!CORE.includes(S.active)) S.active = 'csi500';
  initDetailChart();
  seg($('#d-type'), [['kline', '日 K'], ['line', '收盘线']], S.ctype, (v) => { S.ctype = v; save(); renderDetail(true); });
  $('#d-ma').checked = S.ma;
  $('#d-ma').onchange = (e) => { S.ma = e.target.checked; save(); renderDetail(true); };
  ready.overview = true;
  renderCards(); renderDetail(); renderFund(); renderReturns(); renderCorr(); renderRel();
}

/* =================================================================
 *  组合配置：回测引擎
 * ================================================================= */
const ccyFactor = (from, to, usdcny) => {
  if (from === to) return 1;
  const toUSD = from === 'USD' ? 1 : from === 'CNY' ? 1 / usdcny : 1 / 7.8;
  return to === 'USD' ? toUSD : toUSD * usdcny;
};
const periodKey = (d, rebal) => (rebal === 'month' ? d.slice(0, 7) : rebal === 'quarter' ? d.slice(0, 4) + 'Q' + Math.floor((+d.slice(5, 7) - 1) / 3) : d.slice(0, 4));

/** 单个配比的模拟。prices: {key: Float64Array}，按统一日历对齐。 */
function simulate(weights, dates, prices, opt) {
  const keys = Object.keys(weights).filter((k) => weights[k] > 0);
  const total = keys.reduce((a, k) => a + weights[k], 0);
  const w = Object.fromEntries(keys.map((k) => [k, weights[k] / total]));
  const n = dates.length, nav = new Float64Array(n), value = new Float64Array(n), invested = new Float64Array(n);
  const units = Object.fromEntries(keys.map((k) => [k, 0]));
  const flows = [];
  let shares = 0, inv = 0;
  const dca = opt.mode === 'dca';
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (const k of keys) v += units[k] * prices[k][i];
    const navPrev = shares > 0 ? v / shares : 1;
    const newMonth = i === 0 || dates[i].slice(0, 7) !== dates[i - 1].slice(0, 7);
    if (i === 0 || (dca && newMonth)) {
      const amt = opt.amount;
      shares += amt / navPrev; inv += amt; v += amt;
      flows.push([dates[i], -amt]);
      for (const k of keys) units[k] += amt * w[k] / prices[k][i];
    }
    if (i > 0 && opt.rebal !== 'hold' && periodKey(dates[i], opt.rebal) !== periodKey(dates[i - 1], opt.rebal)) {
      for (const k of keys) units[k] = v * w[k] / prices[k][i];
    }
    value[i] = v; invested[i] = inv; nav[i] = v / shares;
  }
  return { nav, value, invested, flows };
}

function xirr(flows, endDate, endValue, guess = 0.1) {
  const t0 = D(flows[0][0]);
  const cf = flows.map(([d, v]) => [(D(d) - t0) / 864e5 / 365, v]);
  cf.push([(D(endDate) - t0) / 864e5 / 365, endValue]);
  const f = (r) => { let s = 0, ds = 0; for (const [t, v] of cf) { const d = Math.pow(1 + r, -t); s += v * d; ds -= t * v * d / (1 + r); } return [s, ds]; };
  let r = isNum(guess) ? guess : 0.1;
  for (let it = 0; it < 40; it++) {
    const [y, dy] = f(r);
    if (!isNum(y) || !isNum(dy) || dy === 0) break;
    const nr = r - y / dy;
    if (!isNum(nr)) break;
    if (Math.abs(nr - r) < 1e-8) return nr;
    r = Math.max(-0.9999, Math.min(nr, 100));
  }
  let lo = -0.9999, hi = 100;
  for (let it = 0; it < 200; it++) { const m = (lo + hi) / 2; if (f(m)[0] > 0) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

function analyze(sim, dates, opt) {
  const { nav, value, invested, flows } = sim, n = dates.length;
  const years = days(dates[0], dates[n - 1]) / 365;
  const cagr = Math.pow(nav[n - 1], 1 / Math.max(years, 1e-6)) - 1;
  const dca = opt.mode === 'dca';
  const cum = dca ? value[n - 1] / invested[n - 1] - 1 : nav[n - 1] - 1;
  const ann = dca ? xirr(flows, dates[n - 1], value[n - 1]) : cagr;
  // 回撤
  const dd = new Float64Array(n);
  let peak = 0, peakI = 0, mdd = 0, mddPeak = 0, mddTrough = 0, longest = 0, uwStart = 0;
  for (let i = 0; i < n; i++) {
    if (nav[i] >= peak) { if (peak && i > 0 && dd[i - 1] < 0) longest = Math.max(longest, days(dates[peakI], dates[i])); peak = nav[i]; peakI = i; }
    dd[i] = nav[i] / peak - 1;
    if (dd[i] < mdd) { mdd = dd[i]; mddPeak = peakI; mddTrough = i; }
  }
  if (dd[n - 1] < 0) longest = Math.max(longest, days(dates[peakI], dates[n - 1]));
  let recover = null;
  for (let i = mddTrough; i < n; i++) if (nav[i] >= nav[mddPeak]) { recover = dates[i]; break; }
  // 波动
  let sum = 0, sum2 = 0;
  for (let i = 1; i < n; i++) { const r = Math.log(nav[i] / nav[i - 1]); sum += r; sum2 += r * r; }
  const m = sum / (n - 1), sd = Math.sqrt(Math.max(0, (sum2 - (n - 1) * m * m) / (n - 2)));
  const vol = sd * Math.sqrt((n - 1) / Math.max(years, 1e-6));
  // 分年度
  const yearly = {};
  let prevI = 0;
  for (let i = 0; i < n; i++) {
    if (i === n - 1 || dates[i + 1].slice(0, 4) !== dates[i].slice(0, 4)) {
      const y = dates[i].slice(0, 4);
      const partial = (prevI === 0 && dates[0].slice(5) > '01-10') || (i === n - 1 && dates[i].slice(5) < '12-24');
      yearly[y] = { r: (nav[i] / nav[prevI] - 1) * 100, partial };
      prevI = i;
    }
  }
  return {
    dd, cum: cum * 100, ann: ann * 100, cagr: cagr * 100, vol: vol * 100, mdd: mdd * 100,
    mddPeak: dates[mddPeak], mddTrough: dates[mddTrough], recover, longest,
    sharpe: vol > 0 ? (cagr - RF) / vol : null, calmar: mdd < 0 ? cagr / -mdd : null,
    end: value[n - 1], invested: invested[n - 1], yearly,
  };
}

function curves(sim, a, dates, opt) {
  const { nav, value, invested, flows } = sim, n = dates.length;
  const cum = [], annual = [], roll = [], dd = [];
  const dca = opt.mode === 'dca';
  let j = 0, guess = 0.1, fi = 0;
  const fl = [];
  for (let i = 0; i < n; i++) {
    const t = dates[i];
    cum.push({ time: t, value: ((dca ? value[i] / invested[i] : nav[i]) - 1) * 100 });
    dd.push({ time: t, value: a.dd[i] * 100 });
    const el = days(dates[0], t);
    while (fi < flows.length && flows[fi][0] <= t) fl.push(flows[fi++]);
    if (el >= 365) {
      let v;
      if (dca && fl.length > 1) {
        guess = xirr(fl, t, value[i], guess);
        v = guess;
      } else v = Math.expm1(Math.log(nav[i]) * 365 / el);
      annual.push(isNum(v * 100) ? { time: t, value: v * 100 } : { time: t });
    } else annual.push({ time: t });
    const back = addDays(t, -365);
    while (j < i && dates[j + 1] <= back) j++;
    roll.push(el >= 365 ? { time: t, value: (nav[i] / nav[j] - 1) * 100 } : { time: t });
  }
  return { cum, annual, roll, dd };
}

/* ------------------------------------------------------ 组合：界面状态 */
let retChart, ddChart, RET = {}, DDS = {}, CALC = null, syncing = false;

function normalizeWeights(changed, value, p = S.pf) {
  const keys = p.assets;
  const others = keys.filter((k) => k !== changed && !p.locks[k]);
  const lockedSum = keys.filter((k) => k !== changed && p.locks[k]).reduce((a, k) => a + p.weights[k], 0);
  const max = 100 - lockedSum;
  value = Math.max(0, Math.min(Math.round(value), max));
  if (!others.length) value = max;
  p.weights[changed] = value;
  const rest = max - value, base = others.reduce((a, k) => a + p.weights[k], 0);
  const raw = others.map((k) => (base > 0 ? rest * p.weights[k] / base : rest / others.length));
  const fl = raw.map(Math.floor);
  let left = rest - fl.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - fl[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { fl[i]++; left--; } });
  others.forEach((k, i) => (p.weights[k] = fl[i]));
}

function renderPresets() {
  const match = PRESETS.find((pr) => Object.keys(pr.w).length === S.pf.assets.length && S.pf.assets.every((k) => pr.w[k] === S.pf.weights[k]));
  $('#presets').innerHTML = '<small>快捷配比</small>' + PRESETS.map((p) => `<button data-id="${p.id}" class="${match === p ? 'on' : ''}" title="${Object.entries(p.w).map(([k, v]) => META[k].name + ' ' + v + '%').join(' / ')}">${p.name}</button>`).join('');
}
function renderWeights() {
  const p = S.pf;
  $('#weights').innerHTML = p.assets.map((k) => {
    const m = META[k];
    return `<div class="w-row ${p.locks[k] ? 'locked' : ''}" data-k="${k}" style="--c:${m.color}">
      <div class="w-name"><i style="background:${m.color}"></i><b>${m.name}</b><small>${m.code}</small></div>
      <input type="range" min="0" max="100" step="1" aria-label="${m.name} 权重">
      <div class="w-num"><input type="number" min="0" max="100" step="1" aria-label="${m.name} 权重"><span>%</span></div>
      <button class="icon-btn lock ${p.locks[k] ? 'on' : ''}" title="${p.locks[k] ? '解除锁定' : '锁定此权重'}">${svgLock(p.locks[k])}</button>
      <button class="icon-btn del" title="移除" ${p.assets.length <= 1 ? 'disabled' : ''}>✕</button>
    </div>`;
  }).join('');
  syncWeightInputs();
}
function syncWeightInputs() {
  const p = S.pf;
  const othersFree = (k) => p.assets.some((x) => x !== k && !p.locks[x]);
  for (const row of $$('.w-row')) {
    const k = row.dataset.k, v = p.weights[k];
    const [range, num] = $$('input', row);
    range.value = v; if (document.activeElement !== num) num.value = v;
    range.disabled = num.disabled = !!p.locks[k] || !othersFree(k);
    range.style.background = '';
  }
  renderDonut(); renderPresets();
}
function renderDonut() {
  const p = S.pf, r = 48, c = 2 * Math.PI * r;
  let off = 0;
  $('#donut').innerHTML = `<circle cx="60" cy="60" r="${r}" fill="none" stroke="#222838" stroke-width="14"/>` +
    p.assets.filter((k) => p.weights[k] > 0).map((k) => {
      const len = p.weights[k] / 100 * c;
      const s = `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${META[k].color}" stroke-width="14" stroke-dasharray="${Math.max(0, len - 1.5)} ${c}" stroke-dashoffset="${-off}"><title>${META[k].name} ${p.weights[k]}%</title></circle>`;
      off += len; return s;
    }).join('');
  const tot = p.assets.reduce((a, k) => a + p.weights[k], 0);
  $('#donut-total').textContent = tot + '%';
  $('#donut-sub').textContent = `${p.assets.filter((k) => p.weights[k] > 0).length} 个资产`;
}
function renderSettings() {
  const p = S.pf;
  seg($('#s-range'), [['1Y', '1年'], ['3Y', '3年'], ['5Y', '5年'], ['ALL', '全部']], p.range, (v) => { p.range = v; p.start = null; schedule(); });
  seg($('#s-rebal'), [['hold', '不再平衡'], ['month', '每月'], ['quarter', '每季'], ['year', '每年']], p.rebal, (v) => { p.rebal = v; schedule(); });
  seg($('#s-mode'), [['lump', '一次性投入'], ['dca', '每月定投']], p.mode, (v) => {
    p.mode = v; p.amount = v === 'dca' ? 5000 : 100000; renderSettings(); schedule();
  });
  seg($('#s-ccy'), [['CNY', '人民币'], ['USD', '美元']], p.ccy, (v) => { p.ccy = v; schedule(); });
  $('#s-amount-label').textContent = p.mode === 'dca' ? '每月投入' : '初始投入';
  $('#s-amount').value = p.amount;
}
function benchList() {
  const out = [];
  for (const id of S.pf.benches) {
    if (id.startsWith('plan:')) {
      const pl = S.plans.find((x) => 'plan:' + x.id === id);
      if (pl) out.push({ id, name: pl.name, color: pl.color, weights: pl.weights, plan: true });
    } else if (META[id]) out.push({ id, name: META[id].name, color: META[id].color, weights: { [id]: 100 } });
  }
  return out;
}
function renderBenchChips() {
  $('#bench-chips').innerHTML = `<span class="chip main"><i style="background:${PF_COLOR}"></i>我的组合</span>` +
    benchList().map((b) => `<span class="chip" data-id="${b.id}"><i style="background:${b.color}"></i>${h(b.name)}<button title="移除对比">×</button></span>`).join('');
}
function popList(el, groups, onPick) {
  el.innerHTML = groups.map(([title, items]) => items.length ? `<h6>${title}</h6>` + items.map((it) =>
    `<button data-v="${it.v}" ${it.disabled ? 'disabled' : ''}><i style="background:${it.color}"></i>${h(it.name)}<small>${h(it.sub || '')}</small>${it.del ? `<span class="icon-btn del-plan" data-del="${it.v}" title="删除方案">✕</span>` : ''}</button>`).join('') : '').join('');
  el.onclick = (e) => {
    const del = e.target.closest('[data-del]');
    if (del) { e.stopPropagation(); onPick(del.dataset.del, true); return; }
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    el.hidden = true; onPick(b.dataset.v);
  };
}
function openAddAsset() {
  const pop = $('#add-pop');
  popList(pop, GROUPS.map((g) => [g, Object.keys(META).filter((k) => META[k].group === g).map((k) => ({ v: k, name: META[k].name, sub: META[k].code, color: META[k].color, disabled: S.pf.assets.includes(k) }))]), (k) => {
    S.pf.assets.push(k); S.pf.weights[k] = 0; renderWeights(); schedule();
    toast(`已添加 ${META[k].name}，拖动滑块分配权重`);
  });
  pop.hidden = !pop.hidden; $('#bench-pop').hidden = true;
}
function openAddBench() {
  const pop = $('#bench-pop');
  const plans = S.plans.map((pl) => ({ v: 'plan:' + pl.id, name: pl.name, sub: Object.entries(pl.weights).filter(([, w]) => w > 0).map(([k, w]) => `${META[k].name}${w}`).join(' '), color: pl.color, disabled: S.pf.benches.includes('plan:' + pl.id), del: true }));
  popList(pop, [['我保存的方案', plans], ...GROUPS.map((g) => [g, Object.keys(META).filter((k) => META[k].group === g).map((k) => ({ v: k, name: META[k].name, sub: META[k].code, color: META[k].color, disabled: S.pf.benches.includes(k) }))])], (id, del) => {
    if (del) {
      S.plans = S.plans.filter((p) => 'plan:' + p.id !== id); S.pf.benches = S.pf.benches.filter((b) => b !== id);
      openAddBench(); pop.hidden = false; schedule(); return;
    }
    S.pf.benches.push(id); schedule();
  });
  pop.hidden = !pop.hidden; $('#add-pop').hidden = true;
}

/* ----------------------------------------------------- 组合：计算与绘图 */
let pending = false, calcToken = 0;
function schedule() {
  save();
  renderBenchChips();
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; recompute(); });
}

async function recompute() {
  const token = ++calcToken, p = S.pf;
  const series = [{ id: 'pf', name: '我的组合', color: PF_COLOR, weights: Object.fromEntries(p.assets.map((k) => [k, p.weights[k]])), main: true }, ...benchList()];
  const keys = [...new Set(series.flatMap((s) => Object.keys(s.weights).filter((k) => s.weights[k] > 0)))];
  let loaded;
  try { loaded = await Promise.all([...keys, 'usdcny'].map(loadSeries)); } catch { toast('行情加载失败，请检查网络后重试'); return; }
  if (token !== calcToken) return;
  const data = Object.fromEntries(loaded.map((s) => [s.key, s]));
  // 统一日历：工作日并集
  const firstAll = keys.map((k) => data[k].dates[0]).sort().at(-1);
  const lastAll = keys.map((k) => data[k].dates.filter(weekday).at(-1)).sort().at(-1);
  const want = p.start || (p.range === 'ALL' ? '0000-00-00' : addDays(lastAll, -{ '1Y': 365, '3Y': 1095, '5Y': 1826 }[p.range]));
  const start = want > firstAll ? want : firstAll;
  const limiter = keys.find((k) => data[k].dates[0] === firstAll);
  const set = new Set();
  for (const k of keys) for (const d of data[k].dates) if (d >= start && d <= lastAll && weekday(d)) set.add(d);
  const dates = [...set].sort();
  if (dates.length < 30) { toast('回测区间太短'); return; }
  const fxS = data.usdcny;
  const ffill = (s) => {
    const out = new Float64Array(dates.length); let j = idxAtOrBefore(s.dates, dates[0]);
    for (let i = 0; i < dates.length; i++) { while (j + 1 < s.dates.length && s.dates[j + 1] <= dates[i]) j++; out[i] = j >= 0 ? s.close[j] : s.close[0]; }
    return out;
  };
  const fxA = ffill(fxS);
  const prices = {};
  for (const k of keys) { const raw = ffill(data[k]); prices[k] = raw.map((v, i) => v * ccyFactor(META[k].ccy, p.ccy, fxA[i])); }
  const opt = { mode: p.mode, rebal: p.rebal, amount: Math.max(100, +p.amount || 0) };
  const out = series.map((s) => {
    const sim = simulate(s.weights, dates, prices, opt);
    const a = analyze(sim, dates, opt);
    return { ...s, sim, a, c: curves(sim, a, dates, opt) };
  });
  CALC = { dates, out, opt, start, want, limiter, idx: new Map(dates.map((d, i) => [d, i])) };
  $('#portfolio-sources').textContent = loaded.map(s => {
    const label = META[s.key]?.name || '美元兑人民币';
    return label + ' · ' + (s.source || '来源未标注') + (s.stale ? '（缓存）' : '') + ' · 截至 ' + s.dates.at(-1);
  }).join(' ｜ ');
  $('#s-start').value = dates[0];
  $('#s-start').min = firstAll; $('#s-start').max = addDays(lastAll, -60);
  $('#r-window').textContent = `${dates[0]} 至 ${dates.at(-1)} · ${p.ccy === 'CNY' ? '人民币' : '美元'}计价 · ${{ hold: '不再平衡', month: '每月再平衡', quarter: '每季再平衡', year: '每年再平衡' }[p.rebal]}`;
  drawPortfolio();
}

// Keep the entire simulation on both axes. Changing the visible range never
// restarts the simulation or changes the high-water mark used for drawdowns.
function linkStrategyCharts(charts, elements, picker) {
  const scales = charts.map(chart => chart.timeScale());
  let owner = 0, dates = [];
  elements.forEach((el,i) => {
    const takeControl = () => { owner = i; };
    for (const target of [el,el.previousElementSibling]) {
      target.addEventListener('pointerdown',takeControl,true);
      target.addEventListener('wheel',takeControl,{capture:true,passive:true});
      target.addEventListener('click',takeControl,true);
    }
    scales[i].subscribeVisibleLogicalRangeChange(range => {
      if (!range || owner !== i || !dates.length) return;
      const other = scales[1-i], current = other.getVisibleLogicalRange();
      if (current && Math.abs(range.from-current.from)<0.0001 && Math.abs(range.to-current.to)<0.0001) return;
      other.setVisibleLogicalRange(range);
    });
  });
  function resetView() {
    if (!dates.length) return;
    const startDate = picker.value === 'ALL' ? dates[0] : periodStart(picker.value,dates.at(-1));
    const first = dates.findIndex(date => date >= startDate);
    const range = {from:Math.max(0,first),to:dates.length-1};
    scales.forEach(scale => scale.setVisibleLogicalRange(range));
  }
  picker.onchange = event => { event.stopPropagation(); resetView(); };
  return {setDates(next, previousView){
    const same = next.length === dates.length && next.every((date,i) => date === dates[i]);
    dates = next;
    if (same && previousView) scales.forEach(scale => scale.setVisibleLogicalRange(previousView));
    else resetView();
  }, resetView};
}
let customWindow, pdfWindow;
function initPortfolioCharts() {
  const elements = [$('#ret-chart'),$('#dd-chart')];
  [retChart,ddChart] = elements.map(el => makeChart(el,{},() => customWindow.resetView()));
  customWindow = linkStrategyCharts([retChart,ddChart],elements,$('#custom-visible-period'));
  retChart.timeScale().subscribeVisibleTimeRangeChange(() => legends());
  const cross = (src, dst, dstMap) => src.subscribeCrosshairMove((prm) => {
    if (syncing) return;
    const i = prm.time && CALC ? CALC.idx.get(formatDate(prm.time)) : undefined;
    legends(i);
    syncing = true;
    const s = dstMap.pf;
    if (i === undefined || !s) dst.clearCrosshairPosition();
    else {
      const early = dst === retChart && S.pf.retMode === 'annual' && days(CALC.dates[0], CALC.dates[i]) < 365;
      const pt = (dst === ddChart ? CALC.out[0].c.dd : CALC.out[0].c[early ? 'cum' : S.pf.retMode])[i];
      if (pt && isNum(pt.value)) dst.setCrosshairPosition(pt.value, prm.time, early ? RET['early:pf'] : s); else dst.clearCrosshairPosition();
    }
    syncing = false;
  });
  cross(retChart, ddChart, DDS); cross(ddChart, retChart, RET);
}

function drawPortfolio() {
  if (!CALC) return;
  const { out } = CALC, mode = S.pf.retMode;
  const previousView = retChart.timeScale().getVisibleLogicalRange();
  for (const [chart, store] of [[retChart, RET], [ddChart, DDS]]) for (const id of Object.keys(store)) { chart.removeSeries(store[id]); delete store[id]; }
  // 先画基准，最后画“我的组合”，保证主线在最上层
  for (const s of [...out.slice(1), out[0]]) {
    const base = { color: s.color, lineWidth: s.main ? 3 : 1.5, lineStyle: s.plan && mode !== 'annual' ? 2 : 0, priceLineVisible: false, lastValueVisible: false, priceFormat: pctFmt, crosshairMarkerRadius: s.main ? 4 : 3 };
    RET[s.id] = retChart.addLineSeries(base);
    RET[s.id].setData(s.c[mode]);
    if (mode === 'annual') {
      const early = retChart.addLineSeries({...base,lineStyle:2,lastValueVisible:false});
      RET['early:' + s.id] = early;
      early.setData(s.c.cum.filter(point => days(CALC.dates[0], point.time) < 365));
    }
    if (s.main) {
      DDS[s.id] = ddChart.addBaselineSeries({
        baseValue: { type: 'price', price: 0 }, lineWidth: 2, priceFormat: pctFmt, priceLineVisible: false, lastValueVisible: false,
        topLineColor: 'transparent', topFillColor1: 'transparent', topFillColor2: 'transparent',
        bottomLineColor: s.color, bottomFillColor1: alpha(s.color, 0.10), bottomFillColor2: alpha(s.color, 0.02),
      });
      DDS[s.id].setData(s.c.dd);
      DDS[s.id].setMarkers([{ time: s.a.mddTrough, position: 'belowBar', color: s.color, shape: 'arrowUp', text: '最大回撤 ' + pct(s.a.mdd) }]);
    } else {
      DDS[s.id] = ddChart.addLineSeries({ ...base, lineWidth: 1.2, lastValueVisible: false });
      DDS[s.id].setData(s.c.dd);
    }
  }
  customWindow.setDates(CALC.dates, previousView);
  const dca = CALC.opt.mode === 'dca';
  $('#annual-key').hidden = mode !== 'annual';
  $('#ret-note').textContent = {
    annual: dca ? '年化收益 = 从起点到当日的资金加权内部收益率（XIRR）；持有满一年起展示。' : '年化收益 = 从起点持有到当日的复合年化收益率；持有满一年起展示。',
    cum: dca ? '累计收益 = 账户市值 / 累计投入 − 1。' : '累计收益 = 当日净值 / 期初 − 1。',
    roll: '滚动 1 年 = 截至当日过去 12 个月的收益（按单位净值），可观察不同时点买入持有一年的体验。',
  }[mode] + (CALC.want < CALC.start ? `　起点受 ${META[CALC.limiter].name} 数据起始日 ${CALC.start} 限制。` : '');
  legends();
  renderKpis(); renderCompare(); renderYears();
}

function legends(i) {
  if (!CALC) return;
  const end = retChart.timeScale().getVisibleRange()?.to;
  const idx = i ?? (end ? idxAtOrBefore(CALC.dates, formatDate(end)) : CALC.dates.length - 1);
  if (idx < 0) return;
  const mode = S.pf.retMode === 'annual' && days(CALC.dates[0], CALC.dates[idx]) < 365 ? 'cum' : S.pf.retMode;
  $('#readout-date').textContent = (i === undefined ? '视窗末日 · ' : '光标日期 · ') + CALC.dates[idx];
  $('#readout-return').textContent = { annual:'年化收益', cum:'累计收益', roll:'近一年收益' }[mode];
  $('#readout-rows').innerHTML = CALC.out.map(s => `<tr class="${s.main ? 'main' : ''}"><td><div class="nm"><i style="background:${s.color}"></i>${h(s.name)}</div></td><td>${pct(s.c[mode][idx]?.value)}</td><td>${pct(s.c.dd[idx]?.value)}</td></tr>`).join('');
}

function renderKpis() {
  const s = CALC.out[0], a = s.a, b = CALC.out[1], ccy = S.pf.ccy, dca = CALC.opt.mode === 'dca';
  const ys = Object.entries(a.yearly).filter(([, v]) => !v.partial);
  const best = ys.sort((x, y) => y[1].r - x[1].r)[0];
  const k = [
    ['累计收益', `<b class="${cls(a.cum)}">${pct(a.cum)}</b>`, b ? `对比${h(b.name)} ${pct(a.cum - b.a.cum, 1)}` : ''],
    [dca ? '年化收益 (XIRR)' : '年化收益', `<b class="${cls(a.ann)}">${pct(a.ann)}</b>`, best ? `最好年份 ${best[0]} ${pct(best[1].r, 1)}` : ''],
    ['最大回撤', `<b class="down">${pct(a.mdd)}</b>`, `${a.mddPeak.slice(2)} → ${a.mddTrough.slice(2)}`],
    ['年化波动', `<b>${pct(a.vol, 2, false)}</b>`, `最长水下 ${Math.round(a.longest)} 天`],
    ['夏普比率', `<b>${isNum(a.sharpe) ? a.sharpe.toFixed(2) : '—'}</b>`, '无风险利率 2%'],
    ['卡玛比率', `<b>${isNum(a.calmar) ? a.calmar.toFixed(2) : '—'}</b>`, '年化 ÷ 最大回撤'],
    ['期末资产', `<b>${money(a.end, ccy)}</b>`, `投入 ${money(a.invested, ccy)} · 盈亏 <span class="${cls(a.end - a.invested)}">${money(Math.abs(a.end - a.invested), ccy).replace(/^/, a.end >= a.invested ? '+' : '−')}</span>`],
  ];
  $('#kpis').innerHTML = k.map(([l, v, sub]) => `<div class="kpi"><small>${l}</small>${v}<span>${sub}</span></div>`).join('');
}
function renderCompare() {
  const out = CALC.out, ccy = S.pf.ccy, dca = CALC.opt.mode === 'dca';
  const cols = [
    ['累计收益', (a) => a.cum, 'max', (v) => span(v)],
    [dca ? '年化(XIRR)' : '年化收益', (a) => a.ann, 'max', (v) => span(v)],
    ['年化波动', (a) => a.vol, 'min', (v) => pct(v, 2, false)],
    ['最大回撤', (a) => a.mdd, 'max', (v) => `<span class="down">${pct(v)}</span>`],
    ['回撤区间', null, null, (_, a) => `<small>${a.mddPeak} → ${a.mddTrough}</small>`],
    ['修复日期', null, null, (_, a) => (a.recover ? `<small>${a.recover}</small>` : '<small>尚未修复</small>')],
    ['最长水下', (a) => -a.longest, 'max', (_, a) => `${Math.round(a.longest)} 天`],
    ['夏普', (a) => a.sharpe, 'max', (v) => (isNum(v) ? v.toFixed(2) : '—')],
    ['卡玛', (a) => a.calmar, 'max', (v) => (isNum(v) ? v.toFixed(2) : '—')],
    ['期末资产', (a) => a.end, 'max', (v) => money(v, ccy)],
  ];
  const best = cols.map(([, f, dir]) => (f && out.length > 1 ? (dir === 'max' ? Math.max : Math.min)(...out.map((s) => f(s.a)).filter(isNum)) : null));
  $('#cmp-table').innerHTML = `<thead><tr><th>组合 / 基准</th>${cols.map((c) => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>` +
    out.map((s) => `<tr class="${s.main ? 'main' : ''}"><td><div class="nm"><i style="background:${s.color}"></i>${h(s.name)}${s.main ? '<small>当前配比</small>' : s.plan ? '<small>方案</small>' : ''}</div></td>` +
      cols.map(([, f, , fmt], ci) => { const v = f ? f(s.a) : null; return `<td class="${f && best[ci] === v ? 'best' : ''}">${fmt(v, s.a)}</td>`; }).join('') + '</tr>').join('') + '</tbody>';
}
function renderYears() {
  const out = CALC.out, years = Object.keys(out[0].a.yearly);
  $('#year-table').innerHTML = `<thead><tr><th>组合 / 基准</th>${years.map((y) => `<th>${y}${out[0].a.yearly[y].partial ? '<sup title="不满一年">*</sup>' : ''}</th>`).join('')}</tr></thead><tbody>` +
    out.map((s) => `<tr class="${s.main ? 'main' : ''}"><td><div class="nm"><i style="background:${s.color}"></i>${h(s.name)}</div></td>` +
      years.map((y) => { const v = s.a.yearly[y]?.r; const best = Math.max(...out.map((o) => o.a.yearly[y]?.r ?? -Infinity)); return `<td class="${out.length > 1 && v === best ? 'best' : ''}">${span(v, 1)}</td>`; }).join('') + '</tr>').join('') +
    `</tbody>`;
}

function initPortfolio() {
  if (ready.portfolio) return;
  ready.portfolio = true;
  S.pf.assets = S.pf.assets.filter((k) => META[k]);
  S.pf.benches = S.pf.benches.filter((b) => META[b] || S.plans.some((p) => 'plan:' + p.id === b));
  initPortfolioCharts();
  renderWeights(); renderSettings(); renderBenchChips();
  seg($('#ret-mode'), [['annual', '年化收益'], ['cum', '累计收益'], ['roll', '滚动 1 年']], S.pf.retMode, (v) => { S.pf.retMode = v; save(); drawPortfolio(); });

  const w = $('#weights');
  w.addEventListener('input', (e) => {
    const row = e.target.closest('.w-row'); if (!row) return;
    if (e.target.value === '') return;
    normalizeWeights(row.dataset.k, +e.target.value);
    syncWeightInputs(); schedule();
  });
  w.addEventListener('focusout', (e) => { if (e.target.type === 'number') e.target.value = S.pf.weights[e.target.closest('.w-row').dataset.k]; });
  w.addEventListener('click', (e) => {
    const row = e.target.closest('.w-row'); if (!row) return;
    const k = row.dataset.k;
    if (e.target.closest('.lock')) { S.pf.locks[k] = !S.pf.locks[k]; renderWeights(); save(); }
    if (e.target.closest('.del') && S.pf.assets.length > 1) {
      const wv = S.pf.weights[k];
      S.pf.assets = S.pf.assets.filter((x) => x !== k); delete S.pf.weights[k]; delete S.pf.locks[k];
      if (wv > 0) { const tgt = S.pf.assets.find((x) => !S.pf.locks[x]) || S.pf.assets[0]; S.pf.locks[tgt] = false; normalizeWeights(tgt, S.pf.weights[tgt] + wv); }
      renderWeights(); schedule();
    }
  });
  $('#presets').onclick = (e) => {
    const b = e.target.closest('button[data-id]'); if (!b) return;
    const pr = PRESETS.find((x) => x.id === b.dataset.id);
    S.pf.assets = Object.keys(pr.w); S.pf.weights = { ...pr.w }; S.pf.locks = {};
    renderWeights(); schedule();
  };
  $('#add-asset').onclick = (e) => { e.stopPropagation(); openAddAsset(); };
  $('#add-bench').onclick = (e) => { e.stopPropagation(); openAddBench(); };
  document.addEventListener('click', (e) => { if (!e.target.closest('.pop')) { $('#add-pop').hidden = true; $('#bench-pop').hidden = true; } });
  $('#bench-chips').onclick = (e) => {
    const chip = e.target.closest('.chip[data-id]');
    if (chip && e.target.closest('button')) { S.pf.benches = S.pf.benches.filter((b) => b !== chip.dataset.id); schedule(); }
  };
  $('#s-start').onchange = (e) => { if (!e.target.value) return; S.pf.start = e.target.value; S.pf.range = 'custom'; renderSettings(); schedule(); };
  $('#s-amount').onchange = (e) => { S.pf.amount = Math.max(100, +e.target.value || 0); e.target.value = S.pf.amount; schedule(); };
  $('#save-plan').onclick = () => {
    if (S.plans.length >= 5) { toast('最多保存 5 个方案，请先在“添加对比”里删除旧方案'); return; }
    const used = new Set(S.plans.map((p) => p.name));
    const name = $('#plan-name').value.trim() || '方案' + 'ABCDEFGH'.split('').find((c) => !used.has('方案' + c));
    const color = PLAN_COLORS.find((c) => !S.plans.some((p) => p.color === c)) || PLAN_COLORS[0];
    const id = Date.now().toString(36);
    S.plans.push({ id, name, color, weights: Object.fromEntries(S.pf.assets.map((k) => [k, S.pf.weights[k]])) });
    S.pf.benches.push('plan:' + id);
    $('#plan-name').value = '';
    schedule();
    toast(`已保存为${name}并加入对比。继续调整配比，可直接比较新旧方案`);
  };
  schedule();
}

let pdfCharts;
const reportWeights = {regular:[50,15,15,20,0], a8:[45,10,10,15,20], a9:[30,10,5,15,40]};
const sleeves = ['标普 500','中国权益','BTC','黄金','债券'];
function pdfWeights(profile) {
  return S.pdfAllocations?.[profile] || reportWeights[profile];
}
function renderPdfWeights() {
  const weights = pdfWeights($('#pdf-plan').value);
  $('#pdf-weights').innerHTML = sleeves.map((name,i) => `<label>${name}<input type="range" aria-label="${name} 定投配比" data-index="${i}" min="0" max="100" value="${weights[i]}"><output>${weights[i]}%</output></label>`).join('');
}
$('#pdf-weights').oninput = e => {
  const profile = $('#pdf-plan').value;
  const weights = [...pdfWeights(profile)];
  normalizeWeights(Number(e.target.dataset.index), Number(e.target.value), {weights,assets:weights.map((_,i)=>i),locks:{}});
  S.pdfAllocations ||= {};
  S.pdfAllocations[profile] = weights;
  $$('#pdf-weights input').forEach((input,i) => {
    input.value = weights[i];
    input.nextElementSibling.value = weights[i] + '%';
  });
  save();
  drawPdfReplay();
};
$('#pdf-reset').onclick = () => {
  if (S.pdfAllocations) delete S.pdfAllocations[$('#pdf-plan').value];
  save(); renderPdfWeights(); drawPdfReplay();
};
function drawPdfReplay() {
  const profile = $('#pdf-plan').value;
  const simulate = weights => MonthlyReplay.run(weights, profile === 'regular', $('#pdf-swing').checked, Number($('#pdf-years').value));
  const result = simulate(reportWeights[profile]);
  const weights = pdfWeights(profile);
  const custom = weights.some((v,i)=>v !== reportWeights[profile][i]) ? simulate(weights) : null;
  const previousView = pdfCharts?.[0].chart.timeScale().getVisibleLogicalRange();
  const lines = [['strategy','原定投策略','#4c8dff'],['sp','标普全收益','#eab308'],['sse','上证50 ETF','#f472b6'],['strategy','自定义定投','#22b38b']];
  if (!pdfCharts) {
    pdfCharts = ['#pdf-returns','#pdf-drawdown'].map(selector => {
      const chart = makeChart($(selector),{},() => pdfWindow.resetView());
      const series = lines.map(([,title,color]) => chart.addLineSeries({title,color,priceFormat:pctFmt,lineWidth:2,priceLineVisible:false}));
      return {chart,series};
    });
    pdfWindow = linkStrategyCharts(pdfCharts.map(item=>item.chart),[$('#pdf-returns'),$('#pdf-drawdown')],$('#pdf-visible-period'));
  }
  pdfCharts.forEach(({chart,series},i) => {
    lines.forEach(([key],j) => series[j].setData((j === 3 ? custom?.points || [] : result.points).map(p => {
      const value = p[i ? 'dd' : 'annual'][key];
      return isNum(value) ? {time:p.date,value} : {time:p.date};
    })));
  });
  pdfWindow.setDates(result.points.map(point=>point.date),previousView);
  const end = result.points.at(-1);
  $('#pdf-result').textContent = result.points[0].date + ' 至 ' + end.date + ' · 人民币 · 报告快照回放 · 年化 ' + pct(end.annual.strategy) + ' · 最大回撤 ' + pct(result.worst) + (custom ? ' ｜ 自定义定投 · 年化 ' + pct(custom.points.at(-1).annual.strategy) + ' · 最大回撤 ' + pct(custom.worst) : '');
}
function showPortfolioMethod() {
  const report = S.portfolioMethod === 'report';
  $$('#pf-method button').forEach(button => {
    const selected = button.dataset.method === (report ? 'report' : 'custom');
    button.classList.toggle('on',selected); button.setAttribute('aria-pressed',String(selected));
  });
  $('#pdf-replay').hidden = !report;
  $('#custom-replay').hidden = report;
  requestAnimationFrame(() => {
    if (report && !$('#pdf-replay').hidden) { renderPdfWeights(); drawPdfReplay(); }
    if (!report && !$('#custom-replay').hidden) initPortfolio();
  });
}
$('#pf-method').onclick = e => {
  const button = e.target.closest('[data-method]');
  if (button) { S.portfolioMethod = button.dataset.method; save(); showPortfolioMethod(); }
};
$('#pdf-plan').onchange = () => { renderPdfWeights(); drawPdfReplay(); };
$('#pdf-years').onchange = $('#pdf-swing').onchange = drawPdfReplay;
/* ------------------------------------------------------------- 全局 */
function route() {
  const tab = location.hash === '#portfolio' ? 'portfolio' : 'overview';
  $$('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
  $('#view-overview').hidden = tab !== 'overview';
  $('#view-portfolio').hidden = tab !== 'portfolio';
  if (tab === 'portfolio') showPortfolioMethod();
  else if (ready.overview) requestAnimationFrame(() => { renderCards(); renderFund(); });
}
function applyColorMode() {
  document.body.classList.toggle('us-color', S.colorMode === 'us');
  $$('#color-mode button').forEach((b) => b.classList.toggle('on', b.dataset.v === S.colorMode));
  if (ready.overview) { renderCards(); renderDetail(true); renderReturns(); }
  if (CALC) drawPortfolio();
}
$('#color-mode').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.colorMode = b.dataset.v; save(); applyColorMode(); };
$('#open-method').onclick = () => $('#method').showModal();
$('#close-method').onclick = () => $('#method').close();
window.addEventListener('hashchange', route);

applyColorMode();
route();
pollQuotes();
connectBtc();
initOverview().catch((e) => { console.error(e); toast('行情加载失败：请通过 启动衡策Pro.command 打开'); });
setInterval(pollQuotes, 15000);
})();
