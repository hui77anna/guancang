/* 观仓 · 看清资产怎么变，检验配置与纪律
 * 今日：最近 1 日投资盈亏 + 四项市场 + 归因 + 区间走势
 * 持仓：累计净盈亏 + 配置对目标 + 对账 + 权重趋势 + 已平仓
 * 策略：配置回测 + 定投策略（《定投资产配置建议》v2 买卖规则）
 * Beta：行情为真实数据；账本为合成演示账本；定投策略按报告规则、用公开行情重算。
 */
(() => {
'use strict';
const LW = window.LightweightCharts;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ================================================================ 基础 */
const SVG = (d, w = 16) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  lock: SVG('<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'),
  unlock: SVG('<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>'),
  x: SVG('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
  xs: SVG('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', 12),
  minus: SVG('<path d="M5 12h14"/>', 14),
  plus: SVG('<path d="M5 12h14"/><path d="M12 5v14"/>', 14),
};
/** 里程表式数字（参考 bencho Rolling counter）：每列 0–9 竖排，从旧值滚到新值，右边的列先动 */
function roll(el, text) {
  text = String(text);
  const prev = el._t === undefined ? null : [...el._t].filter((c) => /\d/.test(c));
  const ds = [...text].filter((c) => /\d/.test(c));
  el.innerHTML = [...text].map((c) => (/\d/.test(c) ? '<span class="rc-col"><span class="rc-strip">' + '0123456789'.split('').map((d) => `<span>${d}</span>`).join('') + '</span></span>' : `<span class="rc-ch">${esc(c)}</span>`)).join('');
  el.setAttribute('aria-label', text); el._t = text;
  const strips = [...el.querySelectorAll('.rc-strip')];
  strips.forEach((st, i) => { const back = ds.length - 1 - i, from = prev ? prev[prev.length - 1 - back] ?? '0' : ds[i]; st.style.transition = 'none'; st.style.transform = `translateY(${-from * 10}%)`; });
  if (!prev || prev.join('') === ds.join('')) return;
  void el.offsetWidth;
  strips.forEach((st, i) => { const back = ds.length - 1 - i; st.style.transition = ''; st.style.transitionDelay = back * 35 + 'ms'; st.style.transform = `translateY(${-ds[i] * 10}%)`; });
}
/** 滑块已选部分的填充（shadcn Slider 的 Range） */
const paintRanges = (root = document) => root.querySelectorAll('input[type=range]').forEach((r) => r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100) + '%'));
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const MINUS = '−';
const cls = (v) => (!isNum(v) || Math.abs(v) < 1e-9 ? 'flat' : v > 0 ? 'up' : 'down');
const fx = (v, d = 2) => (isNum(v) ? Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
const sign = (v) => (!isNum(v) ? '' : v > 0 ? '+' : v < 0 ? MINUS : '');
const usd = (v, d = 2) => (isNum(v) ? (v < 0 ? MINUS : '') + '$' + fx(v, d) : '—');
const susd = (v, d = 2) => (isNum(v) ? sign(v) + '$' + fx(v, d) : '—');
const pct = (v, d = 2) => (isNum(v) ? sign(v) + fx(v, d) + '%' : '—');
const upct = (v, d = 1) => (isNum(v) ? fx(v, d) + '%' : '—');
const price = (v) => (isNum(v) ? fx(v, v >= 100 ? 2 : v >= 1 ? 3 : 4) : '—');
const big = (v) => (!isNum(v) ? '—' : v >= 1e8 ? (v / 1e8).toFixed(2) + '亿' : v >= 1e4 ? (v / 1e4).toFixed(2) + '万' : v.toFixed(0));
const span = (v, d = 2) => `<span class="${cls(v)}">${pct(v, d)}</span>`;
const D = (s) => Date.parse(s + 'T00:00:00Z');
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const addDays = (s, n) => iso(D(s) + n * 864e5);
const days = (a, b) => (D(b) - D(a)) / 864e5;
const weekday = (s) => { const w = new Date(D(s)).getUTCDay(); return w !== 0 && w !== 6; };
const bj = (isoStr) => {
  if (!isoStr) return '—';
  if (isoStr.length === 10) return isoStr.slice(5);
  return new Date(isoStr).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).replace(/\//g, '-');
};
function idxAtOrBefore(arr, t) { let lo = 0, hi = arr.length - 1, a = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m] <= t) { a = m; lo = m + 1; } else hi = m - 1; } return a; }
const toast = (m) => { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2600); };
const alpha = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

const STORE = 'guancang-beta-v1';
let S; try { S = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { S = {}; }
S = { range: '5D', wrange: '1Y', srange: '5Y', target: null, ...S };
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch { /* 浏览器不让存时只在本次打开里生效 */ } };

/* ================================================================ 标的 */
const MKT = ['btc', 'sp', 'gold', 'csi500'];
const META = {
  btc:    { name: 'BTC',     code: 'BTC-USD',    ccy: 'USD', color: '#e8820c', cls: '加密', group: '加密资产' },
  sp:     { name: '标普 500',   code: 'SPX',        ccy: 'USD', color: '#2f6fdb', cls: '股票', group: '美股' },
  gold:   { name: '黄金',       code: 'COMEX 期货', ccy: 'USD', color: '#b8860b', cls: '黄金', group: '大宗商品' },
  csi500: { name: '中证 500',   code: '000905.SH',  ccy: 'CNY', color: '#7c5cc4', cls: '股票', group: 'A股' },
  eth:    { name: '以太坊',     code: 'ETH-USD',    ccy: 'USD', color: '#5b6ee1', cls: '加密', group: '加密资产' },
  csi:    { name: '沪深 300',   code: '000300.SH',  ccy: 'CNY', color: '#a0522d', group: 'A股' },
  sse50:  { name: '上证 50',    code: '000016.SH',  ccy: 'CNY', color: '#d9467a', group: 'A股' },
  cyb:    { name: '创业板指',   code: '399006.SZ',  ccy: 'CNY', color: '#e0567a', group: 'A股' },
  ndx:    { name: '纳斯达克100', code: 'NDX',       ccy: 'USD', color: '#0e8fc7', group: '美股' },
  dji:    { name: '道琼斯',     code: 'DJI',        ccy: 'USD', color: '#64748b', group: '美股' },
  hsi:    { name: '恒生指数',   code: 'HSI',        ccy: 'HKD', color: '#0f9488', group: '港股' },
  tlt:    { name: '美债20年+',  code: 'TLT',        ccy: 'USD', color: '#2e9d6b', group: '债券' },
};
const cssv = (v, d) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || d;
const DARK = document.documentElement.classList.contains('dark');
const CLASSES = { 股票: '#40bf78', 加密: '#63b8ef', 黄金: '#ffc15b', 债券: '#9aa6ff', 现金: '#b399eb' };
const STATE = { live: ['实时', 'live'], delay: ['延时', 'delay'], closed: ['已收盘', ''], est: ['指数估算', 'delay'], stale: ['资料待核实', 'warn'], none: ['暂无数据', 'warn'], snap: ['快照', ''], manual: ['手动估值', 'warn'] };
const SNAP = window.GC_SNAP || null;   // 单文件快照：数据内嵌、不刷新
const PF = cssv('--green', '#007755'), SPC = cssv('--blue', '#168fe7'), INK = cssv('--ink', '#101110'), MUTC = cssv('--mut', '#646769'), LINEC = cssv('--line', '#e6e7e7'), DIMC = cssv('--dim', '#909396'), UPC = PF, DNC = cssv('--red', '#b93249');
const LBL = DARK ? '#4a535f' : '#101110';

/* ================================================================ 数据 */
const SER = {};
function loadSeries(key) {
  if (!SER[key]) {
    const url = key.startsWith('y:') ? '/api/hist?sym=' + encodeURIComponent(key.slice(2)) : key.startsWith('fx:') ? '/api/hist?sym=' + encodeURIComponent(key.slice(3) + '=X') : '/api/series/' + key;
    SER[key] = fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((raw) => ({
      key, rows: raw.rows, dates: raw.rows.map((r) => r[0]), close: raw.rows.map((r) => r[4]), stale: !!raw.stale, source: raw.source, ccy: raw.currency, name: raw.name,
    })).catch((e) => { delete SER[key]; throw e; });
  }
  return SER[key];
}
const IND = {};
const loadIndustry = (k) => (IND[k] = IND[k] || fetch('/api/industry/' + k).then((r) => (r.ok ? r.json() : null)).then((d) => d && d.rows).catch(() => (window.RESEARCH_DATA || {})[k] || null));
const research = (k) => Promise.resolve((window.RESEARCH_DATA || {})[k] || null);
const DATA = {};

/** 每个资产的最近有效价。今日与持仓共用这一个估值截点。 */
const VAL = {};
async function quoteOf(k) {
  const s = DATA[k];
  const fallback = (state) => {
    if (!s) return { price: null, prev: null, asOf: null, state: 'none', src: '—' };
    const n = s.close.length;
    return { price: s.close[n - 1], prev: s.close[n - 2], asOf: s.dates[n - 1], state, src: s.source + ' 日线' };
  };
  try {
    if (k === 'btc') {
      const t = await (await fetch('/api/btc/ticker')).json();
      if (!isNum(t.price)) throw 0;
      const day = t.tradedAt.slice(0, 10);
      const prev = s.close[idxAtOrBefore(s.dates, addDays(day, -1))];
      return { price: t.price, prev, asOf: t.tradedAt, state: t.stale ? 'stale' : 'live', src: 'Coinbase 成交价' };
    }
    if (k === 'csi500') {
      const q = await (await fetch('/api/series-quote/csi500')).json();
      if (!isNum(q.price)) throw 0;
      return { price: q.price, prev: q.previous, asOf: q.asOf, state: q.stale ? 'stale' : q.off ? 'closed' : 'live', src: q.source };
    }
    const q = await (await fetch('/api/quote/' + k)).json();
    if (!isNum(q.price)) throw 0;
    return { price: q.price, prev: q.price / (1 + q.change / 100), asOf: q.asOf, state: q.stale ? 'stale' : q.off ? 'closed' : 'delay', src: q.source };
  } catch {
    return fallback('stale');
  }
}
async function refreshQuotes() {
  const [res, mine] = await Promise.all([Promise.all(MKT.map(quoteOf)), Promise.all(MY.map(quoteMine))]);
  MKT.forEach((k, i) => (VAL[k] = SNAP && res[i].state !== 'none' ? { ...res[i], state: 'snap' } : res[i]));
  MY.forEach((k, i) => (VAL[k] = mine[i]));
  const fxS = DATA.usdcny;
  VAL.fx = fxS ? fxS.close.at(-1) : 7.1;
}
const FX0 = { USD: 1, CNY: 7.1, HKD: 7.8, EUR: 0.92, JPY: 150, GBP: 0.79, SGD: 1.35, AUD: 1.52, CAD: 1.37 };
/** 1 美元 = 多少该货币（最近收盘） */
const fxNow = (c = 'USD') => (c === 'USD' ? 1 : c === 'CNY' ? VAL.fx || FX0.CNY : DATA['fx:' + c] ? DATA['fx:' + c].close.at(-1) : FX0[c] || 1);
const toUSD = (k, v) => v / fxNow(META[k].ccy);

/* ================================================================ 演示账本
 * 合成账本：2021-03 建仓 $60,000，每季首个美股交易日入金 $3,000 并按目标买入；
 * 2024-03 清仓以太坊，2024-12 比特币减仓 30%；标普季度分配、中证 500 年度分配。
 * 价格全部用真实历史收盘回放，所以每个数字都能逐笔追到“事件”。
 */
const TARGET_ASSET = { sp: 38, csi500: 10, btc: 22, gold: 15 };   // 现金 15
const TARGET_CLASS0 = { 股票: 48, 加密: 22, 黄金: 15, 债券: 0, 现金: 15 };
let L = null;

function buildLedger() {
  const keys = ['btc', 'sp', 'gold', 'csi500', 'eth'];
  const cal = DATA.btc.dates.filter((d) => d >= '2021-03-01');
  const spSet = new Set(DATA.sp.dates);
  const ff = (s) => { const out = new Float64Array(cal.length); let j = idxAtOrBefore(s.dates, cal[0]); for (let i = 0; i < cal.length; i++) { while (j + 1 < s.dates.length && s.dates[j + 1] <= cal[i]) j++; out[i] = s.close[Math.max(0, j)]; } return out; };
  const fxA = ff(DATA.usdcny);
  const px = {}; for (const k of keys) { const a = ff(DATA[k]); px[k] = k === 'csi500' ? a.map((v, i) => v / fxA[i]) : a; }
  const spA = ff(DATA.sp);

  const pos = Object.fromEntries(keys.map((k) => [k, { qty: 0, cost: 0, realized: 0, dist: 0, fees: 0, opened: null }]));
  const events = [], closed = [], partial = [];
  let cash = 0, deposits = 0, fees = 0, dist = 0, realized = 0;
  const fee = (n) => Math.round((1 + n * 0.0003) * 100) / 100;
  const buy = (k, amt, i) => {
    const p = px[k][i], q = amt / p, f = fee(amt);
    Object.assign(pos[k], { qty: pos[k].qty + q, cost: pos[k].cost + amt, fees: pos[k].fees + f, opened: pos[k].opened || cal[i] });
    cash -= amt + f; fees += f;
    events.push({ date: cal[i], type: '买入', k, qty: q, price: p, amount: amt, fee: f });
  };
  const sell = (k, frac, i) => {
    const P = pos[k], p = px[k][i], q = P.qty * frac, proceeds = q * p, basis = P.cost * frac, f = fee(proceeds);
    const r = proceeds - basis;
    P.qty -= q; P.cost -= basis; P.realized += r; P.fees += f;
    cash += proceeds - f; fees += f; realized += r;
    const ev = { date: cal[i], type: '卖出', k, qty: q, price: p, amount: proceeds, fee: f, realized: r, avgCost: basis / q };
    events.push(ev);
    (frac >= 0.999 ? closed : partial).push({ ...ev, opened: P.opened, totalFees: P.fees, dist: P.dist });
  };
  const nav = new Float64Array(cal.length), flow = new Float64Array(cal.length);
  const wts = Object.fromEntries(Object.keys(CLASSES).map((c) => [c, new Float64Array(cal.length)]));
  let inception = -1, lastQ = '';
  const nextTrade = new Array(cal.length).fill(null);
  for (let i = cal.length - 2, nx = null; i >= 0; i--) { if (spSet.has(cal[i + 1])) nx = cal[i + 1]; nextTrade[i] = nx; }
  for (let i = 0; i < cal.length; i++) {
    const d = cal[i], trade = spSet.has(d);
    if (inception < 0 && trade) {
      inception = i; cash += 60000; deposits += 60000; flow[i] += 60000;
      events.push({ date: d, type: '入金', amount: 60000 });
      for (const [k, w] of Object.entries(TARGET_ASSET)) buy(k, 60000 * w / 100, i);
      buy('eth', 3000, i);
      lastQ = d.slice(0, 7);
    } else if (inception >= 0 && trade) {
      const m = +d.slice(5, 7), mk = d.slice(0, 7);
      if ([1, 4, 7, 10].includes(m) && mk !== lastQ) {
        lastQ = mk; cash += 3000; deposits += 3000; flow[i] += 3000;
        events.push({ date: d, type: '入金', amount: 3000 });
        for (const [k, w] of Object.entries(TARGET_ASSET)) buy(k, 3000 * w / 100, i);
      }
      if (d >= '2024-03-12' && pos.eth.qty > 0) sell('eth', 1, i);
      if (d >= '2024-12-02' && !partial.length) sell('btc', 0.3, i);
      // 分配（合成）：标普每季末最后一个交易日 0.32%；中证 500 每年 7 月首个交易日 1.6%
      const nx = nextTrade[i];
      if ([3, 6, 9, 12].includes(m) && (!nx || nx.slice(0, 7) !== mk) && pos.sp.qty > 0) {
        const a = Math.round(pos.sp.qty * px.sp[i] * 0.0032 * 100) / 100;
        cash += a; dist += a; pos.sp.dist += a; events.push({ date: d, type: '分配', k: 'sp', amount: a });
      }
      if (m === 7 && mk !== (pos.csi500.lastDiv || '') && pos.csi500.qty > 0) {
        pos.csi500.lastDiv = mk;
        const a = Math.round(pos.csi500.qty * px.csi500[i] * 0.016 * 100) / 100;
        cash += a; dist += a; pos.csi500.dist += a; events.push({ date: d, type: '分配', k: 'csi500', amount: a });
      }
    }
    if (inception < 0) continue;
    let v = cash; const mv = {};
    for (const k of keys) { mv[k] = pos[k].qty * px[k][i]; v += mv[k]; }
    nav[i] = v;
    const by = Object.fromEntries(Object.keys(CLASSES).map((c) => [c, 0])); by.现金 = cash;
    for (const k of keys) by[META[k].cls] += mv[k];
    for (const c in wts) wts[c][i] = by[c] / v * 100;
  }
  const s = inception;
  L = {
    cal: cal.slice(s), nav: nav.slice(s), flow: flow.slice(s), sp: spA.slice(s), wts: Object.fromEntries(Object.entries(wts).map(([k, a]) => [k, a.slice(s)])),
    pos, cash, deposits, fees, dist, realized, events, closed, partial, inception: cal[s], keys: MKT,
  };
}

/** 当前估值：最近有效价 × 数量。今日与持仓共用。 */
function valuation() {
  const rows = L.keys.map((k) => {
    const P = L.pos[k], q = VAL[k];
    const p = isNum(q.price) ? toUSD(k, q.price) : null, pv = isNum(q.prev) ? toUSD(k, q.prev) : null;
    const mv = isNum(p) ? P.qty * p : null;
    return { k, qty: P.qty, cost: P.cost, p, pv, mv, day: isNum(p) && isNum(pv) ? P.qty * (p - pv) : null, chg: isNum(p) && isNum(pv) ? (p / pv - 1) * 100 : null, q };
  });
  const nav = L.cash + rows.reduce((a, r) => a + (r.mv || 0), 0);
  const day = rows.reduce((a, r) => a + (r.day || 0), 0);
  const lastDate = L.cal.at(-1);
  const flowToday = L.flow.at(-1) && L.cal.at(-1) >= lastDate ? L.flow.at(-1) : 0;
  const unreal = rows.reduce((a, r) => a + (isNum(r.mv) ? r.mv - r.cost : 0), 0);
  const asOf = L.keys.map((k) => VAL[k].asOf).filter((x) => x && x.length > 10).sort().at(-1) || L.keys.map((k) => VAL[k].asOf).filter(Boolean).sort().at(-1);
  const cls = Object.fromEntries(Object.keys(CLASSES).map((c) => [c, 0])); cls.现金 = L.cash;
  for (const r of rows) cls[META[r.k].cls] += r.mv || 0;
  return { rows, nav, day, flowToday, unreal, asOf, cls };
}

/* ================================================================ 我的账本（只存在本机浏览器）
 * 持仓来自截图 OCR 或手动录入；行情用 Yahoo Finance（任意代码），查不到的按手动现价估值。
 * 历史走势 = 假设当前持仓一直不变，用真实历史价格往回估算；每次保存另记一笔真实快照。
 */
const BOOK_KEY = 'guancang-book-v1';
const BOOK0 = () => ({ mode: 'demo', holdings: [], cash: { USD: 0, CNY: 0, HKD: 0 }, snaps: [] });
let BOOK; try { BOOK = JSON.parse(localStorage.getItem(BOOK_KEY)); } catch { BOOK = null; }
BOOK = { ...BOOK0(), ...(BOOK || {}) };
const saveBook = () => { try { localStorage.setItem(BOOK_KEY, JSON.stringify(BOOK)); } catch { /* 同上 */ } };
const bookHas = () => BOOK.holdings.length > 0 || Object.values(BOOK.cash).some((v) => +v > 0);
const IS_MINE = !SNAP && BOOK.mode === 'mine' && bookHas();
const MYPAL = ['#40bf78', '#63b8ef', '#ffc15b', '#ff8a65', '#9aa6ff', '#4dd0c8', '#f48fb1', '#c5a3ff', '#a1887f', '#aed581', '#ffb74d', '#90a4ae'];
const CCYS = ['USD', 'CNY', 'HKD', 'EUR', 'JPY', 'GBP', 'SGD', 'AUD', 'CAD'];
const ALIAS = { sp: ['^GSPC', 'SPY', 'VOO', 'IVV', 'SPLG', '513500.SS'], btc: ['BTC-USD', 'IBIT', 'FBTC', 'GBTC', 'BITO'], gold: ['GC=F', 'GLD', 'IAU', 'GLDM', '518880.SS', '159934.SZ'], csi500: ['000905.SS', '510500.SS', '512500.SS', '159922.SZ'] };
const aliasOf = (sym) => (sym ? Object.keys(ALIAS).find((k) => ALIAS[k].includes(sym.toUpperCase())) : undefined);
const guessCls = (sym = '', name = '') => (/-USD$/.test(sym) || /比特|以太|BTC|ETH|币/i.test(name) ? '加密'
  : /^(GLD|IAU|GLDM|GC=F|518880\.SS|159934\.SZ)$/.test(sym) || /黄金|金ETF/.test(name) ? '黄金'
  : /^(TLT|IEF|BND|AGG|SHY|GOVT|LQD)$/.test(sym) || /债/.test(name) ? '债券'
  : /货币|理财|存款|现金/.test(name) ? '现金' : '股票');
const symCcy = (sym = '') => (/\.(SS|SZ)$/.test(sym) ? 'CNY' : /\.HK$/.test(sym) ? 'HKD' : /\.T$/.test(sym) ? 'JPY' : /\.L$/.test(sym) ? 'GBP' : 'USD');
const uid = () => Math.random().toString(36).slice(2, 9);
let MY = [];
const manualQ = (h) => ({ price: h.manual ?? h.cost ?? null, prev: h.manual ?? h.cost ?? null, asOf: h.added, state: 'manual', src: '手动估值' });
async function quoteMine(k) {
  const h = META[k].h, s = DATA[k];
  if (!h.sym) return manualQ(h);
  try {
    const r = await fetch('/api/q?sym=' + encodeURIComponent(h.sym)), q = await r.json();
    if (!r.ok || !isNum(q.price)) throw 0;
    return { price: q.price, prev: q.previous, asOf: q.asOf, state: q.stale ? 'stale' : q.off ? 'closed' : 'delay', src: q.source };
  } catch {
    return s && s.close.length > 1 ? { price: s.close.at(-1), prev: s.close.at(-2), asOf: s.dates.at(-1), state: 'stale', src: '日线' } : manualQ(h);
  }
}
async function loadMine() {
  MY = BOOK.holdings.map((h, i) => {
    const k = 'm:' + h.id;
    META[k] = { name: h.name, code: h.sym || '手动估值', ccy: h.ccy || 'USD', color: MYPAL[i % MYPAL.length], cls: CLASSES[h.cls] ? h.cls : '股票', group: '我的', h };
    return k;
  });
  const ccys = [...new Set([...BOOK.holdings.map((h) => h.ccy), ...Object.keys(BOOK.cash).filter((c) => +BOOK.cash[c])])].filter((c) => c && c !== 'USD' && c !== 'CNY');
  await Promise.all([
    ...ccys.map((c) => loadSeries('fx:' + c).then((s) => (DATA['fx:' + c] = s)).catch(() => null)),
    ...MY.map((k) => (META[k].h.sym ? loadSeries('y:' + META[k].h.sym).then((s) => (DATA[k] = { ...s, key: k })).catch(() => null) : null)),
  ]);
}
function buildMyLedger() {
  const last = DATA.btc.dates.at(-1), cal = DATA.btc.dates.filter((d) => d >= addDays(last, -1826)), n = cal.length;
  const ff = (s) => { const o = new Float64Array(n); let j = idxAtOrBefore(s.dates, cal[0]); for (let i = 0; i < n; i++) { while (j + 1 < s.dates.length && s.dates[j + 1] <= cal[i]) j++; o[i] = s.close[Math.max(0, j)]; } return o; };
  const fxs = {};
  const fxArr = (c) => (c === 'USD' ? null : (fxs[c] = fxs[c] || (c === 'CNY' ? ff(DATA.usdcny) : DATA['fx:' + c] ? ff(DATA['fx:' + c]) : null)));
  const pos = {}, px = {}, late = [];
  let deposits = 0;
  for (const k of MY) {
    const h = META[k].h, s = DATA[k], f = fxArr(h.ccy), r = fxNow(h.ccy);
    const raw = s ? ff(s) : new Float64Array(n).fill(h.manual ?? h.cost ?? 0);
    if (s && s.dates[0] > cal[0]) late.push(META[k].name);
    px[k] = raw.map((v, i) => (f ? v / f[i] : v / r));
    const cost = isNum(h.cost) && h.cost > 0 ? h.qty * h.cost / r : null;
    pos[k] = { qty: h.qty, cost: cost ?? h.qty * px[k][n - 1], costKnown: cost !== null, opened: h.added };
    deposits += pos[k].cost;
  }
  const cash = Object.entries(BOOK.cash).reduce((a, [c, v]) => a + (+v || 0) / fxNow(c), 0);
  deposits += cash;
  const nav = new Float64Array(n), wts = Object.fromEntries(Object.keys(CLASSES).map((c) => [c, new Float64Array(n)]));
  for (let i = 0; i < n; i++) {
    let v = cash; const by = Object.fromEntries(Object.keys(CLASSES).map((c) => [c, 0])); by.现金 += cash;
    for (const k of MY) { const m = pos[k].qty * px[k][i]; v += m; by[META[k].cls] += m; }
    nav[i] = v; for (const c in wts) wts[c][i] = v > 0 ? by[c] / v * 100 : 0;
  }
  L = { mine: true, keys: MY, cal, nav, flow: new Float64Array(n), sp: ff(DATA.sp), wts, pos, cash, deposits, fees: 0, dist: 0, realized: 0,
    closed: [], partial: [], events: [], inception: BOOK.snaps[0]?.date || bjToday(), estFrom: cal[0], late };
}
function recordSnap() {
  if (!L || !L.mine || !BOOK.pending) return;
  const d = bjToday(), e = { date: d, nav: Math.round(valuation().nav * 100) / 100, n: MY.length }, last = BOOK.snaps.at(-1);
  if (last && last.date === d) Object.assign(last, e); else BOOK.snaps.push(e);
  BOOK.pending = false; saveBook();
}
const expo = (V, k) => (L.mine ? V.rows.filter((r) => aliasOf(META[r.k].h.sym) === k).reduce((a, r) => a + (r.mv || 0), 0) : (V.rows.find((r) => r.k === k) || {}).mv || 0);
function openAsset(k) {
  if (k.startsWith('m:')) { const a = aliasOf(META[k].h.sym); if (a) return openSheet(a); if (!DATA[k]) return toast('手动估值的资产没有行情走势'); }
  openSheet(k);
}

/* ---------- 账本弹层 ---------- */
let DRAFT = null;
function openBook() {
  if (SNAP) return toast('快照版不能导入。请在本机运行观仓后，用「我的账本」导入资产截图');
  DRAFT = { holdings: BOOK.holdings.map((h) => ({ ...h })), cash: { USD: 0, CNY: 0, HKD: 0, ...BOOK.cash } };
  const modeSeg = () => seg($('#book-mode'), [['demo', '演示账本'], ['mine', '我的账本']], IS_MINE ? 'mine' : 'demo', (v) => {
    if (v === 'mine' && !bookHas()) { toast('先导入截图或添加持仓，点「保存并查看」'); return modeSeg(); }
    BOOK.mode = v; saveBook(); location.reload();
  });
  modeSeg();
  $('#book-ocr').innerHTML = '';
  drawBook(); $('#book').showModal();
}
const rowOf = (id) => DRAFT.holdings.find((h) => h.id === id);
function drawBook() {
  const rows = DRAFT.holdings;
  $('#book-table').innerHTML = '<thead><tr><th>名称</th><th>代码</th><th>类别</th><th>币种</th><th>数量</th><th>成本价</th><th>手动现价</th><th></th></tr></thead><tbody>' +
    (rows.length ? rows.map((h) => `<tr data-id="${h.id}" class="${h.isNew ? 'new' : ''}">
      <td class="w-name"><input class="b-name" value="${esc(h.name || '')}" placeholder="名称"></td>
      <td class="w-sym"><div class="symcell"><input class="b-sym" value="${esc(h.sym || '')}" placeholder="如 AAPL" autocapitalize="characters"><button class="icon b-find" title="按名称查代码">⌕</button><div class="pop" hidden></div></div><small class="b-st ${(h.st || [])[0] || ''}">${esc((h.st || [])[1] || (h.sym ? '' : '无代码 · 手动估值'))}</small></td>
      <td><select class="b-cls">${Object.keys(CLASSES).map((c) => `<option ${c === h.cls ? 'selected' : ''}>${c}</option>`).join('')}</select></td>
      <td><select class="b-ccy">${[...new Set([...CCYS, h.ccy || 'USD'])].map((c) => `<option ${c === h.ccy ? 'selected' : ''}>${c}</option>`).join('')}</select></td>
      <td class="w-num"><input class="b-qty" type="number" step="any" min="0" value="${h.qty ?? ''}"></td>
      <td class="w-num"><input class="b-cost" type="number" step="any" min="0" value="${h.cost ?? ''}" placeholder="可空"></td>
      <td class="w-num"><input class="b-manual" type="number" step="any" min="0" value="${h.sym ? '' : h.manual ?? ''}" ${h.sym ? 'disabled' : ''} placeholder="${h.sym ? '自动' : '必填'}"></td>
      <td><button class="icon b-del" title="删除这一行">✕</button></td></tr>`).join('')
      : '<tr><td colspan="8" class="mut" style="text-align:center;padding:18px">还没有持仓。导入截图，或手动添加一行。</td></tr>') + '</tbody>';
  $('#book-cash').innerHTML = ['USD', 'CNY', 'HKD'].map((c) => `<label><span>${c} 现金</span><div class="inp"><input data-c="${c}" type="number" step="any" min="0" value="${+DRAFT.cash[c] || ''}" placeholder="0"></div></label>`).join('');
  bookTotal();
}
function bookTotal() {
  let t = 0, miss = 0;
  for (const h of DRAFT.holdings) {
    const p = h.sym ? h.px ?? (META['m:' + h.id] && VAL['m:' + h.id] ? VAL['m:' + h.id].price : null) : h.manual;
    if (isNum(+h.qty) && isNum(p)) t += h.qty * p / fxNow(h.ccy); else miss++;
  }
  for (const [c, v] of Object.entries(DRAFT.cash)) t += (+v || 0) / fxNow(c);
  $('#book-total').innerHTML = `≈ ${usd(t, 0)}${miss ? ` <small class="mut">（${miss} 行还没有价格）</small>` : ''}`;
}
function rowStatus(h) {
  const tr = $(`#book-table tr[data-id="${h.id}"]`); if (!tr) return;
  const st = $('.b-st', tr); st.className = 'b-st ' + ((h.st || [])[0] || ''); st.textContent = (h.st || [])[1] || '';
  $('.b-ccy', tr).value = h.ccy; $('.b-cls', tr).value = h.cls;
  const m = $('.b-manual', tr); m.disabled = !!h.sym; m.placeholder = h.sym ? '自动' : '必填'; if (h.sym) m.value = '';
  const nm = $('.b-name', tr); if (!nm.value && h.name) nm.value = h.name;
  bookTotal();
}
async function verifySym(h) {
  if (!h) return;
  if (!h.sym) { h.px = null; h.st = ['', '无代码 · 手动估值']; return rowStatus(h); }
  h.st = ['', '查询中…']; rowStatus(h);
  try {
    const r = await fetch('/api/q?sym=' + encodeURIComponent(h.sym)), q = await r.json();
    if (!r.ok || !isNum(q.price)) throw 0;
    h.px = q.price; h.ccy = q.currency === 'CNH' ? 'CNY' : q.currency || symCcy(h.sym); h.manual = null;
    if (!h.name) h.name = q.name;
    h.st = ['ok', `✓ ${price(q.price)} ${h.ccy}`];
  } catch { h.px = null; h.st = ['bad', '✕ 查不到：改代码，或清空代码填手动现价']; }
  rowStatus(h);
}
async function findSym(tr, h) {
  const pop = $('.pop', tr); pop.hidden = false; pop.innerHTML = '<small>查找中…</small>';
  const q = (h.name || h.sym || '').trim();
  if (!q) { pop.innerHTML = '<small>先填名称</small>'; return; }
  let list = []; try { list = await (await fetch('/api/lookup?q=' + encodeURIComponent(q))).json(); } catch { /* 网络失败 */ }
  pop.innerHTML = list.length ? list.map((o, i) => `<button data-i="${i}">${esc(o.name)}<small>${esc(o.sym || '基金 ' + o.fund)} · ${esc(o.exch)}</small></button>`).join('')
    : '<small>没找到。可以直接填代码，或留空按手动现价估值。</small>';
  pop.onclick = (e) => {
    e.stopPropagation(); const b = e.target.closest('button'); if (!b) return;
    const o = list[+b.dataset.i]; pop.hidden = true; applyPick(h, o);
    const t = $(`#book-table tr[data-id="${h.id}"]`); $('.b-sym', t).value = h.sym; $('.b-name', t).value = h.name;
    if (h.sym) verifySym(h); else { h.st = ['', `场外基金 ${o.fund} · 填手动现价`]; rowStatus(h); }
  };
}
function applyPick(h, o) {
  h.sym = o.sym || ''; if (!h.name || h.isNew) h.name = o.name; h.ccy = o.ccy || symCcy(h.sym); h.cls = guessCls(h.sym, o.name);
  if (!h.sym) h.manual = h.manual ?? h.ocrPx ?? null;
}
async function ocrToDraft(d) {
  const hint = d.summary && d.summary.ccy;
  const made = await Promise.all((d.rows || []).map(async (r) => {
    let sym = '', ccy = hint || 'USD', name = r.name;
    const code = (r.code || '').toUpperCase();
    try {
      if (/^\d{5}$/.test(code)) sym = String(+code).padStart(4, '0') + '.HK';
      else if (/^[A-Z]{1,5}(-USD)?$/.test(code) || /^\d{4}\.HK$/.test(code)) sym = code;
      else {
        const o = (await (await fetch('/api/lookup?q=' + encodeURIComponent(code || r.name))).json())[0];
        if (o) { sym = o.sym || ''; if (o.ccy) ccy = o.ccy; }
      }
    } catch { /* 查不到就留空，用户再改 */ }
    if (sym) ccy = symCcy(sym);
    const qty = r.qty ?? (r.mv && r.price ? r.mv / r.price : null);
    return { id: uid(), name, sym, cls: guessCls(sym, name), ccy, qty: qty ?? 1, cost: r.cost ?? null, manual: sym ? null : r.price ?? (qty ? null : r.mv) ?? null,
      ocrPx: r.price ?? null, isNew: true, added: bjToday() };
  }));
  const touched = [];
  for (const h of made) {
    const old = h.sym && DRAFT.holdings.find((x) => x.sym === h.sym);
    if (old) { Object.assign(old, { qty: h.qty, cost: h.cost ?? old.cost, isNew: true }); touched.push(old); } else { DRAFT.holdings.push(h); touched.push(h); }
  }
  drawBook();
  touched.filter((h) => h.sym).forEach(verifySym);
  return made.length;
}
async function importFiles(files) {
  for (const f of [...files].filter((x) => x.type.startsWith('image/'))) {
    const job = document.createElement('div'); job.className = 'ocr-job';
    job.innerHTML = `<img src="${URL.createObjectURL(f)}" alt=""><div><b>识别中…</b><br><small>${esc(f.name || '粘贴的图片')} · 在本机处理</small></div>`;
    $('#book-ocr').prepend(job);
    const t0 = performance.now(), box = $('div', job);
    try {
      const r = await fetch('/api/ocr', { method: 'POST', headers: { 'Content-Type': f.type || 'application/octet-stream' }, body: f });
      const d = await r.json(); if (!r.ok) throw new Error(d.error || '识别失败');
      const n = await ocrToDraft(d), sm = d.summary || {};
      const sum = (d.rows || []).reduce((a, x) => a + (x.mv || 0), 0);
      let chk = '';
      if (isNum(sm.total) && sum > 0) {
        const diff = sm.total - (sm.cash || 0) - sum;
        chk = Math.abs(diff) / sm.total < 0.02 ? ' · 合计与截图总资产对得上 ✓' : ` · <span class="warn-t">各行市值合计与截图总资产差 ${fx(diff, 0)}：可能有行没识别到，或各行币种不同，请核对</span>`;
      }
      box.innerHTML = n ? `<b>识别出 ${n} 行持仓</b>（${((performance.now() - t0) / 1000).toFixed(1)} 秒）${chk}<br><small>已加入下方表格（黄底），请逐行核对代码、数量和成本。</small>`
        : '<b>没认出持仓行</b><br><small>可能截图里没有“名称 + 数字”的列表。可以手动添加。</small>';
      if (isNum(sm.cash)) {
        const c = sm.ccy || 'USD';
        box.insertAdjacentHTML('beforeend', `<br><small>识别到可用资金 ${fx(sm.cash, 2)} ${c}</small><button class="link" data-cash="${sm.cash}" data-ccy="${c}">填入现金</button>`);
      }
    } catch (e) {
      box.innerHTML = `<b class="down">识别失败</b><br><small>${esc(e.message || '')}。需要在本机运行观仓（启动观仓.command）；也可以手动添加。</small>`;
    }
  }
}
function saveBookDraft() {
  const bad = DRAFT.holdings.filter((h) => !(h.name && +h.qty > 0 && (h.sym || +h.manual > 0)));
  if (bad.length) return toast(`有 ${bad.length} 行不完整：要有名称、数量，以及代码或手动现价`);
  BOOK.holdings = DRAFT.holdings.map((h) => ({ id: h.id, name: h.name, sym: h.sym || '', cls: h.cls || '股票', ccy: h.ccy || 'USD', qty: +h.qty,
    cost: +h.cost > 0 ? +h.cost : null, manual: h.sym ? null : +h.manual, added: h.added || bjToday() }));
  BOOK.cash = Object.fromEntries(Object.entries(DRAFT.cash).map(([c, v]) => [c, +v || 0]));
  if (!bookHas()) return toast('账本是空的');
  BOOK.mode = 'mine'; BOOK.pending = true; saveBook(); location.reload();
}
function initBook() {
  const tag = $('#demo-tag');
  if (!SNAP) { tag.textContent = IS_MINE ? '我的账本 ▾' : '演示账本 ▾'; tag.classList.toggle('mine', IS_MINE); }
  tag.onclick = openBook;
  $('#book-close').onclick = $('#book-cancel').onclick = () => $('#book').close();
  $('#book').addEventListener('click', (e) => { if (e.target === $('#book')) $('#book').close(); });
  $('#book-file').onchange = (e) => { importFiles(e.target.files); e.target.value = ''; };
  const drop = $('#book-drop');
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); importFiles(e.dataTransfer.files); });
  document.addEventListener('paste', (e) => {
    if (!$('#book').open) return;
    const fs = [...(e.clipboardData || {}).files || []].filter((f) => f.type.startsWith('image/'));
    if (fs.length) { e.preventDefault(); importFiles(fs); }
  });
  $('#book-ocr').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cash]'); if (!b) return;
    DRAFT.cash[b.dataset.ccy] = (+DRAFT.cash[b.dataset.ccy] || 0) + +b.dataset.cash; b.remove(); drawBook();
  });
  $('#book-add').onclick = () => { DRAFT.holdings.push({ id: uid(), name: '', sym: '', cls: '股票', ccy: 'USD', qty: null, cost: null, manual: null, isNew: true, added: bjToday() }); drawBook(); };
  const tb = $('#book-table');
  tb.addEventListener('input', (e) => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return; const h = rowOf(tr.dataset.id), c = e.target.classList;
    if (c.contains('b-name')) h.name = e.target.value;
    else if (c.contains('b-qty')) h.qty = e.target.value === '' ? null : +e.target.value;
    else if (c.contains('b-cost')) h.cost = e.target.value === '' ? null : +e.target.value;
    else if (c.contains('b-manual')) h.manual = e.target.value === '' ? null : +e.target.value;
    bookTotal();
  });
  tb.addEventListener('change', (e) => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return; const h = rowOf(tr.dataset.id), c = e.target.classList;
    if (c.contains('b-sym')) { h.sym = e.target.value.trim().toUpperCase(); e.target.value = h.sym; verifySym(h); }
    if (c.contains('b-cls')) h.cls = e.target.value;
    if (c.contains('b-ccy')) { h.ccy = e.target.value; bookTotal(); }
  });
  tb.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return; const h = rowOf(tr.dataset.id);
    if (e.target.closest('.b-del')) { DRAFT.holdings = DRAFT.holdings.filter((x) => x !== h); drawBook(); }
    if (e.target.closest('.b-find')) { e.stopPropagation(); findSym(tr, h); }
  });
  $('#book-cash').addEventListener('input', (e) => { const c = e.target.dataset.c; if (c) { DRAFT.cash[c] = +e.target.value || 0; bookTotal(); } });
  $('#book-save').onclick = saveBookDraft;
  $('#book-clear').onclick = () => {
    if (!confirm('清空我的账本？这台电脑上保存的持仓、现金和导入记录都会删除，不能恢复。')) return;
    localStorage.removeItem(BOOK_KEY); location.reload();
  };
}

