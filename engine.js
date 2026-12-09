// Prices advance on their own market calendars. Trades occur only on joint trading dates.
const Research = (() => {
  const ids = ['btc', 'gold', 'csi', 'sp'];
  const day = 86400000;
  const years = 365.2425;
  const time = date => Date.parse(date + 'T00:00:00Z');
  function align(data) {
    const all = Object.keys(data);
    const maps = Object.fromEntries(all.map(id => [id, new Map(data[id].rows)]));
    const start = all.map(id => data[id].rows[0][0]).sort().at(-1);
    const end = all.map(id => data[id].rows.at(-1)[0]).sort()[0];
    const dates = [...new Set(all.flatMap(id => data[id].rows.map(r => r[0])))].sort();
    const last = {};
    return dates.filter(date => date <= end).flatMap(date => {
      for (const id of all) if (maps[id].has(date)) last[id] = maps[id].get(date);
      return date < start ? [] : [{date, prices: {...last}, joint: ids.every(id => maps[id].has(date))}];
    });
  }
  function calc(rows, weights, frequency) {
    const base = rows[0].prices;
    let lots = ids.map((id,i) => weights[i] / 100 / base[id]);
    const peaks = {};
    let group;
    return rows.map(({date, prices, joint}) => {
      const nav = lots.reduce((s, qty, i) => s + qty * prices[ids[i]], 0);
      const period = frequency === 'quarter' ? date.slice(0,4) + '-' + Math.ceil(+date.slice(5,7) / 3) : date.slice(0,7);
      if (group === undefined) group = period;
      if (joint && frequency !== 'hold' && group !== period) {
        lots = ids.map((id,i) => nav * weights[i] / 100 / prices[id]);
        group = period;
      }
      const value = {strategy:nav}, dd = {};
      for (const id in base) value[id] = prices[id] / base[id];
      for (const id in value) {
        peaks[id] = Math.max(peaks[id] || 0, value[id]);
        dd[id] = (value[id] / peaks[id] - 1) * 100;
      }
      return {date, value, dd};
    });
  }
  function run(history, weights, frequency, period) {
    const end = new Date(time(history.at(-1).date));
    const start = new Date(end);
    start.setUTCFullYear(start.getUTCFullYear() - Number(period));
    const from = history.findIndex(r => (period === 'all' || time(r.date) >= start.getTime()) && r.joint);
    const points = calc(history.slice(from), weights, frequency);
    const origin = time(points[0].date);
    for (const point of points) {
      const days = (time(point.date) - origin) / day;
      point.annual = {};
      if (days >= 30) {
        for (const id in point.value) point.annual[id] = (point.value[id] ** (years/days) - 1) * 100;
      }
    }
    const nav = points.at(-1).value.strategy;
    const elapsed = (time(points.at(-1).date)-time(points[0].date))/day;
    return {points, cumulative:(nav-1)*100, cagr:(nav**(years/elapsed)-1)*100, mdd:Math.min(...points.map(p=>p.dd.strategy))};
  }
  function distribute(weights, index, target, locks = []) {
    const reserved = weights.reduce((s,v,i)=>s+(locks[i]?v:0),0);
    const available = 100-reserved;
    const others = weights.filter((v,i)=>i!==index && !locks[i]).length;
    if (locks[index] || !others) return weights.slice();
    target = Math.max(0, Math.min(available, target));
    const rest = weights.map((v,i)=>i===index || locks[i]?0:v);
    const total = rest.reduce((s,n)=>s+n,0);
    const raw = rest.map((n,i)=>locks[i]?weights[i]:i===index?0:(available-target)*(total?n/total:1/others));
    const result = raw.map(Math.floor);
    const priority = raw.map((v,i)=>({i,f:v-result[i]})).filter(x=>x.i!==index && !locks[x.i]).sort((a,b)=>b.f-a.f);
    const remainder = 100-target-result.reduce((s,n)=>s+n,0);
    for(let n=0;n<remainder;n++) result[priority[n].i]++;
    result[index]=target;
    return result;
  }
  return {ids,align,run,distribute};
})();
