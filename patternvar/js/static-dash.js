/* static-dash.js — a minimal stand-in for the dashboard runtime, so the
 * charts run on any static host. It loads the CSVs listed in DATASETS from
 * data/, and gives charts.js the small API it uses:
 *   dash.data(id) -> {status, data}     dash.calc(id, {inputs, fn})
 *   dash.draw(name, fn)                 dash.params() / setParams / resetParams
 *   dash.onData(fn)  dash.colors        dash.setLink / dash.refresh (no-ops)
 * Each drawing re-runs when data arrives, a parameter changes or the page
 * width changes. Empty CSV cells become null, as in the dashboard. */
(function () {
  'use strict';
  var DATASETS = {
    rtb: 'ratio_to_best.csv', cactus: 'cactus.csv', blocks: 'blocks.csv', cmp: 'compare_p13.csv',
    pairs: 'pairs.csv', status: 'status.csv', msize: 'model_size.csv', abl: 'ablation_summary.csv',
    ctr: 'counters_ab2.csv', inst: 'instances.csv', concept: 'concept_incumbents.csv',
    parity: 'parity.csv', prov: 'provenance.csv', ablinst: 'ablation.csv'
  };
  var DATA_DIR = 'data/';
  var store = {}, calcs = {}, draws = [], onData = [], params = {}, queued = false, started = false;

  function schedule() {
    if (!started || queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; runAll(); });
  }

  function load(id) {
    if (store[id]) return;
    store[id] = {status: 'loading', data: []};
    fetch(DATA_DIR + DATASETS[id], {cache: 'no-cache'})
      .then(function (r) { if (!r.ok) throw new Error(r.status + ' ' + r.statusText); return r.text(); })
      .then(function (text) {
        var rows = d3.csvParse(text, function (r) {
          for (var k in r) if (r[k] === '') r[k] = null;
          return r;
        });
        store[id] = {status: 'ok', data: rows, columns: rows.columns};
        for (var c in calcs) calcs[c].cache = undefined;
        schedule();
      })
      .catch(function (e) {
        console.error('Could not load ' + DATASETS[id] + ':', e);
        store[id] = {status: 'error', data: [], message: String(e)};
        schedule();
      });
  }

  function runAll() {
    onData.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
    draws.forEach(function (d) {
      document.querySelectorAll('[data-draw="' + d[0] + '"]').forEach(function (el) {
        if (el.closest('[hidden]')) return;
        try { d[1](el); } catch (e) { console.error('drawing "' + d[0] + '" failed:', e); }
      });
    });
  }

  var dash = {
    colors: ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)',
             'var(--series-5)', 'var(--series-6)', 'var(--series-7)', 'var(--series-8)'],
    data: function (id) {
      var c = calcs[id];
      if (c) {
        var ins = c.inputs.map(function (i) { return dash.data(i); });
        if (ins.some(function (s) { return s.status === 'loading'; })) return {status: 'loading', data: null};
        if (ins.some(function (s) { return s.status !== 'ok'; })) return {status: 'error', data: null};
        if (c.cache === undefined) c.cache = c.fn.apply(null, ins.map(function (s) { return s.data; }));
        return {status: 'ok', data: c.cache};
      }
      if (!DATASETS[id]) return {status: 'missing', data: []};
      load(id);
      return store[id];
    },
    calc: function (id, o) { calcs[id] = {inputs: o.inputs, fn: o.fn}; },
    loader: function () {},
    draw: function (name, fn) { draws.push([name, typeof fn === 'function' ? fn : (fn.update || function () {})]); },
    onData: function (fn) { onData.push(fn); },
    params: function () { return Object.assign({}, params); },
    setParams: function (p) {
      for (var k in p) { if (p[k] === null || p[k] === undefined) delete params[k]; else params[k] = p[k]; }
      schedule();
    },
    resetParams: function () { params = {}; schedule(); },
    refresh: function () {},
    setLink: function () {}
  };
  window.dash = dash;

  document.addEventListener('DOMContentLoaded', function () {
    started = true;
    runAll();
    var lastW = document.documentElement.clientWidth;
    window.addEventListener('resize', function () {
      var w = document.documentElement.clientWidth;
      if (w !== lastW) { lastW = w; schedule(); }
    });
    window.addEventListener('beforeprint', runAll);
    fetch(DATA_DIR + 'meta.json', {cache: 'no-cache'}).then(function (r) { return r.ok ? r.json() : null; }).then(function (m) {
      if (!m) return;
      document.querySelectorAll('[data-meta]').forEach(function (el) {
        var v = m[el.getAttribute('data-meta')];
        if (v != null) el.textContent = v;
      });
    }).catch(function () {});
  });
})();