/* ================================================================ 图表 */
function chart(el, extra = {}) {
  return LW.createChart(el, {
    autoSize: true,
    layout: { attributionLogo: false, background: { type: 'solid', color: 'transparent' }, textColor: MUTC, fontSize: 11, fontFamily: '-apple-system, "PingFang SC", sans-serif' },
    grid: { vertLines: { visible: false }, horzLines: { color: alpha(LINEC, DARK ? 0.6 : 0.8) } },
    rightPriceScale: { borderVisible: false },
    timeScale: { borderColor: LINEC, minBarSpacing: 0.05, rightOffset: 2, fixLeftEdge: true, fixRightEdge: true },
    crosshair: { mode: LW.CrosshairMode.Normal, vertLine: { color: DIMC, labelBackgroundColor: LBL }, horzLine: { color: DIMC, labelBackgroundColor: LBL } },
    localization: { locale: 'zh-CN', dateFormat: 'yyyy-MM-dd' },
    handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
    handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: { time: true, price: false } },
    ...extra,
  });
}
const tStr = (t) => (t == null ? null : typeof t === 'string' ? t : typeof t === 'object' ? `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}` : new Date(t * 1000).toISOString().slice(0, 10));
const pctFmt = { type: 'custom', minMove: 0.01, formatter: (v) => (v > 0 ? '+' : v < 0 ? MINUS : '') + Math.abs(v).toFixed(Math.abs(v) < 10 ? 2 : 1) + '%' };
function spark(canvas, values, color) {
  const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || values.length < 2) return;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const c = canvas.getContext('2d'); c.scale(dpr, dpr);
  const lo = Math.min(...values), hi = Math.max(...values), r = hi - lo || 1;
  c.beginPath();
  values.forEach((v, i) => { const x = i / (values.length - 1) * w, y = 3 + (1 - (v - lo) / r) * (h - 6); i ? c.lineTo(x, y) : c.moveTo(x, y); });
  c.strokeStyle = color; c.lineWidth = 1.6; c.lineJoin = 'round'; c.stroke();
  const y0 = 3 + (1 - (values[0] - lo) / r) * (h - 6);
  c.setLineDash([2, 3]); c.strokeStyle = LINEC; c.lineWidth = 1; c.beginPath(); c.moveTo(0, y0); c.lineTo(w, y0); c.stroke();
}
function seg(el, items, value, pick) {
  el.innerHTML = items.map(([v, l, dis, title]) => `<button data-v="${v}" class="${v === value ? 'on' : ''}" ${dis ? 'disabled' : ''} ${title ? `title="${title}"` : ''}>${l}</button>`).join('');
  el.onclick = (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; $$('button', el).forEach((x) => x.classList.toggle('on', x === b)); pick(b.dataset.v); };
}
const stateTag = (q) => { const [t, c] = STATE[q.state] || STATE.none; return `<span class="state ${c}">${t}</span>`; };

/* ================================================================ 今日 */
let tChart, tSer = {};
const RANGES = [['1D', '1日', 1], ['3D', '3日', 3], ['5D', '5日', 5], ['10D', '10日', 10], ['30D', '30日', 30], ['60D', '60日', 60], ['360D', '360日', 360], ['3Y', '3年', 1095], ['5Y', '5年', 1826], ['10Y', '10年', 3652]];

const COIN = { btc: ['₿', '#f7931a'], sp: ['S', '#168fe7'], gold: ['Au', '#e0a526'], csi500: ['中', '#d9443b'] };
function renderToday() {
  const V = valuation();
  const base = V.nav - V.day - V.flowToday;
  const dayPct = base > 0 ? V.day / base * 100 : null;
  const pnl = $('#t-pnl');
  pnl.textContent = susd(V.day); pnl.className = 'money ' + cls(V.day);
  const tp = $('#t-pct'); tp.textContent = pct(dayPct); tp.className = 'tag ' + (cls(dayPct) === 'up' ? '' : cls(dayPct) === 'down' ? 'neg' : 'flat');
  const contrib = V.rows.filter((r) => isNum(r.day)).sort((a, b) => b.day - a.day);
  const top = contrib[0], worst = contrib.at(-1);
  $('#t-title').textContent = !contrib.length ? '暂无可对账的贡献'
    : V.day >= 0 ? `${META[top.k].name} 贡献最大` : `${META[worst.k].name} 拖累最多`;
  // 我的资产：按市值排序
  $('#t-assets').innerHTML = V.rows.slice().sort((a, b) => (b.mv || 0) - (a.mv || 0)).map((r) => `<button class="assets" data-k="${r.k}" aria-label="${META[r.k].name} 详情">
      <span><b>${META[r.k].name}</b><small>${upct(r.mv / V.nav * 100)}</small></span>
      <span><span class="amt">${usd(r.mv, 0)}</span><small class="${cls(r.chg)}">${pct(r.chg)}</small></span>
      <b class="${cls(r.day)}">${susd(r.day, 0)}</b></button>`).join('');
  $('#t-assets').onclick = (e) => { const b = e.target.closest('.assets'); if (b) openAsset(b.dataset.k); };
  const sp = VAL.sp, spc = isNum(sp.price) && isNum(sp.prev) ? (sp.price / sp.prev - 1) * 100 : null;
  $('#t-spday').innerHTML = `<span class="${cls(spc)}">${pct(spc)}</span>`;
  $('#t-grid').innerHTML = `
    <div><dt>当前净值</dt><dd>${usd(V.nav)}</dd></div>
    <div><dt>账面净变化</dt><dd class="${cls(V.day + V.flowToday)}">${susd(V.day + V.flowToday)}<small>含入出金 ${usd(V.flowToday)}</small></dd></div>
    <div><dt>估值截点</dt><dd>北京 ${bj(V.asOf)}</dd></div>
    <div><dt>可用现金</dt><dd>${usd(L.cash)}</dd></div>`;

  // 市场行情
  const mode = S.mkmode || 'pct';
  $('#t-mk-mode span').textContent = mode === 'pct' ? '涨跌幅' : '涨跌额';
  $('#t-mk-mode').onclick = () => { S.mkmode = mode === 'pct' ? 'amt' : 'pct'; save(); renderToday(); };
  $('#t-market').innerHTML = MKT.map((k) => {
    const q = VAL[k], m = META[k], c = isNum(q.price) && isNum(q.prev) ? (q.price / q.prev - 1) * 100 : null;
    const d = isNum(q.price) && isNum(q.prev) ? q.price - q.prev : null;
    return `<button class="market" data-k="${k}" aria-label="${m.name} 详情">
      <span class="coin" style="background:${COIN[k][1]}">${COIN[k][0]}</span>
      <span class="nm"><b>${m.name}</b><small>${stateTag(q)}${esc(bj(q.asOf))}</small></span>
      <canvas aria-hidden="true"></canvas>
      <span class="px"><b>${price(q.price)}</b><span class="pill ${cls(c)}">${mode === 'pct' ? pct(c) : (sign(d) + fx(d, 2))}</span></span>
    </button>`;
  }).join('');
  for (const k of MKT) { const s = DATA[k], c = s.close.slice(-22); spark($(`.market[data-k="${k}"] canvas`), c, c.at(-1) >= c[0] ? UPC : DNC); }
  $('#t-market').onclick = (e) => { const b = e.target.closest('.market'); if (b) openSheet(b.dataset.k); };

  // 盈亏贡献
  const maxAbs = Math.max(...contrib.map((r) => Math.abs(r.day)), 1e-9);
  $('#t-attr').innerHTML = contrib.map((r) => {
    const m = META[r.k], w = Math.abs(r.day) / maxAbs * 50, col = r.day >= 0 ? 'var(--green)' : 'var(--red)';
    return `<div class="contrib">
      <span class="nm">${m.name}<small>${pct(r.chg)} · ${STATE[r.q.state][0]}</small></span>
      <span class="bar2"><i style="left:${r.day >= 0 ? 50 : 50 - w}%;width:${w}%;background:${col}"></i></span>
      <b class="${cls(r.day)}">${susd(r.day)}</b>
    </div>`;
  }).join('') + `<div class="contrib"><span class="nm">现金<small>${usd(L.cash, 0)} · 不参与涨跌</small></span><span class="bar2"></span><b class="flat">$0.00</b></div>`;
  const sum = contrib.reduce((a, r) => a + r.day, 0);
  $('#t-attr-foot').innerHTML = `合计 ${susd(sum)}，与顶部今日投资盈亏一致 ✓。各资产按自己市场的最近有效截点计算，已收盘市场不当作盘中实时。`;
  renderInterval();
}

function renderInterval() {
  const n = L.cal.length, last = L.cal[n - 1];
  const cover = days(L.estFrom || L.inception, last);
  seg($('#t-ranges'), RANGES.map(([v, l, d]) => [v, l, d > cover, d > cover ? '建仓以来覆盖不足，暂不开放' : '']), S.range, (v) => { S.range = v; save(); renderInterval(); });
  const d = RANGES.find((r) => r[0] === S.range)[2];
  const si = Math.max(0, d === 1 ? n - 2 : idxAtOrBefore(L.cal, addDays(last, -d)));
  // 组合：时间加权，剔除入金；标普：同一区间价格变化
  const nav = Array.from(L.nav); nav[n - 1] = valuation().nav;  // 末点 = 当前估值截点
  const pf = [], sp = [];
  let twr = 1, flows = 0;
  for (let i = si; i < n; i++) {
    if (i > si) { twr *= (nav[i] - L.flow[i]) / nav[i - 1]; flows += L.flow[i]; }
    pf.push({ time: L.cal[i], value: (twr - 1) * 100 });
    sp.push({ time: L.cal[i], value: (L.sp[i] / L.sp[si] - 1) * 100 });
  }
  const gain = nav[n - 1] - nav[si] - flows;
  $('#t-vs').innerHTML = `
    <div><small><i style="background:${PF}"></i>我的组合</small><b class="${cls(pf.at(-1).value)}">${pct(pf.at(-1).value)}</b><span>区间盈亏 ${susd(gain, 0)}</span></div>
    <div><small><i style="background:${SPC}"></i>标普 500</small><b class="${cls(sp.at(-1).value)}">${pct(sp.at(-1).value)}</b><span>价格指数</span></div>`;
  if (!tChart) {
    tChart = chart($('#t-chart'), ZOOM); floatZoom($('#t-chart'), [tChart]);
    tSer.sp = tChart.addLineSeries({ color: SPC, lineWidth: 1.5, priceLineVisible: false, priceFormat: pctFmt });
    tSer.pf = tChart.addLineSeries({ color: PF, lineWidth: 2.5, priceLineVisible: false, priceFormat: pctFmt });
    tSer.pf.createPriceLine({ price: 0, color: LINEC, lineWidth: 1, lineStyle: 2, axisLabelVisible: false });
    tChart.subscribeCrosshairMove((p) => renderInterval.legendAt && renderInterval.legendAt(p.time));
  }
  tSer.pf.setData(pf); tSer.sp.setData(sp);
  tChart.timeScale().fitContent();
  const legendAt = (t) => {
    const i = t ? pf.findIndex((x) => x.time === t) : pf.length - 1;
    if (i < 0) return;
    $('#t-legend').innerHTML = `<span>${pf[i].time}</span><span><i style="background:${PF}"></i>组合 <b class="${cls(pf[i].value)}">${pct(pf[i].value)}</b></span><span><i style="background:${SPC}"></i>标普 <b class="${cls(sp[i].value)}">${pct(sp[i].value)}</b></span>`;
  };
  renderInterval.legendAt = legendAt;
  legendAt();
  $('#t-chart-foot').textContent = (L.mine ? '我的组合为估算：假设当前持仓在区间内一直不变。' : '') + `共同可比区间 ${L.cal[si]} 至 ${last}（日线截点）。组合为时间加权收益，已剔除入金；切换区间只重算这两条线，不改写首屏“今日”。`;
}

/* ============================================================ 标的详情 */
const PERIODS = [['1M', '1月', 30], ['3M', '3月', 91], ['1Y', '1年', 365], ['3Y', '3年', 1095], ['5Y', '5年', 1826], ['ALL', '全部', 99999]];
const tagPE = (p) => (p < 0.3 ? ['低于多数历史', 'lo'] : p <= 0.7 ? ['历史中段', ''] : ['高于多数历史', 'hi']);
async function derived(a, b, fn) {
  const [ra, rb] = await Promise.all([a, b]); if (!ra || !rb) return null;
  const da = ra.map((r) => r[0]);
  return rb.map(([d, v]) => { const i = idxAtOrBefore(da, d); return i < 0 ? null : [d, fn(ra[i][1], v)]; }).filter(Boolean);
}
const FUND = {
  btc: [
    { name: '链上日交易笔数', load: () => loadIndustry('activity'), unit: '万笔', d: 1, desc: '30 日均值 · Blockchain.com。使用越活跃，网络需求越强。' },
    { name: '已发行数量', load: () => loadIndustry('supply'), unit: '万枚', d: 1, noPct: true, extra: (v) => `占 2100 万上限 ${(v / 2100 * 100).toFixed(2)}%`, desc: 'Blockchain.com。总量固定，约每四年新增速度减半。' },
  ],
  gold: [
    { name: '美国 10 年期实际利率', load: () => loadIndustry('real'), unit: '%', d: 2, desc: '美国财政部 TIPS 收益率。越高，持有不生息黄金的机会成本越高，通常压制金价。' },
  ],
  sp: [
    { name: '市盈率 PE-TTM', load: () => loadIndustry('sppe'), unit: '倍', d: 2, tag: tagPE, desc: '蛋卷基金。越高，同样的盈利要付的价格越贵。' },
    { name: '股权风险溢价', load: () => derived(loadIndustry('sppe'), loadIndustry('real'), (pe, r) => 100 / pe - r), unit: '%', d: 2, desc: '1/PE − 10 年期实际利率（计算值）。越低，股票相对债券越没有性价比。' },
  ],
  csi500: [
    { name: '市盈率 PE-TTM', load: () => loadIndustry('csi500pe'), unit: '倍', d: 2, tag: tagPE, desc: '蛋卷基金' },
    { name: '净资产收益率 ROE', load: () => loadIndustry('csi500roe'), unit: '%', d: 2, desc: '蛋卷基金。越高，成分公司用股东的钱赚钱越有效率。' },
  ],
};

/* ---------- 市场温度：仪表盘 ---------- */
const G2 = '#1e8a5a', G1 = '#34c38f', YE = '#f0b429', R1 = '#e5484d', R2 = '#9b1c2c';
const GAUGE = {
  btc: { key: 'fng', name: '恐惧与贪婪指数', src: 'Alternative.me', min: 0, max: 100, d: 0, mid: 50, highFear: false,
    bands: [[25, '极度恐惧', R2], [47, '恐惧', R1], [55, '中性', YE], [76, '贪婪', G1], [Infinity, '极度贪婪', G2]],
    explain: '综合价格波动、成交动能、社交媒体热度、比特币市占率与搜索趋势。0 为极度恐惧，100 为极度贪婪。' },
  sp: { key: 'vix', name: '恐慌指数 VIX', src: 'Cboe', min: 9, max: 50, d: 2, mid: 20, highFear: true,
    bands: [[15, '平静', G2], [20, '正常', G1], [30, '紧张', YE], [40, '恐慌', R1], [Infinity, '极度恐慌', R2]],
    explain: '由标普 500 期权价格推算的未来 30 天年化波动率。越高，市场越愿意花钱买保护，越害怕。' },
  gold: { key: 'gvz', name: '黄金波动率 GVZ', src: 'Cboe', min: 8, max: 45, d: 2, mid: 18, highFear: true,
    bands: [[14, '平静', G2], [18, '正常', G1], [25, '活跃', YE], [32, '紧张', R1], [Infinity, '剧烈', R2]],
    explain: '由黄金 ETF 期权推算的未来 30 天年化波动率。越高，金价短期起伏越剧烈。' },
  csi500: { key: 'csi500pe', name: '估值温度', src: '蛋卷基金 PE-TTM', min: 0, max: 100, d: 0, mid: 50, highFear: true, pctOf: true, unit: '°',
    bands: [[20, '低估', G2], [40, '偏低', G1], [60, '合理', YE], [80, '偏高', R1], [Infinity, '高估', R2]],
    explain: '市盈率在全部历史中的分位：0° 为历史最便宜，100° 为历史最贵。按全样本计算，回看早期时有后视偏差。' },
};
const bandIdx = (g, v) => g.bands.findIndex((b) => v < b[0]);
async function gaugeRows(g) {
  const rows = await loadIndustry(g.key); if (!rows || !rows.length) return null;
  if (!g.pctOf) return rows;
  const sorted = rows.map((r) => r[1]).sort((a, b) => a - b), n = sorted.length;
  const rank = (v) => { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] <= v) lo = m + 1; else hi = m; } return lo; };
  return rows.map(([d, v]) => [d, rank(v) / n * 100, v]);
}
function gaugeSVG(g, v) {
  const cx = 110, cy = 104, r = 84, t = (x) => Math.max(0, Math.min(1, (x - g.min) / (g.max - g.min)));
  const P = (tt) => { const a = Math.PI * (1 - tt); return [cx + r * Math.cos(a), cy - r * Math.sin(a)]; };
  const gap = 0.018; let lo = g.min, segs = '';
  g.bands.forEach(([hi, , col], i) => {
    const t0 = t(lo) + (i ? gap : 0), t1 = Math.min(1, t(Math.min(hi, g.max))) - (i < g.bands.length - 1 ? gap : 0); lo = hi;
    if (t1 <= t0) return;
    const [x0, y0] = P(t0), [x1, y1] = P(t1);
    segs += `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}" stroke="${col}" stroke-width="13" stroke-linecap="round" fill="none"/>`;
  });
  const [dx, dy] = P(t(v)), b = g.bands[bandIdx(g, v)];
  return `<svg viewBox="0 0 220 122" class="gauge-svg" role="img" aria-label="${g.name} ${fx(v, g.d)} ${b[1]}">${segs}
    <circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="9" style="fill:var(--paper);stroke:var(--ink)" stroke-width="2.5"/>
    <text x="${cx}" y="${cy - 18}" text-anchor="middle" class="g-num${(fx(v, g.d) + (g.unit || '')).length >= 5 ? ' long' : ''}">${fx(v, g.d)}${g.unit || ''}</text>
    <text x="${cx}" y="${cy + 10}" text-anchor="middle" class="g-lbl" fill="${b[2]}">${b[1]}</text></svg>`;
}
/** 历史上处于同一档位之后，标的的表现（按日采样，样本重叠） */
function forwardStats(g, rows, k, band) {
  const s = DATA[k], last = s.dates.at(-1), H = [[30, '30 天'], [90, '90 天'], [180, '180 天'], [365, '1 年']];
  return H.map(([h, lbl]) => {
    let n = 0, sum = 0, win = 0, N = 0, S = 0, W = 0;
    for (const [d, v] of rows) {
      const t = addDays(d, h); if (t > last) break;
      const i = idxAtOrBefore(s.dates, d), j = idxAtOrBefore(s.dates, t); if (i < 0) continue;
      const r = s.close[j] / s.close[i] - 1;
      N++; S += r; if (r > 0) W++;
      if (bandIdx(g, v) === band) { n++; sum += r; if (r > 0) win++; }
    }
    return { lbl, n, avg: n ? sum / n * 100 : null, win: n ? win / n * 100 : null, all: N ? S / N * 100 : null, allWin: N ? W / N * 100 : null };
  });
}
const posText = (g, p, yrs) => { const f = (x) => (x < 1 ? '不到 1%' : fx(x, 0) + '%'); return g.highFear ? `近 ${yrs} 年 <b>${f(p)}</b> 的日子比现在更${g.pctOf ? '便宜' : '平静'}` : (p < 1 ? `近 ${yrs} 年几乎没有比现在更恐惧的日子（<b>不到 1%</b>）` : `近 ${yrs} 年只有 <b>${f(p)}</b> 的日子比现在更恐惧`); };
let gChart, gSer = {}, gTab = 'ov', gRange = '3Y', gCtx = null;
async function renderGauge(k) {
  const g = GAUGE[k], box = $('#sh-gauge');
  $('#sh-gauge-h').hidden = !g; if (!g) { box.innerHTML = ''; return null; }
  box.innerHTML = '<div class="gauge card-in"><small>加载中…</small></div>';
  const rows = await gaugeRows(g).catch(() => null);
  if (shKey !== k) return null;
  if (!rows) { box.innerHTML = '<div class="gauge card-in"><small>暂无数据</small></div>'; return null; }
  const last = rows.at(-1), v = last[1], date = last[0], bi = bandIdx(g, v), band = g.bands[bi];
  const at = (dd) => rows[Math.max(0, idxAtOrBefore(rows.map((r) => r[0]), dd))];
  const hist = [['昨天', rows.at(-2)], ['上周', at(addDays(date, -7))], ['上月', at(addDays(date, -30))], ['去年', at(addDays(date, -365))]];
  const yr = rows.filter((r) => r[0].slice(0, 4) === date.slice(0, 4));
  const hi = yr.reduce((a, r) => (r[1] > a[1] ? r : a)), lo = yr.reduce((a, r) => (r[1] < a[1] ? r : a));
  const vals = rows.map((r) => r[1]), pctl = vals.filter((x) => x < v).length / vals.length * 100, yrs = Math.max(1, Math.round(days(rows[0][0], date) / 365));
  const fw = forwardStats(g, rows, k, bi);
  const chip = (x) => { const b = g.bands[bandIdx(g, x)]; return `<span class="g-chip"><i style="background:${b[2]}"></i>${b[1]} <b>${fx(x, g.d)}${g.unit || ''}</b></span>`; };
  const raw = g.pctOf ? `<small>（PE ${fx(last[2], 2)} 倍）</small>` : '';
  box.innerHTML = `<div class="gauge card-in">
    <div class="g-head"><div><b>${g.name}</b> <button class="info" aria-label="说明" title="${esc(g.explain)}">i</button></div><small>截至 ${date} · ${g.src}</small></div>
    <div class="seg g-tabs"><button data-t="ov" class="${gTab === 'ov' ? 'on' : ''}">总览</button><button data-t="ch" class="${gTab === 'ch' ? 'on' : ''}">图表</button></div>
    <div class="g-ov" ${gTab === 'ov' ? '' : 'hidden'}>
      ${gaugeSVG(g, v)}
      <p class="g-pos">${raw}${posText(g, pctl, yrs)}</p>
      <h5>历史数据</h5>
      <dl class="g-list">${hist.map(([a, r]) => `<div><dt>${a}<small>${r[0]}</small></dt><dd>${chip(r[1])}</dd></div>`).join('')}</dl>
      <h5>年度最高与最低值</h5>
      <dl class="g-list"><div><dt>年度最高<small>${hi[0]}</small></dt><dd>${chip(hi[1])}</dd></div><div><dt>年度最低<small>${lo[0]}</small></dt><dd>${chip(lo[1])}</dd></div></dl>
      <h5>历史上处在「${band[1]}」之后，${META[k].name}</h5>
      <div class="table-wrap"><table class="tbl g-fw"><thead><tr><th>持有</th><th>平均涨跌</th><th>上涨概率</th><th>样本天数</th><th class="ref">全部日子</th></tr></thead><tbody>
      ${fw.map((x) => `<tr><td>${x.lbl}</td><td>${span(x.avg, 1)}</td><td>${x.win === null ? '—' : fx(x.win, 0) + '%'}</td><td>${x.n}</td><td class="ref">${pct(x.all, 1)} · ${fx(x.allWin, 0)}%</td></tr>`).join('')}
      </tbody></table></div>
      <p class="foot">按日统计，相邻样本高度重叠，独立样本远少于“样本天数”；只说明过去发生过什么，不是预测。</p>
    </div>
    <div class="g-ch" ${gTab === 'ch' ? '' : 'hidden'}>
      <div class="cb-head"><div class="seg" id="g-range"></div><div class="legend" id="g-legend"></div></div>
      <div class="chart short" id="g-chart"></div>
      <p class="foot">${g.highFear ? '红色区域 = 高于' : '绿色区域 = 高于'} ${g.mid}${g.unit || ''}；灰线为${META[k].name}价格（左轴）。</p>
    </div></div>`;
  gCtx = { g, rows, k };
  $('.g-tabs', box).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; gTab = b.dataset.t; $$('.g-tabs button', box).forEach((x) => x.classList.toggle('on', x === b)); $('.g-ov', box).hidden = gTab !== 'ov'; $('.g-ch', box).hidden = gTab !== 'ch'; if (gTab === 'ch') drawGaugeChart(); };
  if (gTab === 'ch') drawGaugeChart();
  return { g, v, band, pctl, yrs, fw, hist };
}
function drawGaugeChart() {
  if (!gCtx) return;
  const { g, rows, k } = gCtx;
  if (gChart) { gChart.remove(); gChart = null; }
  gChart = chart($('#g-chart'), { ...ZOOM, leftPriceScale: { visible: true, borderVisible: false } }); floatZoom($('#g-chart'), [gChart]);
  const up = g.highFear ? R1 : G2, dn = g.highFear ? G2 : R1;
  gSer.v = gChart.addBaselineSeries({ baseValue: { type: 'price', price: g.mid }, topLineColor: up, topFillColor1: alpha(up, 0.28), topFillColor2: alpha(up, 0.04), bottomLineColor: dn, bottomFillColor1: alpha(dn, 0.04), bottomFillColor2: alpha(dn, 0.28), lineWidth: 1.5, priceLineVisible: false });
  gSer.p = gChart.addLineSeries({ color: DIMC, lineWidth: 1, priceScaleId: 'left', priceLineVisible: false, lastValueVisible: false });
  const days_ = { '1Y': 365, '3Y': 1095, ALL: 99999 }[gRange], from = addDays(rows.at(-1)[0], -days_);
  const vr = rows.filter((r) => r[0] >= from), s = DATA[k], i0 = Math.max(0, idxAtOrBefore(s.dates, vr[0][0]));
  gSer.v.setData(vr.map((r) => ({ time: r[0], value: r[1] })));
  gSer.p.setData(s.dates.slice(i0).map((d, i) => ({ time: d, value: s.close[i0 + i] })));
  gChart.timeScale().fitContent();
  const pm = new Map(s.dates.map((d, i) => [d, s.close[i]])), vm = new Map(vr.map((r) => [r[0], r[1]]));
  const leg = (t) => { t = t || vr.at(-1)[0]; const v = vm.get(t); $('#g-legend').innerHTML = `<span>${t}</span>${isNum(v) ? `<span>${g.name} <b>${fx(v, g.d)}${g.unit || ''}</b> ${g.bands[bandIdx(g, v)][1]}</span>` : ''}${pm.has(t) ? `<span>${META[k].name} <b>${price(pm.get(t))}</b></span>` : ''}`; };
  gChart.subscribeCrosshairMove((p) => leg(p.time)); leg();
  seg($('#g-range'), [['1Y', '1年'], ['3Y', '3年'], ['ALL', '全部']], gRange, (v) => { gRange = v; drawGaugeChart(); });
}

