// Browser regression for the dashboard (optional Playwright + Chrome).
// GC_URL=http://127.0.0.1:8765/ node scripts/peer_study/check_dashboard.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { data, cases } = require('./frozen/study.json');
const base = (process.env.GC_URL || 'http://127.0.0.1:8765/').split('#')[0];

function expected(points, from) {
  const period = points.filter(([date]) => date >= from);
  let peak = 0, worst = 0;
  for (const [, gain] of period) {
    peak = Math.max(peak, 1 + gain);
    worst = Math.min(worst, (1 + gain) / peak - 1);
  }
  const gain = (1 + period.at(-1)[1]) / (1 + period[0][1]) - 1;
  return [gain, worst].map(n => (100 * n).toFixed(1));
}

async function check(browser) {
  const errors = [];
  const open = async options => {
    const p = await browser.newPage(options);
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(base + '#peers', {waitUntil: 'domcontentloaded'});
    await p.locator('.perf-from').waitFor();
    return p;
  };
  const page = await open({viewport: {width: 1360, height: 990}});
  const get = selector => page.locator(selector);
  const starts = await get('[data-from]').all();
  assert.equal(starts.length, 5);
  for (const button of starts) {
    await button.click();
    const from = await button.getAttribute('data-from');
    const values = await get('#leg label').evaluateAll(rows => rows.map(row => [
      row.querySelector('input').dataset.series,
      ...['.series-gain', '.series-loss'].map(s =>
        parseFloat(row.querySelector(s).textContent.replace('−','-')).toFixed(1))
    ]));
    for (const [key, gain, loss] of values) {
      if (key === 'gc') continue; // Calculated at runtime from the local currency setting.
      assert.deepEqual([gain, loss], expected(data.series[key].pts, from), from + ' ' + key);
    }
    assert.equal(await get('#eventkey button').count(), data.events.filter(e => e[0] >= from).length);
  }
  const summary = await get('.perf-summary').innerText();
  const plot = get('.lw-ret');
  for (const x of [100, 250, 400]) {
    await plot.hover({position:{x, y:110}});
    await get('#performance-figure .lw-tip').waitFor();
    assert.equal(await get('.perf-summary').innerText(), summary);
  }
  await plot.focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  assert.match(await get('#performance-figure .lw-tip').innerText(), /2025 年 1 月/);
  await page.keyboard.press('Escape');
  assert(await get('#performance-figure .lw-tip').isHidden());

  await get('#peer-nav [data-panel=learn]').click();
  await get('.case-library').waitFor();
  for (const c of cases) {
    await get('.case-library a[href$="/' + c.key + '"]').click();
    const row = get('.timeline button').first();
    await row.hover();
    const guide = get('.case-guide').first();
    await guide.waitFor();
    const x = await guide.evaluate(n => n.getBoundingClientRect().left - n.parentElement.getBoundingClientRect().left);
    await get('.case-lw .lw').first().hover({position:{x, y:100}});
    await get('.timeline .in-month').first().waitFor();
    assert.match(await get('.case-lw .lw-tip').innerText(), /E1/);
    await get('#cases .study-back').click();
  }

  const phone = await open({viewport:{width:375, height:812}, hasTouch:true, isMobile:true, reducedMotion:'reduce'});
  const tip = phone.locator('#performance-figure .tap-readout');
  await phone.locator('.lw-ret').tap({position:{x:110, y:90}});
  await tip.waitFor();
  const date = await tip.locator('.tt-h').textContent();
  await phone.locator('.lw-dd').tap({position:{x:55, y:65}});
  assert.notEqual(await tip.locator('.tt-h').textContent(), date);
  await tip.locator('.tip-close').tap();
  assert(await tip.isHidden());
  for (const name of ['profile','learn','sources','perf']) {
    await phone.locator('#peer-nav [data-panel=' + name + ']').tap();
    await phone.locator('#peer-workspace #' + name).waitFor();
    assert(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  assert.deepEqual(errors, []);
  console.log('Verified interval returns, drawdowns, hover, timeline, keyboard and touch interactions.');
}

(async () => {
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  try { await check(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
