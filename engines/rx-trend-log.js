/** V33 EX8: persist only the last measured band per unit and round. */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.620.0';
  const cap = 200;
  const known = ['ok', 'watch', 'alarm'];
  function ledger() { return (WA.store.get() || {}).rxTrendLog || { items: {}, _stats: { calls: 0 } }; }
  function units() { return (WA.rxCraftBrief || {}).UNITS || []; }
  function keys(items) { return Object.keys(items).sort(function (a, b) { return Number(a) - Number(b); }); }

  function tick() {
    // Injection measures the previous reply before the after chain advances evolution.
    // Ignore untagged UI inspections and readings from older rounds.
    const r = WA.evolution.roundOf() - 1;
    if (!Number.isSafeInteger(r) || r < 0) return { ok: true, changed: false };
    const chatId = WA.store.chatId();
    const bands = {};
    units().forEach(function (ns) {
      const unit = WA[ns];
      const ring = unit && unit.view().ring || [];
      for (let i = ring.length - 1; i >= 0; i--) {
        if (ring[i].round !== r || ring[i].chatId !== chatId) continue;
        if (known.includes(ring[i].band)) bands[ns] = ring[i].band;
        break;
      }
    });
    const prior = ledger().items[r];
    // A repeated after hook may have fewer live samples; never erase a saved reading.
    Object.assign(bands, Object.fromEntries(Object.entries(prior || {}).filter(([ns]) => !(ns in bands))));
    if (prior && Object.keys(bands).length === Object.keys(prior).length && Object.keys(bands).every(k => bands[k] === prior[k])) return { ok: true, changed: false };
    const tx = WA.store.transact(function (d) {
      const log = d.rxTrendLog;
      log.items[r] = bands;
      log._stats.calls = Math.min(Number.MAX_SAFE_INTEGER, (log._stats.calls || 0) + 1);
      const ev = WA.evict.object(log.items, 'rxTrendLog.items', keys(log.items));
      if (!ev.ok) throw new Error(ev.reason);
      return true;
    }, 'rxTrendLog:tick');
    return { ok: tx.ok === true, changed: tx.ok === true };
  }
  function view() {
    const items = ledger().items;
    return { ok: true, rows: keys(items).filter(function (r) { return Number.isSafeInteger(Number(r)) && Number(r) >= 0 && items[r]; }).map(function (r) {
      const bands = {}, row = { round: Number(r), ok: 0, watch: 0, alarm: 0, bands: bands };
      units().forEach(function (ns) {
        const band = items[r][ns];
        if (known.includes(band)) { bands[ns] = band; row[band]++; }
      });
      row.measured = Object.keys(bands).length;
      row.missing = units().length - row.measured;
      return row;
    }) };
  }
  WA.rxTrendLog = { view: view, stat: function () {
    const log = ledger();
    return { ok: true, cap: cap, rounds: Object.keys(log.items).length, calls: log._stats.calls };
  } };
  WA.workflow.register({ id: 'rxTrendLog.tick', chain: 'after', order: 33, critical: false, label: '文风·存档趋势', async run() { return tick(); } });
  if (WA.registerModule) WA.registerModule('engines/rx-trend-log.js', { kind: 'engine', ver: VERSION });
})();