/* ---------- K 线：全量数据 + 缩放平移 ---------- */
let shChart, shArea, shCandle, shVol, shMA = {}, shKey, shRows = [], shIdx = new Map(), shPeriod = '1Y', shType = 'line';
function ma(c, n) { const o = []; let s = 0; for (let i = 0; i < c.length; i++) { s += c[i]; if (i >= n) s -= c[i - n]; o.push(i >= n - 1 ? s / n : null); } return o; }
function weekly(rows) {
  const out = []; let cur = null, wk = '';
  for (const r of rows) {
    const t = D(r[0]), dow = (new Date(t).getUTCDay() + 6) % 7, key = iso(t - dow * 864e5);
    if (key !== wk) { wk = key; cur = [r[0], r[1], r[2], r[3], r[4], r[5] || 0]; out.push(cur); }
    else { cur[2] = Math.max(cur[2], r[2]); cur[3] = Math.min(cur[3], r[3]); cur[4] = r[4]; cur[5] += r[5] || 0; }
  }
  return out;
}
const MA_SET = [[5, '#e8820c'], [20, '#2f6fdb'], [60, '#9b59b6']];
function openSheet(k) {
  shKey = k; const m = META[k], q = VAL[k], s = DATA[k];
  $('#sh-name').textContent = m.name; $('#sh-code').textContent = `${m.code} · ${m.ccy} · ${q.src}`;
  const c = isNum(q.price) && isNum(q.prev) ? (q.price / q.prev - 1) * 100 : null;
  $('#sh-price').textContent = price(q.price);
  $('#sh-chg').innerHTML = `<span class="${cls(c)}">${sign(q.price - q.prev)}${fx(q.price - q.prev)} ${pct(c)}</span>`;
  $('#sh-state').outerHTML = `<span class="state ${STATE[q.state][1]}" id="sh-state">${STATE[q.state][0]} · 北京 ${bj(q.asOf)}</span>`;
  $('#sheet').showModal();
  if (!shChart) {
    shChart = chart($('#sh-chart'), {
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: { time: true, price: true }, axisDoubleClickReset: { time: true, price: true } },
    });
    shArea = shChart.addAreaSeries({ lineWidth: 2, priceLineVisible: false });
    shCandle = shChart.addCandlestickSeries({ upColor: UPC, downColor: DNC, borderUpColor: UPC, borderDownColor: DNC, wickUpColor: UPC, wickDownColor: DNC, priceLineVisible: false });
    for (const [n, col] of MA_SET) shMA[n] = shChart.addLineSeries({ color: col, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    shVol = shChart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'v', lastValueVisible: false, priceLineVisible: false });
    shChart.priceScale('v').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    shChart.priceScale('right').applyOptions({ scaleMargins: { top: 0.08, bottom: 0.22 } });
    shChart.subscribeCrosshairMove((p) => shLegend(p.time ? shIdx.get(p.time) ?? -1 : -1));
    shChart.timeScale().subscribeVisibleLogicalRangeChange(() => { clearTimeout(shRangeInfo.r); shRangeInfo.r = setTimeout(shRangeInfo, 30); });
    $('#sh-chart').addEventListener('dblclick', () => shFit());
    $('#sh-zoom').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; b.dataset.z === 'fit' ? shFit() : shZoom(+b.dataset.z); };
  }
  seg($('#sh-periods'), PERIODS, shPeriod, (v) => { shPeriod = v; shFit(); });
  seg($('#sh-type'), [['line', '走势'], ['kline', '日K'], ['week', '周K']], shType, (v) => { shType = v; drawSheet(); });
  drawSheet();
  renderStats(k);
  renderPerfTables(k);
  renderMetrics(k);
  renderGauge(k).then((gi) => renderRead(k, gi));
}
function drawSheet() {
  const s = DATA[shKey];
  shRows = shType === 'week' ? weekly(s.rows) : s.rows;
  shIdx = new Map(shRows.map((r, i) => [r[0], i]));
  const k = shType !== 'line';
  shArea.applyOptions({ visible: !k }); shCandle.applyOptions({ visible: k });
  shArea.setData(shRows.map((r) => ({ time: r[0], value: r[4] })));
  shCandle.setData(shRows.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] })));
  const closes = shRows.map((r) => r[4]);
  for (const [n] of MA_SET) { const a = ma(closes, n); shMA[n].applyOptions({ visible: k }); shMA[n].setData(shRows.map((r, i) => (a[i] === null ? { time: r[0] } : { time: r[0], value: a[i] }))); }
  shVol.setData(shRows.map((r) => ({ time: r[0], value: r[5] || 0, color: r[4] >= r[1] ? alpha(UPC, .35) : alpha(DNC, .35) })));
  shFit(); shLegend(-1);
}
function shFit() {
  const d = PERIODS.find((p) => p[0] === shPeriod)[2], last = shRows.at(-1)[0], ts = shChart.timeScale();
  if (d > 20000) ts.fitContent();
  else { const i0 = Math.max(0, idxAtOrBefore(shRows.map((r) => r[0]), addDays(last, -d))); ts.setVisibleLogicalRange({ from: i0, to: shRows.length - 1 + 2 }); }
}
function shZoom(f) {
  const ts = shChart.timeScale(), r = ts.getVisibleLogicalRange(); if (!r) return;
  const right = r.to, w = Math.max(10, (r.to - r.from) * f);       // 以右端（最新）为锚点
  ts.setVisibleLogicalRange({ from: Math.max(-5, right - w), to: right });
}
function shRangeInfo() {
  const r = shChart.timeScale().getVisibleLogicalRange(); if (!r || !shRows.length) return;
  const a = Math.max(0, Math.ceil(r.from)), b = Math.min(shRows.length - 1, Math.floor(r.to)); if (b <= a) return;
  const seg_ = shRows.slice(a, b + 1), hi = Math.max(...seg_.map((x) => x[2])), lo = Math.min(...seg_.map((x) => x[3]));
  const chg = (shRows[b][4] / shRows[a][4] - 1) * 100;
  if (shType === 'line') { const col = chg >= 0 ? UPC : DNC; shArea.applyOptions({ lineColor: col, topColor: alpha(col, 0.18), bottomColor: alpha(col, 0) }); }
  $('#sh-rinfo').innerHTML = `<span>可见区间 ${shRows[a][0]} → ${shRows[b][0]}</span><span>涨跌 <b class="${cls(chg)}">${pct(chg)}</b></span><span>最高 <b>${price(hi)}</b></span><span>最低 <b>${price(lo)}</b></span><span>${b - a + 1} 根${shType === 'week' ? '周' : '日'}线</span>`;
}
function shLegend(i) {
  const j = i < 0 ? shRows.length - 1 : i, r = shRows[j]; if (!r) return;
  const prev = shRows[j - 1], c = prev ? (r[4] / prev[4] - 1) * 100 : null;
  const closes = shType === 'line' ? null : shRows.slice(Math.max(0, j - 59), j + 1).map((x) => x[4]);
  const mas = closes ? MA_SET.map(([n, col]) => (closes.length >= n ? `<span style="color:${col}">MA${n} <b style="color:inherit">${price(closes.slice(-n).reduce((a, b) => a + b, 0) / n)}</b></span>` : '')).join('') : '';
  $('#sh-legend').innerHTML = `<span>${r[0]}${shType === 'week' ? ' 周' : ''}</span><span>开 <b>${price(r[1])}</b></span><span>高 <b>${price(r[2])}</b></span><span>低 <b>${price(r[3])}</b></span><span>收 <b class="${cls(c)}">${price(r[4])}</b></span><span><b class="${cls(c)}">${pct(c)}</b></span>${mas}`;
}
function oneYear(k) {
  const s = DATA[k], n = s.dates.length, y1 = Math.max(0, idxAtOrBefore(s.dates, addDays(s.dates[n - 1], -365)));
  const yr = s.rows.slice(y1), hi = Math.max(...yr.map((r) => r[2])), lo = Math.min(...yr.map((r) => r[3]));
  let peak = -Infinity, mdd = 0; for (const v of s.close.slice(y1)) { peak = Math.max(peak, v); mdd = Math.min(mdd, v / peak - 1); }
  const lr = []; for (let i = y1 + 1; i < n; i++) lr.push(Math.log(s.close[i] / s.close[i - 1]));
  const mu = lr.reduce((a, b) => a + b, 0) / lr.length, sd = Math.sqrt(lr.reduce((a, b) => a + (b - mu) ** 2, 0) / (lr.length - 1));
  const vol = sd * Math.sqrt(lr.length / (days(s.dates[y1], s.dates[n - 1]) / 365.25)) * 100;
  const hi1 = Math.max(...s.close.slice(y1));
  return { hi, lo, mdd: mdd * 100, vol, fromHi: (s.close[n - 1] / hi1 - 1) * 100 };
}
function renderStats(k) {
  const s = DATA[k], q = VAL[k], n = s.dates.length, o = oneYear(k), last = s.rows[n - 1];
  $('#sh-stats').innerHTML = [
    ['开盘', price(last[1])], ['昨收', price(s.close[n - 2])], ['最高', price(last[2])], ['最低', price(last[3])],
    ['52 周最高', price(o.hi)], ['52 周最低', price(o.lo)], ['距历史高点', pct((q.price / Math.max(...s.close) - 1) * 100)], ['成交量', big(last[5])],
    ['近 1 年波动', upct(o.vol)], ['近 1 年最大回撤', pct(o.mdd)],
  ].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
}
function renderPerfTables(k) {
  const s = DATA[k], sp = DATA.sp, end = s.dates.at(-1), ret = (x, from) => { const i = idxAtOrBefore(x.dates, from); return i < 0 || x.dates[0] > addDays(from, 10) ? null : (x.close.at(-1) / x.close[i] - 1) * 100; };
  const P = [['近 1 周', 7], ['近 1 月', 30], ['近 3 月', 91], ['近 6 月', 182], ['今年以来', 'ytd'], ['近 1 年', 365], ['近 3 年', 1095], ['近 5 年', 1826], ['近 10 年', 3652]];
  const cmp = k !== 'sp';
  $('#sh-perf').innerHTML = `<thead><tr><th>时间区间</th><th>${META[k].name}</th>${cmp ? '<th>同期标普 500</th><th>差值（pp）</th>' : ''}</tr></thead><tbody>` + P.map(([lbl, d]) => {
    const from = d === 'ytd' ? end.slice(0, 4) + '-01-01' : addDays(end, -d), f = d === 'ytd' ? addDays(from, -1) : from;
    const a = ret(s, f), b = cmp ? ret(sp, f) : null;
    if (a === null) return '';
    return `<tr><td>${lbl}</td><td>${span(a)}</td>${cmp ? `<td>${span(b)}</td><td class="${cls(a - b)}">${isNum(b) ? sign(a - b) + fx(a - b, 2) : '—'}</td>` : ''}</tr>`;
  }).join('') + '</tbody>';
  // 历年涨跌
  const ys = [...new Set(s.dates.map((d) => d.slice(0, 4)))].slice(-10), rows = [];
  for (const y of ys) {
    const j1 = s.dates.findLastIndex((d) => d.slice(0, 4) === y), j0 = s.dates.findIndex((d) => d.slice(0, 4) === y) - 1;
    if (j0 < 0) continue; rows.push([y, (s.close[j1] / s.close[j0] - 1) * 100, j1 === s.dates.length - 1]);
  }
  const mx = Math.max(...rows.map((r) => Math.abs(r[1])), 1);
  $('#sh-years').innerHTML = rows.reverse().map(([y, r, ytd]) => `<div class="yr"><span>${y}${ytd ? '<small> 至今</small>' : ''}</span><div class="yr-bar"><i class="${r >= 0 ? 'up' : 'down'}" style="width:${Math.abs(r) / mx * 50}%;${r >= 0 ? 'left:50%' : 'right:50%'}"></i></div><b class="${cls(r)}">${pct(r, 1)}</b></div>`).join('') +
    `<p class="foot">上涨 ${rows.filter((r) => r[1] > 0).length} 年 / 下跌 ${rows.filter((r) => r[1] <= 0).length} 年；价格涨跌，不含分红。</p>`;
}
function renderRead(k, gi) {
  const o = oneYear(k), m = META[k], parts = [];
  if (gi) {
    const f = gi.fw.find((x) => x.lbl === '180 天');
    parts.push(`<b>${gi.g.name} ${fx(gi.v, gi.g.d)}${gi.g.unit || ''}，处在「${gi.band[1]}」</b>：${posText(gi.g, gi.pctl, gi.yrs).replace(/<\/?b>/g, '')}。`);
    const prev = gi.hist[2][1][1], dir = gi.v - prev;
    parts.push(`一个月前是 ${fx(prev, gi.g.d)}${gi.g.unit || ''}，${Math.abs(dir) < Math.pow(10, -gi.g.d) / 2 ? '基本没变' : dir > 0 ? '在升温' : '在降温'}。`);
    if (f && f.n >= 30) parts.push(`历史上处在这一档时，之后 180 天${m.name} 平均 <b class="${cls(f.avg)}">${pct(f.avg, 1)}</b>，上涨概率 ${fx(f.win, 0)}%（所有日子平均 ${pct(f.all, 1)}，${fx(f.allWin, 0)}%）。`);
    else if (f) parts.push(`这一档历史样本太少（${f.n} 天），不做推断。`);
  }
  parts.push(`价格距一年高点 <b class="${cls(o.fromHi)}">${pct(o.fromHi, 1)}</b>，近 1 年波动 ${upct(o.vol)}，最大回撤 ${pct(o.mdd, 1)}。`);
  $('#sh-read').innerHTML = parts.join('') + '<small>规则生成，只陈述数据，不是预测或建议。</small>';
}
async function renderMetrics(k) {
  const box = $('#sh-metrics'), specs = FUND[k] || [];
  $('#sh-metrics-h').hidden = !specs.length;
  box.innerHTML = specs.map((sp, i) => `<div class="metric" data-i="${i}"><div class="m-name">${sp.name}</div><div class="m-val"><small>加载中…</small></div><canvas></canvas></div>`).join('');
  const res = await Promise.all(specs.map((sp) => sp.load().catch(() => null)));
  if (shKey !== k) return;
  specs.forEach((sp, i) => {
    const el = $(`.metric[data-i="${i}"]`, box), rows = res[i];
    if (!rows || !rows.length) { $('.m-val', el).innerHTML = '<small>暂无数据</small>'; return; }
    const vals = rows.map((r) => r[1]), v = vals.at(-1), date = rows.at(-1)[0], dts = rows.map((r) => r[0]);
    const p = vals.filter((x) => x <= v).length / vals.length, yrs = Math.max(1, Math.round(days(rows[0][0], date) / 365));
    const tg = sp.tag ? sp.tag(p, v) : null;
    $('.m-name', el).innerHTML = `${sp.name}${tg ? `<span class="tag ${tg[1]}">${tg[0]}</span>` : ''}<small style="margin-left:auto">截至 ${date}</small>`;
    $('.m-val', el).innerHTML = `${fx(v, sp.d)}<small>${sp.unit || ''}</small>`;
    el.insertAdjacentHTML('beforeend', sp.noPct ? `<div class="m-pct">${sp.extra(v)}</div>`
      : `<div class="m-pct"><span>近 ${yrs} 年分位</span><div class="track"><i style="width:${(p * 100).toFixed(1)}%"></i></div><b>${(p * 100).toFixed(0)}%</b></div>`);
    const cmp = [['上周', 7], ['上月', 30], ['一年前', 365]].map(([l, d]) => { const j = idxAtOrBefore(dts, addDays(date, -d)); if (j < 0) return ''; const x = vals[j], dd = v - x; return `<span>${l} <b>${fx(x, sp.d)}</b> <em class="${cls(dd)}">${dd >= 0 ? '↑' : '↓'}${fx(dd, sp.d)}</em></span>`; }).join('');
    el.insertAdjacentHTML('beforeend', `<div class="m-cmp">${cmp}</div><div class="m-desc">${sp.desc}</div>`);
    const j = Math.max(0, idxAtOrBefore(dts, addDays(date, -730)));
    spark($('canvas', el), vals.slice(j), INK);
  });
}

/* ================================================================ 持仓 */
let wChart, wSer = {}, editing = false;
const target = () => ({ ...TARGET_CLASS0, ...(S.target || {}) });

const ROLE = { sp: '核心', btc: '卫星', csi500: '卫星', gold: '防守' };
const tagCls = (v) => (cls(v) === 'up' ? '' : cls(v) === 'down' ? 'neg' : 'flat');
const ZOOM = {
  handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
  handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: { time: true, price: true }, axisDoubleClickReset: { time: true, price: true } },
};
/** 缩放按钮 + 双击复位；charts[0] 为主图，联动图跟随它的可见范围 */
function zoomUI(box, charts, el) {
  const fit = () => charts.forEach((c) => c.timeScale().fitContent());
  box.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.z === 'fit') return fit();
    const ts = charts[0].timeScale(), r = ts.getVisibleLogicalRange(); if (!r) return;
    const c = (r.from + r.to) / 2, h = Math.max(4, (r.to - r.from) / 2 * +b.dataset.z);
    ts.setVisibleLogicalRange({ from: c - h, to: c + h });
  };
  if (el) { el.addEventListener('dblclick', fit); wheelGuard(el); }
}
/** 普通滚轮留给页面滚动；双指捏合（ctrl+wheel）或 ⌘/Ctrl + 滚轮才缩放图表 */
/** 没有工具栏的图：在图左上角浮一组缩放按钮 */
function floatZoom(el, charts) {
  if (!el || el.querySelector(':scope > .zoom')) return;
  const box = document.createElement('div'); box.className = 'zoom zoom-float'; box.setAttribute('aria-label', '缩放');
  box.innerHTML = document.querySelector('.zoom[data-z], .zoom')?.innerHTML || '<button data-z="1.6" title="缩小">−</button><button data-z="0.6" title="放大">＋</button><button data-z="fit" title="复位">⟲</button>';
  el.style.position = 'relative'; el.append(box); zoomUI(box, charts, el);
}
function wheelGuard(el) { el.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) e.stopPropagation(); }, { capture: true }); }
let hrChart, hrSer = {};
function renderHold() {
  const V = valuation(), mine = !!L.mine;
  const cum = V.nav - L.deposits;
  const h = $('#h-pnl'); h.textContent = susd(cum); h.className = 'money ' + cls(cum);
  let twr = 1; for (let i = 1; i < L.nav.length; i++) twr *= (L.nav[i] - L.flow[i]) / L.nav[i - 1];
  twr *= V.nav / L.nav.at(-1);
  const yrs = days(L.inception, L.cal.at(-1)) / 365, hp = $('#h-pct');
  const costSum = L.deposits - L.cash, mvSum = V.nav - L.cash;
  if (mine) {
    const r = costSum > 0 ? cum / costSum * 100 : null, unknown = L.keys.filter((k) => !L.pos[k].costKnown).length;
    $('#h-label').textContent = '浮动盈亏 · 按持仓成本 · USD';
    hp.textContent = pct(r); hp.className = 'tag ' + tagCls(r); $('#h-pct-l').textContent = '相对持仓成本';
    $('#h-grid').innerHTML = `
      <div><dt>当前资产</dt><dd>${usd(V.nav, 0)}</dd></div>
      <div><dt>持仓</dt><dd>${L.keys.length} 项<small>现金 ${usd(L.cash, 0)}</small></dd></div>
      <div><dt>首次导入</dt><dd>${L.inception}<small>共 ${BOOK.snaps.length} 次记录</small></dd></div>`;
    $('#h-inc').textContent = `成本 ${usd(costSum, 0)}`;
    $('#h-recon').innerHTML = `<div class="recon">
      <div><span>持仓市值</span><b>${usd(mvSum)}</b></div>
      <div><span>+ 现金（折美元）</span><b>${usd(L.cash)}</b></div>
      <div class="total"><span>= 当前资产</span><b>${usd(V.nav)}</b></div>
      <div><span>持仓成本（数量 × 成本价）</span><b>${usd(costSum)}</b></div>
      <div class="total"><span>浮动盈亏 = 市值 − 成本</span><b class="${cls(cum)}">${susd(cum)}</b></div>
    </div>${unknown ? `<p class="foot">${unknown} 项没填成本价，按当前价计成本（盈亏记 0）。在「我的账本 ▾」里补上更准。</p>` : ''}`;
  } else {
    $('#h-label').textContent = '累计净盈利 · 建仓以来 · USD';
    hp.textContent = pct((twr - 1) * 100); hp.className = 'tag ' + (twr >= 1 ? '' : 'neg'); $('#h-pct-l').textContent = '时间加权回报';
    const held = Math.round(days(L.inception, bjToday()));
    $('#h-grid').innerHTML = `
      <div><dt>当前资产</dt><dd>${usd(V.nav, 0)}</dd></div>
      <div><dt>年化（时间加权）</dt><dd class="${cls(twr - 1)}">${pct((Math.pow(twr, 1 / yrs) - 1) * 100, 1)}</dd></div>
      <div><dt>已建仓</dt><dd>${held.toLocaleString('en-US')} 天<small>${L.inception} 起</small></dd></div>`;
    $('#h-inc').textContent = `净投入 ${usd(L.deposits, 0)}`;
    const sum = L.realized + V.unreal + L.dist - L.fees;
    $('#h-recon').innerHTML = `<div class="recon">
      <div><span>当前净值</span><b>${usd(V.nav)}</b></div>
      <div><span>− 净投入（外部入金 − 出金）</span><b>${usd(-L.deposits)}</b></div>
      <div class="total"><span>= 累计净盈亏</span><b class="${cls(cum)}">${susd(cum)}</b></div>
      <div><span>已实现价差</span><b class="${cls(L.realized)}">${susd(L.realized)}</b></div>
      <div><span>浮动盈亏（含汇兑）</span><b class="${cls(V.unreal)}">${susd(V.unreal)}</b></div>
      <div><span>分配（股息等）</span><b class="${cls(L.dist)}">${susd(L.dist)}</b></div>
      <div><span>费用</span><b class="down">${susd(-L.fees)}</b></div>
      <div class="total"><span>拆分合计 <small class="ok">${Math.abs(sum - cum) < 0.01 ? '✓ 与累计净盈亏一致' : '对账差异 ' + usd(sum - cum)}</small></span><b>${susd(sum)}</b></div>
    </div>`;
  }
  renderHRet();
  renderAlloc(V);
  // 持仓 / 已平仓（我的账本：导入记录）
  const nOther = mine ? BOOK.snaps.length : L.closed.length + L.partial.length;
  seg($('#h-posseg'), [['open', `当前持有 · ${V.rows.length}`], ['closed', `${mine ? '导入记录' : '已平仓'} · ${nOther}`]], S.posview || 'open', (v) => { S.posview = v; save(); renderHold(); });
  if ((S.posview || 'open') === 'open') {
    $('#h-pos').innerHTML = V.rows.slice().sort((a, b) => (b.mv || 0) - (a.mv || 0)).map((r) => {
      const P = L.pos[r.k], pl = r.mv - r.cost, m = META[r.k];
      const d = P.opened ? Math.round(days(P.opened, bjToday())) : null;
      const sub = mine ? `${m.cls} · ${esc(m.code)}` : `${ROLE[r.k] || ''} · ${d ? '持有 ' + d.toLocaleString('en-US') + ' 天' : '—'}`;
      const unit = mine ? (isNum(m.h.cost) ? `均价 ${fx(m.h.cost, m.h.cost < 10 ? 3 : 2)} ${m.ccy}` : '成本未填') : `均价 ${usd(r.cost / r.qty, 0)}`;
      return `<div class="pos-row">
        <div><b>${esc(m.name)}</b><br><small>${sub}</small></div>
        <div class="r"><b>${usd(r.mv, 0)}</b><br><small>占比 ${upct(r.mv / V.nav * 100)} · 日 <span class="${cls(r.chg)}">${pct(r.chg)}</span></small></div>
        <small>${r.qty < 10 ? +r.qty.toFixed(4) : +r.qty.toFixed(2)} 份 · ${unit}</small>
        <small class="r ${mine && !P.costKnown ? 'flat' : cls(pl)}">${mine && !P.costKnown ? '—' : `${susd(pl, 0)}（${pct((r.mv / r.cost - 1) * 100, 1)}）`}</small>
      </div>`;
    }).join('') + `<div class="pos-row"><div><b>现金</b><br><small>${mine ? Object.entries(BOOK.cash).filter(([, v]) => +v).map(([c, v]) => `${c} ${fx(+v, 0)}`).join(' · ') || '无' : '美元 · 不计收益'}</small></div><div class="r"><b>${usd(L.cash, 0)}</b><br><small>占比 ${upct(L.cash / V.nav * 100)}</small></div></div>
      <div class="row line-top"><span>资产净值</span><b>${usd(V.nav)}</b></div>
      <p class="foot">按美元折算${mine ? '（汇率用最近收盘）· 行情 Yahoo Finance，手动估值的按你填的现价' : ' · 平均成本法 · 角色是配置意图，不是交易指令'}。</p>`;
  } else if (mine) {
    $('#h-pos').innerHTML = BOOK.snaps.length ? BOOK.snaps.slice().reverse().map((x, i, a) => {
      const prev = a[i + 1], d = prev ? x.nav - prev.nav : null;
      return `<div class="closed"><b>${x.date} · ${x.n} 项持仓</b><span class="amt">${usd(x.nav, 0)}</span><small>${prev ? `比上次 ${susd(d, 0)}（含期间加减仓，不等于收益）` : '第一次导入'}</small></div>`;
    }).join('') : '<p class="foot">还没有记录。</p>';
  } else {
    $('#h-pos').innerHTML = (L.closed.map((c) => `<div class="closed">
        <b>${META[c.k].name} · 已平仓</b><span class="amt ${cls(c.realized)}">${susd(c.realized)}</span>
        <small>${c.opened} 建仓 → ${c.date} 平仓 · 数量 ${c.qty.toFixed(4)} · 均价 ${usd(c.avgCost)} → 卖出 ${usd(c.price)} · 原币 USD</small>
        <small>已实现为价差，未扣费用；该资产费用 ${usd(c.totalFees)} 单列在对账“费用”中。</small>
      </div>`).join('') +
      L.partial.map((c) => `<div class="closed">
        <b>${META[c.k].name} · 部分卖出</b><span class="amt ${cls(c.realized)}">${susd(c.realized)}</span>
        <small>${c.date} 卖出 ${c.qty.toFixed(4)}（30%）· 均价 ${usd(c.avgCost)} → ${usd(c.price)} · 剩余仍在持仓中</small>
      </div>`).join('')) || '<p class="foot">还没有平仓记录。</p>';
  }
  if ($('#h-wfold').open) renderWeights();
}

function renderHRet() {
  const n = L.cal.length, last = L.cal[n - 1], mine = !!L.mine;
  const RR = [['3M', '近3月', 91], ['1Y', '近一年', 365], ['YTD', '今年以来', 0], ['3Y', '近3年', 1095], ['ALL', mine ? '近5年' : '全部', 99999]];
  const cur = RR.some((r) => r[0] === S.hrange) ? S.hrange : '1Y';
  seg($('#h-rrange'), RR.map(([a, b]) => [a, b]), cur, (v) => { S.hrange = v; save(); renderHRet(); });
  const d = RR.find((r) => r[0] === cur)[2];
  const from = cur === 'YTD' ? last.slice(0, 4) + '-01-01' : addDays(last, -d);
  const si = Math.max(0, idxAtOrBefore(L.cal, from));
  const nav = Array.from(L.nav); nav[n - 1] = valuation().nav;
  const pf = [], sp = [];
  let twr = 1;
  for (let i = si; i < n; i++) {
    if (i > si) twr *= (nav[i] - L.flow[i]) / nav[i - 1];
    pf.push({ time: L.cal[i], value: (twr - 1) * 100 });
    sp.push({ time: L.cal[i], value: (L.sp[i] / L.sp[si] - 1) * 100 });
  }
  const nm = mine ? '我的持仓（估算）' : '我的组合';
  $('#h-rvs').innerHTML = `
    <div><small><i style="background:${PF}"></i>${nm}</small><b class="${cls(pf.at(-1).value)}">${pct(pf.at(-1).value)}</b><span>${mine ? '假设持仓不变' : '时间加权'}</span></div>
    <div><small><i style="background:${SPC}"></i>标普 500</small><b class="${cls(sp.at(-1).value)}">${pct(sp.at(-1).value)}</b><span>价格指数</span></div>`;
  if (!hrChart) {
    hrChart = chart($('#h-rchart'), ZOOM);
    hrSer.sp = hrChart.addLineSeries({ color: SPC, lineWidth: 1.5, priceLineVisible: false, priceFormat: pctFmt });
    hrSer.pf = hrChart.addAreaSeries({ lineColor: PF, topColor: alpha(PF, .22), bottomColor: alpha(PF, 0), lineWidth: 2.5, priceLineVisible: false, priceFormat: pctFmt });
    hrSer.pf.createPriceLine({ price: 0, color: LINEC, lineWidth: 1, lineStyle: 2, axisLabelVisible: false });
    hrChart.subscribeCrosshairMove((p) => renderHRet.legend && renderHRet.legend(p.time));
    zoomUI($('#h-rzoom'), [hrChart], $('#h-rchart'));
  }
  hrSer.pf.setData(pf); hrSer.sp.setData(sp); hrChart.timeScale().fitContent();
  hrSer.pf.setMarkers(mine ? BOOK.snaps.filter((x) => x.date >= L.cal[si]).map((x) => {
    const t = L.cal[Math.max(si, idxAtOrBefore(L.cal, x.date))];
    return { time: t, position: 'aboveBar', color: SPC, shape: 'circle', size: 0.7, text: '导入' };
  }) : []);
  renderHRet.legend = (t) => {
    const i = t ? pf.findIndex((x) => x.time === t) : pf.length - 1; if (i < 0) return;
    $('#h-rlegend').innerHTML = `<span>${pf[i].time}</span><span><i style="background:${PF}"></i>${mine ? '持仓（估算）' : '组合'} <b class="${cls(pf[i].value)}">${pct(pf[i].value)}</b></span><span><i style="background:${SPC}"></i>标普 <b class="${cls(sp[i].value)}">${pct(sp[i].value)}</b></span>`;
  };
  renderHRet.legend();
  $('#h-rnote').textContent = (mine ? `估算：假设当前持仓从 ${L.cal[si]} 起一直不变，用真实历史价格回推，不是你的真实收益；圆点 = 导入记录。${L.late.length ? L.late.join('、') + ' 上市较晚，之前按首日价持平。' : ''} ` : '') + '双指捏合或 ⌘/Ctrl + 滚轮缩放 · 拖动平移 · 双击复位';
}

/** 悬浮环形图：悬停或点按某一类，扇区外移、其余变淡，浮出这一类的明细 */
function renderAlloc(V) {
  const T = target(), all = Object.keys(CLASSES);
  const w = Object.fromEntries(all.map((k) => [k, V.cls[k] / V.nav * 100]));
  const keys = all.filter((k) => w[k] > 0.05 || T[k] > 0);
  const cx = 80, cy = 80, R = 70, r0 = 46, P = (rad, a) => [(cx + rad * Math.cos(a)).toFixed(2), (cy + rad * Math.sin(a)).toFixed(2)];
  let a = -Math.PI / 2; const segs = [];
  for (const k of keys) { if (w[k] <= 0.05) continue; const a0 = a, a1 = a + w[k] / 100 * 2 * Math.PI; a = a1; segs.push({ k, a0, a1 }); }
  const arc = ({ a0, a1 }) => {
    const g = segs.length > 1 ? 0.018 : 0; let b0 = a0 + g, b1 = a1 - g; if (b1 - b0 > 2 * Math.PI - 0.001) b1 = b0 + 2 * Math.PI - 0.001;
    const lg = b1 - b0 > Math.PI ? 1 : 0, [x0, y0] = P(R, b0), [x1, y1] = P(R, b1), [x2, y2] = P(r0, b1), [x3, y3] = P(r0, b0);
    return `M${x0} ${y0}A${R} ${R} 0 ${lg} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${lg} 0 ${x3} ${y3}Z`;
  };
  const total = V.nav >= 1e6 ? '$' + (V.nav / 1e6).toFixed(2) + 'M' : '$' + (V.nav / 1e3).toFixed(1) + 'K';
  $('#h-donut').innerHTML = segs.map((s) => `<path d="${arc(s)}" fill="${CLASSES[s.k]}" data-k="${s.k}"><title>${s.k} ${w[s.k].toFixed(1)}%</title></path>`).join('') +
    `<text class="c1" x="80" y="74" text-anchor="middle" id="dn-c1">总资产</text><text class="c2" x="80" y="96" text-anchor="middle" id="dn-c2">${total}</text>`;
  const top = Math.min(100, Math.max(...keys.map((k) => Math.max(w[k], T[k]))) * 1.12);
  $('#h-alloc').innerHTML = keys.map((k) => {
    const dev = w[k] - T[k], over = Math.abs(dev) > 5;
    return `<li data-k="${k}" class="${over ? 'over' : ''}" style="--c:${CLASSES[k]}"><span class="k"><i></i>${k}</span><span class="w">${w[k].toFixed(1)}%</span>
      <span class="ab" title="实心 = 当前，竖线 = 目标"><i style="width:${(w[k] / top * 100).toFixed(1)}%"></i><b style="left:${(T[k] / top * 100).toFixed(1)}%"></b></span>
      <span class="t">目标 ${T[k]}%${over ? `<span class="dev">${dev > 0 ? '超' : '低'} ${fx(Math.abs(dev), 1)}</span>` : ` · ${sign(dev)}${fx(dev, 1)}`}</span></li>`;
  }).join('');
  const tip = $('#h-tip'), box = $('.donut');
  const hot = (k) => {
    $$('#h-donut path').forEach((p) => {
      const s = segs.find((x) => x.k === p.dataset.k), on = p.dataset.k === k, m = (s.a0 + s.a1) / 2;
      p.classList.toggle('hot', on); p.classList.toggle('dim', !!k && !on);
      p.style.transform = on ? `translate(${(Math.cos(m) * 6).toFixed(1)}px,${(Math.sin(m) * 6).toFixed(1)}px) scale(1.02)` : '';
      p.style.transformOrigin = '80px 80px';
    });
    $$('#h-alloc li').forEach((li) => li.classList.toggle('hot', li.dataset.k === k));
    if (!k) { tip.hidden = true; $('#dn-c1').textContent = '总资产'; $('#dn-c2').textContent = total; return; }
    $('#dn-c1').textContent = k; $('#dn-c2').textContent = w[k].toFixed(1) + '%';
    const items = V.rows.filter((r) => META[r.k].cls === k && r.mv > 0).sort((x, y) => y.mv - x.mv);
    const dev = w[k] - T[k];
    tip.innerHTML = `<b>${k}</b> · ${usd(V.cls[k], 0)}<div class="tl"><span>当前 / 目标</span><span>${w[k].toFixed(1)}% / ${T[k]}%</span></div><div class="tl"><span>偏离</span><span class="${Math.abs(dev) > 5 ? 'down' : ''}">${sign(dev)}${fx(dev, 1)} 个百分点</span></div>` +
      (items.length ? '<hr>' + items.slice(0, 5).map((r) => `<div class="tl"><span>${esc(META[r.k].name)}</span><span>${usd(r.mv, 0)} · ${upct(r.mv / V.nav * 100)}</span></div>`).join('') + (items.length > 5 ? `<div class="tl"><span>另 ${items.length - 5} 项</span><span></span></div>` : '') : '');
    tip.hidden = false;
    const s = segs.find((x) => x.k === k);
    if (s) { const m = (s.a0 + s.a1) / 2, bw = box.clientWidth / 160; const x = (cx + Math.cos(m) * (R + 8)) * bw, y = (cy + Math.sin(m) * (R + 8)) * bw;
      tip.style.left = Math.max(-10, Math.min(x - (Math.cos(m) < 0 ? tip.offsetWidth : 0), box.clientWidth + 60)) + 'px'; tip.style.top = Math.max(-20, y - tip.offsetHeight / 2) + 'px'; }
  };
  const pick = (e) => { const el = e.target.closest('[data-k]'); hot(el ? el.dataset.k : null); };
  $('#h-donut').onmouseover = pick; $('#h-alloc').onmouseover = pick;
  $('#h-donut').onclick = pick; $('#h-alloc').onclick = pick;
  $('.alloc').onmouseleave = () => hot(null);
}

function normalize(weights, keys, locks, changed, value) {
  const others = keys.filter((k) => k !== changed && !locks[k]);
  const lockedSum = keys.filter((k) => k !== changed && locks[k]).reduce((a, k) => a + weights[k], 0);
  const max = 100 - lockedSum;
  value = Math.max(0, Math.min(Math.round(value), max));
  if (!others.length) value = max;
  weights[changed] = value;
  const rest = max - value, base = others.reduce((a, k) => a + weights[k], 0);
  const raw = others.map((k) => (base > 0 ? rest * weights[k] / base : rest / others.length));
  const fl = raw.map(Math.floor); let left = rest - fl.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - fl[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { fl[i]++; left--; } });
  others.forEach((k, i) => (weights[k] = fl[i]));
}
function renderEditor() {
  const box = $('#h-target-editor'); box.hidden = !editing;
  $('#h-edit').textContent = editing ? '完成' : '调整目标';
  if (!editing) return;
  const T = target();
  box.innerHTML = `<div class="editor">${Object.keys(CLASSES).map((k) => `<div class="w-row" data-k="${k}"><b><i style="background:${CLASSES[k]}"></i>${k}</b>
    <input type="range" min="0" max="100" step="1" value="${T[k]}" aria-label="${k} 目标权重"><span class="wn">${T[k]}%</span><span></span></div>`).join('')}
    <p class="foot">拖动一项，其余按比例调整，合计 100%。目标只用于判断偏离，不会产生交易。<button class="link" id="h-reset">恢复默认</button></p></div>`;
  paintRanges(box);
  box.oninput = (e) => {
    const row = e.target.closest('.w-row'); if (!row) return;
    const t = target(); normalize(t, Object.keys(CLASSES), {}, row.dataset.k, +e.target.value); S.target = t; save();
    $$('.w-row', box).forEach((r) => { $('input', r).value = t[r.dataset.k]; $('.wn', r).textContent = t[r.dataset.k] + '%'; });
    paintRanges(box);
    renderAlloc(valuation()); renderWeights();
  };
  $('#h-reset').onclick = () => { S.target = null; save(); renderEditor(); renderAlloc(valuation()); renderWeights(); };
}

function renderWeights() {
  const n = L.cal.length, last = L.cal[n - 1];
  seg($('#h-wrange'), [['90D', '90日'], ['1Y', '1年'], ['ALL', '建仓以来']], S.wrange, (v) => { S.wrange = v; save(); renderWeights(); });
  const from = S.wrange === 'ALL' ? (L.estFrom || L.inception) : addDays(last, S.wrange === '90D' ? -90 : -365);
  const i0 = Math.max(0, idxAtOrBefore(L.cal, from));
  const T = target();
  const CK = Object.keys(CLASSES).filter((k) => T[k] > 0 || L.wts[k].some((v) => v > 0.05));
  if (!wChart) {
    wChart = chart($('#h-wchart'), ZOOM); floatZoom($('#h-wchart'), [wChart]);
    for (const k of Object.keys(CLASSES)) wSer[k] = wChart.addLineSeries({ color: CLASSES[k], lineWidth: 2, priceLineVisible: false, priceFormat: { type: 'custom', minMove: 0.1, formatter: (v) => v.toFixed(1) + '%' } });
    wChart.subscribeCrosshairMove((p) => renderWeights.legend && renderWeights.legend(p.time));
  }
  for (const k of Object.keys(CLASSES)) {
    const s = wSer[k];
    (s._tl || []).forEach((pl) => s.removePriceLine(pl));
    s._tl = !CK.includes(k) ? [] : [s.createPriceLine({ price: T[k], color: CLASSES[k], lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: '' })];
    s.setData(!CK.includes(k) ? [] : L.cal.slice(i0).map((d, j) => ({ time: d, value: L.wts[k][i0 + j] })));
  }
  wChart.timeScale().fitContent();
  const wLegend = (t) => {
    const i = t ? L.cal.indexOf(t) : n - 1; if (i < 0) return;
    $('#h-wlegend').innerHTML = `<span>${L.cal[i]}</span>` + CK.map((k) => `<span><i style="background:${CLASSES[k]}"></i>${k} <b>${L.wts[k][i].toFixed(1)}%</b></span>`).join('') + '<span>虚线 = 目标</span>';
  };
  renderWeights.legend = wLegend;
  wLegend();
  const tot = n - i0;
  $('#h-wtable').innerHTML = `<thead><tr><th>类别</th><th>当前</th><th>区间平均</th><th>目标</th><th>偏离目标天数</th></tr></thead><tbody>` +
    CK.map((k) => {
      const a = L.wts[k].slice(i0); const avg = a.reduce((x, y) => x + y, 0) / a.length;
      const off = a.filter((v) => Math.abs(v - T[k]) > 5).length;
      return `<tr><td><div class="nm"><i style="background:${CLASSES[k]}"></i>${k}</div></td><td>${upct(a.at(-1))}</td><td>${upct(avg)}</td><td>${T[k]}%</td><td>${off} / ${tot} 天${off / tot > 0.5 ? ' <span class="dev">长期偏离</span>' : ''}</td></tr>`;
    }).join('') + '</tbody>';
}

/* ================================================================ 策略：定投策略（跟着「配置回测」的配置走，只多加买卖信号）
 * 资产、目标比例、初始资金、每月投入、调仓周期、偏离阈值、手续费、计价货币都取自「配置回测」。
 * 信号指标来自《定投资产配置建议》v2：比值 = 月末价 ÷ 过去 N 个月月末均价（含当月）。1 = 和均价一样，0.8 = 便宜两成。
 * 每个资产可开：止损（跌破 N 月均线全卖，钱放货币基金，站回补齐）、止盈（超过 N 月均价 x 倍卖回目标比例）、
 * 波段（比值 > 上限全卖、< 下限买回）、二选一（中证 500 ↔ 上证 50 买比值更低的）。
 * 默认值 = 报告推荐：BTC（及其他加密资产）止损 10 月均线、止盈 48 月均价 3 倍；黄金止盈 12 月均价 1.3 倍；中国指数二选一 36 月。其余资产不设。
 * 月度模拟：每月末收盘先看信号，再投钱，再按周期调仓。对照组：同样的配置不看信号、同一笔钱全买标普 500。
 */
const monthEnds = (dates) => { const o = []; for (let i = 0; i < dates.length; i++) if (i === dates.length - 1 || dates[i + 1].slice(0, 7) !== dates[i].slice(0, 7)) o.push(i); return o; };
const bjToday = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const MMF = 1.5, MMFC = '#9aa3ad';
const PAIR = { csi500: 'sse50', sse50: 'csi500' };
const IDX_PT = ['csi500', 'sse50', 'csi', 'cyb', 'shcomp', 'hsi', 'ndx', 'dji', 'sp'];
const natP = (k, v) => (!isNum(v) ? '—' : IDX_PT.includes(k) ? fx(v, 0) + ' 点' : ({ USD: '$', CNY: '¥', HKD: 'HK$', EUR: '€', JPY: '¥', GBP: '£' }[(META[k] || {}).ccy] || '') + fx(v, v >= 1000 ? 0 : 2));
const cnyF = (v) => (!isNum(v) ? '—' : (v < 0 ? MINUS : '') + CUR() + (Math.abs(v) >= 1e4 ? fx(Math.abs(v) / 1e4, Math.abs(v) >= 1e6 ? 0 : 1) + ' 万' : fx(Math.abs(v), 0)));
const nm = (k) => (META[k] ? META[k].name : k);
const clr = (k) => (k === 'mmf' ? MMFC : META[k] ? META[k].color : MMFC);

/* ---------- 信号规则：报告推荐值 + 用户改过的（存在 S.sigr） ---------- */
function sigBase(k) {
  const g = META[k] && META[k].group;
  const b = { stop: { on: false, n: 10 }, tp: { on: false, n: 24, x: 2 }, swing: { on: false, n: 36, hi: 1.3, lo: 0.85 }, pick: { on: false, n: 36 } };
  if (k === 'btc' || g === '加密资产') { b.stop.on = true; b.tp = { on: true, n: 48, x: 3 }; }
  if (k === 'gold') b.tp = { on: true, n: 12, x: 1.3 };
  if (PAIR[k]) b.pick.on = true;
  return b;
}
if (!S.sigr || typeof S.sigr !== 'object') S.sigr = {};
const SIGR = S.sigr;
const rule = (k) => SIGR[k] || sigBase(k);
const ruleDef = (k) => !SIGR[k] || JSON.stringify(SIGR[k]) === JSON.stringify(sigBase(k));
const prAssets = () => LB.assets.filter((k) => LB.weights[k] > 0);
const pickOK = (k) => PAIR[k] && !LB.assets.includes(PAIR[k]);
/** 本次配置里真正生效的信号：{ 资产: { stop?, tp?, swing?, pick? } } */
function sigCfg(A = prAssets()) {
  const o = {};
  for (const k of A) {
    const r = rule(k), on = {};
    if (r.stop.on) on.stop = r.stop; if (r.tp.on) on.tp = r.tp; if (r.swing.on) on.swing = r.swing;
    if (r.pick.on && PAIR[k] && !A.includes(PAIR[k])) on.pick = { ...r.pick, alt: PAIR[k] };
    if (Object.keys(on).length) o[k] = on;
  }
  return o;
}
function prOpt(noSig, W) {
  const A = W ? Object.keys(W).filter((k) => W[k] > 0) : prAssets(), WW = W || LB.weights, t = A.reduce((a, k) => a + WW[k], 0) || 1;
  let init = +LB.init || 0, month = +LB.month || 0; if (init <= 0 && month <= 0) month = 1000;
  return { A, w: Object.fromEntries(A.map((k) => [k, WW[k] / t])), SG: noSig || S.sigOff ? {} : sigCfg(A), init, month,
    rebal: { month: 1, quarter: 3, year: 12, hold: 0 }[LB.rebal] ?? 12, band: +LB.band || 0, alloc: LB.alloc, fee: +LB.fee || 0 };
}

/* ---------- 月末数据 ---------- */
const MSER = new Map();
/** 某资产的月末收盘序列（原币种、全部历史），用来算比值；本月未结束时最后一项是最新收盘 */
function mser(k) {
  const s = DATA[k]; if (!s) return null;
  const c = MSER.get(k); if (c && c.src === s) return c;
  const ym = [], cl = [], idx = new Map();
  for (let i = 0; i < s.dates.length; i++) { const m = s.dates[i].slice(0, 7); if (ym.at(-1) !== m) { ym.push(m); cl.push(s.close[i]); idx.set(m, ym.length - 1); } else cl[cl.length - 1] = s.close[i]; }
  const o = { src: s, ym, cl, idx }; MSER.set(k, o); return o;
}
let MO = null;
async function prEnsure() {
  const SG = sigCfg(), alts = Object.values(SG).map((r) => r.pick && r.pick.alt).filter(Boolean);
  const keys = [...new Set([...prAssets(), ...alts, 'sp', ...ST_CORE, 'sse50'])].sort();
  const need = [...keys, 'usdcny'];
  await Promise.all(need.filter((k) => !DATA[k] || k.startsWith('m:')).map((k) => loadSeries(k).then((s) => (DATA[k] = s))));
  const ccys = [...new Set([...keys.map((k) => (META[k] || {}).ccy || 'USD'), LB.ccy])].filter((c) => c !== 'USD' && c !== 'CNY');
  await Promise.all(ccys.filter((c) => !DATA['fx:' + c]).map((c) => loadSeries('fx:' + c).then((s) => (DATA['fx:' + c] = s)).catch(() => null)));
  return monthly(keys);
}
function monthly(keys) {
  const key = keys.join(',') + '|' + LB.ccy + '|' + keys.map((k) => DATA[k].dates.at(-1)).join(',');
  if (MO && MO.key === key) return MO;
  const at = (k, d) => { const s = DATA[k]; const j = idxAtOrBefore(s.dates, d); return j < 0 ? null : s.close[j]; };
  const rate = (c, d) => (c === 'USD' ? 1 : c === 'CNY' ? at('usdcny', d) : DATA['fx:' + c] ? at('fx:' + c, d) : FX0[c] || 1);
  const first = keys.map((k) => DATA[k].dates[0]).sort().at(-1);
  const cal = monthEnds(DATA.sp.dates).map((i) => DATA.sp.dates[i]).filter((d) => d >= first);
  const px = {}, pc = {};
  for (const k of keys) {
    const c = (META[k] || {}).ccy || 'USD';
    px[k] = cal.map((d) => at(k, d));
    pc[k] = px[k].map((v, i) => { const usd = v / rate(c, cal[i]); return LB.ccy === 'USD' ? usd : usd * rate(LB.ccy, cal[i]); });
  }
  const last = cal.length - 1, done = cal[last].slice(0, 7) < bjToday().slice(0, 7) ? last : last - 1;
  return (MO = { key, keys, cal, px, pc, last, done });
}
/** 比值 = 第 i 个月末价 ÷ 含当月在内过去 N 个月均价（用该资产自己的全部历史，不偷看未来）；返回 [比值, 均价]，历史不足 3 个月返回 null */
function ratioMA(k, i, N) {
  const m = mser(k); if (!m) return [null, null];
  const mi = m.idx.get(MO.cal[i].slice(0, 7)); if (mi === undefined) return [null, null];
  let s = 0, c = 0; for (let q = mi; q >= 0 && c < N; q--) { s += m.cl[q]; c++; }
  if (c < Math.min(N, 3)) return [null, null];
  return [m.cl[mi] / (s / c), s / c];
}
const ratio = (k, i, N) => ratioMA(k, i, N)[0];

/** 月度模拟：s..e（含）。第一个月投初始资金（没有就投每月金额），之后每月末投每月金额。P.SG 为空 = 不看信号 */
function prSim(s, e, P) {
  const { cal, pc } = MO, A = P.A, w = P.w, SG = P.SG, f = P.fee / 100, r = Math.pow(1 + MMF / 100, 1 / 12) - 1;
  const hold = Object.fromEntries(A.map((k) => [k, SG[k] && SG[k].pick ? [k, SG[k].pick.alt] : [k]]));
  const U = {}; for (const k of A) for (const h of hold[k]) U[h] = 0;
  const off = {}, sold = {}, pickOf = Object.fromEntries(A.map((k) => [k, k])), ev = [];
  let cash = 0, sh = 0, bU = 0, bSh = 0, I = 0;
  const o = { dates: [], nav: [], bnav: [], val: [], bval: [], inv: [], flows: [], ev, w: [] };
  for (let i = s; i <= e; i++) {
    const d = cal[i], p = (h) => pc[h][i];
    const mv = (h) => (U[h] ? U[h] * p(h) : 0), slot = (k) => hold[k].reduce((a, h) => a + mv(h), 0), value = () => cash + A.reduce((a, k) => a + slot(k), 0);
    const active = (k) => !off[k] && hold[k].some((h) => !sold[h]);
    const buyS = (k, a) => { a = Math.min(a, cash); let h = pickOf[k]; if (sold[h]) h = hold[k].find((x) => !sold[x]); if (!h || a <= 0.005 || !p(h)) return 0; U[h] += a * (1 - f) / p(h); cash -= a; return a; };
    const sellS = (k, a, only) => {
      let left = a, got = 0; const order = only ? [only] : hold[k].slice().sort((x, y) => (x === pickOf[k]) - (y === pickOf[k]));   // 二选一：先卖较贵的那只
      for (const h of order) { const q = Math.min(left, mv(h)); if (q <= 0.005) continue; U[h] -= q / p(h); cash += q * (1 - f); left -= q; got += q; }
      return got;
    };
    if (i > s) cash *= 1 + r;
    const C = i === s ? (P.init > 0 ? P.init : P.month) : P.month;
    const nav = sh ? value() / sh : 1, bnav = bSh ? bU * p('sp') / bSh : 1;
    if (C > 0) { cash += C; sh += C / nav; bU += C * (1 - f) / p('sp'); bSh += C / bnav; I += C; o.flows.push([d, -C]); }
    // 1 看信号
    const top = [];
    for (const k of A) {
      const R = SG[k]; if (!R) continue;
      if (R.stop) { const x = ratio(k, i, R.stop.n); if (x != null) {
        if (x < 1 && !off[k]) { off[k] = true; const a = sellS(k, slot(k)); if (a > 0) ev.push({ i, d, k, t: '跌破均线 · 全卖', side: 'sell', r: x }); }
        else if (x >= 1 && off[k]) { off[k] = false; top.push(k); ev.push({ i, d, k, t: '站回均线 · 补齐', side: 'buy', r: x }); } } }
      if (R.swing) for (const h of hold[k]) { const x = ratio(h, i, R.swing.n); if (x == null) continue;
        if (!sold[h] && x > R.swing.hi) { sold[h] = true; const a = sellS(k, mv(h), h); if (a > 0) ev.push({ i, d, k: h, t: '波段 · 全卖', side: 'sell', r: x }); }
        else if (sold[h] && x < R.swing.lo) { sold[h] = false; top.push(k); ev.push({ i, d, k: h, t: '波段 · 买回', side: 'buy', r: x }); } }
      if (R.pick) { const c = hold[k].filter((h) => !sold[h]).map((h) => [h, ratio(h, i, R.pick.n)]).filter(([, x]) => x != null).sort((a, b) => a[1] - b[1]); if (c.length) pickOf[k] = c[0][0]; }
      if (R.tp && active(k)) { const x = ratio(k, i, R.tp.n), V = value(), c = slot(k);
        if (x != null && x > R.tp.x && c > w[k] * V + 1) { sellS(k, c - w[k] * V); ev.push({ i, d, k, t: '止盈 · 卖回目标比例', side: 'sell', r: x }); } }
    }
    // 2 调仓 或 3 投钱
    const rebal = () => {
      const V = value();
      for (const k of A) { const tg = active(k) ? w[k] * V : 0, c = slot(k); if (c > tg + 0.005) sellS(k, c - tg); }
      for (const k of A) { const tg = active(k) ? w[k] * V : 0, c = slot(k); if (c < tg - 0.005) buyS(k, tg - c); }
    };
    if (P.rebal && i > s && +d.slice(5, 7) % P.rebal === 0) rebal();
    else {
      const act = A.filter(active), wa = act.reduce((a, k) => a + w[k], 0);
      if (P.alloc === 'under' && i > s) {
        const V = value(), def = Object.fromEntries(act.map((k) => [k, Math.max(0, w[k] * V - slot(k))])), D_ = act.reduce((a, k) => a + def[k], 0), B = C * wa;
        if (D_ >= B) for (const k of act) buyS(k, B * def[k] / D_);
        else { for (const k of act) buyS(k, def[k]); for (const k of act) buyS(k, (B - D_) * w[k] / wa); }
      } else for (const k of act) buyS(k, C * w[k]);
      for (const k of top) if (active(k)) buyS(k, w[k] * value() - slot(k));      // 站回 / 买回：一次补到目标比例
      if (P.band > 0 && i > s && A.length > 1) { const V = value(); if (V > 0 && A.some((k) => Math.abs(slot(k) / V - (active(k) ? w[k] : 0)) * 100 > P.band)) rebal(); }
    }
    const v1 = value();
    o.dates.push(d); o.nav.push(v1 / sh); o.bnav.push(bU * p('sp') / bSh); o.val.push(v1); o.bval.push(bU * p('sp')); o.inv.push(I);
    o.w.push({ ...Object.fromEntries(A.map((k) => [k, slot(k) / v1])), mmf: cash / v1 });
  }
  Object.assign(o, { off, sold, pickOf, from: cal[s], to: cal[e] });
  return o;
}
/** 月度净值的统计：累计（时间加权）、年化（IRR）、最大回撤、最长水下（月）、年化波动 */
function mStats(nav, val, flows, dates) {
  const n = nav.length; let peak = -Infinity, mdd = 0, und = 0, longest = 0, open = false;
  const dd = nav.map((v) => { peak = Math.max(peak, v); const x = v / peak - 1; mdd = Math.min(mdd, x); return x; });
  for (let i = 0; i < n; i++) { if (dd[i] < -1e-9) { und++; if (und > longest) { longest = und; open = i === n - 1; } } else und = 0; }
  let s1 = 0, s2 = 0; for (let i = 1; i < n; i++) { const x = Math.log(nav[i] / nav[i - 1]); s1 += x; s2 += x * x; }
  const m = n - 1, vol = m > 1 ? Math.sqrt(Math.max(0, (s2 - s1 * s1 / m) / (m - 1)) * 12) * 100 : null;
  return { cum: (nav[n - 1] / nav[0] - 1) * 100, irr: xirr(flows, dates[n - 1], val[n - 1]) * 100, mdd: mdd * 100, dd, vol, longest, open, end: val[n - 1] };
}
/** 本月该怎么做：状态（是否在止损 / 波段卖出期）取近 10 年模拟到上月末，再用最新收盘判断本月 */
function prNow() {
  const P = prOpt(), SG = P.SG, L0 = MO.last, e = MO.done, C = P.month;
  const base = prSim(Math.max(0, e - 119), Math.max(0, e), P);
  const rows = P.A.map((k) => {
    const w = P.w[k], R = SG[k], o = { k, w, amt: C * w, act: 'buy', tgt: k, lines: [], R };
    if (!R) return o;
    const hold = R.pick ? [k, R.pick.alt] : [k], sold = {};
    const wasOff = !!base.off[k]; let off = wasOff;
    if (R.stop) {
      const [x, ma] = ratioMA(k, L0, R.stop.n); if (x != null) off = x < 1;
      o.lines.push(['sl', `现价 ÷ ${R.stop.n} 月均线`, x, [[1, '均线 1.00', 'r']], Math.max(2, (x || 1) * 1.1), off ? `已跌破 · 均线 ${natP(k, ma)}` : `在均线上方 · 均线 ${natP(k, ma)}`, off ? 'r' : 'g']);
      o.ma = ma; o.n = R.stop.n;
    }
    for (const h of hold) {
      sold[h] = !!base.sold[h];
      if (R.swing) { const x = ratio(h, L0, R.swing.n); if (!sold[h] && x > R.swing.hi) sold[h] = true; else if (sold[h] && x != null && x < R.swing.lo) sold[h] = false;
        if (!R.pick) o.lines.push(['sw', `现价 ÷ ${R.swing.n} 月均价`, x, [[R.swing.lo, '买回 ' + fx(R.swing.lo, 2), 'g'], [1, '均价', 'm'], [R.swing.hi, '全卖 ' + fx(R.swing.hi, 2), 'r']], Math.max(R.swing.hi * 1.15, (x || 1) * 1.1), sold[h] ? '波段卖出中 · 买回线 ' + fx(R.swing.lo, 2) : '持有 · 全卖线 ' + fx(R.swing.hi, 2), sold[h] ? 'r' : '']); }
    }
    if (R.pick) {
      const n = R.pick.n, xs = hold.map((h) => [h, ratio(h, L0, n)]);
      const c = xs.filter(([h, x]) => !sold[h] && x != null).sort((a, b) => a[1] - b[1]);
      o.tgt = c.length ? c[0][0] : null;
      for (const [h, x] of xs) {
        const tk = R.swing ? [[R.swing.lo, '买回 ' + fx(R.swing.lo, 2), 'g'], [1, '均价', 'm'], [R.swing.hi, '全卖 ' + fx(R.swing.hi, 2), 'r']] : [[1, '均价', 'm']];
        o.lines.push([sold[h] ? 'sw' : 'buy', `${nm(h)} · 现价 ÷ ${n} 月均价`, x, tk, Math.max(R.swing ? R.swing.hi * 1.15 : 1.5, (x || 1) * 1.1), sold[h] ? '波段卖出中' : h === o.tgt ? '更便宜 · 本月买这只' : '较贵 · 本月不买', sold[h] ? 'r' : h === o.tgt ? 'g' : '']);
      }
    }
    if (R.tp) {
      const [x, ma] = ratioMA(k, L0, R.tp.n); o.tp = x != null && x > R.tp.x && !off;
      o.lines.push(['tp', `现价 ÷ ${R.tp.n} 月均价`, x, [[1, '均价', 'm'], [R.tp.x, '止盈 ' + fx(R.tp.x, 2) + '×', 'r']], Math.max(R.tp.x * 1.2, (x || 1) * 1.1), o.tp ? '已到止盈线' : `止盈线 ${natP(k, ma * R.tp.x)}`, o.tp ? 'r' : '']);
    }
    const allSold = hold.every((h) => sold[h]);
    o.act = off ? (wasOff ? 'pause' : 'stop') : allSold ? 'pause' : o.tp ? 'tp' : (R.stop && wasOff) || hold.some((h) => base.sold[h] && !sold[h]) ? 'back' : 'buy';
    if (o.act === 'pause' && !off) o.why = 'swing';
    return o;
  });
  const parked = rows.filter((o) => ['stop', 'pause'].includes(o.act)).reduce((a, o) => a + o.amt, 0);
  return { L0, d: MO.cal[L0], C, rows, parked, base, P };
}

/* ---------- 01 本月信号 ---------- */
function monthEndDay(t) { const y = +t.slice(0, 4), m = +t.slice(5, 7); const d = new Date(Date.UTC(y, m, 0)); while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); }
function ratioBar(v, ticks, max) {
  const x = (u) => Math.max(0, Math.min(100, u / max * 100));
  return `<div class="rbar">${isNum(v) ? `<i class="rb-fill" style="width:${x(v)}%"></i>` : ''}${ticks.map(([t, lbl, c]) => `<b class="rb-t ${c}" style="left:${x(t)}%" title="${lbl}"><em>${lbl}</em></b>`).join('')}${isNum(v) ? `<span class="rb-dot" style="left:${x(v)}%"></span>` : ''}</div>`;
}
const cfgLine = () => prAssets().map((k) => `${nm(k)} ${LB.weights[k]}%`).join(' · ');
/* ---------- 仓位上限体检：凯利曲线（只当限速牌，不决定每月怎么分钱） ----------
   收益 = 用户假设的长期年化（几何）；波动来自报告 v2 表格；相关性用 2016-12 至 2026-11 月度收益算出。
   组合长期年化 g(w) = r + Σw(μ−r) − ½·wᵀΣw，其中 μ = 假设年化 + σ²/2（算术均值），r = 货币基金 1.5%。 */
const KL_A = [['sp', '标普 500', 14.0, 14.6], ['csi500', '中证 500', 1.2, 22.3], ['btc', 'BTC', 54.9, 74.1], ['gold', '黄金', 11.7, 14.0]];
const KL_CORR = [[1, .34, .34, .16], [.34, 1, .03, .26], [.34, .03, 1, .12], [.16, .26, .12, 1]];
const KL_RF = 1.5;
/** 用 app 的月末行情重算最近 10 年的年化和波动（各资产按自己的计价货币）；每过完一个月 MO.done 往后挪，自动重算。
    行情不够 3 年就保留上面报告里的数。 */
const KL_SRC = { done: -1, from: '', to: '', live: false };
function klLive() {
  if (!MO || KL_SRC.done === MO.done) return;
  const e = MO.done, s0 = Math.max(0, e - 120);
  let ok = 0;
  for (const a of KL_A) {
    const px = MO.px[a[0]]; if (!px) continue;
    const xs = []; for (let i = s0; i <= e; i++) if (px[i] > 0) xs.push(px[i]);
    if (xs.length < 37) continue;
    const r = xs.slice(1).map((v, i) => v / xs[i] - 1), n = r.length, m = r.reduce((x, y) => x + y, 0) / n;
    const sd = Math.sqrt(r.reduce((x, y) => x + (y - m) ** 2, 0) / (n - 1)) * Math.sqrt(12);
    a[2] = +((Math.pow(xs.at(-1) / xs[0], 12 / n) - 1) * 100).toFixed(1); a[3] = +(sd * 100).toFixed(1); ok++;
  }
  Object.assign(KL_SRC, { done: e, from: MO.cal[s0].slice(0, 7), to: MO.cal[e].slice(0, 7), live: ok === KL_A.length });
}
const KL_PRE = [['hist', '按过去 10 年', 1], ['half', '打 5 折', .5], ['bear', '打 2 折', .2]];
const klPreRet = (i, pre) => { const f = (KL_PRE.find((p) => p[0] === pre) || KL_PRE[1])[2]; return +(KL_RF + (KL_A[i][2] - KL_RF) * f).toFixed(1); };
function klState() {
  const K = S.kelly || (S.kelly = {});
  if (!KL_A.some((x) => x[0] === K.asset)) K.asset = 'btc';
  if (!K.pre) K.pre = 'half';
  if (!K.ret) K.ret = {};
  return K;
}
const klRet = (i, K) => (K.pre === 'custom' && K.ret[KL_A[i][0]] != null ? K.ret[KL_A[i][0]] : klPreRet(i, K.pre === 'custom' ? (K.base || 'half') : K.pre));
/** 单独看一个标的：它占 x，剩下的钱放货币基金；x > 100% 表示借钱买（借款利率按货币基金算）。
    g(x) = r + x(μ − r) − ½x²σ²，山顶 x* = (μ − r)/σ²，回到「只放货币基金」的水平在 2x*。 */
function klCurve(K, ix) {
  if (ix == null) ix = KL_A.findIndex((a) => a[0] === K.asset);
  const tot = KL_A.reduce((a, x) => a + (+LB.weights[x[0]] || 0), 0) || 1;
  const cur = (+LB.weights[KL_A[ix][0]] || 0) / tot * 100;
  const r = KL_RF / 100, sd = KL_A[ix][3] / 100, mu = klRet(ix, K) / 100 + sd * sd / 2;
  const g = (x) => (r + x / 100 * (mu - r) - (x / 100) ** 2 * sd * sd / 2) * 100;
  const P = Math.max(0, (mu - r) / (sd * sd) * 100);
  const span = Math.max(100, P * 2.15, cur * 1.1), st = [20, 50, 100, 200, 250, 500, 1000].find((v) => span / v <= 6) || 2000;
  const xmax = Math.ceil(span / st) * st, pts = [];
  for (let i = 0; i <= 240; i++) { const x = xmax * i / 240; pts.push([x, g(x)]); }
  return { ix, cur, pts, top: [P, g(P)], g, sd: (x) => x / 100 * sd * 100, xmax, xstep: st, base: g(0) };
}
function klSay(K, C) {
  const name = KL_A[C.ix][1], P = Math.round(C.top[0]), X = Math.round(C.cur), half = Math.round(C.top[0] / 2);
  if (P <= 0) return `按这个假设，${name} 不放最好：它的收益抵不过波动带来的拖累，还不如放货币基金。当前 ${X}%${X > 0 ? '，<b class="neg">按这个假设应该减少</b>' : ''}。`;
  if (P > 100) return `按这个假设，${name} 的山顶在 <b>${P}%</b>，要借钱才到得了。所以只用自己的钱，放多少都还在上坡，<b class="pos">不会因为放太多而少赚</b>。当前 ${X}%。` +
    (C.ix === 2 ? '但 BTC 一年能跌七成，山顶这么远，多半说明假设太乐观。' : `${name} 波动小，凯利管不住它；它要看的是回撤（上面回测里的那张图）。`);
  const head = `按这个假设，${name} 放到约 <b>${P}%</b> 时长期收益最高，过了山顶反而少赚。当前 <b>${X}%</b>，`;
  if (X <= half + 0.5) return head + `在保守线（${half}%）以内，<b class="pos">安全区</b>。`;
  if (X <= P + 0.5) return head + `没过山顶，但超过了保守线（${half}%）。假设一旦偏乐观，就容易放多。`;
  const d = C.top[1] - C.g(C.cur);
  return head + `<b class="neg">已经过了山顶</b>。按这个假设，减到 ${P}% 长期每年约多赚 ${d < 0.1 ? '不到 0.1' : d.toFixed(1)} 个点${d < 0.3 ? '，差别很小' : ''}。`;
}
/* ---------- 原理演示（视频风格）：下注版凯利 f* = (bp − q)/b，g(f) = p·ln(1+bf) + q·ln(1−f) ---------- */
const kdG = (f, p, b) => (f >= 1 ? -Infinity : p * Math.log(1 + b * f) + (1 - p) * Math.log(1 - f));
const kdPct = (v) => `${Math.round(v * 100)}%`;
const KD = {};   // 跟随主题：最优=绿、押少=蓝、押多=紫、亏=红、你=橙（和 BTC 图里「当前」同色）
const kdTheme = () => Object.assign(KD, { gold: cssv('--green', '#007755'), cyan: cssv('--blue', '#168fe7'), vio: '#7c5cc4', red: cssv('--red', '#d6453d'),
  ink: cssv('--ink', '#101110'), mut: cssv('--mut', '#646769'), line: cssv('--line', '#e6e7e7'), me: YOUC });
function kdModel() {
  const K = klState(), p = K.dp || 0.6, b = K.db || 1, q = 1 - p, fs = Math.max(0, (b * p - q) / b);
  let z = 1; if (fs > 0) { for (let f = fs; f < 1; f += 0.001) if (kdG(f, p, b) < 0) { z = f; break; } }
  if (K.du == null) K.du = 0.3;
  return { K, p, b, q, fs, z, u: K.du };
}
function kdZone(M, f) {
  if (f >= 0.995) return ['全押：输一次就归零', KD.red];
  if (M.fs <= 0) return f < 0.005 ? ['不押，本金不动', KD.mut] : ['没有优势，押越多亏越快', KD.red];
  if (f < 0.005) return ['不押，本金不动', KD.mut];
  if (Math.abs(f - M.fs) < 0.015) return ['正好在山顶：长期涨得最快', KD.gold];
  if (f < M.fs) return ['押少了：安全，但涨得慢', KD.cyan];
  if (f < M.z) return ['押多了：还在赚，但更颠簸、赚得更少', KD.vio];
  return ['押太多：玩久了一定亏', KD.red];
}
function renderKDemo() {
  const el = $('#kd-chart'); if (!el) return;
  kdTheme();
  const M = kdModel(), { p, b, q, fs, z, u } = M;
  $('#kd-p').value = p; $('#kd-b').value = b; $('#kd-pv').textContent = kdPct(p); $('#kd-bv').textContent = `${b} 倍`;
  $('#kd-sub').innerHTML = `赢的概率 <b>${kdPct(p)}</b>，赢了赚 <b>${b}</b> 倍，输了押上的全没 → f* = (${b}×${p.toFixed(2)} − ${q.toFixed(2)}) ÷ ${b} = <b style="color:${KD.gold}">${fs > 0 ? kdPct(fs) : '0，不该押'}</b>`;
  const W = Math.max(300, el.clientWidth || 640), H = W < 520 ? 260 : 330, m = { l: 46, r: 18, t: 34, b: 46 };
  const top = fs > 0 ? kdG(fs, p, b) * 100 : 0.4, hi = Math.max(top, 0.4) * 1.45, lo = -Math.max(top, 0.4) * 3.4;
  const X = (x) => m.l + x * (W - m.l - m.r), Y = (y) => m.t + (hi - Math.max(lo, y)) / (hi - lo) * (H - m.t - m.b);
  const pts = []; for (let f = 0; f <= 0.999; f += 0.004) pts.push([f, kdG(f, p, b) * 100]);
  const line = pts.map((d, i) => `${i ? 'L' : 'M'}${X(d[0]).toFixed(1)},${Y(d[1]).toFixed(1)}`).join('') + `L${X(1)},${Y(lo)}`;
  const y0 = Y(0);
  const posPts = pts.filter((d) => d[0] <= z), gold = posPts.length > 1 && fs > 0
    ? `M${X(0)},${y0}` + posPts.map((d) => `L${X(d[0]).toFixed(1)},${Y(Math.max(0, d[1])).toFixed(1)}`).join('') + `L${X(z)},${y0}Z` : '';
  const redPts = pts.filter((d) => d[0] >= z), red = `M${X(z)},${y0}` + redPts.map((d) => `L${X(d[0]).toFixed(1)},${Y(d[1]).toFixed(1)}`).join('') + `L${X(1)},${Y(lo)}L${X(1)},${y0}Z`;
  const marks = [];
  if (fs > 0.02) marks.push([fs / 2, KD.cyan, `${kdPct(fs / 2)} 半凯利`, 'below']);
  if (fs > 0) marks.push([fs, KD.gold, `${kdPct(fs)} 最优`]);
  if (z < 0.99) marks.push([z, KD.vio, `${kdPct(z)} 开始亏`]);
  const ticks = [0, .2, .4, .6, .8, 1];
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="kd-svg" role="img" aria-label="每次押多少和长期增长">
    <defs>
      <filter id="kd-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      <linearGradient id="kd-gold" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${KD.gold}" stop-opacity=".28"/><stop offset="1" stop-color="${KD.gold}" stop-opacity=".06"/></linearGradient>
      <linearGradient id="kd-red" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${KD.red}" stop-opacity=".04"/><stop offset="1" stop-color="${KD.red}" stop-opacity=".18"/></linearGradient>
    </defs>
    <path d="${red}" fill="url(#kd-red)"/>
    ${gold ? `<path d="${gold}" fill="url(#kd-gold)"/>` : ''}
    <line x1="${m.l}" x2="${W - m.r}" y1="${y0}" y2="${y0}" stroke="${KD.mut}" stroke-opacity=".6"/>
    <line x1="${m.l}" x2="${m.l}" y1="${m.t - 10}" y2="${H - m.b}" stroke="${KD.mut}" stroke-opacity=".5"/>
    ${ticks.map((t) => `<text class="kd-ax" x="${X(t)}" y="${H - m.b + 20}" text-anchor="middle">${t === 1 ? '全押' : kdPct(t)}</text>`).join('')}
    <text class="kd-ax" x="${m.l - 8}" y="${y0 + 4}" text-anchor="end">0</text>
    <text class="kd-ax kd-yl" x="${m.l + 6}" y="${m.t - 16}">↑ 每局真实增长（玩很多局后的平均）</text><text class="kd-ax kd-yl" x="${X(1)}" y="${H - m.b + 34}" text-anchor="end">每次押上本金的比例 f →</text>
    <path class="kd-curve" d="${line}" fill="none" stroke="${KD.ink}" stroke-width="2.2" stroke-linejoin="round"/>
    ${fs > 0 ? `<line x1="${X(fs)}" x2="${X(fs)}" y1="${Y(top)}" y2="${H - m.b}" stroke="${KD.gold}" stroke-dasharray="4 5" stroke-opacity=".8"/>` : ''}
    ${marks.map(([f, c, t, pos]) => { const y = Y(kdG(f, p, b) * 100), bl = pos === 'below'; return `<circle cx="${X(f)}" cy="${y}" r="6" fill="${c}"/><text class="kd-mk" x="${X(f) + (bl ? 4 : f > 0.75 ? -10 : 10)}" y="${bl ? y + 22 : y - 10}" text-anchor="${f > 0.75 ? 'end' : 'start'}" fill="${c}">${t}</text>`; }).join('')}
    <circle cx="${X(1) - 1}" cy="${Y(lo)}" r="6" fill="${KD.red}"/><text class="kd-mk" x="${X(1) - 4}" y="${Y(lo) - 12}" text-anchor="end" fill="${KD.red}">全押：−∞</text>
    <g class="kd-me"><line class="kd-me-l" y1="${m.t - 10}" y2="${H - m.b}" stroke="${KD.me}" stroke-opacity=".35"/><circle class="kd-me-c" r="9" fill="${KD.me}" stroke="${cssv('--paper', '#fff')}" stroke-width="2.5"/><text class="kd-me-t" text-anchor="middle" fill="${KD.me}">拖我</text></g>
    <rect class="kd-hit" x="${m.l - 8}" y="0" width="${W - m.l - m.r + 16}" height="${H}" fill="transparent"/>
  </svg>`;
  const svg = el.firstElementChild, me = $('.kd-me', el);
  const setU = (f, commit) => {
    f = Math.max(0, Math.min(1, f)); M.K.du = f;
    const g = kdG(f, p, b), y = Y(g * 100), x = X(f), [txt, c] = kdZone(M, f);
    $('.kd-me-l', me).setAttribute('x1', x); $('.kd-me-l', me).setAttribute('x2', x);
    $('.kd-me-c', me).setAttribute('cx', x); $('.kd-me-c', me).setAttribute('cy', y); 
    const t = $('.kd-me-t', me); t.setAttribute('x', x); t.setAttribute('y', y > H - m.b - 40 ? y - 16 : H - m.b - 8);
    const end = f >= 0.995 ? 0 : Math.exp(100 * g), endT = end < 0.01 ? '几乎归零' : end >= 1000 ? `${Math.round(end).toLocaleString()} 元` : `${end.toFixed(end < 10 ? 2 : 0)} 元`;
    $('#kd-read').innerHTML = `<div class="kd-r-h">你每次押 <b>${f >= 0.995 ? '全部' : kdPct(f)}</b></div>
      <div class="kd-r-z" style="color:${c}">${txt}</div>
      <div class="kd-r-row"><span>赢一局</span><b style="color:${KD.gold}">+${Math.round(f * b * 100)}%</b><span>输一局</span><b style="color:${KD.red}">−${Math.round(f * 100)}%</b></div>
      <div class="kd-r-big"><span>玩 100 局，1 元大约变成</span><b style="color:${c}">${endT}</b></div>`;
    $('#kd-sim-u').textContent = f >= 0.995 ? '全部' : kdPct(f);
    if (commit) save();
  };
  setU(u);
  let drag = false;
  const at = (ev) => { const r = svg.getBoundingClientRect(); return ((ev.clientX - r.left) * (W / r.width) - m.l) / (W - m.l - m.r); };
  const hit = $('.kd-hit', el);
  hit.addEventListener('pointerdown', (ev) => { drag = true; hit.setPointerCapture(ev.pointerId); setU(Math.round(at(ev) * 100) / 100); });
  hit.addEventListener('pointermove', (ev) => { if (drag) setU(Math.round(at(ev) * 100) / 100); });
  const end = () => { if (drag) { drag = false; save(); kdSim(false); } };
  hit.addEventListener('pointerup', end); hit.addEventListener('pointercancel', end);
  if (!el.dataset.drawn) { el.dataset.drawn = 1; const c = $('.kd-curve', el), L = c.getTotalLength(); c.style.strokeDasharray = L; c.style.strokeDashoffset = L; c.getBoundingClientRect(); c.style.transition = 'stroke-dashoffset 1.2s cubic-bezier(.4,0,.2,1)'; c.style.strokeDashoffset = 0; }
  kdSim(false);
}
/* 模拟玩 100 局：同一串输赢，四种押法各走一遍（对数坐标） */
let kdSeed = 7, kdAnim = 0;
function kdSim(animate) {
  const el = $('#kd-sim'); if (!el) return;
  kdTheme();
  const M = kdModel(), { p, b, fs, u } = M;
  let s = kdSeed; const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const wins = Array.from({ length: 100 }, () => rnd() < p);
  const S = [['最优 ' + kdPct(fs), fs, KD.gold], ['你选的 ' + (u >= 0.995 ? '全押' : kdPct(u)), u, KD.me], ['押 2 倍最优 ' + kdPct(Math.min(1, fs * 2)), Math.min(1, fs * 2), KD.vio], ['全押', 1, KD.red]];
  const runs = S.map(([n, f, c]) => { let w = 1; const v = [1]; for (const x of wins) { w = x ? w * (1 + b * f) : w * (1 - f); v.push(Math.max(w, 1e-4)); } return { n, f, c, v }; });
  const W = Math.max(300, el.clientWidth || 640), H = W < 520 ? 190 : 210, m = { l: 46, r: W < 520 ? 70 : 120, t: 14, b: 26 };
  const mx = Math.max(10, ...runs.map((r) => Math.max(...r.v))), lmn = -2, lmx = Math.log10(mx) + 0.15;
  const X = (i) => m.l + i / 100 * (W - m.l - m.r), Y = (v) => m.t + (lmx - Math.max(lmn, Math.log10(v))) / (lmx - lmn) * (H - m.t - m.b);
  const gt = [0.01, 0.1, 1, 10, 100, 1000, 1e4, 1e5].filter((v) => Math.log10(v) <= lmx);
  const won = wins.filter(Boolean).length;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="kd-svg">
    <defs><filter id="kd-glow2" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
    ${gt.map((v) => `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v === 1 ? KD.mut : KD.line}" stroke-opacity="${v === 1 ? .7 : 1}" ${v === 1 ? 'stroke-dasharray="3 4"' : ''}/><text class="kd-ax" x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end">${v >= 1 ? v.toLocaleString() : v} 元</text>`).join('')}
    ${[0, 25, 50, 75, 100].map((i) => `<text class="kd-ax" x="${X(i)}" y="${H - 6}" text-anchor="middle">${i === 0 ? '开始' : W < 520 ? i : '第 ' + i + ' 局'}</text>`).join('')}
    ${runs.map((r) => `<path class="kd-run" d="${r.v.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('')}" fill="none" stroke="${r.c}" stroke-width="${r.c === KD.me ? 2.4 : 1.8}" stroke-linejoin="round" opacity="${r.c === KD.me ? 1 : .85}"/>`).join('')}
    <g class="kd-ends">${runs.map((r) => { const v = r.v[100]; return `<text class="kd-end" x="${W - m.r + 6}" y="${Y(v) + 4}" fill="${r.c}">${v < 0.01 ? '归零' : v >= 100 ? Math.round(v).toLocaleString() + ' 元' : v.toFixed(2) + ' 元'}</text>`; }).join('')}</g>
  </svg>`;
  // 末端标签防重叠
  const ends = [...el.querySelectorAll('.kd-end')].sort((a, b2) => +a.getAttribute('y') - +b2.getAttribute('y'));
  for (let i = 1; i < ends.length; i++) { const py = +ends[i - 1].getAttribute('y'), y = +ends[i].getAttribute('y'); if (y - py < 13) ends[i].setAttribute('y', py + 13); }
  $('#kd-sim-leg').innerHTML = runs.map((r) => `<span><i style="background:${r.c}"></i>${r.n}</span>`).join('') + `<em>这一轮：赢 ${won} 局，输 ${100 - won} 局</em>`;
  if (animate) {
    cancelAnimationFrame(kdAnim);
    const paths = [...el.querySelectorAll('.kd-run')], Ls = paths.map((pa) => pa.getTotalLength()), g = $('.kd-ends', el); g.style.opacity = 0;
    paths.forEach((pa, i) => { pa.style.strokeDasharray = Ls[i]; pa.style.strokeDashoffset = Ls[i]; });
    const t0 = performance.now(), D = 2200;
    const tick = (t) => { const k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 2); paths.forEach((pa, i) => (pa.style.strokeDashoffset = Ls[i] * (1 - e))); if (k < 1) kdAnim = requestAnimationFrame(tick); else { g.style.transition = 'opacity .4s'; g.style.opacity = 1; } };
    kdAnim = requestAnimationFrame(tick);
  }
}
function kdWire() {
  const p = $('#kd-p'); if (!p || p.dataset.wired) return; p.dataset.wired = 1;
  p.addEventListener('input', (e) => { klState().dp = +e.target.value; renderKDemo(); });
  $('#kd-b').addEventListener('input', (e) => { klState().db = +e.target.value; renderKDemo(); });
  p.addEventListener('change', () => save()); $('#kd-b').addEventListener('change', () => save());
  $('#kd-reset').addEventListener('click', () => { const K = klState(); K.dp = 0.6; K.db = 1; K.du = 0.3; save(); renderKDemo(); });
  $('#kd-run').addEventListener('click', () => { kdSeed = (kdSeed * 48271 + 11) % 2147483647; kdSim(true); });
}
function renderKelly() {
  const box = $('#s-kelly'); if (!box) return;
  renderKDemo(); klLive();
  const K = klState(), C = klCurve(K), A = KL_A[C.ix], col = (META[A[0]] || {}).color || PF;
  $('#k-asset').innerHTML = KL_A.map((a) => `<button data-a="${a[0]}" class="${a[0] === K.asset ? 'on' : ''}">${a[1]}</button>`).join('');
  $('#k-say').innerHTML = klSay(K, C);
  $('#k-pre').innerHTML = KL_PRE.map((p) => `<button data-p="${p[0]}" class="${p[0] === K.pre ? 'on' : ''}">${p[1]}</button>`).join('') + (K.pre === 'custom' ? '<button class="on" data-p="custom">自己拖的</button>' : '');
  const v = klRet(C.ix, K), sl = $('#k-ret');
  $('#k-name').textContent = A[1]; sl.value = v; $('#k-val').textContent = `${v.toFixed(1)}%`;
  $('#k-others').textContent = `单独看 ${A[1]}：它占多少，剩下的钱就放货币基金（${KL_RF}%）。${KL_SRC.live ? `最近 10 年（${KL_SRC.from} 至 ${KL_SRC.to}，按行情每月自动更新）` : '过去 10 年（报告 v2）'} ${A[1]} 每年涨 ${A[2].toFixed(1)}%，波动 ${A[3].toFixed(1)}%。三个按钮对四个标的都生效，滑块只改 ${A[1]}。`;
  klDraw($('#k-chart'), C, col, A[1], A[0]);
  klBadge();
}
function klDraw(el, C, col, name, key) {
  const W = Math.max(280, el.clientWidth || 600), H = W < 500 ? 230 : 270, m = { l: 44, r: 14, t: 26, b: 30 };
  const ys = C.pts.map((p) => p[1]);
  let lo = Math.min(...ys, C.base), hi = Math.max(...ys); const pad = (hi - lo) * 0.12 || 1; lo -= pad; hi += pad;
  const X = (x) => m.l + x / C.xmax * (W - m.l - m.r), Y = (y) => m.t + (hi - y) / (hi - lo) * (H - m.t - m.b);
  const step = [1, 2, 5, 10, 20, 50].find((s) => (hi - lo) / s <= 5) || 100, yt = [];
  for (let y = Math.ceil(lo / step) * step; y <= hi; y += step) yt.push(y);
  const xt = []; for (let x = 0; x <= C.xmax + 1e-6; x += C.xstep) xt.push(x);
  const P = C.top[0], half = P / 2, path = C.pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
  const area = `${path}L${X(C.xmax)},${H - m.b}L${X(0)},${H - m.b}Z`;
  const vline = (x, cls, lab, anchor, y0) => `<line class="${cls}" x1="${X(x)}" x2="${X(x)}" y1="${(y0 ?? m.t) - 6}" y2="${H - m.b}"/><text class="kl-lab ${cls}" x="${X(x) + (anchor === 'end' ? -5 : 5)}" y="${(y0 ?? m.t) - 10}" text-anchor="${anchor || 'start'}">${lab}</text>`;
  const ca = C.cur > P || X(C.cur) > W * 0.8 ? 'end' : 'start', pa = X(P) > W * 0.72 ? 'end' : 'start';
  const lev = C.xmax > 100;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${name} 仓位和长期年化的关系">
    <defs><linearGradient id="kl-g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".22"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
    ${lev ? `<rect class="kl-lev" x="${X(100)}" y="${m.t - 6}" width="${X(C.xmax) - X(100)}" height="${H - m.b - m.t + 6}"/><text class="kl-lev-t" x="${X(100) + 6}" y="${H - m.b - 8}">${W < 500 ? '借钱区' : '超过 100% 要借钱'}</text>` : ''}
    ${P > 0 && P < C.xmax ? `<rect class="kl-over" x="${X(P)}" y="${m.t - 6}" width="${X(C.xmax) - X(P)}" height="${H - m.b - m.t + 6}"/><text class="kl-over-t" x="${X(C.xmax) - 6}" y="${H - m.b - 8}" text-anchor="end">${W < 500 ? '过山顶' : '过了山顶，越多越少赚'}</text>` : ''}
    ${yt.map((y) => `<line class="kl-grid" x1="${m.l}" x2="${W - m.r}" y1="${Y(y)}" y2="${Y(y)}"/><text class="kl-ax" x="${m.l - 6}" y="${Y(y) + 4}" text-anchor="end">${y}%</text>`).join('')}
    ${xt.map((x) => `<text class="kl-ax" x="${X(x)}" y="${H - m.b + 18}" text-anchor="middle">${x}%</text>`).join('')}
    <line class="kl-base" x1="${m.l}" x2="${W - m.r}" y1="${Y(C.base)}" y2="${Y(C.base)}"/><text class="kl-base-t" x="${W - m.r - 4}" y="${Y(C.base) - 5}" text-anchor="end">只放货币基金 ${KL_RF}%</text>
    ${lev ? `<line class="kl-full" x1="${X(100)}" x2="${X(100)}" y1="${m.t - 6}" y2="${H - m.b}"/>` : ''}
    <path d="${area}" fill="url(#kl-g)"/><path d="${path}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linejoin="round"/>
    ${P > 1 && P < C.xmax ? vline(half, 'kl-half', `保守线 ${Math.round(half)}%`, X(half) > W * 0.8 ? 'end' : 'start', m.t + 14) : ''}
    <g class="kl-curg"><line class="kl-cur" x1="${X(C.cur)}" x2="${X(C.cur)}" y1="${m.t - 6}" y2="${H - m.b}"/><text class="kl-lab kl-cur" x="${X(C.cur) + (ca === 'end' ? -5 : 5)}" y="${m.t - 10}" text-anchor="${ca}">当前 ${Math.round(C.cur)}% ⇆</text></g>
    ${P > 0 ? `<circle cx="${X(P)}" cy="${Y(C.top[1])}" r="5" fill="${col}" stroke="var(--paper)" stroke-width="2"/>
    <text class="kl-top" x="${X(P) + (pa === 'end' ? -8 : 8)}" y="${Y(C.top[1]) - 8}" text-anchor="${pa}">山顶 ${Math.round(P)}%</text>` : ''}
    <g class="kl-hov" style="display:none"><line y1="${m.t - 6}" y2="${H - m.b}"/><circle r="4.5" fill="${col}" stroke="var(--paper)" stroke-width="2"/></g>
    <rect x="${m.l}" y="0" width="${W - m.l - m.r}" height="${H}" fill="transparent" class="kl-hit"/>
    <circle cx="${X(C.cur)}" cy="${Y(C.g(C.cur))}" r="5.5" class="kl-cur-dot"/>
    <rect class="kl-grab" x="${X(C.cur) - 14}" y="${m.t - 24}" width="28" height="${H - m.b - m.t + 24}" fill="transparent"><title>拖动改 ${name} 仓位</title></rect>
  </svg><div class="lw-tip kl-tip" style="display:none"></div>`;
  const svg = el.firstElementChild, hov = $('.kl-hov', el), tip = $('.kl-tip', el);
  const toX = (cx) => { const b = svg.getBoundingClientRect(); return Math.max(0, Math.min(C.xmax, (cx - b.left - m.l) / (W - m.l - m.r) * C.xmax)); };
  const move = (ev) => {
    const sn = C.xmax > 300 ? 5 : 1, x = Math.round(toX(ev.touches ? ev.touches[0].clientX : ev.clientX) / sn) * sn, y = C.g(x), d = C.top[1] - y;
    hov.style.display = ''; hov.firstElementChild.setAttribute('x1', X(x)); hov.firstElementChild.setAttribute('x2', X(x));
    hov.lastElementChild.setAttribute('cx', X(x)); hov.lastElementChild.setAttribute('cy', Y(y));
    tip.innerHTML = `<div class="tt-h">${name} 放 ${x}%${x > 100 ? `（借 ${x - 100}%）` : ''}</div><table><tr><td>长期年化约</td><td><b>${y.toFixed(1)}%</b></td></tr>
      <tr><td>比山顶少</td><td>${d < 0.05 ? '—' : d.toFixed(1) + ' 个点'}</td></tr>
      <tr><td>比现在的 ${Math.round(C.cur)}%</td><td>${(y - C.g(C.cur) >= 0 ? '+' : '') + (y - C.g(C.cur)).toFixed(1)} 个点</td></tr>
      <tr><td>差的年份（约 20 年一遇）</td><td class="neg">${Math.max(-100, (Math.exp((y - 1.645 * C.sd(x)) / 100) - 1) * 100).toFixed(0)}%</td></tr></table>`;
    tip.style.display = ''; const tw = tip.offsetWidth, left = X(x) + 14 + tw > W ? X(x) - 14 - tw : X(x) + 14;
    tip.style.left = `${left}px`; tip.style.top = `${m.t}px`;
  };
  const out = () => { hov.style.display = 'none'; tip.style.display = 'none'; };
  const hit = $('.kl-hit', el);
  hit.addEventListener('mousemove', move); hit.addEventListener('mouseleave', out);
  hit.addEventListener('touchstart', move, { passive: true }); hit.addEventListener('touchmove', move, { passive: true }); hit.addEventListener('touchend', out);
  // 拖橙色「当前」：直接改策略里这个标的的占比（0–100%，其他按原比例分剩下的），和「设置策略」同步
  const grab = $('.kl-grab', el), cg = $('.kl-curg', el), dot = $('.kl-cur-dot', el);
  const place = () => {
    const x = X(C.cur), a = C.cur > P || x > W * 0.8 ? 'end' : 'start', [ln, tx] = cg.children;
    ln.setAttribute('x1', x); ln.setAttribute('x2', x); tx.setAttribute('x', x + (a === 'end' ? -5 : 5)); tx.setAttribute('text-anchor', a);
    tx.textContent = `当前 ${Math.round(C.cur)}% ⇆`; dot.setAttribute('cx', x); dot.setAttribute('cy', Y(C.g(C.cur))); grab.setAttribute('x', x - 14);
  };
  let drag = 0, last = -1;
  grab.addEventListener('pointerdown', (ev) => { ev.preventDefault(); grab.setPointerCapture(ev.pointerId); drag = 1; el.classList.add('kl-dragging'); out(); });
  grab.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    const v = Math.min(100, Math.round(toX(ev.clientX)));
    if (v === last) return; last = v;
    stDrag(key, v); stSync();
    C.cur = klCurve(klState(), C.ix).cur; place();
    $('#k-say').innerHTML = klSay(klState(), C); klBadge();
  });
  const end = () => { if (!drag) return; drag = 0; el.classList.remove('kl-dragging'); if (last >= 0) { last = -1; stLive(); stCommit(); } };
  grab.addEventListener('pointerup', end); grab.addEventListener('pointercancel', end);
}
/** 「设置策略」配比下面的一行：每个持有的标的在凯利图上的哪个区 */
function klBadge() {
  const el = $('#st-kl'); if (!el) return;
  klLive();
  const K = klState(), rank = { ok: 0, mid: 1, bad: 2 };
  let worst = 'ok';
  const items = KL_A.map((a, i) => {
    const C = klCurve(K, i), X = Math.round(C.cur); if (!X) return '';
    const P = C.top[0], h = P / 2;
    const [c, t] = P <= 0 ? ['bad', '不放最好'] : X <= h + 0.5 ? ['ok', '安全'] : X <= P + 0.5 ? ['mid', '超保守线'] : ['bad', '过山顶'];
    if (rank[c] > rank[worst]) worst = c;
    return `<span class="k-${c}">${esc(a[1])} ${X}% ${t}</span>`;
  }).filter(Boolean);
  const as = K.pre === 'custom' ? '收益按你拖的假设' : `收益${(KL_PRE.find((p) => p[0] === K.pre) || KL_PRE[1])[1]}`;
  el.className = 'st-kl ' + worst;
  el.innerHTML = `<b>凯利限速</b>${items.join(' · ')}<small>（${as}）</small>`;
}
function klWire() {
  const box = $('#s-kelly'); if (!box || box.dataset.wired) return; box.dataset.wired = 1;
  kdWire();
  $('#k-asset').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-a]'); if (!b) return;
    klState().asset = b.dataset.a; save(); renderKelly();
  });
  $('#k-pre').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-p]'); if (!b || b.dataset.p === 'custom') return;
    const K = klState(); K.pre = b.dataset.p; K.ret = {}; save(); renderKelly();
  });
  $('#k-ret').addEventListener('input', (e) => {
    const K = klState();
    if (K.pre !== 'custom') { K.base = K.pre; K.ret = Object.fromEntries(KL_A.map((a, i) => [a[0], klPreRet(i, K.pre)])); K.pre = 'custom'; }
    K.ret[K.asset] = +e.target.value; renderKelly();
  });
  $('#k-ret').addEventListener('change', () => save());
  let rw = 0; new ResizeObserver(() => { if (rw === box.clientWidth) return; rw = box.clientWidth; if (!box.closest('[hidden]')) renderKelly(); }).observe(box);
}

function renderSignal() {
  if (!MO) return;
  klWire(); renderKelly();
  const N = prNow(), { C, rows, parked } = N, today = bjToday(), me = monthEndDay(today), left = Math.max(0, Math.round(days(today, me)));
  const anySig = rows.some((o) => o.R);
  const by = (a) => rows.filter((o) => a.includes(o.act));
  const stops = by(['stop', 'pause']), tps = by(['tp']), backs = by(['back']);
  const names = (xs) => xs.map((o) => nm(o.k)).join('、');
  let head, sub;
  if (!anySig) { head = '这个月照比例买'; sub = '你的配比里没有资产设买卖信号。BTC、黄金、A 股有报告推荐的信号，其他资产可以在「买卖规则」里自己加'; }
  else {
    const hp = [];
    if (stops.length) hp.push('暂停买 ' + names(stops));
    if (tps.length) hp.push('卖回 ' + names(tps));
    if (backs.length) hp.push('补回 ' + names(backs));
    head = hp.length ? '这个月' + hp.join('，') + '，其余照比例买' : '这个月照比例买';
    const s0 = stops.find((o) => o.why !== 'swing' && o.ma);
    sub = s0 ? `${nm(s0.k)} 低于 ${s0.n} 月均线（${natP(s0.k, s0.ma)}）：不买，持有的全卖，这份钱放货币基金，站回后一次性补齐`
      : backs.length ? `${names(backs)} 回到信号线内，本月补回到目标比例` : hp.length ? '其余资产没碰到止损、止盈线' : '没有资产碰到止损、止盈线';
    const pk = rows.find((o) => o.R && o.R.pick);
    if (pk) sub += pk.tgt ? ` · A 股这个月买${nm(pk.tgt)}` : ' · 两只 A 股指数都在波段卖出期';
  }
  $('#s-tag').textContent = `每月月末定投 · 每月 ${cnyF(C)}`;
  $('#s-head').textContent = head;
  $('#s-count').innerHTML = left === 0 ? '今天月末，按收盘执行' : `距月末还有 <b>${left}</b> 天`;
  $('#s-count').className = 'tag' + (stops.length || tps.length ? ' neg' : '');
  $('#s-sub').textContent = sub;
  const nSig = rows.filter((o) => o.R).length, def = prAssets().every(ruleDef);
  $('#s-grid').innerHTML = `${+me.slice(5, 7)} 月 ${+me.slice(8)} 日月末收盘执行 · 每月投入 ${cnyF(C)}${nSig ? ` · ${nSig} 项资产带买卖信号${def ? '' : '（参数已改）'}` : ''}`;
  const parts = rows.filter((o) => !['stop', 'pause'].includes(o.act) && o.amt > 0.5).map((o) => [o.tgt || o.k, o.amt]);
  if (parked > 0.5) parts.push(['mmf', parked]);
  $('#s-budget').innerHTML = `<div class="row"><span>这 ${cnyF(C)} 怎么分</span></div>
    <div class="pr-wbar big">${parts.map(([k, a]) => `<i style="width:${a / C * 100}%;background:${clr(k)}"></i>`).join('')}</div>
    <div class="pr-split">${parts.map(([k, a]) => `<span><i style="background:${clr(k)}"></i>${k === 'mmf' ? '货币基金' : esc(nm(k))}<b>${cnyF(a)}</b></span>`).join('')}</div>`;
  const act = (tone, t) => `<span class="pr-act ${tone}">${t}</span>`;
  const line = ([tag, lbl, v, ticks, max, st, tone]) => `<div class="pr-ind"><span class="pr-tag ${tag}">${{ tp: '止盈', sl: '止损', sw: '波段', buy: '买入' }[tag]}</span><span class="pr-il">${esc(lbl)}</span><b class="pr-v">${isNum(v) ? fx(v, 2) : '—'}</b>${ratioBar(v, ticks, max)}<span class="pr-st ${tone}">${st}</span></div>`;
  const actOf = (o) => {
    const a = cnyF(o.amt), tg = o.tgt && o.tgt !== o.k ? nm(o.tgt) : '';
    return {
      buy: act('buy', `买${tg} ${a}`),
      back: act('buy', `站回 · 本月补回到 ${Math.round(o.w * 100)}%`),
      stop: act('sell', `跌破均线 · 持有的全卖，${a} 放货币基金`),
      pause: act('hold', o.why === 'swing' ? `波段卖出期 · ${a} 放货币基金` : `继续暂停 · ${a} 放货币基金`),
      tp: act('sell', `到止盈线 · 卖回 ${Math.round(o.w * 100)}%`),
    }[o.act];
  };
  const plain = ([tag, , v, ticks, , st]) => {
    if (!isNum(v)) return st;
    const P = (x) => fx(Math.abs(x) * 100, 0) + '%';
    if (tag === 'sl') { return v < 1 ? `止损：比均线低 ${P(1 - v)}，已跌破` : `止损：再跌 ${P(1 - 1 / v)} 跌破均线`; }
    if (tag === 'tp') { const t = ticks.at(-1)[0]; return v >= t ? '止盈：已到止盈线' : `止盈：再涨 ${P(t / v - 1)} 到止盈线`; }
    return st;
  };
  $('#s-todo').innerHTML = rows.map((o) => `<li><span class="td-n"><i style="background:${clr(o.k)}"></i>${esc(nm(o.k))}<small>${Math.round(o.w * 100)}%</small></span>${actOf(o)}<span class="td-why">${o.R ? o.lines.map(plain).map(esc).join('<br>') : '没设信号，照比例买'}</span></li>`).join('');
  $('#pr-sigs').innerHTML = rows.map((o) => `<li><div class="pr-sh"><b><i style="background:${clr(o.k)}"></i>${esc(nm(o.k))} <small>${Math.round(o.w * 100)}%</small></b>${actOf(o)}</div>` +
    (o.R ? o.lines.map(line).join('') : `<div class="pr-ind none"><span class="pr-tag">规则</span><span class="pr-il">不看指标，按比例买；没设止盈、止损 · <button class="link" data-sig-edit="${o.k}">加信号</button></span></div>`) + '</li>').join('');
  $('#s-sig-time').textContent = `按 ${N.d} 收盘${N.L0 !== MO.done ? ' · 月末再确认' : ''}`;
}

/* ---------- 02 回测对照：加信号 / 不加信号 / 单买标普 ---------- */
let sChart, sDD, sSer = {}, sSync = false;
const SRANGES = [['1Y', '1年', 1], ['3Y', '3年', 3], ['5Y', '5年', 5], ['10Y', '10年', 10]];
let prBusy = 0;
function prRefresh() {
  const t = ++prBusy;
  if (!MO) $('#s-head').textContent = '计算中…';
  return prEnsure().then(() => { if (t !== prBusy) return; renderSignal(); renderCompare(); renderRules(); })
    .catch(() => { $('#s-head').textContent = '行情没加载上'; $('#s-sub').textContent = '配置里有资产的行情或汇率缺失，信号暂时算不了'; });
}
/** 拖动中：只重画图表和本月操作（一帧一次）；松手后再全量刷新 */
let stRAF = 0;
function stLive() {
  if (stRAF) return;
  stRAF = requestAnimationFrame(() => { stRAF = 0; prEnsure().then(() => { renderCompare(); renderSignal(); }); });
}
let stDone = 0;
function stCommit() { clearTimeout(stDone); stDone = setTimeout(() => { save(); prRefresh(); }, 250); }

/* ---------- 设置策略：资金 + 配比（推荐区间来自无国债网格，见 gc/frontier.js）+ 执行规则 ---------- */
const ST_CORE = ['sp', 'csi500', 'btc', 'gold'];
const RK_ASSETS = [['sp', '标普 500', 'sp'], ['cn', '中国指数', 'csi500'], ['btc', 'BTC', 'btc'], ['gold', '黄金', 'gold']];
const RK_BEST = { sp: 60, cn: 0, btc: 15, gold: 25 };            // 推荐策略：前沿上「10 年年化 ÷ 最大回撤」最高
const RK_STEPS = [['最稳', 0], ['稳健', 15], ['平衡', 20], ['积极', 25], ['激进', 30]];
const YOUC = '#e8820c';
function rkData() {
  const F = window.GC_FRONTIER; if (!F) return null;
  if (F._rows) return F;
  const ix = Object.fromEntries(F.cols.map((c, i) => [c, i]));
  F._rows = F.rows.map((r) => Object.fromEntries(F.cols.map((c) => [c, r[ix[c]]])));
  return F;
}
function rkPick(F, cap, cn) {
  const ok = F._rows.filter((d) => (!cn || d.cn >= 10) && d.dd10 <= cap);
  if (!ok.length) return { best: null, near: [] };
  const best = ok.reduce((a, d) => (d.r10 > a.r10 || (d.r10 === a.r10 && d.dd10 < a.dd10) ? d : a));
  return { best, near: ok.filter((d) => d.r10 >= best.r10 - 10) };
}
function rkFront(pool) {
  const out = []; let top = -1e9;
  for (const d of [...pool].sort((a, b) => a.dd10 - b.dd10 || b.r10 - a.r10)) if (d.r10 > top) { out.push(d); top = d.r10; }
  return out;
}
const rkW = (b) => { const w = {}; for (const [k, , key] of RK_ASSETS) w[key] = b[k]; return w; };
const RK_BEST_W = rkW(RK_BEST);
const RK_KEY = { sp: 'sp', csi500: 'cn', btc: 'btc', gold: 'gold' };
/** 推荐策略的回测参数：报告默认信号、每年 12 月再平衡、手续费 0.1%；只有资金规模和计价跟用户走 */
function bestOpt() {
  const P = prOpt(true, RK_BEST_W), SG = {};
  for (const k of P.A) { const r = sigBase(k), on = {};
    if (r.stop.on) on.stop = r.stop; if (r.tp.on) on.tp = r.tp; if (r.swing.on) on.swing = r.swing;
    if (r.pick.on && PAIR[k] && !P.A.includes(PAIR[k])) on.pick = { ...r.pick, alt: PAIR[k] };
    if (Object.keys(on).length) SG[k] = on; }
  return { ...P, SG, rebal: 12, band: 0, alloc: 'target', fee: 0.1 };
}
/** 当前配比在网格里的那一行（只有四类核心资产、且是 5% 整数倍时才有） */
function stRow() {
  const F = rkData(); if (!F) return null;
  if (prAssets().some((k) => !ST_CORE.includes(k))) return null;
  const g = (k) => LB.weights[k] || 0;
  return F._rows.find((d) => d.sp === g('sp') && d.cn === g('csi500') && d.btc === g('btc') && d.gold === g('gold')) || null;
}
const stSameW = () => ST_CORE.every((k) => (LB.weights[k] || 0) === RK_BEST_W[k]) && prAssets().every((k) => ST_CORE.includes(k));
const stSameBest = () => stSameW() && LB.rebal === 'year' && !S.sigOff && +LB.fee === 0.1 && prAssets().every(ruleDef);
function stSetWeights(w) {
  const extra = LB.assets.filter((k) => !ST_CORE.includes(k));
  LB.assets = [...ST_CORE, ...extra]; LB.weights = { ...LB.weights, ...w }; for (const k of extra) if (!(k in w)) LB.weights[k] = LB.weights[k] || 0;
  S.lab = LB;
}
/** 拖一项，其余未锁定的按原比例分剩下的，整数且合计 100 */
function stDrag(k, v) {
  S.stCustom = true;
  const L = LB.locks || {}, keys = LB.assets.filter((x) => x !== k && !L[x] && (ST_CORE.includes(x) || LB.weights[x] > 0));
  if (!keys.length) return;
  const fixed = LB.assets.filter((x) => x !== k && L[x]).reduce((a, x) => a + (LB.weights[x] || 0), 0);
  v = Math.max(0, Math.min(100 - fixed, v));
  const rest = 100 - fixed - v, sum = keys.reduce((a, x) => a + (LB.weights[x] || 0), 0);
  const raw = keys.map((x) => [x, sum > 0 ? (LB.weights[x] || 0) * rest / sum : rest / keys.length]);
  const fl = raw.map(([x, y]) => [x, Math.floor(y), y - Math.floor(y)]);
  let left = rest - fl.reduce((a, [, y]) => a + y, 0);
  fl.sort((a, b) => b[2] - a[2]).forEach((e) => { if (left > 0) { e[1]++; left--; } });
  const w = { [k]: v }; for (const [x, y] of fl) w[x] = y;
  for (const x of LB.assets) if (x !== k && L[x]) w[x] = LB.weights[x] || 0;
  stSetWeights(w);
}
const stCap = () => { const R = (S.risk = S.risk || {}); if (!isNum(R.dd)) R.dd = 11.8; return R.dd; };
function renderStCfg() {
  const F = rkData(), R = (S.risk = S.risk || {});
  if (!S.stInit) { S.stInit = 1; LB.rebal = 'year'; LB.band = 0; LB.ccy = 'CNY'; LB.init = 0; if (!(+LB.month > 0)) LB.month = 1000; stSetWeights({ ...RK_BEST_W }); save(); }
  // ① 资金
  $('#st-month').value = LB.month; $('#st-init').value = LB.init;
  const onMoney = (e) => { LB[e.target.id === 'st-init' ? 'init' : 'month'] = Math.max(0, +e.target.value || 0); S.lab = LB; stLive(); stCommit(); };
  $('#st-month').oninput = onMoney; $('#st-init').oninput = onMoney;
  seg($('#st-ccy'), [['CNY', '人民币'], ['USD', '美元']], LB.ccy, (v) => { LB.ccy = v; S.lab = LB; save(); $$('.cfg-cur').forEach((x) => (x.textContent = CUR())); prRefresh(); });
  $$('.cfg-cur').forEach((x) => (x.textContent = CUR()));
  // ② 配比
  const keys = [...ST_CORE, ...LB.assets.filter((k) => !ST_CORE.includes(k) && LB.weights[k] > 0)];
  const box = $('#st-w');
  box.innerHTML = keys.map((k) => `<div class="st-row" data-k="${k}"><span class="nm"><i style="background:${clr(k)}"></i>${esc(nm(k))}${k === 'csi500' ? '<small>与上证 50 二选一</small>' : ''}</span>` +
    `<div class="st-track"><i class="st-band"></i><input type="range" min="0" max="100" step="1" value="${LB.weights[k] || 0}" aria-label="${esc(nm(k))} 占比"></div><span class="st-val"><b>${LB.weights[k] || 0}%</b><button type="button" class="st-lock" aria-pressed="false"></button></span><small class="st-rec"></small></div>`).join('');
  box.onclick = (e) => { const bt = e.target.closest('.st-lock'); if (!bt) return; S.stCustom = true; const k = bt.closest('.st-row').dataset.k; LB.locks = { ...(LB.locks || {}), [k]: !(LB.locks || {})[k] }; S.lab = LB; save(); stSync(); };
  box.oninput = (e) => { const row = e.target.closest('.st-row'); if (!row) return; stDrag(row.dataset.k, +e.target.value); stSync(); stLive(); };
  box.onchange = stCommit;
  $('#save-plan').onclick = () => {
    const status = $('#plan-state');
    S.lab = LB;
    try {
      localStorage.setItem(STORE, JSON.stringify(S));
      status.textContent = '策略已保存到当前浏览器。';
    } catch {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify({risk:S.risk,custom:S.stCustom,lab:LB,sigOff:S.sigOff},null,2)],{type:'application/json'}));
      link.download = 'guancang-strategy.json'; link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      status.textContent = '浏览器无法保存，已请求下载策略文件。';
    }
  };
  const cnBox = $('#rk-cn'); cnBox.checked = !!R.cn;
  cnBox.onchange = () => { R.cn = cnBox.checked; save(); renderStCfg(); stPickRisk(stCap()); stCommit(); };
  if (F) {
    const front = rkFront(F._rows.filter((d) => !R.cn || d.cn >= 10)), lo = front[0].dd10 / 10, hi = front.at(-1).dd10 / 10;
    const sl = $('#rk-dd'); sl.min = lo.toFixed(1); sl.max = hi.toFixed(1);
    R.dd = Math.min(hi, Math.max(lo, stCap())); sl.value = R.dd;
    const ticks = RK_STEPS.map(([n, b]) => { const f = front.filter((d) => d.btc === b); return f.length ? [n, f[0].dd10 / 10] : null; }).filter(Boolean);
    $('#rk-ticks').innerHTML = ticks.map(([n, v]) => `<button data-v="${v}" style="left:${((v - lo) / (hi - lo || 1)) * 100}%">${n}<small>${v.toFixed(1)}%</small></button>`).join('');
    const setCap = (v) => { if (S.stCustom) { S.risk.dd = v; stSync(); } else stPickRisk(v); };
    $('#rk-ticks').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; sl.value = b.dataset.v; setCap(+b.dataset.v); stCommit(); };
    sl.oninput = () => setCap(+sl.value);
    sl.onchange = stCommit;
    stPickRisk.ticks = ticks;
  }
  if (S.stCustom == null && F) { const b = rkPick(F, Math.round(stCap() * 10 + 1e-6), R.cn).best; S.stCustom = !b || ST_CORE.some((k) => (LB.weights[k] || 0) !== rkW(b)[RK_KEY[k] === 'cn' ? 'csi500' : k]); }
  $('#st-best').onclick = () => {
    if (S.stCustom) { S.stCustom = false; LB.locks = {}; stPickRisk(stCap()); }
    else S.stCustom = true;
    save(); stSync(); stCommit();
  };
  // ③ 执行规则
  seg($('#st-rebal'), [['year', '每年 12 月'], ['quarter', '每季'], ['month', '每月'], ['hold', '不调']], LB.rebal, (v) => { LB.rebal = v; LB.band = 0; S.lab = LB; stLive(); stCommit(); });
  seg($('#st-sig'), [['on', '按报告规则'], ['off', '不用信号']], S.sigOff ? 'off' : 'on', (v) => { S.sigOff = v === 'off'; stLive(); stCommit(); });
  seg($('#st-fee'), [['0', '0'], ['0.1', '0.1%'], ['0.3', '0.3%']], String(+LB.fee), (v) => { LB.fee = +v; S.lab = LB; stLive(); stCommit(); });
  stSync();
}
function stPickRisk(cap) {
  const F = rkData(); if (!F) return;
  S.risk.dd = cap;
  const b = rkPick(F, Math.round(cap * 10 + 1e-6), (S.risk || {}).cn).best; if (!b) return;
  stSetWeights(rkW(b)); stSync(); stLive();
}
/** 把当前配比同步到各个控件：数值、推荐区间色带、是否在区间内（skip = 正在拖的那一项） */
function stSync(skip) {
  const F = rkData(), cap = stCap(), P = F ? rkPick(F, Math.round(cap * 10 + 1e-6), (S.risk || {}).cn) : { near: [] };
  const rng = (k) => { const c = RK_KEY[k]; if (!c || !P.near.length) return null; const xs = P.near.map((x) => x[c]); return [Math.min(...xs), Math.max(...xs)]; };
  const out = [];
  for (const row of $$('#st-w .st-row')) {
    const k = row.dataset.k, v = LB.weights[k] || 0, r = rng(k);
    if (k !== skip) row.querySelector('input').value = v;
    row.querySelector('b').textContent = v + '%';
    const band = row.querySelector('.st-band');
    if (r) { band.hidden = false; band.style.left = `calc(${r[0]}% - ${r[0] / 100 * 16}px)`; band.style.width = `calc(${r[1] - r[0]}% + ${16 - (r[1] - r[0]) / 100 * 16}px)`; }
    else band.hidden = true;
    const inR = r ? v >= r[0] && v <= r[1] : true;
    row.classList.toggle('out', !inR); row.classList.toggle('zero', !v);
    row.querySelector('.st-rec').textContent = r ? `推荐 ${r[0] === r[1] ? r[0] : r[0] + '–' + r[1]}%` : '';
    if (!inR) out.push(`${nm(k)} ${v}%（推荐 ${r[0] === r[1] ? r[0] : r[0] + '–' + r[1]}%）`);
  }
  const ticks = stPickRisk.ticks || [], near = ticks.length ? ticks.reduce((a, t) => (Math.abs(t[1] - cap) < Math.abs(a[1] - cap) ? t : a)) : null;
  $('#rk-tier').textContent = '我能接受的最大回撤' + (near ? ` · ${Math.abs(near[1] - cap) < 0.8 ? near[0] : '接近' + near[0]}` : '');
  stHero(cap, P, out);
  const d = stRow();
  const me = d ? `你的配比 10 年研究回测：年化 ${upct(d.r10 / 10)}、回撤 ${upct(d.dd10 / 10)}。` : '';
  const fit = $('#st-fit');
  fit.className = 'st-fit ' + (out.length ? 'warn' : 'ok');
  fit.innerHTML = (!S.stCustom ? '<b>✓ 推荐配置</b> 回撤不超过你选的上限时，过去 10 年收益最高的组合。' : out.length ? `<b>超出推荐区间</b> ${esc(out.join('、'))}。可以把它调回区间，或点「恢复推荐」。` : '<b>✓ 在推荐区间内</b> ') +
    (P.best && P.best.btc >= 25 ? ' <span class="warn-t">BTC ≥ 25% 时收益主要来自 2016 年的低起点，很难复制。</span>' : '');
  klBadge();
}
/** 右侧配置卡：大号回撤数字、两项指标、配比条、自定义 / 推荐两种模式 */
function stHero(cap, P, out) {
  const sl = $('#rk-dd'), lo = +sl.min, hi = +sl.max, t = (cap - lo) / (hi - lo || 1);
  const col = t < 0.35 ? 'var(--green)' : t < 0.6 ? '#a8902a' : t < 0.8 ? '#c17b2f' : 'var(--red)';
  const big = $('#rk-ddv'); big.textContent = cap.toFixed(1) + '%'; big.style.color = col; sl.style.setProperty('--rk-c', col);
  sl.setAttribute('aria-valuetext', cap.toFixed(1) + '%，能接受的最大回撤');
  $('#rk-money').textContent = `每投入 100 万，最差的时候账面可能浮亏约 ${Math.round(cap)} 万`;
  const F = rkData(), g = (k) => LB.weights[k] || 0;
  let row = stRow(), approx = false;
  if (!row && F && !prAssets().some((k) => !ST_CORE.includes(k))) {
    approx = true; row = F._rows.reduce((a, d) => { const e = (x) => Math.abs(x.sp - g('sp')) + Math.abs(x.cn - g('csi500')) + Math.abs(x.btc - g('btc')) + Math.abs(x.gold - g('gold')); return e(d) < e(a) ? d : a; });
  }
  const b = P.best;
  $('#st-mret').textContent = row ? (approx ? '约 ' : '') + upct(row.r10 / 10) : '—';
  $('#st-mdd').textContent = row ? '−' + (row.dd10 / 10).toFixed(1) + '%' : '—';
  const custom = !!S.stCustom;
  $('#st-mretd').textContent = !row ? '配比里有其他资产，算不了' : custom && b ? (row.r10 >= b.r10 ? '比推荐每年多 ' : '比推荐每年少 ') + (Math.abs(row.r10 - b.r10) / 10).toFixed(1) + ' 个百分点' : '2016-12 至 2026-11 回测';
  $('#st-mddd').textContent = !row ? '' : custom && b ? (row.dd10 > b.dd10 ? '比推荐多跌 ' : '比推荐少跌 ') + (Math.abs(row.dd10 - b.dd10) / 10).toFixed(1) + ' 个百分点' + (row.dd10 > cap * 10 + 1e-6 ? '，超过你的上限' : '') : '从最高点最多跌了多少';
  $('#st-mddd').className = custom && row && b && row.dd10 > cap * 10 + 1e-6 ? 'neg' : '';
  const card = $('#st-cfg'); card.classList.toggle('custom', custom);
  $('#st-mode-h').textContent = custom ? '自定义配置' : '推荐配置';
  $('#st-best').textContent = custom ? '恢复推荐' : '自定义配置';
  const keys = [...ST_CORE, ...LB.assets.filter((k) => !ST_CORE.includes(k) && LB.weights[k] > 0)];
  $('#st-bar').innerHTML = keys.filter((k) => g(k) > 0).map((k) => `<span style="width:${g(k)}%;background:${clr(k)}">${g(k) >= 9 ? g(k) + '%' : ''}</span>`).join('');
  const L = LB.locks || {}, free = keys.filter((k) => !L[k]).length;
  $('#plan-state').textContent = '';
  $('#balance-note').textContent = custom ? (free <= 1 ? '请先解锁至少两项，再调整比例。' : '锁定的仓位保持不变，其余未锁定项按比例分配，总仓位为 100%。') : '绿色区间为历史回测推荐范围。拖动滑块或锁定仓位即可进入自定义配置。';
  for (const r of $$('#st-w .st-row')) {
    const k = r.dataset.k, on = !!L[k], bt = r.querySelector('.st-lock'), inp = r.querySelector('input');
    bt.setAttribute('aria-pressed', on); bt.title = on ? '已锁定 · 点一下解锁' : '锁定当前比例';
    bt.setAttribute('aria-label', (on ? '解锁' : '锁定') + nm(k));
    bt.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="${on ? 'M8 10V7a4 4 0 0 1 8 0v3' : 'M8 10V7a4 4 0 0 1 7.8-1.2'}"/></svg>`;
    inp.disabled = on || free <= 1; r.classList.toggle('locked', on);
    const tr = r.querySelector('.st-track'); tr.style.setProperty('--v', g(k)); tr.style.setProperty('--c', clr(k));
  }
}
function renderStrat() {
  S.smode = 'ps'; $('#s-pan-cfg').hidden = true; $('#s-pan-ps').hidden = false;
  if (!SRANGES.some((r) => r[0] === S.srange)) S.srange = '10Y';
  seg($('#s-range'), SRANGES.map(([a, b]) => [a, b]), S.srange, (v) => { S.srange = v; save(); renderCompare(); });
  seg($('#s-perf-tab'), [['period', '近期'], ['year', '每年'], ['down', '最差的月份']], S.sperf || 'period', (v) => { S.sperf = v; save(); renderCompare(); });
  renderStCfg();
  prRefresh();
}
function prWindow() {
  const e = MO.done, y = SRANGES.find((r) => r[0] === S.srange)[2];
  return [Math.max(0, e - 12 * y + 1), e];
}
const ST_LINES = [['you', '你的配比'], ['best', '推荐配比'], ['base', '你的配比 · 不加信号'], ['sp', '标普 500'], ['sig', '▲▼ 买卖点']];
function renderCompare() {
  if (!MO) return;
  const [s, e] = prWindow(), P = prOpt(), r = prSim(s, e, P), base = prSim(s, e, prOpt(true)), same = stSameBest();
  const best = same ? r : prSim(s, e, bestOpt());
  const a = mStats(r.nav, r.val, r.flows, r.dates), b = mStats(r.bnav, r.bval, r.flows, r.dates), c = mStats(base.nav, base.val, base.flows, r.dates), o = mStats(best.nav, best.val, best.flows, r.dates);
  const n = r.dates.length, inv = r.inv[n - 1], yrs = n / 12;
  const want = SRANGES.find((x) => x[0] === S.srange)[2];
  const SL = (S.slines = { you: 1, best: 1, base: 0, sp: 1, sig: 0, ...(S.slines || {}) });
  const cell = (key, name, col, st, sub) => `<div style="border-color:${col}" class="${SL[key] ? '' : 'dim'}" data-k="${key}" role="button" tabindex="0" aria-pressed="${!!SL[key]}" title="点一下隐藏 / 显示这条线"><small><i style="background:${col}"></i>${name}</small><b class="${cls(st.irr)}">${pct(st.irr, 1)}<em>年化</em></b><span class="cl-sum">最大回撤 <strong>${upct(Math.abs(st.mdd))}</strong> · 期末 ${cnyF(st.end)}</span><span class="cl-live" hidden></span>${sub ? `<span class="cl-sub">${sub}</span>` : ''}</div>`;
  $('#s-duel').innerHTML = cell('you', same ? '你的配比 = 推荐配比' : '你的配比', YOUC, a, S.sigOff ? '不用买卖信号' : `不加信号 ${pct(c.irr, 1)} / 回撤 ${upct(Math.abs(c.mdd))}`) +
    cell('best', '推荐配比', PF, o, esc(prOpt(false, RK_BEST_W).A.map((k) => nm(k).replace(' 500', '') + ' ' + RK_BEST_W[k]).join(' / '))) +
    cell('sp', '标普 500', SPC, b, `累计投入 ${cnyF(inv)}`);
  const ylab = yrs >= want - 0.1 ? `过去 ${want} 年` : `${r.dates[0].slice(0, 7)} 以来`, pr = (st) => `年化 <b class="${cls(st.irr)}">${pct(st.irr, 1)}</b>，最大回撤 <b>${upct(Math.abs(st.mdd))}</b>`;
  $('#s-concl').innerHTML = `你的配比${ylab}${pr(a)}；同期只买标普 500 是${pr(b)}` + (same ? '。' : `；推荐配比是${pr(o)}。`);
  const duel = $('#s-duel'), COLS = { you: YOUC, best: PF, base: DIMC, sp: SPC };
  const toggle = (k) => { if (!k) return; SL[k] = SL[k] ? 0 : 1; save(); renderCompare(); };
  duel.onclick = (ev) => toggle(ev.target.closest('[data-k]')?.dataset.k);
  duel.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggle(ev.target.closest('[data-k]')?.dataset.k); } };
  const focusLine = (k) => {
    if (!sSer.you) return;
    for (const x of ['you', 'best', 'base', 'sp']) {
      const on = !k || x === k, col = on ? COLS[x] : alpha(COLS[x], 0.18);
      sSer[x].applyOptions({ color: col, lineWidth: x === k ? 3.5 : { you: 2.5, best: 2, base: 1.5, sp: 1.5 }[x] });
      sSer[x + 'd'].applyOptions(x === 'you' ? { bottomLineColor: col } : { color: col });
    }
  };
  duel.onmouseover = (ev) => { const c = ev.target.closest('[data-k]'); if (c && SL[c.dataset.k] && !(c.dataset.k === 'best' && same)) focusLine(c.dataset.k); };
  duel.onmouseleave = () => focusLine(null);
  $('#st-lines').innerHTML = ST_LINES.filter(([k]) => k === 'base' || k === 'sig').map(([k, t]) => `<button data-k="${k}" class="${SL[k] ? 'on' : ''}">${k === 'sig' ? '' : `<i style="background:${{ you: YOUC, best: PF, base: DIMC, sp: SPC }[k]}"></i>`}${t}</button>`).join('');
  $('#st-lines').onclick = (ev) => { const bt = ev.target.closest('button'); if (!bt) return; SL[bt.dataset.k] = SL[bt.dataset.k] ? 0 : 1; save(); renderCompare(); };
  const ret = (arr) => r.dates.map((t, i) => ({ time: t, value: (arr[i] / arr[0] - 1) * 100 }));
  const ddp = (st) => r.dates.map((t, i) => ({ time: t, value: st.dd[i] * 100 }));
  if (!sChart) {
    sChart = chart($('#s-chart'), ZOOM); sDD = chart($('#s-dd'), ZOOM); floatZoom($('#s-chart'), [sChart, sDD]); wheelGuard($('#s-dd'));
    sChart.applyOptions({ crosshair: { horzLine: { visible: false, labelVisible: false } } }); sDD.applyOptions({ crosshair: { horzLine: { visible: false, labelVisible: false } } });
    sSer.inv = sChart.addLineSeries({ color: DIMC, lineWidth: 1, lineStyle: 1, lineType: 1, priceLineVisible: false, lastValueVisible: true, title: innerWidth < 600 ? '' : '本金', crosshairMarkerVisible: false });
    sSer.base = sChart.addLineSeries({ color: DIMC, lineWidth: 1.5, lineStyle: 2, priceLineVisible: false, priceFormat: pctFmt, title: innerWidth < 600 ? '' : '不加信号' });
    sSer.sp = sChart.addLineSeries({ color: SPC, lineWidth: 1.5, priceLineVisible: false, priceFormat: pctFmt, title: innerWidth < 600 ? '' : '标普' });
    sSer.best = sChart.addLineSeries({ color: PF, lineWidth: 2, priceLineVisible: false, priceFormat: pctFmt, title: innerWidth < 600 ? '' : '推荐' });
    sSer.you = sChart.addLineSeries({ color: YOUC, lineWidth: 2.5, priceLineVisible: false, priceFormat: pctFmt, title: innerWidth < 600 ? '' : '你的' });
    sSer.tip = document.createElement('div'); sSer.tip.className = 'lw-tip'; sSer.tip.hidden = true; $('#s-cmp').append(sSer.tip);
    for (const el of [$('#s-chart'), $('#s-dd')]) { el.addEventListener('mouseleave', () => { sSer.tip.hidden = true; sSer.showTip && sSer.showTip({}, null); }); el.addEventListener('dblclick', () => { sChart.timeScale().fitContent(); }); }
    sSer.based = sDD.addLineSeries({ color: DIMC, lineWidth: 1.2, lineStyle: 2, priceLineVisible: false, priceFormat: pctFmt });
    sSer.spd = sDD.addLineSeries({ color: SPC, lineWidth: 1.2, priceLineVisible: false, priceFormat: pctFmt });
    sSer.bestd = sDD.addLineSeries({ color: PF, lineWidth: 1.5, priceLineVisible: false, priceFormat: pctFmt });
    sSer.youd = sDD.addBaselineSeries({ baseValue: { type: 'price', price: 0 }, topLineColor: 'transparent', topFillColor1: 'transparent', topFillColor2: 'transparent', bottomLineColor: YOUC, bottomFillColor1: alpha(YOUC, .26), bottomFillColor2: alpha(YOUC, .04), lineWidth: 2, priceLineVisible: false, priceFormat: pctFmt });
    const sync = (x, y) => x.timeScale().subscribeVisibleLogicalRangeChange((rg) => { if (sSync || !rg) return; sSync = true; y.timeScale().setVisibleLogicalRange(rg); sSync = false; });
    sync(sChart, sDD); sync(sDD, sChart);
    const cross = (src, dst, ds, key) => src.subscribeCrosshairMove((p) => {
      const t = tStr(p.time); sSer.showTip && sSer.showTip(p, t, src === sChart ? $('#s-chart') : $('#s-dd')); if (sSync) return; sSync = true;
      const i = t ? sSer.idx.get(t) : undefined, pt = i !== undefined ? sSer.cur[key][i] : null;
      pt ? dst.setCrosshairPosition(pt.value, p.time, ds()) : dst.clearCrosshairPosition(); sSync = false;
    });
    cross(sChart, sDD, () => sSer.youd, 'youd'); cross(sDD, sChart, () => sSer.you, 'you');
  }
  const money = (S.sview || 'money') === 'money', mon = (arr) => r.dates.map((t, i) => ({ time: t, value: arr[i] }));
  const cur = { you: ret(r.nav), best: ret(best.nav), base: ret(base.nav), sp: ret(r.bnav), youd: ddp(a), bestd: ddp(o), based: ddp(c), spd: ddp(b) };
  const val = { you: r.val, best: best.val, base: base.val, sp: r.bval };
  const shown = money ? { you: mon(r.val), best: mon(best.val), base: mon(base.val), sp: mon(r.bval) } : cur;
  const yFmt = money ? { type: 'custom', minMove: 1, formatter: (v) => cnyF(v).replace(' ', '') } : pctFmt;
  sSer.cur = { ...cur, ...shown }; sSer.idx = new Map(r.dates.map((t, i) => [t, i]));
  sSer.inv.setData(mon(r.inv)); sSer.inv.applyOptions({ visible: money, priceFormat: yFmt });
  for (const k of ['you', 'best', 'base', 'sp']) {
    const vis = !!SL[k] && !(k === 'best' && same);
    sSer[k].setData(shown[k]); sSer[k + 'd'].setData(cur[k + 'd']);
    sSer[k].applyOptions({ visible: vis, priceFormat: yFmt, autoscaleInfoProvider: (o) => { const x = o(); if (x && money && x.priceRange) { x.priceRange.minValue = Math.max(0, x.priceRange.minValue); x.margins = { above: 16, below: 0 }; } return x; } }); sSer[k + 'd'].applyOptions({ visible: vis });
  }
  const mk = new Map(); for (const x of r.ev) if (!mk.has(x.d)) mk.set(x.d, x);
  sSer.you.setMarkers(!SL.sig ? [] : [...mk.values()].map((x) => ({ time: x.d, position: x.side === 'sell' ? 'aboveBar' : 'belowBar', color: x.side === 'sell' ? DNC : PF, shape: x.side === 'sell' ? 'arrowDown' : 'arrowUp', size: 0.6 })));
  const evBy = new Map(); for (const x of r.ev) (evBy.get(x.d) || evBy.set(x.d, []).get(x.d)).push(x);
  if (renderCompare.win !== S.srange + n) { sChart.timeScale().fitContent(); sDD.timeScale().fitContent(); renderCompare.win = S.srange + n; }
  const NAMES = { you: ['你的配比', YOUC], best: ['推荐配比', PF], base: ['你的配比 · 不加信号', DIMC], sp: ['标普 500', SPC] };
  sSer.showTip = (p, t, box) => {
    const tip = sSer.tip, i = t ? sSer.idx.get(t) : undefined;
    const lives = $$('#s-duel [data-k]');
    if (i === undefined || !p.point) { tip.hidden = true; lives.forEach((c) => { c.querySelector('.cl-live').hidden = true; c.querySelector('.cl-sum').hidden = false; }); return; }
    lives.forEach((c) => {
      const k = c.dataset.k, lv = c.querySelector('.cl-live'); if (!val[k]) return;
      const g = val[k][i] - r.inv[i], d = cur[k + 'd'][i].value;
      lv.innerHTML = `${r.dates[i].slice(0, 7)}：<b>${cnyF(val[k][i])}</b> · ${g >= 0 ? '赚' : '亏'} ${cnyF(Math.abs(g))}${d < -0.05 ? ' · 回撤 ' + upct(-d) : ''}`;
      lv.hidden = false; c.querySelector('.cl-sum').hidden = true;
    });
    const ks = ['you', 'best', 'base', 'sp'].filter((k) => SL[k] && !(k === 'best' && same)).sort((x, y) => val[y][i] - val[x][i]);
    const evs = evBy.get(r.dates[i]) || [];
    tip.innerHTML = `<div class="tt-h">${r.dates[i].slice(0, 4)} 年 ${+r.dates[i].slice(5, 7)} 月末<small>已投入 ${cnyF(r.inv[i])}</small></div>` +
      `<table><tr><th></th><th>账户</th><th>${money ? '赚了' : '累计'}</th><th>回撤</th></tr>` +
      ks.map((k) => { const gain = val[k][i] - r.inv[i]; return `<tr><td><i style="background:${NAMES[k][1]}"></i>${NAMES[k][0]}</td><td>${cnyF(val[k][i])}</td><td class="${cls(money ? gain : cur[k][i].value)}">${money ? (gain >= 0 ? '+' : '') + cnyF(gain) : pct(cur[k][i].value, 1)}</td><td>${cur[k + 'd'][i].value < -0.05 ? pct(cur[k + 'd'][i].value, 1) : '新高'}</td></tr>`; }).join('') + '</table>' +
      (evs.length ? `<div class="tt-ev">${evs.map((x) => `<span class="${x.side}">${x.side === 'sell' ? '▼' : '▲'} ${esc(nm(x.k))} · ${esc(x.t)}</span>`).join('')}<small>你的配比这个月触发的买卖信号</small></div>` : '');
    const host = $('#s-cmp'), hb = host.getBoundingClientRect(), bb = box.getBoundingClientRect();
    tip.hidden = false;
    const x = bb.left - hb.left + p.point.x, w = tip.offsetWidth;
    tip.style.left = Math.max(6, Math.min(hb.width - w - 6, p.point.x > bb.width / 2 ? x - w - 16 : x + 16)) + 'px';
    tip.style.top = (bb.top - hb.top + 6) + 'px';
  };
  $('#s-legend').innerHTML = `<div class="seg" id="s-view"></div><small>${money ? '实线是账户里有多少钱，灰色细线是累计投进去的本金，两条线之间的距离就是赚的钱' : '扣掉每月投入的影响，看每 1 元涨了多少（时间加权）'}</small>`;
  seg($('#s-view'), [['money', '看金额'], ['pct', '看收益率']], S.sview || 'money', (v) => { S.sview = v; save(); renderCompare.win = null; renderCompare(); });
  $('#s-note').innerHTML = `鼠标移到图上看每个月的数字 · 拖动平移 · 双指捏合、⌘/Ctrl + 滚轮或左上角按钮缩放 · 双击复位 · 打开「▲▼ 买卖点」可在线上标出触发买卖信号的月份 · ${P.init > 0 ? `初始 ${cnyF(P.init)}，` : ''}每月月末 ${cnyF(P.month)}，${n} 期` +
    (yrs < want - 0.5 ? ` <span class="warn-t">有资产历史较短，只能回测 ${fx(yrs, 1)} 年。</span>` : '') + (want < 5 ? ' <span class="warn-t">1–3 年主要看起点运气，至少拿 5 年再判断。</span>' : '');
  $('#s-lead').innerHTML = `同样的配置、同样的钱，到 ${r.to.slice(0, 7)}：加信号 <b>${cnyF(a.end)}</b>，不加信号 <b>${cnyF(c.end)}</b>，全买标普 ${cnyF(b.end)}。`;
  const row = (label, x, y, z, tip = '') => `<tr><td>${label}${tip ? `<br><small>${tip}</small>` : ''}</td><td>${x}</td><td>${y}</td><td class="ref">${z}</td></tr>`;
  const ddc = (v) => `<span class="down">${pct(v, 1)}</span>`;
  const lg = (st) => (st.longest ? `${st.longest} 个月${st.open ? '<br><small>尚未收复</small>' : ''}` : '—');
  const mr = (nav) => nav.map((v, i) => (i ? v / nav[i - 1] - 1 : v - 1));
  const mA = mr(r.nav), mB = mr(r.bnav), mE = mr(base.nav);
  const avgWhen = (arr, pred) => { const xs = arr.filter((_, i) => pred(mE[i])); return xs.length ? xs.reduce((p, q) => p + q, 0) / xs.length * 100 : null; };
  const beat = mA.filter((x, i) => x > mE[i] + 1e-9).length;
  $('#s-table').innerHTML = `<thead><tr><th>同条件对照</th><th>加信号</th><th>不加信号</th><th class="ref">标普 500</th></tr></thead><tbody>` +
    row('期末市值', cnyF(a.end), cnyF(c.end), cnyF(b.end), `投入 ${cnyF(inv)}`) +
    row('年化', span(a.irr, 1), span(c.irr, 1), span(b.irr, 1), '资金加权 IRR') +
    row('累计收益', span(a.cum), span(c.cum), span(b.cum), '时间加权') +
    row('最大回撤', ddc(a.mdd), ddc(c.mdd), ddc(b.mdd)) +
    row('最长水下', lg(a), lg(c), lg(b), '从高点到收复') +
    row('年化波动', upct(a.vol), upct(c.vol), upct(b.vol)) +
    row('配置下跌月', span(avgWhen(mA, (x) => x < 0)), span(avgWhen(mE, (x) => x < 0)), span(avgWhen(mB, (x) => x < 0)), '不加信号下跌的月份，平均月收益') +
    row('配置上涨月', span(avgWhen(mA, (x) => x >= 0)), span(avgWhen(mE, (x) => x >= 0)), span(avgWhen(mB, (x) => x >= 0)), '平均月收益') +
    row('月度胜率', `${beat}/${mA.length}`, '基准', '—', '加信号当月收益高于不加') + '</tbody>';
  renderPerf(r, base, mA, mE, mB);
  renderHits(r);
}
function renderPerf(r, base, mA, mE, mB) {
  const n = r.dates.length, tab = S.sperf || 'period';
  const tw = (nav, j) => (nav[n - 1] / nav[j] - 1) * 100;
  const td = (a, c, b) => `<td><b>${span(a)}</b></td><td class="ref">${span(c)}</td><td class="ref">${span(b)}</td>`;
  const head = (h) => `<thead><tr><th>${h}</th><th>你的配比</th><th class="ref">不加信号</th><th class="ref">标普 500</th></tr></thead>`;
  if (tab === 'period') {
    const P = [['近 1 月', 1], ['近 3 月', 3], ['近 6 月', 6], ['近 1 年', 12], ['近 3 年', 36], ['近 5 年', 60], ['近 10 年', 120], ['区间内', n - 1]];
    $('#s-perf').innerHTML = head('时间区间') + '<tbody>' + P.filter(([, m]) => m <= n - 1).map(([lbl, m]) => `<tr><td>${lbl}</td>${td(tw(r.nav, n - 1 - m), tw(base.nav, n - 1 - m), tw(r.bnav, n - 1 - m))}</tr>`).join('') + '</tbody>';
    $('#s-perf-foot').textContent = '扣掉每月投入的影响，只看涨跌幅。超出上面所选回测年数的区间不显示。';
  } else if (tab === 'year') {
    const ys = [...new Set(r.dates.map((d) => d.slice(0, 4)))];
    $('#s-perf').innerHTML = head('年度') + '<tbody>' + ys.reverse().map((y) => {
      const j1 = r.dates.findLastIndex((d) => d.slice(0, 4) === y), j0p = r.dates.findIndex((d) => d.slice(0, 4) === y) - 1, j0 = Math.max(0, j0p);
      const g = (nav) => (nav[j1] / nav[j0] - 1) * 100;
      return `<tr><td>${y}${j0p < 0 || r.dates[j1].slice(5, 7) !== '12' ? ' <small>不满年</small>' : ''}</td>${td(g(r.nav), g(base.nav), g(r.bnav))}</tr>`;
    }).join('') + '</tbody>';
    $('#s-perf-foot').textContent = '自然年，时间加权。';
  } else {
    const idx = mE.map((x, i) => i).sort((i, j) => mE[i] - mE[j]).slice(0, 6).filter((i) => i > 0 && mE[i] < 0);
    $('#s-perf').innerHTML = head('配置最差的月份') + '<tbody>' + (idx.map((i) => `<tr><td>${r.dates[i].slice(0, 7)}</td>${td(mA[i] * 100, mE[i] * 100, mB[i] * 100)}</tr>`).join('') || '<tr><td colspan="4">窗口内没有下跌月份</td></tr>') + '</tbody>';
    $('#s-perf-foot').textContent = '不加信号时跌得最狠的几个月，对照你的配比少跌了多少，看信号有没有起作用。';
  }
}
/* ---------- 03 信号记录：每一次买卖，之后 12 个月这只涨跌多少 ---------- */
function renderHits(r) {
  const { pc, done } = MO;
  const rows = r.ev.map((x) => { const j = Math.min(x.i + 12, done), after = (pc[x.k][j] / pc[x.k][x.i] - 1) * 100; return { ...x, after, full: x.i + 12 <= done }; });
  const sells = rows.filter((x) => x.side === 'sell' && x.full), dodged = sells.filter((x) => x.after < 0).length;
  const cnt = (f) => rows.filter(f).length;
  const kinds = [['跌破', '跌破均线全卖'], ['站回', '站回补齐'], ['止盈', '止盈'], ['波段', '波段']].map(([p, l]) => [l, cnt((x) => x.t.startsWith(p))]).filter(([, c]) => c).map(([l, c]) => `${l} ${c} 次`);
  $('#s-hit-sum').innerHTML = rows.length
    ? `所选窗口 ${r.dates.length} 个月里触发 <b>${rows.length}</b> 次：${kinds.join('、')}。` +
      (sells.length ? `已满 12 个月的 ${sells.length} 次卖出里，<b>${dodged}</b> 次之后这只确实跌了（躲过），${sells.length - dodged} 次卖完又涨了（卖早了）。` : '')
    : Object.keys(sigCfg()).length ? '所选窗口里没有触发任何买卖信号，一直按比例买。' : '你的配置里没设买卖信号，一直按比例买。在下面「买卖规则」里给资产加上止损、止盈后，这里会列出每一次触发。';
  const tag = (x) => (x.side === 'sell' ? (x.after < 0 ? '<small class="up">躲过</small>' : '<small class="down">卖早了</small>') : (x.after >= 0 ? '<small class="up">买对了</small>' : '<small class="down">买回后又跌</small>'));
  $('#s-hits').innerHTML = rows.length ? `<thead><tr><th>月份</th><th>资产</th><th>动作</th><th>比值</th><th>之后 12 个月这只</th></tr></thead><tbody>` +
    rows.slice().reverse().slice(0, renderHits.all ? 999 : 8).map((x) => `<tr><td>${x.d.slice(0, 7)}</td><td><span class="nm"><i style="background:${clr(x.k)}"></i>${esc(nm(x.k))}</span></td><td><span class="pr-act ${x.side}">${x.t}</span></td><td>${fx(x.r, 2)}</td><td>${span(x.after, 1)} ${x.full ? tag(x) : '<small>至今</small>'}</td></tr>`)
    .join('') + '</tbody>' + (rows.length > 8 ? `<tfoot><tr><td colspan="5"><button class="link" id="s-hits-more">${renderHits.all ? '收起' : '展开全部 ' + rows.length + ' 次'}</button></td></tr></tfoot>` : '') : '';
  renderHits.r = r;
}

/* ---------- 04 规则与参数：每个资产的信号开关 ---------- */
const PR_WIN = [[1, '1 年'], [3, '3 年'], [5, '5 年'], [10, '10 年']];
function renderRules() {
  const box = $('#pr-box'); if (!box || !MO) return;
  if (!box.dataset.ready) { box.innerHTML = prSkeleton(); box.dataset.ready = '1'; }
  prParams(); prTable();
}
function prSkeleton() {
  return `<div class="pr-grid">
    <section class="pr-main">
      <h4 class="pr-h">买卖规则</h4>
      <div class="table-wrap"><table class="tbl pr-rule" id="pr-rule"></table></div>

      <h4 class="pr-h">什么时候做什么</h4>
      <dl class="rules pr-when">
        <dt>每月月末</dt><dd>① 看信号：有没有资产跌破 / 站回均线、到止盈线、到波段线 ② 投钱，按目标比例买（暂停的那份放货币基金）</dd>
        <dt>碰到信号</dt><dd>当月执行，不等调仓日</dd>
        <dt id="pr-reb-dt">调仓</dt><dd id="pr-reb-dd"></dd>
        <dt>永远不做</dt><dd>不在月中操作；不看新闻临时加仓或清仓；没设信号的资产只按比例买</dd>
      </dl>
    </section>
    <aside class="pr-side" hidden>
      <div class="between pr-h"><h4>每个资产的信号 <small>改了整页一起重算</small></h4><button class="link" id="pr-reset" hidden>全部恢复推荐值</button></div>
      <p class="pr-src" id="pr-src"></p>
      <div class="pr-params" id="pr-params"></div>
    </aside>
  </div>
  <p class="pr-note">信号规则和推荐值来自《定投资产配置建议》v2 第三部分（BTC、黄金、中国指数）；其他资产默认不设，可以自己加。本页用 Yahoo / 腾讯日线自行重算，指数是价格指数（不含分红），行情多数从 2015 年起，所以数字和报告会有出入。仅为历史回测，不构成投资建议。观仓不下单。</p>`;
}
function prParams() {
  const num = (k, path, v, lo, hi, st, w = 4) => `<input type="number" class="sx-n" data-a="${k}" data-f="${path}" min="${lo}" max="${hi}" step="${st}" value="${v}" style="width:${w}em" aria-label="${path}">`;
  const tg = (k, t, on, dis) => `<input type="checkbox" role="switch" data-a="${k}" data-t="${t}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}>`;
  $('#pr-params').innerHTML = prAssets().map((k) => {
    const r = rule(k), d = ruleDef(k);
    const rw = (t, lbl, body, dis, tip) => `<div class="sx-r${r[t].on && !dis ? ' on' : ''}"><label class="sx-l">${tg(k, t, r[t].on && !dis, dis)}<b>${lbl}</b></label><span class="sx-b">${body}${tip ? `<small>${tip}</small>` : ''}</span></div>`;
    return `<div class="sx-a${d ? '' : ' chg'}" data-a="${k}"><div class="sx-h"><span><i style="background:${clr(k)}"></i>${esc(nm(k))}<small>${LB.weights[k]}%</small></span>${d ? '<small class="mut">推荐值</small>' : `<button class="link sx-rst" data-a="${k}">恢复推荐</button>`}</div>` +
      rw('stop', '止损', `跌破 ${num(k, 'stop.n', r.stop.n, 2, 60, 1, 3.4)} 月均线 → 全卖，站回补齐`) +
      rw('tp', '止盈', `超过 ${num(k, 'tp.n', r.tp.n, 3, 120, 1, 3.4)} 月均价 ${num(k, 'tp.x', r.tp.x, 1.05, 20, 0.05, 4)} 倍 → 卖回目标比例`) +
      rw('swing', '波段', `${num(k, 'swing.n', r.swing.n, 3, 120, 1, 3.4)} 月比值 &gt; ${num(k, 'swing.hi', r.swing.hi, 1.01, 5, 0.05, 4)} 全卖，&lt; ${num(k, 'swing.lo', r.swing.lo, 0.3, 0.99, 0.05, 4)} 买回`) +
      (PAIR[k] ? rw('pick', '二选一', `和${nm(PAIR[k])}比，买 ${num(k, 'pick.n', r.pick.n, 3, 120, 1, 3.4)} 月比值更低的`, !pickOK(k), !pickOK(k) ? `配置里已经有${nm(PAIR[k])}，不能二选一` : '') : '') + '</div>';
  }).join('');
  const RB = { hold: '不定期调仓', month: '每月调仓', quarter: '每季度调仓', year: '每年调仓' }[LB.rebal];
  $('#pr-src').innerHTML = `资产和比例、每月 ${cnyF(+LB.month || 0)}、${RB}${+LB.band > 0 ? `、偏离 ${LB.band} 个百分点触发` : ''}、手续费 ${+LB.fee || 0}% 都跟「配置回测」一致 · <button class="link" id="pr-to-cfg">去改</button>`;
  $('#pr-reset').hidden = prAssets().every(ruleDef);
}
const ruleTxt = (k) => {
  const r = sigCfg()[k], pk = r && r.pick;
  const buy = pk ? `两只里买「现价 ÷ ${pk.n} 月均价」更低的（${nm(k)} 或 ${nm(pk.alt)}）` : r && r.stop ? `月末价在 ${r.stop.n} 月均线之上才买` : '按比例买';
  const tp = [r && r.tp && `超过 ${r.tp.n} 月均价 ${fx(r.tp.x, 2)} 倍 → 卖回目标比例`, r && r.swing && `波段：${r.swing.n} 月比值 > ${fx(r.swing.hi, 2)} 全卖，< ${fx(r.swing.lo, 2)} 买回`].filter(Boolean).join('<br>') || '不设';
  const sl = r && r.stop ? `跌破 ${r.stop.n} 月均线 → 全卖，钱放货币基金` : '不设';
  return [buy, tp, sl];
};
function prTable() {
  const P = prOpt(), e = MO.done;
  $('#pr-reb-dt').textContent = { hold: '不调仓', month: '每月', quarter: '每季度末', year: '每年 12 月' }[LB.rebal] || '调仓';
  $('#pr-reb-dd').textContent = LB.rebal === 'hold' ? (+LB.band > 0 ? `任一资产偏离目标超过 ${LB.band} 个百分点时调回` : '从不调回目标比例（报告测过：高波动资产占比会失控，回撤明显变大）') : '所有资产调回目标比例：涨多的卖一点，跌多的补一点；暂停中的资产这份留在货币基金';
  $('#pr-rule').innerHTML = '<thead><tr><th>资产</th><th>买入</th><th>止盈 / 波段（卖一部分）</th><th>止损（全卖）</th></tr></thead><tbody>' +
    P.A.map((k) => { const [b, t, s] = ruleTxt(k); return `<tr><td><span class="nm"><i style="background:${clr(k)}"></i>${esc(nm(k))}</span><small>${Math.round(P.w[k] * 100)}%</small></td><td>${b}</td><td>${t}</td><td>${s}</td></tr>`; }).join('') + '</tbody>';
  if (!$('#pr-bt')) return; // 1/3/5/10 年回测表先不放
  const B = prOpt(true);
  const res = PR_WIN.map(([y, n]) => { const s = e - 12 * y + 1; if (s < 0) return [n, null]; const r = prSim(s, e, P), q = prSim(s, e, B);
    return [n, { r, a: mStats(r.nav, r.val, r.flows, r.dates), c: mStats(q.nav, q.val, q.flows, q.dates), b: mStats(r.bnav, r.bval, r.flows, r.dates) }]; });
  const dl = (x) => (Math.abs(x) < 0.05 ? '<br><small>持平</small>' : `<br><small class="${cls(x)}">${x >= 0 ? '+' : MINUS}${fx(Math.abs(x), 1)}</small>`);
  $('#pr-bt').innerHTML = `<thead><tr><th>窗口</th><th>加信号 年化</th><th>最大回撤</th><th>不加信号 年化</th><th>最大回撤</th><th class="ref">单买标普 年化</th><th>期末 / 投入</th></tr></thead><tbody>` +
    res.map(([n, x]) => (!x ? `<tr><td>${n}</td><td colspan="6">数据不够</td></tr>` :
      `<tr><td>${n}<br><small>${x.r.from.slice(0, 7)} 起</small></td><td><b class="${cls(x.a.irr)}">${pct(x.a.irr, 1)}</b>${dl(x.a.irr - x.c.irr)}</td><td>${upct(-x.a.mdd)}${dl(x.a.mdd - x.c.mdd)}</td>
      <td>${pct(x.c.irr, 1)}</td><td>${upct(-x.c.mdd)}</td><td class="ref">${pct(x.b.irr, 1)}</td><td>${cnyF(x.a.end)}<br><small>${cnyF(x.r.inv.at(-1))}</small></td></tr>`)).join('') + '</tbody>';
  $('#pr-bt-sub').textContent = `${P.init > 0 ? '初始 ' + cnyF(P.init) + ' + ' : ''}每月 ${cnyF(P.month)} · 月末收盘成交 · 截至 ${MO.cal[e].slice(0, 7)}`;
  $('#pr-bt-foot').textContent = '小字是加信号比不加多出的（个百分点），回撤变浅记为正。年化是内部收益率（考虑每笔钱投入的时间），最大回撤按时间加权净值，不受新投入资金影响。报告提醒：1、3 年主要看起点运气，至少拿 5 年。';
}
function prSave() {
  for (const k of Object.keys(SIGR)) if (ruleDef(k)) delete SIGR[k];
  save();
  clearTimeout(prSave.t); prSave.t = setTimeout(() => prRefresh(), 120);
}
const setPath = (o, p, v) => { const [a, b] = p.split('.'); o[a][b] = v; };
const editRule = (k) => (SIGR[k] = SIGR[k] || JSON.parse(JSON.stringify(sigBase(k))));
$('#v-strat').addEventListener('input', (e) => {
  const t = e.target;
  if (t.matches('.sx-n')) {
    const v = +t.value, lo = +t.min, hi = +t.max; if (!isNum(v) || t.value === '' || v < lo || v > hi) { t.classList.add('bad'); return; }
    t.classList.remove('bad'); const r = editRule(t.dataset.a); setPath(r, t.dataset.f, t.dataset.f.endsWith('.n') ? Math.round(v) : v);
    t.closest('.sx-a').classList.toggle('chg', !ruleDef(t.dataset.a)); prSave();
  }
});
$('#v-strat').addEventListener('change', (e) => {
  const t = e.target;
  if (t.matches('input[data-t]')) { const r = editRule(t.dataset.a); r[t.dataset.t].on = t.checked; t.closest('.sx-r').classList.toggle('on', t.checked); prSave(); }
});
$('#v-strat').addEventListener('click', (e) => {
  const t = e.target;
  if (t.id === 's-hits-more') { renderHits.all = !renderHits.all; renderHits(renderHits.r); }
  if (t.id === 'pr-reset') { for (const k of Object.keys(SIGR)) delete SIGR[k]; prParams(); prSave(); }
  if (t.matches('.sx-rst')) { delete SIGR[t.dataset.a]; prParams(); prSave(); }
  if (t.id === 's-to-cfg' || t.id === 'pr-to-cfg') { S.smode = 'cfg'; save(); renderStrat(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  if (t.dataset.sigEdit) { const f = $('#s-fold'); f.open = true; f.dataset.user = '1'; setTimeout(() => { const a = $(`#pr-params .sx-a[data-a="${t.dataset.sigEdit}"]`); if (a) { a.scrollIntoView({ behavior: 'smooth', block: 'center' }); a.classList.add('flash'); setTimeout(() => a.classList.remove('flash'), 1400); } }, 30); }
});

/* ================================================================ 配置回测（模拟）
 * 自由配置资产与占比、初始资金、每月追加；规则：定期 / 偏离触发再平衡、追加资金怎么买、费率。
 * 用真实历史价格逐日模拟；未来预测 = 历史月收益按 3 个月一段随机重抽 2000 次，给出区间，不是承诺。
 */
const LAB_GROUPS = ['自选', 'A股', '美股', '港股', '大宗商品', '债券', '加密资产', '现金'];
META.cash = { name: '现金', code: '不计收益', ccy: 'USD', color: '#b399eb', cls: '现金', group: '现金' };
S.labMeta = S.labMeta || {};
Object.assign(META, S.labMeta);
const LAB_PRESETS = [
  ['四资产均衡', { btc: 25, sp: 25, gold: 25, csi500: 25 }],
  ['稳健', { sp: 40, gold: 30, csi500: 20, btc: 10 }],
  ['进取', { sp: 45, btc: 25, csi500: 20, gold: 10 }],
  ['股债金', { sp: 30, csi500: 20, tlt: 30, gold: 20 }],
  ['60/40', { sp: 60, tlt: 40 }],
];
const LB0 = { assets: ['sp', 'gold', 'csi500', 'btc'], weights: { sp: 40, gold: 30, csi500: 20, btc: 10 }, locks: {}, range: '5Y', rebal: 'quarter', band: 0, alloc: 'target', ccy: 'USD', fee: 0.1, benches: ['sp'], ret: 'cum', init: 100000, month: 1000, horizon: 5 };
const LB = { ...LB0, ...(S.lab || {}) };
delete LB.mode;
LB.assets = LB.assets.filter((k) => META[k]); LB.benches = LB.benches.filter((k) => META[k]);
if (!LB.assets.length) Object.assign(LB, { assets: LB0.assets, weights: { ...LB0.weights } });
S.lab = LB;
let labChart, labDD, labSer = {}, labDD_ = {}, LC = null, labSync = false, labReady = false, fcChart, fcSer = {}, FC = null;
const LRANGES = [['1Y', '1年', 365], ['3Y', '3年', 1095], ['5Y', '5年', 1826], ['10Y', '10年', 3652], ['ALL', '全部', 0]];
const pkey = (d, rb) => (rb === 'month' ? d.slice(0, 7) : rb === 'quarter' ? d.slice(0, 4) + 'Q' + Math.floor((+d.slice(5, 7) - 1) / 3) : d.slice(0, 4));
const CUR = () => (LB.ccy === 'CNY' ? '¥' : '$');
const money = (v, d = 0) => (isNum(v) ? (v < 0 ? MINUS : '') + CUR() + fx(v, d) : '—');
const smoney = (v, d = 0) => (isNum(v) ? sign(v) + CUR() + fx(v, d) : '—');
const kmoney = (v) => { const a = Math.abs(v), s = v < 0 ? MINUS : ''; return s + CUR() + (a >= 1e8 ? (a / 1e8).toFixed(2) + '亿' : a >= 1e4 ? (a / 1e4).toFixed(a >= 1e6 ? 0 : 1) + '万' : a.toFixed(0)); };
const monFmt = { type: 'custom', minMove: 1, formatter: (v) => kmoney(v) };

/** 逐日模拟。opt: init, month, rebal(hold/month/quarter/year), band(百分点), alloc(target/under), fee(%) */
function labSim(w0, dates, prices, opt) {
  const keys = Object.keys(w0).filter((k) => w0[k] > 0), tot = keys.reduce((a, k) => a + w0[k], 0), w = Object.fromEntries(keys.map((k) => [k, w0[k] / tot]));
  const n = dates.length, nav = new Float64Array(n), val = new Float64Array(n), inv = new Float64Array(n), flows = [];
  const u = Object.fromEntries(keys.map((k) => [k, 0])), inK = Object.fromEntries(keys.map((k) => [k, 0]));
  const fr = (opt.fee || 0) / 100;
  let sh = 0, I = 0, fees = 0, nReb = 0; const yr = [];
  const buy = (k, amt, i) => { if (amt <= 0) return; u[k] += amt * (1 - fr) / prices[k][i]; fees += amt * fr; inK[k] += amt; };
  const sell = (k, amt, i) => { if (amt <= 0) return 0; u[k] -= amt / prices[k][i]; fees += amt * fr; inK[k] -= amt * (1 - fr); return amt * (1 - fr); };
  const values = (i) => Object.fromEntries(keys.map((k) => [k, u[k] * prices[k][i]]));
  const rebalance = (i) => {
    const cur = values(i), v = keys.reduce((a, k) => a + cur[k], 0); if (v <= 0) return;
    let cash = 0; const need = {};
    for (const k of keys) { const d = v * w[k] - cur[k]; if (d < 0) cash += sell(k, -d, i); else need[k] = d; }
    const B = Object.values(need).reduce((a, b) => a + b, 0);
    if (B > 0) for (const k in need) buy(k, cash * need[k] / B, i);
    nReb++;
  };
  const contribute = (amt, i) => {
    const cur = values(i), v = keys.reduce((a, k) => a + cur[k], 0);
    if (opt.alloc === 'under' && v > 0) {
      const def = Object.fromEntries(keys.map((k) => [k, Math.max(0, (v + amt) * w[k] - cur[k])])), D_ = keys.reduce((a, k) => a + def[k], 0);
      if (D_ >= amt) for (const k of keys) buy(k, amt * def[k] / D_, i);
      else { for (const k of keys) buy(k, def[k], i); for (const k of keys) buy(k, (amt - D_) * w[k], i); }
    } else for (const k of keys) buy(k, amt * w[k], i);
  };
  for (let i = 0; i < n; i++) {
    let v = 0; for (const k of keys) v += u[k] * prices[k][i];
    const np = sh > 0 ? v / sh : 1;
    const newM = i > 0 && dates[i].slice(0, 7) !== dates[i - 1].slice(0, 7);
    const amt = i === 0 ? (opt.init > 0 ? opt.init : opt.month) : newM ? opt.month : 0;
    if (amt > 0) { sh += amt / np; I += amt; flows.push([dates[i], -amt]); contribute(amt, i); }
    if (i > 0) {
      let go = opt.rebal !== 'hold' && pkey(dates[i], opt.rebal) !== pkey(dates[i - 1], opt.rebal);
      if (!go && opt.band > 0 && keys.length > 1) { const c = values(i), vv = keys.reduce((a, k) => a + c[k], 0); go = vv > 0 && keys.some((k) => Math.abs(c[k] / vv - w[k]) * 100 > opt.band); }
      if (go) rebalance(i);
    }
    v = 0; for (const k of keys) v += u[k] * prices[k][i];
    val[i] = v; inv[i] = I; nav[i] = sh > 0 ? v / sh : 1;
    if (i === n - 1 || dates[i + 1].slice(0, 4) !== dates[i].slice(0, 4)) yr.push({ y: dates[i].slice(0, 4), val: values(i), inK: { ...inK } });
  }
  const endK = Object.fromEntries(keys.map((k) => [k, u[k] * prices[k][n - 1]]));
  return { nav, val, inv, flows, inK, endK, fees, nReb, w, yr };
}
function xirr(flows, end, endV, g = 0.1) {
  const t0 = D(flows[0][0]), cf = flows.map(([d, v]) => [(D(d) - t0) / 864e5 / 365, v]); cf.push([(D(end) - t0) / 864e5 / 365, endV]);
  const f = (r) => { let s = 0, ds = 0; for (const [t, v] of cf) { const d = Math.pow(1 + r, -t); s += v * d; ds -= t * v * d / (1 + r); } return [s, ds]; };
  let r = g; for (let k = 0; k < 40; k++) { const [y, dy] = f(r); if (!isNum(y) || !dy) break; const nr = r - y / dy; if (!isNum(nr)) break; if (Math.abs(nr - r) < 1e-8) return nr; r = Math.max(-0.9999, Math.min(nr, 100)); }
  let lo = -0.9999, hi = 100; for (let k = 0; k < 200; k++) { const m = (lo + hi) / 2; if (f(m)[0] > 0) lo = m; else hi = m; } return (lo + hi) / 2;
}
function labAnalyze(sim, dates) {
  const { nav, val, inv, flows } = sim, n = dates.length, yrs = Math.max(days(dates[0], dates[n - 1]) / 365, 1 / 365), dca = flows.length > 1;
  const cagr = Math.pow(nav[n - 1], 1 / yrs) - 1;
  let peak = 0, pk = 0, mdd = 0, tr = 0, mpk = 0; const dd = new Float64Array(n);
  for (let i = 0; i < n; i++) { if (nav[i] >= peak) { peak = nav[i]; pk = i; } dd[i] = nav[i] / peak - 1; if (dd[i] < mdd) { mdd = dd[i]; tr = i; mpk = pk; } }
  let rec = null; for (let i = tr; i < n; i++) if (nav[i] >= nav[mpk]) { rec = i; break; }
  let longest = 0, st = -1; for (let i = 0; i < n; i++) { if (dd[i] < -1e-9) { if (st < 0) st = Math.max(0, i - 1); } else if (st >= 0) { longest = Math.max(longest, days(dates[st], dates[i])); st = -1; } }
  if (st >= 0) longest = Math.max(longest, days(dates[st], dates[n - 1]));
  let s1 = 0, s2 = 0; for (let i = 1; i < n; i++) { const x = Math.log(nav[i] / nav[i - 1]); s1 += x; s2 += x * x; }
  const m = s1 / Math.max(1, n - 1), vol = n > 2 ? Math.sqrt(Math.max(0, (s2 - (n - 1) * m * m) / (n - 2))) * Math.sqrt((n - 1) / yrs) : 0;
  const cum = [], ann = [], roll = [], ddp = [], vals = []; const minD = Math.min(365, yrs * 365 / 3); let g = 0.1, j = 0, fi = 0; const fl = [];
  for (let i = 0; i < n; i++) {
    const t = dates[i], el = days(dates[0], t);
    cum.push({ time: t, value: (val[i] / inv[i] - 1) * 100 }); ddp.push({ time: t, value: dd[i] * 100 }); vals.push({ time: t, value: val[i] });
    while (fi < flows.length && flows[fi][0] <= t) fl.push(flows[fi++]);
    if (el >= minD && el > 0) { const v = dca ? (g = xirr(fl, t, val[i], g)) : Math.pow(nav[i], 365 / el) - 1; ann.push({ time: t, value: v * 100 }); } else ann.push({ time: t });
    while (j < i && dates[j + 1] <= addDays(t, -365)) j++;
    roll.push(el >= 365 ? { time: t, value: (nav[i] / nav[j] - 1) * 100 } : { time: t });
  }
  const years = []; let y0 = 0;
  for (let i = 1; i <= n; i++) if (i === n || dates[i].slice(0, 4) !== dates[i - 1].slice(0, 4)) {
    const base = y0 === 0 ? nav[0] : nav[y0 - 1];
    years.push({ y: dates[i - 1].slice(0, 4), r: (nav[i - 1] / base - 1) * 100, part: y0 === 0 && dates[0].slice(5) > '01-15' || i === n && dates[n - 1].slice(5) < '12-15' });
    y0 = i;
  }
  const endV = val[n - 1], I = inv[n - 1], irr = dca ? xirr(flows, dates[n - 1], endV) * 100 : cagr * 100;
  return { c: { annual: ann, cum, roll, dd: ddp, val: vals }, dd, endV, I, gain: endV - I, cum: (endV / I - 1) * 100, ann: irr, cagr: cagr * 100, vol: vol * 100, mdd: mdd * 100,
    peak: dates[mpk], trough: dates[tr], rec: rec === null ? null : dates[rec], recDays: rec === null ? null : days(dates[mpk], dates[rec]), longest, sharpe: vol ? (cagr - 0.02) / vol : null, years };
}
function labBench() { return LB.benches.filter((k) => META[k]).map((k) => ({ id: k, name: META[k].name, color: META[k].color, w: { [k]: 100 } })); }
const unitsPerUSD = (c, ff) => {   // 每美元能换多少该货币（逐日）
  if (c === 'USD') return null;
  const s = c === 'CNY' ? DATA.usdcny : DATA['fx:' + c];
  return s ? ff(s) : { const: FX0[c] || 1 };
};
async function labRun() {
  const series = [{ id: 'pf', name: '我的配置', color: PF, w: Object.fromEntries(LB.assets.map((k) => [k, LB.weights[k]])), main: true }, ...labBench()];
  const keys = [...new Set(series.flatMap((s) => Object.keys(s.w).filter((k) => s.w[k] > 0)))];
  if (!keys.length) { toast('至少给一项资产分配权重'); return; }
  const mkt = keys.filter((k) => k !== 'cash');
  const need = [...new Set([...mkt, 'usdcny'])];
  let loaded; try { loaded = await Promise.all(need.map((k) => (DATA[k] && !k.startsWith('m:') ? DATA[k] : loadSeries(k).then((s) => (DATA[k] = s))))); } catch { toast('行情加载失败：自选代码需要在本机运行观仓'); return; }
  const ccys = [...new Set([...mkt.map((k) => META[k].ccy || 'USD'), LB.ccy])].filter((c) => c !== 'USD' && c !== 'CNY');
  await Promise.all(ccys.filter((c) => !DATA['fx:' + c]).map((c) => loadSeries('fx:' + c).then((s) => (DATA['fx:' + c] = s)).catch(() => null)));
  const dat = Object.fromEntries(need.map((k, i) => [k, loaded[i]]));
  const ref = mkt.length ? mkt : ['sp']; if (!dat.sp && !mkt.length) dat.sp = DATA.sp;
  const first = ref.map((k) => dat[k].dates[0]).sort().at(-1), last = ref.map((k) => dat[k].dates.filter(weekday).at(-1)).sort().at(-1);
  const span_ = LRANGES.find((r) => r[0] === LB.range)[2];
  const want = span_ ? addDays(last, -span_) : '0000', start = want > first ? want : first;
  const mkDates = (from) => { const set = new Set(); for (const k of ref) for (const d of dat[k].dates) if (d >= from && d <= last && weekday(d)) set.add(d); return [...set].sort(); };
  const build = (dates) => {
    const ff = (s) => { const o = new Float64Array(dates.length); let j = idxAtOrBefore(s.dates, dates[0]); for (let i = 0; i < dates.length; i++) { while (j + 1 < s.dates.length && s.dates[j + 1] <= dates[i]) j++; o[i] = s.close[Math.max(0, j)]; } return o; };
    const tgt = unitsPerUSD(LB.ccy, ff), prices = {};
    for (const k of keys) {
      const raw = k === 'cash' ? new Float64Array(dates.length).fill(1) : ff(dat[k]), src = unitsPerUSD(META[k].ccy || 'USD', ff);
      prices[k] = raw.map((v, i) => { const usd_ = src ? v / (src.const || src[i]) : v; return tgt ? usd_ * (tgt.const || tgt[i]) : usd_; });
    }
    return prices;
  };
  const dates = mkDates(start); if (dates.length < 20) { toast('共同历史太短，换个区间或资产'); return; }
  const prices = build(dates);
  const opt = { init: +LB.init || 0, month: +LB.month || 0, rebal: LB.rebal, band: +LB.band || 0, alloc: LB.alloc, fee: +LB.fee || 0 };
  if (opt.init <= 0 && opt.month <= 0) opt.init = 10000;
  LC = { dates, opt, out: series.map((s) => { const sim = labSim(s.w, dates, prices, opt); return { ...s, sim, a: labAnalyze(sim, dates) }; }), idx: new Map(dates.map((d, i) => [d, i])), start, want, first };
  // 预测用尽可能长的共同历史（与所选回测区间无关），只算“我的配置”的月收益
  const fd = mkDates(first), fp = fd === dates ? prices : build(fd);
  const fs = labSim(series[0].w, fd, fp, { ...opt, init: 1, month: 0 });
  const me = monthEnds(fd), mr = [];
  for (let i = 1; i < me.length; i++) mr.push(fs.nav[me[i]] / fs.nav[me[i - 1]] - 1);
  if (fd.at(-1).slice(8) < '25') mr.pop();
  LC.mr = mr; LC.mrFrom = fd[me[0]]; LC.mrTo = fd.at(-1);
  labDraw(); cfgAnalysis(); fcRun(); fcDraw(); cfgHero();
}
function labDraw() {
  if (!LC) return;
  const mode = LB.ret, isV = mode === 'val';
  for (const [c, st] of [[labChart, labSer], [labDD, labDD_]]) for (const id of Object.keys(st)) { c.removeSeries(st[id]); delete st[id]; }
  for (const s of [...LC.out.slice(1), LC.out[0]]) {
    const o = { color: s.color, lineWidth: s.main ? 2.5 : 1.5, priceLineVisible: false, priceFormat: isV ? monFmt : pctFmt };
    labSer[s.id] = s.main && !isV ? labChart.addAreaSeries({ ...o, lineColor: s.color, topColor: alpha(s.color, .18), bottomColor: alpha(s.color, 0) }) : labChart.addLineSeries(o);
    labSer[s.id].setData(s.a.c[mode]);
    labDD_[s.id] = s.main ? labDD.addBaselineSeries({ baseValue: { type: 'price', price: 0 }, topLineColor: 'transparent', topFillColor1: 'transparent', topFillColor2: 'transparent', bottomLineColor: DNC, bottomFillColor1: alpha(DNC, .28), bottomFillColor2: alpha(DNC, .04), lineWidth: 2, priceLineVisible: false, priceFormat: pctFmt }) : labDD.addLineSeries({ ...o, priceFormat: pctFmt, lastValueVisible: false });
    labDD_[s.id].setData(s.a.c.dd);
  }
  if (isV) { labSer.inv = labChart.addLineSeries({ color: DIMC, lineWidth: 1, lineStyle: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, priceFormat: monFmt }); labSer.inv.setData(LC.dates.map((d, i) => ({ time: d, value: LC.out[0].sim.inv[i] }))); }
  else labSer.pf.createPriceLine({ price: 0, color: LINEC, lineWidth: 1, lineStyle: 2, axisLabelVisible: false });
  const A = LC.out[0].a;
  labDD_.pf.setMarkers([{ time: A.trough, position: 'belowBar', color: DNC, shape: 'arrowUp', text: '最大回撤 ' + pct(A.mdd, 1) }]);
  labChart.timeScale().fitContent(); labDD.timeScale().fitContent();
  labLegend();
  const sim = LC.out[0].sim, opt = LC.opt;
  $('#cfg-bt-range').textContent = `${LC.dates[0]} 至 ${LC.dates.at(-1)} · ${LB.ccy === 'USD' ? '美元' : '人民币'}`;
  const uw = A.longest >= 1 ? (A.longest >= 365 ? fx(A.longest / 365, 1) + ' 年' : Math.round(A.longest) + ' 天') : '—';
  $('#lab-kpis').innerHTML = [
    ['期末资产', money(A.endV), `投入 ${kmoney(A.I)}`],
    ['总收益', `<span class="${cls(A.gain)}">${smoney(A.gain)}</span>`, pct(A.cum, 1)],
    [opt.month > 0 ? '年化（XIRR）' : '年化收益', span(A.ann), opt.month > 0 ? `时间加权 ${pct(A.cagr, 1)}` : ''],
    ['最大回撤', `<span class="down">${pct(A.mdd, 1)}</span>`, A.rec ? `${Math.round(A.recDays)} 天回本` : '尚未回到前高'],
    ['年化波动', upct(A.vol, 1), ''],
    ['夏普', isNum(A.sharpe) ? A.sharpe.toFixed(2) : '—', '无风险 2%'],
    ['最长水下', uw, '低于前高的最长时间'],
    ['交易费用', money(sim.fees), `再平衡 ${sim.nReb} 次`],
  ].map(([l, v, s]) => `<div class="kpi"><small>${l}</small><b>${v}</b>${s ? `<small>${s}</small>` : ''}</div>`).join('');
  $('#lab-table').innerHTML = `<thead><tr><th>配置 / 对比</th><th>期末资产</th><th>总收益</th><th>${opt.month > 0 ? '年化(XIRR)' : '年化'}</th><th>波动</th><th>最大回撤</th><th>夏普</th></tr></thead><tbody>` +
    LC.out.map((s) => `<tr class="${s.main ? 'main' : ''}"><td><div class="nm"><i style="background:${s.color}"></i>${esc(s.name)}</div></td><td>${money(s.a.endV)}</td><td>${span(s.a.cum, 1)}</td><td>${span(s.a.ann)}</td><td>${upct(s.a.vol, 1)}</td><td class="down">${pct(s.a.mdd, 1)}</td><td>${isNum(s.a.sharpe) ? s.a.sharpe.toFixed(2) : '—'}</td></tr>`).join('') + '</tbody>';
  $('#lab-foot').textContent = `模拟回测，非实际账户。用每日收盘价，指数类不含分红；${LC.want < LC.start ? `起点受数据起始日限制（${LC.first} 起才有全部资产）；` : ''}汇率按当日收盘折算；年化曲线在起步阶段不显示。`;
}
function labLegend(i) {
  if (!LC) return;
  const idx = i === undefined ? LC.dates.length - 1 : i, mode = LB.ret, lab = { annual: '年化', cum: '累计', roll: '近1年', val: '市值' }[mode];
  const f = (v) => (mode === 'val' ? `<b>${kmoney(v)}</b>` : `<b class="${cls(v)}">${pct(v)}</b>`);
  $('#lab-rlegend').innerHTML = `<span>${LC.dates[idx]}</span>` + LC.out.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)} ${lab} ${f(s.a.c[mode][idx]?.value)}</span>`).join('') + (mode === 'val' ? `<span><i style="background:${DIMC}"></i>累计投入 <b>${kmoney(LC.out[0].sim.inv[idx])}</b></span>` : '');
  $('#lab-dlegend').innerHTML = `<span>${LC.dates[idx]}</span>` + LC.out.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)} <b>${pct(s.a.dd[idx] * 100, 1)}</b></span>`).join('');
}
/** 回测分析：一段话读懂 + 各资产贡献 + 逐年 */
function drawSBars(sim) {
  const el = $('#cfg-sbars'); if (!el) return;
  const ks = Object.keys(sim.endK), prev = { val: {}, inK: {} };
  const Y = sim.yr.map((y) => { const g = {}; for (const k of ks) g[k] = (y.val[k] - (prev.val[k] || 0)) - (y.inK[k] - (prev.inK[k] || 0)); prev.val = y.val; prev.inK = y.inK; return { y: y.y, g, tot: ks.reduce((a, k) => a + g[k], 0) }; });
  const pos = Y.map((d) => ks.reduce((a, k) => a + Math.max(0, d.g[k]), 0)), neg = Y.map((d) => ks.reduce((a, k) => a + Math.max(0, -d.g[k]), 0));
  const P = Math.max(...pos, 1), N = Math.max(...neg, 0), T = P + N, y0 = P / T * 100, w = 100 / Y.length;
  const col = (d, i) => {
    let up = 0, dn = 0;
    const seg = ks.map((k) => { const v = d.g[k]; if (Math.abs(v) / T < 0.002) return ''; const h = Math.abs(v) / T * 100; let top; if (v >= 0) { up += h; top = y0 - up; } else { top = y0 + dn; dn += h; } return `<i style="top:${top}%;height:${h}%;background:${META[k].color}"></i>`; }).join('');
    return `<div class="sb-col" data-i="${i}" style="left:${i * w}%;width:${w}%"><div class="sb-bar">${seg}<b class="sb-ring" style="top:${y0 - up}%;height:${up + dn}%"></b></div></div>`;
  };
  el.innerHTML = `<div class="sb-plot"><div class="sb-zero" style="top:${y0}%"></div><span class="sb-ax" style="top:0">${kmoney(P)}</span>${N > 0 ? `<span class="sb-ax" style="bottom:0">${kmoney(-N)}</span>` : ''}${Y.map(col).join('')}<div class="sb-tip" hidden></div></div>
    <div class="sb-x">${Y.map((d, i) => `<span style="left:${(i + .5) * w}%">${Y.length > 8 ? "'" + d.y.slice(2) : d.y}</span>`).join('')}</div>
    <div class="sb-leg">${ks.map((k) => `<span><i style="background:${META[k].color}"></i>${esc(META[k].name)}</span>`).join('')}<span class="mut">指向柱子看明细</span></div>`;
  const plot = $('.sb-plot', el), tip = $('.sb-tip', el);
  const show = (i) => {
    $$('.sb-col', plot).forEach((c) => { c.classList.toggle('on', +c.dataset.i === i); c.classList.toggle('dim', i >= 0 && +c.dataset.i !== i); });
    if (i < 0) { tip.hidden = true; return; }
    const d = Y[i], rows = ks.slice().sort((a, b) => d.g[b] - d.g[a]);
    tip.innerHTML = `<div class="tl"><b>${d.y}${sim.yr.length && i === 0 ? ' 起' : ''}</b><b class="${cls(d.tot)}">${smoney(d.tot)}</b></div>` + rows.map((k) => `<div class="tl"><span><i style="background:${META[k].color}"></i>${esc(META[k].name)}</span><span class="${cls(d.g[k])}">${smoney(d.g[k])}</span></div>`).join('');
    const was = tip.hidden; tip.hidden = false;
    const x = (i + .5) * w, right = x > 60;
    tip.style.transition = was ? 'none' : '';
    tip.style.left = `calc(${x}% ${right ? '- ' + (tip.offsetWidth + 14) + 'px' : '+ 14px'})`;
    void tip.offsetWidth; tip.style.transition = '';
  };
  plot.onpointermove = (e) => { const r = plot.getBoundingClientRect(); show(Math.max(0, Math.min(Y.length - 1, Math.floor((e.clientX - r.left) / r.width * Y.length)))); };
  plot.onpointerdown = plot.onpointermove;
  plot.onpointerleave = () => show(-1);
}
function cfgAnalysis() {
  const P = LC.out[0], A = P.a, sim = P.sim, B = LC.out[1], opt = LC.opt;
  const ks = Object.keys(sim.endK), gain = Object.fromEntries(ks.map((k) => [k, sim.endK[k] - sim.inK[k]]));
  const best = ks.slice().sort((a, b) => gain[b] - gain[a]), top = best[0], worst = best.at(-1);
  const p = [];
  p.push(`<p><b>${LC.dates[0]} 起</b>投入 ${money(opt.init)}${opt.month > 0 ? `，每月追加 ${money(opt.month)}` : ''}，到 ${LC.dates.at(-1)} 累计投入 ${money(A.I)}，期末 <b>${money(A.endV)}</b>，${A.gain >= 0 ? '赚' : '亏'}了 <b class="${cls(A.gain)}">${smoney(A.gain)}</b>（${pct(A.cum, 1)}），年化 ${pct(A.ann, 1)}。</p>`);
  if (B) {
    const d = A.endV - B.a.endV;
    p.push(`<p>同样的钱、同样的时间全买 <b>${esc(B.name)}</b>：期末 ${money(B.a.endV)}，你的配置${d >= 0 ? '多' : '少'} <b class="${cls(d)}">${money(Math.abs(d))}</b>；最大回撤 ${pct(A.mdd, 1)} 对 ${pct(B.a.mdd, 1)}，波动 ${upct(A.vol, 1)} 对 ${upct(B.a.vol, 1)}${A.mdd > B.a.mdd && d < 0 ? '——少赚了一些，换来更小的回撤' : A.mdd > B.a.mdd ? '——回撤更小、收益还更高' : d > 0 ? '——收益更高，但回撤也更深' : ''}。</p>`);
  }
  p.push(`<p>最难熬的一段：${A.peak} 到 ${A.trough} 跌了 <b class="down">${pct(A.mdd, 1)}</b>，${A.rec ? `${A.rec} 回到前高，前后 ${Math.round(A.recDays)} 天` : '到现在还没回到前高'}。</p>`);
  if (ks.length > 1) p.push(`<p>赚得最多的是 <b>${esc(META[top].name)}</b>（${smoney(gain[top])}）${gain[worst] < 0 ? `，拖累最多的是 <b>${esc(META[worst].name)}</b>（${smoney(gain[worst])}）` : `，${esc(META[worst].name)} 贡献最少（${smoney(gain[worst])}）`}。期间再平衡 ${sim.nReb} 次，交易费用合计 ${money(sim.fees)}。</p>`);
  $('#cfg-read').innerHTML = p.join('') + '<small>回测只说明这套配置在过去的表现，不代表未来；规则生成，不是投资建议。</small>';
  const endV = A.endV, tg = ks.reduce((a, k) => a + gain[k], 0);
  $('#cfg-contrib').innerHTML = '<thead><tr><th>资产</th><th>目标</th><th>期末占比</th><th>净投入</th><th>期末市值</th><th>盈亏</th><th>贡献</th></tr></thead><tbody>' +
    best.map((k) => `<tr><td><div class="nm"><i style="background:${META[k].color}"></i>${esc(META[k].name)}</div></td><td>${upct(sim.w[k] * 100, 0)}</td><td>${upct(sim.endK[k] / endV * 100)}</td><td>${money(sim.inK[k])}</td><td>${money(sim.endK[k])}</td><td class="${cls(gain[k])}">${smoney(gain[k])}</td><td>${tg ? pct(gain[k] / Math.abs(tg) * 100, 0) : '—'}</td></tr>`).join('') +
    `<tr class="main"><td>合计</td><td>100%</td><td>100%</td><td>${money(A.I)}</td><td>${money(endV)}</td><td class="${cls(tg)}">${smoney(tg)}</td><td>${tg ? '100%' : '—'}</td></tr></tbody>`;
  drawSBars(sim);
  const by = B ? Object.fromEntries(B.a.years.map((y) => [y.y, y.r])) : {};
  $('#cfg-years').innerHTML = `<thead><tr><th>年份</th><th>我的配置</th>${B ? `<th>${esc(B.name)}</th><th>差</th>` : ''}</tr></thead><tbody>` +
    A.years.slice().reverse().map((y) => `<tr><td>${y.y}${y.part ? ' <small class="mut">不满一年</small>' : ''}</td><td>${span(y.r, 1)}</td>${B ? `<td>${span(by[y.y], 1)}</td><td>${span(y.r - by[y.y], 1)}</td>` : ''}</tr>`).join('') + '</tbody>';
}

/* ---------- 未来预测：历史月收益分段重抽 ---------- */
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function fcRun() {
  const mr = LC.mr, M = 120, N = 2000, blk = 3, init = LC.opt.init, mon = LC.opt.month;
  FC = null; if (mr.length < 6) return;
  const rnd = mulberry32(20261206), paths = Array.from({ length: M + 1 }, () => new Float64Array(N));
  for (let p = 0; p < N; p++) {
    let v = init, m = 0; paths[0][p] = v;
    while (m < M) { const s = Math.floor(rnd() * mr.length); for (let b = 0; b < blk && m < M; b++, m++) { v = v * (1 + mr[(s + b) % mr.length]) + mon; paths[m + 1][p] = v; } }
  }
  const Q = [0.1, 0.25, 0.5, 0.75, 0.9], q = Q.map(() => new Float64Array(M + 1)), loss = new Float64Array(M + 1);
  for (let m = 0; m <= M; m++) {
    const a = Float64Array.from(paths[m]).sort(), inv = init + mon * m;
    Q.forEach((x, j) => (q[j][m] = a[Math.min(N - 1, Math.floor(x * N))]));
    let l = 0; for (let p = 0; p < N; p++) if (paths[m][p] < inv) l++; loss[m] = l / N * 100;
  }
  const t0 = bjToday(), y = +t0.slice(0, 4), mo = +t0.slice(5, 7) - 1;
  const date = (m) => { const z = mo + m; return `${y + Math.floor(z / 12)}-${String(z % 12 + 1).padStart(2, '0')}-01`; };
  FC = { M, N, q, loss, inv: (m) => init + mon * m, date, t: Array.from({ length: M + 1 }, (_, m) => date(m)) };
  const mean = mr.reduce((a, b) => a + b, 0) / mr.length;
  FC.mAnn = (Math.pow(1 + mean, 12) - 1) * 100;
}
function fcDraw() {
  const h = LB.horizon || 5, box = $('#cfg-fc');
  seg($('#fc-h'), [[1, '1 年'], [3, '3 年'], [5, '5 年'], [10, '10 年']].map(([a, b]) => [String(a), b]), String(h), (v) => { LB.horizon = +v; save(); fcDraw(); });
  if (!FC) { $('#fc-kpis').innerHTML = ''; $('#fc-table').innerHTML = ''; $('#fc-foot').innerHTML = '<span class="warn-t">历史太短（不足 6 个月），不做预测。</span>'; box.classList.add('empty'); return; }
  box.classList.remove('empty');
  const M = h * 12, [p10, p25, p50, p75, p90] = FC.q, inv = FC.inv(M);
  const irr = (v, m) => { if (m === 0) return null; const fl = [[FC.date(0), -LC.opt.init]]; for (let i = 1; i < m; i++) if (LC.opt.month) fl.push([FC.date(i), -LC.opt.month]); if (LC.opt.init <= 0) fl[0][1] = -(LC.opt.month || 1); return xirr(fl, FC.date(m), v) * 100; };
  $('#fc-kpis').innerHTML = [
    [`${h} 年后（中性）`, money(p50[M]), `年化约 ${pct(irr(p50[M], M), 1)}`],
    ['悲观 ～ 乐观', `<span style="font-size:.8em">${kmoney(p10[M])} ～ ${kmoney(p90[M])}</span>`, '10% 与 90% 分位'],
    ['累计投入', money(inv), LC.opt.month ? `每月 ${money(LC.opt.month)}` : '一次性'],
    ['低于投入的概率', `<span class="${FC.loss[M] > 25 ? 'down' : ''}">${upct(FC.loss[M], 0)}</span>`, `${FC.N.toLocaleString('en-US')} 条模拟路径`],
  ].map(([l, v, s]) => `<div class="kpi"><small>${l}</small><b>${v}</b><small>${s}</small></div>`).join('');
  if (!fcChart) {
    fcChart = chart($('#fc-chart'), { ...ZOOM, timeScale: { borderColor: LINEC, rightOffset: 1, fixLeftEdge: true, fixRightEdge: true, minBarSpacing: 0.5 } });
    const mk = (o) => ({ priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, priceFormat: monFmt, ...o });
    fcSer.p90 = fcChart.addAreaSeries(mk({ lineColor: alpha(PF, .5), topColor: alpha(PF, .16), bottomColor: alpha(PF, .16), lineWidth: 1 }));
    fcSer.p75 = fcChart.addAreaSeries(mk({ lineColor: 'transparent', topColor: alpha(PF, .18), bottomColor: alpha(PF, .18), lineWidth: 1 }));
    const paper = cssv('--paper', '#fff');
    fcSer.p25 = fcChart.addAreaSeries(mk({ lineColor: 'transparent', topColor: paper, bottomColor: paper, lineWidth: 1 }));
    fcSer.p10 = fcChart.addLineSeries(mk({ color: alpha(PF, .55), lineWidth: 1, lineStyle: 2 }));
    fcSer.inv = fcChart.addLineSeries(mk({ color: DIMC, lineWidth: 1, lineStyle: 2 }));
    fcSer.p50 = fcChart.addLineSeries(mk({ color: PF, lineWidth: 2.5, lastValueVisible: true, crosshairMarkerVisible: true }));
    fcChart.subscribeCrosshairMove((p) => fcLegend(p.time ? FC.t.indexOf(p.time) : -1));
    zoomUI($('#fc-zoom'), [fcChart], $('#fc-chart'));
  }
  // 叠色：75–90 浅、25–75 深；25 以下用纸色盖住，10% 分位画虚线
  const S_ = (a) => FC.t.map((t, m) => ({ time: t, value: a[m] }));
  fcSer.p90.setData(S_(p90)); fcSer.p75.setData(S_(p75)); fcSer.p25.setData(S_(p25)); fcSer.p10.setData(S_(p10)); fcSer.p50.setData(S_(p50));
  fcSer.inv.setData(FC.t.map((t, m) => ({ time: t, value: FC.inv(m) })));
  fcSer.p50.setMarkers([{ time: FC.t[M], position: 'aboveBar', color: PF, shape: 'circle', text: `${h} 年` }]);
  fcChart.timeScale().setVisibleLogicalRange({ from: 0, to: M + 0.5 });
  fcLegend(M);
  $('#fc-table').innerHTML = '<thead><tr><th>时间</th><th>累计投入</th><th>悲观 10%</th><th>中性 50%</th><th>乐观 90%</th><th>中性年化</th><th>低于投入</th></tr></thead><tbody>' +
    [1, 3, 5, 10].map((y) => { const m = y * 12; return `<tr class="${y === h ? 'main' : ''}"><td>${y} 年</td><td>${kmoney(FC.inv(m))}</td><td>${kmoney(p10[m])}</td><td><b>${kmoney(p50[m])}</b></td><td>${kmoney(p90[m])}</td><td>${pct(irr(p50[m], m), 1)}</td><td>${upct(FC.loss[m], 0)}</td></tr>`; }).join('') + '</tbody>';
  const short = LC.mr.length < 36;
  $('#fc-foot').innerHTML = `方法：取这套配置 ${LC.mrFrom} 至 ${LC.mrTo} 共 ${LC.mr.length} 个月的历史月收益（含你设的再平衡与费率），每次随机抽连续 3 个月拼成未来路径，重复 ${FC.N.toLocaleString('en-US')} 次；历史月均折年约 ${pct(FC.mAnn, 1)}。` +
    `${short ? '<span class="warn-t">历史不足 3 年，区间可能偏乐观或偏悲观，仅供参考。</span>' : ''}<b>这是按过去推演的区间，不是收益承诺</b>；真实结果可能落在区间外。`;
}
function fcLegend(m) {
  if (!FC) return; if (m < 0) m = (LB.horizon || 5) * 12;
  const [p10, , p50, , p90] = FC.q;
  $('#fc-legend').innerHTML = `<span>${FC.t[m].slice(0, 7)}</span><span><i style="background:${PF}"></i>中性 <b>${kmoney(p50[m])}</b></span><span><i style="background:${alpha(PF, .35)}"></i>${kmoney(p10[m])} ～ ${kmoney(p90[m])}</span><span><i style="background:${DIMC}"></i>投入 <b>${kmoney(FC.inv(m))}</b></span>`;
}

/* ---------- 配置与规则界面 ---------- */
function ruleText() {
  const RB = { hold: '', month: '每月', quarter: '每季度', year: '每年' }[LB.rebal];
  const parts = [`初始 ${money(+LB.init || 0)} 按配比一次买入`];
  if (+LB.month > 0) parts.push(`此后每月第一个交易日追加 ${money(+LB.month)}，${LB.alloc === 'under' ? '优先补足低于目标的资产' : '按目标比例分开买'}`);
  parts.push(RB ? `${RB}第一个交易日把各资产调回目标比例` : '不做定期再平衡');
  if (+LB.band > 0) parts.push(`任一资产偏离目标超过 ${LB.band} 个百分点时立即调回`);
  parts.push(+LB.fee > 0 ? `每笔买卖收 ${LB.fee}% 费用` : '不计交易费用');
  $('#cfg-rule-text').textContent = '执行规则：' + parts.join('；') + '。';
}
function labWeightsUI() {
  const free = (k) => LB.assets.some((x) => x !== k && !LB.locks[x]);
  $('#lab-weights').innerHTML = LB.assets.map((k) => { const off = LB.locks[k] || !free(k), nm = esc(META[k].name); return `<div class="w-row lab-w${LB.locks[k] ? ' locked' : ''}" data-k="${k}">
    <div class="w-meta"><b><i style="background:${META[k].color}"></i>${nm}</b><small class="amt"></small></div>
    <input type="range" min="0" max="100" step="1" value="${LB.weights[k]}" ${off ? 'disabled' : ''} aria-label="${nm} 占比">
    <div class="rc${off ? ' off' : ''}"><button class="rc-step" data-d="-1" ${off ? 'disabled' : ''} aria-label="${nm} 减 1%">${IC.minus}</button><label class="rc-box"><span class="roll"></span><input type="number" min="0" max="100" value="${LB.weights[k]}" ${off ? 'disabled' : ''} aria-label="${nm} 占比"><em>%</em></label><button class="rc-step" data-d="1" ${off ? 'disabled' : ''} aria-label="${nm} 加 1%">${IC.plus}</button></div>
    <div class="w-act"><button class="ib lock${LB.locks[k] ? ' on' : ''}" title="${LB.locks[k] ? '已锁定，点击解锁' : '锁定占比'}" aria-pressed="${!!LB.locks[k]}">${LB.locks[k] ? IC.lock : IC.unlock}</button><button class="ib del" title="移除" aria-label="移除 ${nm}" ${LB.assets.length < 2 ? 'disabled' : ''}>${IC.x}</button></div></div>`; }).join('');
  $$('#lab-weights .w-row').forEach((r) => roll($('.roll', r), LB.weights[r.dataset.k]));
  paintRanges($('#lab-weights'));
  labAmounts(); drawMeter(); markPreset();
}
/** 改一项占比：其余未锁定的按比例调整，然后同步滑块、数字、占比条、预设 */
function setWeight(k, v) {
  normalize(LB.weights, LB.assets, LB.locks, k, v);
  $$('#lab-weights .w-row').forEach((r) => {
    const w = LB.weights[r.dataset.k], [a, b] = $$('input', r);
    a.value = w; if (b !== document.activeElement) b.value = w; roll($('.roll', r), w);
  });
  paintRanges($('#lab-weights')); drawMeter(); markPreset(); labSchedule();
}

/* ---------- 占比条（参考 bencho Context meter）：100% 拆成一条，指向哪段亮哪段 ---------- */
let meterHot = null;
function drawMeter(hot = meterHot) {
  meterHot = hot;
  const el = $('#lab-meter'); if (!el) return;
  if (!el.firstChild) el.innerHTML = '<div class="mt-bar" role="img" aria-label="配置占比"></div><div class="mt-cap"></div>';
  const bar = $('.mt-bar', el), have = new Map($$('span', bar).map((x) => [x.dataset.k, x]));
  for (const [k, x] of have) if (!LB.assets.includes(k)) x.remove();
  LB.assets.forEach((k) => {
    let x = have.get(k);
    if (!x) { x = document.createElement('span'); x.dataset.k = k; x.style.flexGrow = 0; bar.appendChild(x); void x.offsetWidth; }
    bar.appendChild(x);
    x.style.background = META[k].color; x.style.flexGrow = LB.weights[k];
    x.classList.toggle('hot', hot === k); x.classList.toggle('dim', !!hot && hot !== k); x.classList.toggle('zero', !LB.weights[k]);
  });
  $$('#lab-weights .w-row').forEach((r) => r.classList.toggle('hot', r.dataset.k === hot));
  const top = LB.assets.slice().sort((a, b) => LB.weights[b] - LB.weights[a])[0];
  $('.mt-cap', el).innerHTML = hot && META[hot]
    ? `<span><i style="background:${META[hot].color}"></i><b>${esc(META[hot].name)}</b> ${LB.weights[hot]}%</span><span>${kmoney((+LB.init || 0) * LB.weights[hot] / 100)}${+LB.month > 0 ? ` · 每月 ${kmoney(+LB.month * LB.weights[hot] / 100)}` : ''}${LB.locks[hot] ? ' · 已锁定' : ''}</span>`
    : `<span><b>${LB.assets.length}</b> 项资产 · 合计 100%</span><span>最大 ${esc(META[top].name)} ${LB.weights[top]}%</span>`;
}

/* ---------- 预设（参考 bencho Magnetic select）：选中块像磁铁一样滑过去，邻居被吸近一点 ---------- */
function markPreset() {
  const box = $('#lab-presets'); if (!box || !box.querySelector('.mag')) return;
  const idx = LAB_PRESETS.findIndex(([, w]) => Object.keys(w).length === LB.assets.length && LB.assets.every((k) => w[k] === LB.weights[k]));
  const bs = $$('button', box), sel = idx < 0 ? bs.length - 1 : idx;
  bs.forEach((b, i) => {
    b.classList.toggle('on', i === sel); b.setAttribute('aria-pressed', i === sel);
    const same = bs[sel].offsetTop === b.offsetTop, d = i - sel;
    b.style.transform = same && Math.abs(d) === 1 ? `translateX(${-Math.sign(d) * 3}px)` : '';
  });
  magTo(bs[sel]);
}
function magTo(b, lean = 0) {
  const m = $('#lab-presets .mag'); if (!b || !m) return;
  m.style.width = b.offsetWidth + 'px'; m.style.height = b.offsetHeight + 'px';
  m.style.transform = `translate(${b.offsetLeft + lean}px, ${b.offsetTop}px)`;
}
function initPresets() {
  const box = $('#lab-presets');
  box.innerHTML = '<i class="mag" aria-hidden="true"></i>' + LAB_PRESETS.map(([n], i) => `<button data-i="${i}">${n}</button>`).join('') + '<button data-i="-1" class="custom" tabindex="-1" title="改动任一占比后自动切到这里">自定义</button>';
  const m = $('.mag', box); m.style.transition = 'none'; markPreset(); void m.offsetWidth; m.style.transition = '';
  box.addEventListener('pointerover', (e) => {
    const b = e.target.closest('button'), on = $('button.on', box); if (!b || !on || b === on) return magTo(on);
    magTo(on, Math.max(-10, Math.min(10, (b.offsetLeft - on.offsetLeft) * 0.08)));
  });
  box.addEventListener('pointerleave', () => magTo($('button.on', box)));
  new ResizeObserver(() => markPreset()).observe(box);
}
function labAmounts() {
  $$('#lab-weights .w-row').forEach((r) => { const w = LB.weights[r.dataset.k] / 100; $('.amt', r).textContent = `${kmoney((+LB.init || 0) * w)}${+LB.month > 0 ? ` · 月 ${kmoney(+LB.month * w)}` : ''}`; });
  $$('.cfg-cur').forEach((e) => (e.textContent = CUR()));
}
function labSchedule() {
  save(); ruleText(); labAmounts();
  $('#lab-bench').innerHTML = `<span class="chip main"><i style="background:${PF}"></i>我的配置</span>` + labBench().map((b) => `<span class="chip" data-id="${b.id}"><i style="background:${b.color}"></i>${esc(b.name)}<button class="ib xs" aria-label="移除 ${esc(b.name)}">${IC.xs}</button></span>`).join('');
  clearTimeout(labSchedule.r); labSchedule.r = setTimeout(labRun, 120);
}
const LABPAL = ['#e0567a', '#0e8fc7', '#2e9d6b', '#d98a1c', '#7c5cc4', '#0f9488', '#c2410c', '#64748b'];
function addCustom(o) {
  const sym = o.sym.toUpperCase(), k = 'y:' + sym;
  if (!META[k]) {
    META[k] = { name: o.name || sym, code: sym, ccy: o.ccy || symCcy(sym), color: LABPAL[Object.keys(S.labMeta).length % LABPAL.length], cls: guessCls(sym, o.name), group: '自选' };
    S.labMeta[k] = META[k]; save();
  }
  return k;
}
function popList(el, pick, disabled) {
  if (!el.hidden) { el.hidden = true; return; }
  const groups = () => LAB_GROUPS.map((g) => { const ks = Object.keys(META).filter((k) => META[k].group === g); return ks.length ? `<h6>${g}</h6>` + ks.map((k) => `<button data-k="${k}" ${disabled(k) ? 'disabled' : ''}><i style="background:${META[k].color}"></i>${esc(META[k].name)}<small>${esc(META[k].code)}</small></button>`).join('') : ''; }).join('');
  el.innerHTML = (SNAP ? '' : '<input class="pop-search" placeholder="搜任意代码或名称：AAPL、腾讯、0700.HK、ETH-USD" autocomplete="off"><div class="pop-res"></div>') + `<div class="pop-groups">${groups()}</div>`;
  el.hidden = false;
  const inp = $('.pop-search', el), res = $('.pop-res', el); let list = [];
  if (inp) {
    inp.focus();
    inp.oninput = () => {
      clearTimeout(inp.t); const q = inp.value.trim(); if (!q) { res.innerHTML = ''; return; }
      inp.t = setTimeout(async () => {
        res.innerHTML = '<small>查找中…</small>';
        try { list = await (await fetch('/api/lookup?q=' + encodeURIComponent(q))).json(); } catch { list = []; }
        if (inp.value.trim() !== q) return;
        res.innerHTML = '<h6>搜索结果</h6>' + (list.length ? list.map((o, i) => `<button data-i="${i}" ${o.sym ? '' : 'disabled'}><i style="background:${DIMC}"></i>${esc(o.name)}<small>${esc(o.sym || '场外基金 · 无行情')} · ${esc(o.exch || '')}</small></button>`).join('')
          : '<small>没找到。可以直接输入交易代码后回车，例如 VTI、0700.HK。</small>');
      }, 280);
    };
    inp.onkeydown = (e) => { if (e.key === 'Enter' && /^[A-Za-z0-9.^=\-]{1,24}$/.test(inp.value.trim())) { el.hidden = true; pick(addCustom({ sym: inp.value.trim() })); } };
  }
  el.onclick = (e) => {
    e.stopPropagation();
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    el.hidden = true;
    if (b.dataset.i !== undefined) pick(addCustom(list[+b.dataset.i])); else pick(b.dataset.k);
  };
}
function fromBook() {
  if (!L || !L.mine) return toast('先在顶部「演示账本 ▾」里导入你的资产截图');
  const V = valuation(), mv = {}; let skip = 0;
  for (const r of V.rows) {
    const h = META[r.k].h; if (!(r.mv > 0)) continue;
    const k = aliasOf(h.sym) || (h.sym ? addCustom({ sym: h.sym, name: h.name, ccy: h.ccy }) : null);
    if (!k) { skip++; continue; }
    mv[k] = (mv[k] || 0) + r.mv;
  }
  if (L.cash > 0) mv.cash = L.cash;
  const tot = Object.values(mv).reduce((a, b) => a + b, 0); if (!tot) return toast('没有可带入的持仓');
  const ks = Object.keys(mv).sort((a, b) => mv[b] - mv[a]), w = Object.fromEntries(ks.map((k) => [k, Math.round(mv[k] / tot * 100)]));
  w[ks[0]] += 100 - ks.reduce((a, k) => a + w[k], 0);
  LB.assets = ks.filter((k) => w[k] > 0); LB.weights = Object.fromEntries(LB.assets.map((k) => [k, w[k]])); LB.locks = {};
  LB.init = Math.round(tot * (LB.ccy === 'CNY' ? VAL.fx : 1) / 100) * 100;
  $('#cfg-init').value = LB.init;
  labWeightsUI(); labSchedule();
  toast(`已带入 ${LB.assets.length} 项（按当前市值）${skip ? `，${skip} 项手动估值的没有行情，未计入` : ''}`);
}
function cfgHero() {
  $('#s-tag').textContent = '配置回测 · 真实历史价格模拟';
  if (!LC) { $('#s-head').textContent = '计算中…'; $('#s-count').textContent = ''; $('#s-sub').textContent = ''; return; }
  const A = LC.out[0].a;
  roll($('#s-head'), money(A.endV));
  const c = $('#s-count'); c.textContent = `年化 ${pct(A.ann, 1)}`; c.className = 'tag ' + tagCls(A.ann);
  $('#s-sub').textContent = `${LC.dates[0]} 起投入 ${kmoney(A.I)} · 最大回撤 ${pct(A.mdd, 1)}${FC ? ` · ${LB.horizon} 年后中性 ${kmoney(FC.q[2][LB.horizon * 12])}` : ''}`;
}
function initLab() {
  if (labReady) return; labReady = true;
  labChart = chart($('#lab-ret'), ZOOM); labDD = chart($('#lab-dd'), ZOOM);
  const sync = (x, y) => x.timeScale().subscribeVisibleLogicalRangeChange((r) => { if (labSync || !r) return; labSync = true; y.timeScale().setVisibleLogicalRange(r); labSync = false; });
  sync(labChart, labDD); sync(labDD, labChart);
  const cross = (src, dst, dmap, key) => src.subscribeCrosshairMove((p) => {
    const i = p.time && LC ? LC.idx.get(p.time) : undefined; labLegend(i);
    if (labSync) return; labSync = true;
    const pt = i !== undefined && (key === 'dd' ? LC.out[0].a.c.dd : LC.out[0].a.c[LB.ret])[i];
    pt && isNum(pt.value) && dmap.pf ? dst.setCrosshairPosition(pt.value, p.time, dmap.pf) : dst.clearCrosshairPosition(); labSync = false;
  });
  cross(labChart, labDD, labDD_, 'dd'); cross(labDD, labChart, labSer, 'ret');
  zoomUI($('#lab-zoom'), [labChart, labDD], $('#lab-ret'));
  wheelGuard($('#lab-dd')); $('#lab-dd').addEventListener('dblclick', () => { labChart.timeScale().fitContent(); labDD.timeScale().fitContent(); });
  seg($('#lab-range'), LRANGES.map(([a, b]) => [a, b]), LB.range, (v) => { LB.range = v; labSchedule(); });
  seg($('#lab-rebal'), [['hold', '不调'], ['month', '每月'], ['quarter', '每季'], ['year', '每年']], LB.rebal, (v) => { LB.rebal = v; labSchedule(); });
  seg($('#lab-band'), [['0', '不设'], ['5', '偏离 5%'], ['10', '偏离 10%']], String(LB.band), (v) => { LB.band = +v; labSchedule(); });
  seg($('#lab-alloc'), [['target', '按比例买'], ['under', '先补低配']], LB.alloc, (v) => { LB.alloc = v; labSchedule(); });
  seg($('#lab-ccy'), [['USD', '美元'], ['CNY', '人民币']], LB.ccy, (v) => {
    const r = VAL.fx || 7.1, f = v === LB.ccy ? 1 : v === 'CNY' ? r : 1 / r;
    LB.init = Math.round((+LB.init || 0) * f / 100) * 100; LB.month = Math.round((+LB.month || 0) * f / 10) * 10; LB.ccy = v;
    $('#cfg-init').value = LB.init; $('#cfg-month').value = LB.month; labSchedule();
  });
  seg($('#lab-fee'), [['0', '0'], ['0.1', '0.1%'], ['0.3', '0.3%']], String(LB.fee), (v) => { LB.fee = +v; labSchedule(); });
  seg($('#lab-retmode'), [['cum', '累计收益'], ['annual', '年化'], ['roll', '滚动 1 年'], ['val', '账户市值']], LB.ret, (v) => { LB.ret = v; save(); labDraw(); });
  $('#cfg-init').value = LB.init; $('#cfg-month').value = LB.month;
  const onMoney = (e) => { const v = Math.max(0, +e.target.value || 0); LB[e.target.id === 'cfg-init' ? 'init' : 'month'] = v; labSchedule(); };
  $('#cfg-init').oninput = onMoney; $('#cfg-month').oninput = onMoney;
  $('#cfg-from-book').hidden = !(L && L.mine);
  $('#cfg-from-book').onclick = fromBook;
  const wbox = $('#lab-weights');
  wbox.addEventListener('input', (e) => {
    const row = e.target.closest('.w-row'); if (!row || e.target.value === '') return;
    setWeight(row.dataset.k, +e.target.value);
  });
  // ± 按一下 1%，按住先慢后快地连发
  let held = null;
  const stopHold = () => { clearTimeout(held); held = null; };
  wbox.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.rc-step'); if (!b || b.disabled || e.button > 0) return;
    e.preventDefault(); const k = b.closest('.w-row').dataset.k, d = +b.dataset.d; let n = 0;
    const go = () => { const before = LB.weights[k]; setWeight(k, before + d); if (LB.weights[k] === before) return stopHold(); n++; held = setTimeout(go, n < 3 ? 360 : n < 10 ? 110 : 45); };
    go(); window.addEventListener('pointerup', stopHold, { once: true }); b.addEventListener('pointerleave', stopHold, { once: true });
  });
  wbox.addEventListener('click', (e) => { const b = e.target.closest('.rc-step'); if (b && e.detail === 0) setWeight(b.closest('.w-row').dataset.k, LB.weights[b.closest('.w-row').dataset.k] + +b.dataset.d); });
  wbox.addEventListener('pointerover', (e) => { const r = e.target.closest('.w-row'); if (r && r.dataset.k !== meterHot) drawMeter(r.dataset.k); });
  wbox.addEventListener('pointerleave', () => drawMeter(null));
  $('#lab-meter').addEventListener('pointerover', (e) => { const x = e.target.closest('span[data-k]'); if (x && x.dataset.k !== meterHot) drawMeter(x.dataset.k); });
  $('#lab-meter').addEventListener('pointerleave', () => drawMeter(null));
  wbox.addEventListener('click', (e) => {
    const row = e.target.closest('.w-row'); if (!row) return; const k = row.dataset.k;
    if (e.target.closest('.lock')) { LB.locks[k] = !LB.locks[k]; labWeightsUI(); save(); }
    if (e.target.closest('.del') && LB.assets.length > 1) {
      const wv = LB.weights[k]; LB.assets = LB.assets.filter((x) => x !== k); delete LB.weights[k]; delete LB.locks[k];
      const tgt = LB.assets.find((x) => !LB.locks[x]) || LB.assets[0]; LB.locks[tgt] = false; normalize(LB.weights, LB.assets, LB.locks, tgt, LB.weights[tgt] + wv);
      labWeightsUI(); labSchedule();
    }
  });
  initPresets();
  $('#lab-presets').onclick = (e) => { const b = e.target.closest('button'); if (!b || b.dataset.i === '-1') return; const w = LAB_PRESETS[+b.dataset.i][1]; LB.assets = Object.keys(w); LB.weights = { ...w }; LB.locks = {}; labWeightsUI(); labSchedule(); };
  $('#lab-add').onclick = (e) => { e.stopPropagation(); popList($('#lab-add-pop'), (k) => { if (LB.assets.includes(k)) return; LB.assets.push(k); LB.weights[k] = 0; labWeightsUI(); labSchedule(); toast(`已添加${META[k].name}，拖动滑块分配占比`); }, (k) => LB.assets.includes(k)); };
  $('#lab-add-bench').onclick = (e) => { e.stopPropagation(); popList($('#lab-bench-pop'), (k) => { if (!LB.benches.includes(k)) LB.benches.push(k); labSchedule(); }, (k) => LB.benches.includes(k) || k === 'cash'); };
  $('#lab-bench').onclick = (e) => { const c = e.target.closest('.chip[data-id]'); if (c && e.target.closest('button')) { LB.benches = LB.benches.filter((b) => b !== c.dataset.id); labSchedule(); } };
  document.addEventListener('click', (e) => { if (!e.target.closest('.pop')) $$('.pop').forEach((p) => (p.hidden = true)); });
  labWeightsUI(); labSchedule();
}

/* ================================================================ 路由与启动 */
const rendered = {};
const primaryLinks = $$('.nav a[data-tab]');
if (SNAP) primaryLinks.find(a => a.dataset.tab === 'peers').hidden = true;
const activeTab = () => primaryLinks.find(a => !a.hidden && '#' + a.dataset.tab === location.hash.split('/')[0])?.dataset.tab || 'today';
let peerWorkspace;
/** 竞品页用的「观仓推荐配比」月末净值：2019-12 起按推荐配比和报告规则回测 */
async function peerOurs() {
  try { await prEnsure(); } catch { return null; }
  const i0 = MO.cal.findIndex((d) => d.slice(0, 7) === '2019-12'); if (i0 < 0) return null;
  const r = prSim(i0, MO.done, bestOpt()), m = {};
  r.dates.forEach((d, i) => { m[d.slice(0, 7)] = r.nav[i]; });
  return { m, ccy: LB.ccy, w: RK_BEST_W };
}
async function mountPeerWorkspace() {
  if (!('GC_PEER_OURS' in window)) window.GC_PEER_OURS = await peerOurs();
  if (!window.GuancangPeers) {
    const script = document.createElement('script');
    script.src = '竞品研究/观仓研究模块.js?v=7';
    try {
      await new Promise((resolve, reject) => {
        script.onload = resolve;
        script.onerror = () => reject(new Error('无法载入竞品分析脚本'));
        document.head.append(script);
      });
    } finally {
      script.remove();
    }
  }
  return window.GuancangPeers.mountPeers($('#peer-workspace'));
}
async function showPeers() {
  const status = $('#peer-status');
  try {
    peerWorkspace ??= mountPeerWorkspace();
    const view = await peerWorkspace;
    status.hidden = true;
    if (activeTab() === 'peers') view.route(location.hash);
  } catch (error) {
    console.error(error);
    peerWorkspace = null;
    status.hidden = false;
    status.innerHTML = '研究数据未能载入。 <button class="link">重试</button>　<a href="竞品研究/投资者收益与持仓.html">打开原报告 ↗</a>';
    status.querySelector('button').onclick = showPeers;
  }
}
function route() {
  const tab = activeTab();
  primaryLinks.forEach((a) => {
    const active = a.dataset.tab === tab;
    a.classList.toggle('on', active);
    a.setAttribute('aria-current', active ? 'page' : 'false');
    $('#v-' + a.dataset.tab).hidden = !active;
  });
  if (route.last !== tab) { window.scrollTo(0, 0); route.last = tab; }
  if (tab === 'peers') {
    showPeers();
    return;
  }
  if (!L) return;
  if (tab === 'today') renderToday();
  if (tab === 'hold') renderHold();
  if (tab === 'strat') renderStrat();
  rendered[tab] = true;
}
async function boot() {
  try {
    const keys = ['btc', 'sp', 'gold', 'csi500', 'eth', 'usdcny'];
    (await Promise.all(keys.map(loadSeries))).forEach((s) => (DATA[s.key] = s));
  } catch {
    $('#t-pnl').textContent = '暂无数据';
    $('#t-title').textContent = '行情服务未连接：请双击「启动观仓.command」打开';
    return;
  }
  if (IS_MINE) await loadMine();
  await refreshQuotes();
  try { if (IS_MINE) buildMyLedger(); else buildLedger(); } catch (e) { console.error(e); toast('我的账本读取失败，先显示演示账本'); MY = []; buildLedger(); }
  recordSnap();
  route();
  if (!SNAP) setInterval(async () => {
    await refreshQuotes();
    const tab = activeTab();
    if (tab === 'today') renderToday(); else if (tab === 'hold') renderHold(); else if (tab === 'strat' && S.smode === 'ps') renderSignal();
  }, 15000);
}
$('#h-edit').onclick = () => { editing = !editing; renderEditor(); };
$('#sh-close').onclick = () => $('#sheet').close();
$('#sheet').addEventListener('click', (e) => { if (e.target === $('#sheet')) $('#sheet').close(); });
$('#open-method').onclick = () => $('#method').showModal();
if (SNAP) {
  $('#demo-tag').textContent = '数据快照 · ' + SNAP.at.slice(5);
  $('#demo-tag').title = '行情停在导出时刻（北京 ' + SNAP.at + '），不会刷新；账本为合成数据';
  $('#set-feed').textContent = '快照 · 北京 ' + SNAP.at;
}
// 顶栏：日期、滚动态
{ const t = bjToday(); $('#top-date').textContent = `${+t.slice(5, 7)} 月 ${+t.slice(8)} 日`; }
const onScroll = () => $('#top').classList.toggle('scrolled', window.scrollY > 8);
window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
// 主题：浅色 / 深色 / 跟随系统
const setTheme = (v) => { S.theme = v; save(); location.reload(); };
$('#theme-btn').onclick = () => setTheme(DARK ? 'light' : 'dark');
if ((S.theme || 'system') === 'system' && window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => location.reload());
// 设置
$('#open-settings').onclick = () => {
  seg($('#set-theme'), [['light', '浅色'], ['dark', '深色'], ['system', '跟随系统']], S.theme || 'system', setTheme);
  $('#settings').showModal();
};
$('#settings-close').onclick = () => $('#settings').close();
$('#set-method').onclick = () => { $('#settings').close(); $('#method').showModal(); };
$('#set-reset').onclick = () => { const th = S.theme; for (const k of Object.keys(S)) delete S[k]; if (th) S.theme = th; save(); location.reload(); };
for (const id of ['#settings', '#method']) $(id).addEventListener('click', (e) => { if (e.target === $(id)) $(id).close(); });
// 策略页快捷入口
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]'); if (!b) return;
  if (b.tagName === 'A') e.preventDefault();
  const g = b.dataset.go;
  if (g === 'method') return $('#method').showModal();
  if (g === 'cfg') { S.smode = 'cfg'; save(); renderStrat(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const el = $('#' + (g === 'perf' ? 'perf' : g)); if (!el) return;
  if (el.tagName === 'DETAILS') el.open = true;
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
});
$('#h-wfold').addEventListener('toggle', (e) => { if (e.target.open && L) renderWeights(); });
$('#method-close').onclick = () => $('#method').close();
initBook();
/* 网页布局：宽屏把手机式的折叠行默认展开；顶栏高度写进 CSS 变量供吸顶导航用；页内导航随滚动高亮 */
const WIDE = window.matchMedia('(min-width: 900px)');
const applyWide = () => { document.documentElement.classList.toggle('wide', WIDE.matches); if (WIDE.matches) $$('details.row-fold, details.fold').forEach((d) => { if (!d.dataset.user) d.open = true; }); };
$$('details.row-fold, details.fold').forEach((d) => d.querySelector('summary').addEventListener('click', () => (d.dataset.user = '1')));
WIDE.addEventListener('change', applyWide); applyWide();
const topH = () => document.documentElement.style.setProperty('--top-h', $('#top').offsetHeight + 'px');
new ResizeObserver(topH).observe($('#top')); topH();
{
  const links = $$('#s-subnav a'), seen = new Map();
  const io = new IntersectionObserver((es) => {
    es.forEach((e) => seen.set(e.target.id, e.isIntersecting ? e.boundingClientRect.top : null));
    const cur = links.map((a) => [a.dataset.go, seen.get(a.dataset.go)]).filter(([, y]) => y !== null && y !== undefined).sort((a, b) => a[1] - b[1])[0];
    if (cur) links.forEach((a) => a.classList.toggle('on', a.dataset.go === cur[0]));
  }, { rootMargin: '-120px 0px -55% 0px' });
  links.forEach((a) => { const el = $('#' + a.dataset.go); if (el) io.observe(el); });
}
window.addEventListener('hashchange', route);
route();
boot();
})();
