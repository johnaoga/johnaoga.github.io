/* charts.js — every chart of the page. Runs on static-dash.js and d3 v7. */
(() => {
  const U = window.PMU = {};
  U.num = (v) => (v === null || v === undefined || v === '') ? NaN : +v;
  U.AP = ['PV', 'NV', 'STD', 'OscaR', 'External'];
  U.col = (a) => { const i = U.AP.indexOf(a); return dash.colors[(i < 0 ? U.AP.length : i) % dash.colors.length]; };
  U.DASH = ['', '6 3', '2 3', '9 3 2 3', '1 3', '12 4', '4 2 1 2', '14 3 3 3'];
  U.TL = 600; // time limit in seconds
  U.styles = (rows) => {
    const m = new Map();
    for (const [ap, rs] of d3.group(rows, (r) => r.approach)) {
      [...new Set(rs.map((r) => r.arm))].sort().forEach((a, i) => m.set(a, {color: U.col(ap), dash: U.DASH[i % U.DASH.length], ap}));
    }
    return m;
  };
  U.block = () => dash.params().block || 'A1.2';
  U.pick = (list, p) => (list.includes(p) ? p : list[0]);
  U.msg = (el, text) => { const p = document.createElement('p'); p.className = 'pm-msg'; p.textContent = text; el.replaceChildren(p); };
  U.ready = (el, ids) => {
    const ss = ids.map((id) => dash.data(id).status);
    if (ss.includes('loading')) return false;
    el.classList.remove('dash-skeleton');
    if (ss.some((s) => s !== 'ok')) {
      U.msg(el, ss.some((s) => s === 'error' || s === 'missing') ? "This chart couldn't load its data." : 'Waiting for access to the data.');
      return false;
    }
    return true;
  };
  U.svg = (el, h, label) => {
    el.replaceChildren();
    const w = Math.max(260, el.clientWidth);
    const svg = d3.select(el).append('svg').attr('width', w).attr('height', h).attr('viewBox', `0 0 ${w} ${h}`)
      .attr('role', 'img').attr('aria-label', label);
    return {svg, w};
  };
  U.textW = (svg, labels) => {
    const t = svg.append('text').attr('class', 'pm-tick');
    let m = 0;
    for (const l of labels) { t.text(l); m = Math.max(m, t.node().getComputedTextLength()); }
    t.remove();
    return m;
  };
  U.fmt = d3.format('.3~g');
  U.fmtX = (v) => (isFinite(v) ? '×' + d3.format(v < 1 ? '.2~g' : '.3~g')(v) : '–');
  U.fmtP = (v) => (isFinite(v) ? (v < 0.001 ? d3.format('.1e')(v) : d3.format('.3~g')(v)) : '–');
  U.logTicks = (s) => {
    const [a, b] = s.domain(); const lo = Math.min(a, b), hi = Math.max(a, b);
    const out = [];
    for (let k = Math.floor(Math.log10(lo)); k <= Math.ceil(Math.log10(hi)); k++) { const v = 10 ** k; if (v >= lo * 0.999 && v <= hi * 1.001) out.push(v); }
    if (out.length >= 2) return out;
    return s.ticks(4);
  };
  U.symTicks = (max) => { const out = [0]; for (let v = 1; v <= max * 1.001; v *= 10) out.push(v); return out; };
  U.frame = (svg, w, h, o) => {
    const mk = (a) => (a.log ? d3.scaleLog() : a.sym ? d3.scaleSymlog() : d3.scaleLinear()).domain(a.domain);
    const x = mk(o.x), y = mk(o.y);
    const fx = o.x.fmt || d3.format('~g'), fy = o.y.fmt || d3.format('~g');
    const yt = o.y.ticks || (o.y.log ? U.logTicks(y) : y.ticks(5));
    const m = Object.assign({t: 10, r: 18, b: o.x.label ? 40 : 24}, o.m || {});
    m.l = Math.ceil(U.textW(svg, yt.map(fy))) + 12 + (o.y.label ? 18 : 0);
    x.range([m.l, w - m.r]); y.range([h - m.b, m.t]);
    let xt = o.x.ticks || (o.x.log ? U.logTicks(x) : x.ticks(Math.max(2, Math.floor((w - m.l - m.r) / 90))));
    svg.append('g').attr('class', 'pm-grid').selectAll('line').data(yt).join('line')
      .attr('x1', m.l).attr('x2', w - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d));
    svg.append('g').attr('class', 'pm-axis').attr('transform', `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(xt).tickFormat(fx).tickSizeOuter(0));
    svg.append('g').attr('class', 'pm-axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues(yt).tickFormat(fy).tickSizeOuter(0));
    if (o.x.label) svg.append('text').attr('class', 'pm-albl').attr('x', (m.l + w - m.r) / 2).attr('y', h - 4).attr('text-anchor', 'middle').text(o.x.label);
    if (o.y.label) svg.append('text').attr('class', 'pm-albl').attr('transform', `translate(11,${(m.t + h - m.b) / 2}) rotate(-90)`).attr('text-anchor', 'middle').text(o.y.label);
    return {x, y, m};
  };
  U.tip = (el) => {
    const d = document.createElement('div'); d.className = 'pm-tip'; d.hidden = true; el.appendChild(d);
    return {
      show(x, y, lines) {
        d.replaceChildren(...lines.map((l) => {
          const r = document.createElement('div');
          if (l.color) { const s = document.createElement('span'); s.className = 'pm-sw'; s.style.background = l.color; r.appendChild(s); }
          r.append(l.text);
          if (l.bold) r.style.fontWeight = '600';
          return r;
        }));
        d.hidden = false;
        const W = el.clientWidth, tw = d.offsetWidth;
        d.style.left = Math.max(0, Math.min(x + 14, W - tw)) + 'px';
        d.style.top = (y + 14) + 'px';
      },
      hide() { d.hidden = true; },
    };
  };
  U.legend = (el, items) => {
    const L = document.createElement('div'); L.className = 'pm-legend';
    for (const it of items) {
      const s = document.createElement('span'); s.className = 'pm-li';
      if (it.square) {
        const q = document.createElement('span'); q.className = 'pm-sw'; q.style.background = it.color; q.style.marginRight = '0'; s.appendChild(q);
      } else {
        const ns = 'http://www.w3.org/2000/svg';
        const sv = document.createElementNS(ns, 'svg'); sv.setAttribute('width', '24'); sv.setAttribute('height', '10'); sv.setAttribute('aria-hidden', 'true');
        const ln = document.createElementNS(ns, 'line');
        ln.setAttribute('x1', '1'); ln.setAttribute('x2', '23'); ln.setAttribute('y1', '5'); ln.setAttribute('y2', '5');
        ln.setAttribute('stroke-width', '2.5'); ln.style.stroke = it.color; if (it.dash) ln.setAttribute('stroke-dasharray', it.dash);
        sv.appendChild(ln); s.appendChild(sv);
      }
      s.append(it.label);
      L.appendChild(s);
    }
    el.appendChild(L);
  };
  // Horizontal interval chart on a log axis.
  U.forest = (el, items, o) => {
    const rowH = 24;
    const h = items.length * rowH + 44;
    const {svg, w} = U.svg(el, h, o.aria);
    items.forEach((it) => { if (!it.header && !it.pts) it.pts = [{est: it.est, lo: it.lo, hi: it.hi, old: it.old, color: it.color}]; });
    const vals = items.flatMap((i) => (i.pts || []).flatMap((p) => [p.lo, p.hi, p.est, p.old])).filter((v) => isFinite(v) && v > 0);
    const lo = Math.min(d3.min(vals) ?? 1, 1) / 1.25, hi = Math.max(d3.max(vals) ?? 1, 1) * 1.25;
    const lw = Math.ceil(U.textW(svg, items.filter((i) => !i.header).map((i) => i.label))) + 12;
    let rw = Math.ceil(U.textW(svg, items.map((i) => i.right || ''))) + 12;
    if (w - lw - rw < 180) rw = 0;
    const m = {l: lw, r: rw + 12, t: 4, b: 40};
    const x = d3.scaleLog().domain([lo, hi]).range([m.l, w - m.r]);
    const xt = U.logTicks(x);
    const yb = h - m.b;
    svg.append('g').attr('class', 'pm-grid').selectAll('line').data(xt).join('line').attr('x1', (d) => x(d)).attr('x2', (d) => x(d)).attr('y1', m.t).attr('y2', yb);
    svg.append('g').attr('class', 'pm-axis').attr('transform', `translate(0,${yb})`).call(d3.axisBottom(x).tickValues(xt).tickFormat(d3.format('~g')).tickSizeOuter(0));
    svg.append('text').attr('class', 'pm-albl').attr('x', (m.l + w - m.r) / 2).attr('y', h - 4).attr('text-anchor', 'middle').text(o.xLabel);
    if (o.band) svg.insert('rect', ':first-child').attr('x', x(0.95)).attr('width', x(1.05) - x(0.95)).attr('y', m.t).attr('height', yb - m.t).style('fill', 'var(--cds-chart-grid)').attr('opacity', 0.7);
    svg.append('line').attr('class', 'pm-ref').attr('x1', x(1)).attr('x2', x(1)).attr('y1', m.t).attr('y2', yb);
    const tip = U.tip(el);
    items.forEach((it, i) => {
      const cy = m.t + i * rowH + rowH / 2;
      const g = svg.append('g');
      if (it.header) {
        g.append('text').attr('class', 'pm-lbl').attr('x', 0).attr('y', cy + 3).attr('dy', '0.35em').style('font-weight', '600').text(it.label);
        return;
      }
      g.append('rect').attr('class', 'pm-rowhl').attr('x', 0).attr('y', cy - rowH / 2).attr('width', w).attr('height', rowH);
      g.append('text').attr('class', 'pm-lbl').attr('x', m.l - 10).attr('y', cy).attr('dy', '0.35em').attr('text-anchor', 'end').text(it.label);
      const n = it.pts.length;
      it.pts.forEach((p, j) => {
        const yy = cy + (n > 1 ? (j - (n - 1) / 2) * Math.min(5, 14 / (n - 1)) : 0);
        if (isFinite(p.lo) && isFinite(p.hi) && p.lo > 0) g.append('line').attr('x1', x(p.lo)).attr('x2', x(p.hi)).attr('y1', yy).attr('y2', yy).attr('stroke-width', n > 1 ? 1.5 : 2).style('stroke', p.color);
        if (isFinite(p.old) && p.old > 0) g.append('path').attr('d', d3.symbol(d3.symbolDiamond, 46)()).attr('transform', `translate(${x(p.old)},${yy})`).attr('fill', 'none').attr('stroke-width', 1.3).style('stroke', p.color);
        if (isFinite(p.est) && p.est > 0) {
          if (p.shape === 'square') g.append('rect').attr('x', x(p.est) - 4).attr('y', yy - 4).attr('width', 8).attr('height', 8).style('fill', 'none').attr('stroke-width', 1.4).style('stroke', p.color);
          else g.append('circle').attr('cx', x(p.est)).attr('cy', yy).attr('r', n > 1 ? 3.6 : 4.5).style('fill', p.hollow ? 'var(--color-panel)' : p.color).style('stroke', p.color).attr('stroke-width', 1.4);
        }
      });
      if (rw && it.right) g.append('text').attr('class', 'pm-val').attr('x', w - m.r + 10).attr('y', cy).attr('dy', '0.35em').text(it.right);
      if (it.tip) g.on('pointermove', (ev) => { const [px, py] = d3.pointer(ev, el); tip.show(px, py, it.tip); }).on('pointerleave', () => tip.hide());
    });
  };

  // Headline numbers, worked out from the provenance and parity files.
  dash.calc('kpi', {
    inputs: ['prov', 'parity'],
    title: 'Headline counts',
    description: 'Total and finished runs from provenance; share of instances whose arms all agree, from the parity verdicts.',
    fn: (provenance, parity) => {
      const runs = d3.sum(provenance, (r) => +r.runs);
      const done = d3.sum(provenance.filter((r) => String(r.done) === '1'), (r) => +r.runs);
      const ok = parity.filter((r) => r.verdict === 'ok').length;
      return [{
        runs, done,
        done_pct: runs ? Math.round(1000 * done / runs) / 10 : null,
        checks: parity.length,
        agree_pct: parity.length ? Math.round(1000 * ok / parity.length) / 10 : null,
        mismatches: parity.length - ok,
      }];
    },
  });
  dash.draw('kpi', (el) => {
    const k = dash.data('kpi');
    if (k.status !== 'loading') el.classList.remove('dash-skeleton');
    const r = k.status === 'ok' && k.data && k.data[0];
    const f = el.getAttribute('data-field');
    if (!r || r[f] === null || r[f] === undefined) { el.textContent = '—'; return; }
    el.textContent = f.endsWith('_pct') ? r[f].toFixed(1) + '%' : d3.format(',')(r[f]);
  });

  // Block picker
  dash.draw('blocksel', (sel) => {
    const d = dash.data('blocks');
    const list = d.status === 'ok' ? [...d3.rollup(d.data, (v) => v[0].block_desc, (r) => r.block)] : [];
    list.sort((a, b) => a[0].localeCompare(b[0], undefined, {numeric: true}));
    sel.replaceChildren(...list.map(([b, desc]) => new Option(desc ? `${b} · ${desc}` : b, b)));
    sel.value = U.block();
    sel.onchange = () => dash.setParams({block: sel.value});
  });
  dash.draw('blockdesc', (el) => {
    const d = dash.data('blocks');
    if (d.status !== 'ok') { el.textContent = ''; return; }
    const rows = d.data.filter((r) => r.block === U.block());
    const ref = rows.find((r) => String(r.ref_rank) === '0');
    el.textContent = rows.length ? `${new Set(rows.map((r) => r.arm)).size} arms · reference ${ref ? ref.ref : '–'} · ${d3.max(rows, (r) => U.num(r.n))} instances` : '';
  });

  // 1. Performance profile
  dash.draw('profile', (el) => {
    if (!U.ready(el, ['rtb'])) return;
    const rows = dash.data('rtb').data.filter((r) => r.block === U.block());
    if (!rows.length) return U.msg(el, 'This block has no per-instance times.');
    const st = U.styles(rows);
    let maxT = 1;
    const series = [...d3.group(rows, (r) => r.arm)].map(([arm, rs]) => {
      const t = rs.map((r) => U.num(r.ratio_to_best)).filter((v) => isFinite(v) && v > 0).sort(d3.ascending);
      if (t.length) maxT = Math.max(maxT, t[t.length - 1]);
      return {arm, n: rs.length, t, solved: t.length};
    }).sort((a, b) => b.solved - a.solved || a.arm.localeCompare(b.arm));
    maxT = Math.max(maxT * 1.3, 2);
    const h = 320;
    const {svg, w} = U.svg(el, h, `Performance profile for block ${U.block()}: share of instances solved within a factor of the best time, per arm.`);
    const {x, y, m} = U.frame(svg, w, h, {
      x: {log: true, domain: [1, maxT], label: 'τ: time ÷ fastest arm’s time (log)'},
      y: {domain: [0, 1], fmt: d3.format('.0%'), ticks: [0, 0.25, 0.5, 0.75, 1]},
    });
    const frac = (s, tau) => d3.bisectRight(s.t, tau) / s.n;
    for (const s of series) {
      const pts = [[1, frac(s, 1)]];
      s.t.forEach((v, i) => pts.push([v, (i + 1) / s.n]));
      pts.push([maxT, s.solved / s.n]);
      const sty = st.get(s.arm);
      svg.append('path').attr('d', d3.line().x((d) => x(d[0])).y((d) => y(d[1])).curve(d3.curveStepAfter)(pts))
        .attr('fill', 'none').style('stroke', sty.color).attr('stroke-width', 2).attr('stroke-dasharray', sty.dash);
    }
    const tip = U.tip(el);
    const vl = svg.append('line').attr('class', 'pm-hover').attr('y1', m.t).attr('y2', h - m.b).attr('visibility', 'hidden');
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', w - m.l - m.r).attr('height', h - m.t - m.b).attr('fill', 'transparent')
      .on('pointermove', (ev) => {
        const [px, py] = d3.pointer(ev, el); const tau = x.invert(px);
        vl.attr('x1', px).attr('x2', px).attr('visibility', 'visible');
        tip.show(px, py, [{text: `Within ×${U.fmt(tau)} of the best`, bold: true},
          ...series.map((s) => ({s, v: frac(s, tau)})).sort((a, b) => b.v - a.v).slice(0, 12)
            .map((o) => ({color: st.get(o.s.arm).color, text: `${o.s.arm}: ${d3.format('.0%')(o.v)}`}))]);
      })
      .on('pointerleave', () => { vl.attr('visibility', 'hidden'); tip.hide(); });
    U.legend(el, series.map((s) => ({label: `${s.arm} (${s.solved}/${s.n})`, ...st.get(s.arm)})));
  });

  // 2. Cactus plot
  dash.draw('cactus', (el) => {
    if (!U.ready(el, ['cactus'])) return;
    const rows = dash.data('cactus').data.filter((r) => r.block === U.block());
    if (!rows.length) return U.msg(el, 'No arm solved an instance in this block.');
    const st = U.styles(rows);
    const series = [...d3.group(rows, (r) => r.arm)].map(([arm, rs]) => ({
      arm, pts: rs.map((r) => [U.num(r.n_solved), U.num(r.time_s)]).filter((p) => isFinite(p[0]) && p[1] > 0).sort((a, b) => a[0] - b[0]),
    })).filter((s) => s.pts.length).sort((a, b) => b.pts.length - a.pts.length || a.arm.localeCompare(b.arm));
    const maxN = d3.max(series, (s) => s.pts[s.pts.length - 1][0]);
    const tmin = d3.min(series, (s) => d3.min(s.pts, (p) => p[1])), tmax = d3.max(series, (s) => d3.max(s.pts, (p) => p[1]));
    const h = 320;
    const {svg, w} = U.svg(el, h, `Cactus plot for block ${U.block()}: instances solved against time, per arm.`);
    const {x, y, m} = U.frame(svg, w, h, {
      x: {domain: [0, maxN], label: 'Instances solved'},
      y: {log: true, domain: [tmin / 1.5, tmax * 1.5], label: 'Time (s, log)'},
    });
    for (const s of series) {
      const sty = st.get(s.arm);
      svg.append('path').attr('d', d3.line().x((d) => x(d[0])).y((d) => y(d[1]))(s.pts))
        .attr('fill', 'none').style('stroke', sty.color).attr('stroke-width', 2).attr('stroke-dasharray', sty.dash);
    }
    const tip = U.tip(el);
    const vl = svg.append('line').attr('class', 'pm-hover').attr('y1', m.t).attr('y2', h - m.b).attr('visibility', 'hidden');
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', w - m.l - m.r).attr('height', h - m.t - m.b).attr('fill', 'transparent')
      .on('pointermove', (ev) => {
        const [px, py] = d3.pointer(ev, el); const n = Math.max(1, Math.round(x.invert(px)));
        vl.attr('x1', x(n)).attr('x2', x(n)).attr('visibility', 'visible');
        const lines = series.map((s) => ({s, p: s.pts.find((p) => p[0] === n)})).filter((o) => o.p).sort((a, b) => a.p[1] - b.p[1]).slice(0, 12)
          .map((o) => ({color: st.get(o.s.arm).color, text: `${o.s.arm}: ${U.fmt(o.p[1])} s`}));
        tip.show(px, py, [{text: `${n} instances solved`, bold: true}, ...(lines.length ? lines : [{text: 'No arm reaches this count'}])]);
      })
      .on('pointerleave', () => { vl.attr('visibility', 'hidden'); tip.hide(); });
    U.legend(el, series.map((s) => ({label: `${s.arm} (${s.pts.length})`, ...st.get(s.arm)})));
  });

  // 3. Speed-up forest
  dash.draw('forest', (el) => {
    if (!U.ready(el, ['blocks', 'cmp'])) return;
    const b = U.block();
    const rows = dash.data('blocks').data.filter((r) => r.block === b && String(r.ref_rank) === '0');
    if (!rows.length) return U.msg(el, 'This block has no reference comparison.');
    const old = new Map(dash.data('cmp').data.filter((r) => r.block === b).map((r) => [`${r.arm}|${r.ref}`, U.num(r.ratio_old)]));
    const items = rows.map((r) => {
      const est = U.num(r.ratio_gm);
      return {
        label: r.arm, color: U.col(r.approach), est, lo: U.num(r.ratio_ci_lo), hi: U.num(r.ratio_ci_hi), old: old.get(`${r.arm}|${r.ref}`),
        right: isFinite(est) ? U.fmtX(est) + (U.num(r.wilcoxon_p) < 0.05 ? ' *' : '') : 'no common solves',
        tip: [{text: `${r.arm} (${r.approach}) vs ${r.ref}`, bold: true},
          {text: `Ratio ${U.fmtX(est)}, 95% CI ${U.fmtX(U.num(r.ratio_ci_lo))} – ${U.fmtX(U.num(r.ratio_ci_hi))}`},
          {text: `Wilcoxon p = ${U.fmtP(U.num(r.wilcoxon_p))}`},
          {text: `Solved ${r.solved}/${r.n} · ${r.common_with_ref} in common with the reference`},
          {text: `Faster than the reference on ${r.faster_than_ref ?? '–'} · median time ${U.fmt(U.num(r.time_median_s))} s`}],
      };
    }).sort((a, c) => (isFinite(a.est) ? a.est : Infinity) - (isFinite(c.est) ? c.est : Infinity));
    U.forest(el, items, {aria: `Speed-up of each arm against ${rows[0].ref} in block ${b}.`, xLabel: `Time ÷ ${rows[0].ref} time (log, below 1 = faster)`});
    U.legend(el, [...new Set(rows.map((r) => r.approach))].map((a) => ({label: a, color: U.col(a), square: true})));
  });

  // 4. Head to head
  U.pairArms = () => {
    const d = dash.data('pairs');
    return d.status === 'ok' ? [...new Set(d.data.filter((r) => r.block === U.block() && String(r.ref_rank) === '0').map((r) => r.arm))].sort() : [];
  };
  U.pairArm = (arms) => { const p = dash.params().pairarm; return arms.includes(p) ? p : (arms.find((a) => a.startsWith('pv')) || arms[0] || ''); };
  dash.draw('pairsel', (sel) => {
    const arms = U.pairArms();
    sel.replaceChildren(...arms.map((a) => new Option(a)));
    sel.value = U.pairArm(arms);
    sel.onchange = () => dash.setParams({pairarm: sel.value});
  });
  dash.draw('pairs', (el) => {
    if (!U.ready(el, ['pairs'])) return;
    const arm = U.pairArm(U.pairArms());
    const rows = dash.data('pairs').data.filter((r) => r.block === U.block() && String(r.ref_rank) === '0' && r.arm === arm);
    if (!rows.length) return U.msg(el, 'This block has no instance pairs.');
    const pts = rows.map((r) => ({r, x: U.num(r.ref_time_capped_s), y: U.num(r.time_capped_s), both: String(r.solved) === '1' && String(r.ref_solved) === '1'}))
      .filter((p) => p.x > 0 && p.y > 0);
    if (!pts.length) return U.msg(el, 'No times to compare for this arm.');
    const lo = d3.min(pts, (p) => Math.min(p.x, p.y)) / 1.6, hi = d3.max(pts, (p) => Math.max(p.x, p.y)) * 1.6;
    const h = 320;
    const {svg, w} = U.svg(el, h, `Per-instance times of ${arm} against ${rows[0].ref} in block ${U.block()}.`);
    const {x, y} = U.frame(svg, w, h, {
      x: {log: true, domain: [lo, hi], label: `${rows[0].ref} time (s, log)`},
      y: {log: true, domain: [lo, hi], label: `${arm} time (s, log)`},
    });
    svg.append('line').attr('class', 'pm-ref').attr('x1', x(lo)).attr('y1', y(lo)).attr('x2', x(hi)).attr('y2', y(hi));
    const c = U.col(rows[0].approach);
    const tip = U.tip(el);
    svg.append('g').selectAll('circle').data(pts).join('circle')
      .attr('cx', (p) => x(p.x)).attr('cy', (p) => y(p.y)).attr('r', 4)
      .style('fill', (p) => (p.both ? c : 'none')).style('stroke', c).attr('stroke-width', 1.3).attr('fill-opacity', 0.75)
      .on('pointermove', (ev, p) => {
        const [px, py] = d3.pointer(ev, el);
        tip.show(px, py, [{text: `${p.r.dataset} · minsup ${p.r.minsup}${p.r.query ? ' · ' + p.r.query : ''}`, bold: true},
          {text: `${arm}: ${String(p.r.solved) === '1' ? U.fmt(p.y) + ' s' : 'not solved'}`},
          {text: `${p.r.ref}: ${String(p.r.ref_solved) === '1' ? U.fmt(p.x) + ' s' : 'not solved'}`},
          {text: `Ratio ${U.fmtX(U.num(p.r.ratio))}`}]);
      })
      .on('pointerleave', () => tip.hide());
  });

  // 5. Status
  U.STATUS = [['done', 'Done', 'var(--color-ok)'], ['partial', 'Partial', 'var(--cds-chart-muted)'], ['timeout', 'Timeout', 'var(--color-warn)'],
    ['memout_model', 'Memout (model)', 'var(--color-bad)'], ['killed_time', 'Killed (time)', 'var(--cds-chart-status-critical)'], ['unsupported', 'Unsupported', 'var(--cds-chart-grid)']];
  dash.draw('status', (el) => {
    if (!U.ready(el, ['status'])) return;
    const rows = dash.data('status').data.filter((r) => r.block === U.block());
    if (!rows.length) return U.msg(el, 'No run outcomes for this block.');
    const arms = [...d3.group(rows, (r) => r.arm)].map(([arm, rs]) => {
      const o = {arm, ap: rs[0].approach, total: d3.sum(rs, (r) => +r.n)};
      for (const [k] of U.STATUS) o[k] = d3.sum(rs.filter((r) => r.status === k), (r) => +r.n);
      return o;
    }).sort((a, b) => b.done / b.total - a.done / a.total || a.arm.localeCompare(b.arm));
    const rowH = 22, h = arms.length * rowH + 40;
    const {svg, w} = U.svg(el, h, `Outcome of each arm's runs in block ${U.block()}.`);
    const lw = Math.ceil(U.textW(svg, arms.map((a) => a.arm))) + 10;
    let rw = Math.ceil(U.textW(svg, arms.map((a) => `${a.done}/${a.total}`))) + 12;
    if (w - lw - rw < 120) rw = 0;
    const m = {l: lw, r: rw + 4, t: 4, b: 36};
    const x = d3.scaleLinear().domain([0, d3.max(arms, (a) => a.total)]).range([m.l, w - m.r]);
    svg.append('g').attr('class', 'pm-axis').attr('transform', `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(Math.max(2, Math.floor((w - m.l - m.r) / 70))).tickFormat(d3.format('d')).tickSizeOuter(0));
    svg.append('text').attr('class', 'pm-albl').attr('x', (m.l + w - m.r) / 2).attr('y', h - 4).attr('text-anchor', 'middle').text('Instances');
    const tip = U.tip(el);
    arms.forEach((a, i) => {
      const cy = m.t + i * rowH;
      const g = svg.append('g');
      g.append('text').attr('class', 'pm-lbl').attr('x', m.l - 8).attr('y', cy + rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text(a.arm);
      let acc = 0;
      for (const [k, , c] of U.STATUS) {
        if (!a[k]) continue;
        g.append('rect').attr('x', x(acc)).attr('y', cy + 3).attr('width', Math.max(0, x(acc + a[k]) - x(acc) - 1)).attr('height', rowH - 6).attr('rx', 2).style('fill', c);
        acc += a[k];
      }
      if (rw) g.append('text').attr('class', 'pm-val').attr('x', w - m.r + 6).attr('y', cy + rowH / 2).attr('dy', '0.35em').text(`${a.done}/${a.total}`);
      g.on('pointermove', (ev) => {
        const [px, py] = d3.pointer(ev, el);
        tip.show(px, py, [{text: `${a.arm} (${a.ap})`, bold: true}, ...U.STATUS.filter(([k]) => a[k]).map(([k, l, c]) => ({color: c, text: `${l}: ${a[k]}`}))]);
      }).on('pointerleave', () => tip.hide());
    });
    const present = U.STATUS.filter(([k]) => arms.some((a) => a[k]));
    U.legend(el, present.map(([, l, c]) => ({label: l, color: c, square: true})));
  });

  // 6. Model size
  document.querySelectorAll('#pm-msm').forEach((s) => { s.value = dash.params().msm || 'sum_scope_median'; s.addEventListener('change', () => dash.setParams({msm: s.value})); });
  dash.draw('msize', (el) => {
    if (!U.ready(el, ['msize'])) return;
    const f = dash.params().msm || 'sum_scope_median';
    const rows = dash.data('msize').data.map((r) => ({r, v: U.num(r[f])})).filter((o) => isFinite(o.v));
    if (!rows.length) return U.msg(el, 'No values for this measure.');
    const tasks = [...new Set(rows.map((o) => o.r.task))].sort();
    const aps = U.AP.filter((a) => rows.some((o) => o.r.approach === a));
    const bandH = 30, h = tasks.length * bandH + 44;
    const {svg, w} = U.svg(el, h, 'Median model size per arm, grouped by task and coloured by approach.');
    const lw = Math.ceil(U.textW(svg, tasks)) + 12;
    const m = {l: lw, r: 18, t: 4, b: 40};
    const max = d3.max(rows, (o) => o.v);
    const x = d3.scaleSymlog().domain([0, max * 1.2]).range([m.l, w - m.r]);
    const xt = U.symTicks(max * 1.2).filter((v, i, a) => a.length < 8 || i % 2 === 0 || v === 0);
    const yb = h - m.b;
    svg.append('g').attr('class', 'pm-grid').selectAll('line').data(xt).join('line').attr('x1', (d) => x(d)).attr('x2', (d) => x(d)).attr('y1', m.t).attr('y2', yb);
    svg.append('g').attr('class', 'pm-axis').attr('transform', `translate(0,${yb})`).call(d3.axisBottom(x).tickValues(xt).tickFormat(d3.format('~s')).tickSizeOuter(0));
    svg.append('text').attr('class', 'pm-albl').attr('x', (m.l + w - m.r) / 2).attr('y', h - 4).attr('text-anchor', 'middle')
      .text(`${document.querySelector('#pm-msm option:checked')?.textContent || f} (median, symmetric log)`);
    const tip = U.tip(el);
    tasks.forEach((t, i) => {
      const cy = m.t + i * bandH + bandH / 2;
      svg.append('text').attr('class', 'pm-lbl').attr('x', m.l - 10).attr('y', cy).attr('dy', '0.35em').attr('text-anchor', 'end').text(t);
      svg.append('line').attr('x1', m.l).attr('x2', w - m.r).attr('y1', cy + bandH / 2).attr('y2', cy + bandH / 2).style('stroke', 'var(--cds-chart-grid)');
    });
    const fMax = f.replace('_median', '_max');
    svg.append('g').selectAll('circle').data(rows).join('circle')
      .attr('cx', (o) => x(o.v))
      .attr('cy', (o) => m.t + tasks.indexOf(o.r.task) * bandH + bandH / 2 + (aps.indexOf(o.r.approach) - (aps.length - 1) / 2) * 4)
      .attr('r', 4.5).style('fill', (o) => U.col(o.r.approach)).attr('fill-opacity', 0.85)
      .on('pointermove', (ev, o) => {
        const [px, py] = d3.pointer(ev, el);
        tip.show(px, py, [{text: `${o.r.arm} (${o.r.approach}) · ${o.r.task}`, bold: true},
          {text: `Median ${d3.format(',.4~g')(o.v)}${o.r[fMax] != null ? ` · max ${d3.format(',.4~g')(U.num(o.r[fMax]))}` : ''}`},
          {text: `${o.r.n_instances} instances`}]);
      })
      .on('pointerleave', () => tip.hide());
    U.legend(el, aps.map((a) => ({label: a, color: U.col(a), square: true})));
  });

  // 7. Ablations
  U.ablBlocks = () => { const d = dash.data('abl'); return d.status === 'ok' ? [...new Set(d.data.map((r) => r.block))].sort((a, b) => a.localeCompare(b, undefined, {numeric: true})) : []; };
  U.ablBlock = (list) => { const p = dash.params().ablblock; return list.includes(p) ? p : (list.includes('B6.1') ? 'B6.1' : list[0]); };
  dash.draw('ablsel', (sel) => {
    const list = U.ablBlocks();
    sel.replaceChildren(...list.map((b) => new Option(b)));
    sel.value = U.ablBlock(list) || '';
    sel.onchange = () => dash.setParams({ablblock: sel.value});
  });
  dash.draw('ablation', (el) => {
    if (!U.ready(el, ['abl'])) return;
    const b = U.ablBlock(U.ablBlocks());
    const rows = dash.data('abl').data.filter((r) => r.block === b);
    if (!rows.length) return U.msg(el, 'No ablation rows.');
    const items = rows.map((r) => {
      const est = U.num(r.ratio_gm), p = U.num(r.wilcoxon_p);
      return {
        label: `${r.arm} · ${r.variant}`, color: U.col(r.approach), est, lo: U.num(r.ratio_ci_lo), hi: U.num(r.ratio_ci_hi),
        right: U.fmtX(est) + (p < 0.05 ? ' *' : ''),
        tip: [{text: `${r.arm} · ${r.variant}`, bold: true},
          {text: `Ratio ${U.fmtX(est)}, 95% CI ${U.fmtX(U.num(r.ratio_ci_lo))} – ${U.fmtX(U.num(r.ratio_ci_hi))}`},
          {text: `Range ${U.fmtX(U.num(r.ratio_min))} – ${U.fmtX(U.num(r.ratio_max))} · Wilcoxon p = ${U.fmtP(p)}`},
          {text: `Both solved ${r.both_solved}/${r.n} · same tree ${r.same_tree} · same answer ${r.same_answer}`},
          {text: `Nodes ratio ${U.fmtX(U.num(r.nodes_ratio_gm))}`}],
      };
    }).sort((a, c) => a.label.localeCompare(c.label));
    U.forest(el, items, {aria: `Ablation ratios in block ${b}.`, xLabel: 'Variant time ÷ default time (log, above 1 = slower)'});
    U.legend(el, [...new Set(rows.map((r) => r.approach))].map((a) => ({label: a, color: U.col(a), square: true})));
  });

  // 8. Counters
  document.querySelectorAll('#pm-ctm').forEach((s) => { s.value = dash.params().ctm || 'propagator_calls_per_node'; s.addEventListener('change', () => dash.setParams({ctm: s.value})); });
  U.VARIANTS = ['default', 'events', 'coarse-events', 'coarse-events events'];
  dash.draw('counters', (el) => {
    if (!U.ready(el, ['ctr'])) return;
    const f = dash.params().ctm || 'propagator_calls_per_node';
    const rows = dash.data('ctr').data.filter((r) => r.block === 'AB2');
    if (!rows.length) return U.msg(el, 'No counters for block AB2.');
    const arms = [...new Set(rows.map((r) => r.arm))].sort();
    const vars = U.VARIANTS.filter((v) => rows.some((r) => r.variant === v));
    const barH = 14, gap = 12, h = arms.length * (vars.length * barH + gap) + 36;
    const {svg, w} = U.svg(el, h, 'Counters per search node for each arm and propagation variant in block AB2.');
    const lw = Math.ceil(U.textW(svg, arms)) + 12;
    const vals = rows.map((r) => U.num(r[f])).filter(isFinite);
    const m = {l: lw, r: 56, t: 4, b: 32};
    const x = d3.scaleLinear().domain([0, (d3.max(vals) || 1) * 1.05]).range([m.l, w - m.r]);
    const xf = f === 'idle_frac_median' ? d3.format('.0%') : d3.format('~s');
    svg.append('g').attr('class', 'pm-axis').attr('transform', `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(Math.max(2, Math.floor((w - m.l - m.r) / 70))).tickFormat(xf).tickSizeOuter(0));
    const tip = U.tip(el);
    const vf = f === 'idle_frac_median' ? d3.format('.1%') : d3.format(',.3~g');
    let yy = m.t;
    for (const arm of arms) {
      const top = yy;
      vars.forEach((v, j) => {
        const r = rows.find((q) => q.arm === arm && q.variant === v);
        const val = r ? U.num(r[f]) : NaN;
        const cy = yy + j * barH;
        if (isFinite(val)) {
          svg.append('rect').attr('x', m.l).attr('y', cy + 1).attr('width', Math.max(1, x(val) - m.l)).attr('height', barH - 2).attr('rx', 2).style('fill', dash.colors[j % dash.colors.length])
            .on('pointermove', (ev) => { const [px, py] = d3.pointer(ev, el); tip.show(px, py, [{text: `${arm} · ${v}`, bold: true}, {text: `${vf(val)} (${r.n} instances)`}]); })
            .on('pointerleave', () => tip.hide());
          svg.append('text').attr('class', 'pm-val').attr('x', x(val) + 5).attr('y', cy + barH / 2).attr('dy', '0.35em').text(vf(val));
        }
      });
      svg.append('text').attr('class', 'pm-lbl').attr('x', m.l - 10).attr('y', top + vars.length * barH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text(arm);
      yy += vars.length * barH + gap;
    }
    U.legend(el, vars.map((v, j) => ({label: v, color: dash.colors[j % dash.colors.length], square: true})));
  });

  // 9. Scaling
  U.scaleSel = () => {
    const d = dash.data('inst');
    const rows = d.status === 'ok' ? d.data.filter((r) => r.ablation === 'default') : [];
    const p = dash.params();
    const tasks = [...new Set(rows.map((r) => r.task))].sort();
    const task = U.pick(tasks, p.stask ?? 'closed');
    const r1 = rows.filter((r) => r.task === task);
    const dss = [...new Set(r1.map((r) => r.dataset))].sort();
    const ds = U.pick(dss, p.sds);
    const r2 = r1.filter((r) => r.dataset === ds);
    const qs = [...new Set(r2.map((r) => r.query ?? ''))].sort();
    const q = U.pick(qs, p.sq ?? '');
    return {tasks, task, dss, ds, qs, q, rows: r2.filter((r) => (r.query ?? '') === q)};
  };
  dash.draw('stask', (sel) => { const s = U.scaleSel(); sel.replaceChildren(...s.tasks.map((t) => new Option(t))); sel.value = s.task || ''; sel.onchange = () => dash.setParams({stask: sel.value, sds: null, sq: null}); });
  dash.draw('sds', (sel) => { const s = U.scaleSel(); sel.replaceChildren(...s.dss.map((t) => new Option(t))); sel.value = s.ds || ''; sel.onchange = () => dash.setParams({sds: sel.value, sq: null}); });
  dash.draw('sq', (sel) => { const s = U.scaleSel(); sel.replaceChildren(...s.qs.map((t) => new Option(t || '(none)', t))); sel.value = s.q ?? ''; sel.onchange = () => dash.setParams({sq: sel.value}); });
  dash.draw('scaling', (el) => {
    if (!U.ready(el, ['inst'])) return;
    const s = U.scaleSel();
    const pts = s.rows.map((r) => ({r, x: U.num(r.minsup_value), ok: String(r.solved) === '1', t: U.num(r.time_s)}))
      .filter((p) => isFinite(p.x)).map((p) => ({...p, y: p.ok && p.t > 0 ? p.t : U.TL}));
    if (!pts.length) return U.msg(el, 'No runs for this choice.');
    const st = U.styles(s.rows);
    const xs = pts.map((p) => p.x);
    const xmin = d3.min(xs), xmax = d3.max(xs);
    const useLog = xmin > 0 && xmax / xmin > 20;
    const pad = xmax === xmin ? Math.abs(xmin) * 0.1 || 1 : 0;
    const ymin = d3.min(pts, (p) => p.y);
    const h = 320;
    const {svg, w} = U.svg(el, h, `Time against minimum support for ${s.task} on ${s.ds}.`);
    const {x, y} = U.frame(svg, w, h, {
      x: {log: useLog, domain: useLog ? [xmin / 1.2, xmax * 1.2] : [xmin - pad, xmax + pad], label: `Minimum support${useLog ? ' (log)' : ''}`},
      y: {log: true, domain: [ymin / 1.6, U.TL * 1.6], label: 'Time (s, log)'},
    });
    svg.append('line').attr('class', 'pm-ref').attr('x1', x.range()[0]).attr('x2', x.range()[1]).attr('y1', y(U.TL)).attr('y2', y(U.TL));
    svg.append('text').attr('class', 'pm-val').attr('x', x.range()[1]).attr('y', y(U.TL) - 5).attr('text-anchor', 'end').text(`time limit ${U.TL} s`);
    const tip = U.tip(el);
    const series = [...d3.group(pts, (p) => p.r.arm)].sort((a, b) => a[0].localeCompare(b[0]));
    for (const [arm, ps] of series) {
      const sty = st.get(arm);
      ps.sort((a, b) => a.x - b.x);
      svg.append('path').attr('d', d3.line().x((p) => x(p.x)).y((p) => y(p.y))(ps)).attr('fill', 'none').style('stroke', sty.color).attr('stroke-width', 1.8).attr('stroke-dasharray', sty.dash);
      svg.append('g').selectAll('circle').data(ps).join('circle').attr('cx', (p) => x(p.x)).attr('cy', (p) => y(p.y)).attr('r', 3.6)
        .style('fill', (p) => (p.ok ? sty.color : 'var(--color-panel)')).style('stroke', sty.color).attr('stroke-width', 1.3)
        .on('pointermove', (ev, p) => {
          const [px, py] = d3.pointer(ev, el);
          tip.show(px, py, [{text: `${arm} · minsup ${p.r.minsup}`, bold: true}, {text: p.ok ? `${U.fmt(p.t)} s` : `Not solved (${p.r.status})`},
            {text: `${d3.format(',')(U.num(p.r.nodes) || 0)} nodes · ${d3.format(',')(U.num(p.r.n_solutions) || 0)} solutions`}]);
        })
        .on('pointerleave', () => tip.hide());
    }
    U.legend(el, series.map(([arm]) => ({label: arm, ...st.get(arm)})));
  });

  // 10. Concept learning
  U.CONCEPT = [['pv', 'PV', 'PV'], ['std', 'STD', 'STD'], ['orig-omegaps-mip', 'OmegaPS MIP', 'OscaR']];
  dash.draw('concept', (el) => {
    if (!U.ready(el, ['concept'])) return;
    const rows = dash.data('concept').data.map((r) => {
      const parts = String(r.instance).split('|');
      const label = `${(parts[1] || '').split('/').pop()} ${parts[2] || ''} ${(parts[3] || '').replace('--k ', 'k=')}`.trim();
      return {r, label, v: U.CONCEPT.map(([k]) => U.num(r[k]))};
    }).sort((a, b) => d3.descending(a.v[1], b.v[1]) || a.label.localeCompare(b.label));
    if (!rows.length) return U.msg(el, 'No incumbents.');
    const all = rows.flatMap((o) => o.v).filter((v) => isFinite(v) && v > 0);
    const rowH = 17, h = rows.length * rowH + 44;
    const {svg, w} = U.svg(el, h, 'Best objective per concept-learning instance for PV, STD and OmegaPS MIP.');
    const lw = Math.ceil(U.textW(svg, rows.map((o) => o.label))) + 12;
    const m = {l: lw, r: 18, t: 4, b: 40};
    const x = d3.scaleLog().domain([d3.min(all) / 1.3, d3.max(all) * 1.3]).range([m.l, w - m.r]);
    const xt = U.logTicks(x);
    const yb = h - m.b;
    svg.append('g').attr('class', 'pm-grid').selectAll('line').data(xt).join('line').attr('x1', (d) => x(d)).attr('x2', (d) => x(d)).attr('y1', m.t).attr('y2', yb);
    svg.append('g').attr('class', 'pm-axis').attr('transform', `translate(0,${yb})`).call(d3.axisBottom(x).tickValues(xt).tickFormat(d3.format('~s')).tickSizeOuter(0));
    svg.append('text').attr('class', 'pm-albl').attr('x', (m.l + w - m.r) / 2).attr('y', h - 4).attr('text-anchor', 'middle').text('Best objective found (log)');
    const tip = U.tip(el);
    rows.forEach((o, i) => {
      const cy = m.t + i * rowH + rowH / 2;
      const g = svg.append('g');
      g.append('rect').attr('class', 'pm-rowhl').attr('x', 0).attr('y', cy - rowH / 2).attr('width', w).attr('height', rowH);
      g.append('text').attr('class', 'pm-lbl').attr('x', m.l - 10).attr('y', cy).attr('dy', '0.35em').attr('text-anchor', 'end').text(o.label);
      const fin = o.v.filter((v) => isFinite(v) && v > 0);
      if (fin.length > 1) g.append('line').attr('x1', x(d3.min(fin))).attr('x2', x(d3.max(fin))).attr('y1', cy).attr('y2', cy).style('stroke', 'var(--cds-chart-muted)').attr('stroke-width', 1.5);
      U.CONCEPT.forEach(([, , ap], j) => { const v = o.v[j]; if (isFinite(v) && v > 0) g.append('circle').attr('cx', x(v)).attr('cy', cy).attr('r', 4).style('fill', U.col(ap)); });
      g.on('pointermove', (ev) => {
        const [px, py] = d3.pointer(ev, el);
        tip.show(px, py, [{text: o.label, bold: true}, ...U.CONCEPT.map(([, l, ap], j) => ({color: U.col(ap), text: `${l}: ${isFinite(o.v[j]) ? d3.format(',')(o.v[j]) : 'none found'}`}))]);
      }).on('pointerleave', () => tip.hide());
    });
    U.legend(el, U.CONCEPT.map(([, l, ap]) => ({label: l, color: U.col(ap), square: true})));
  });

  // 11. Provenance and parity
  dash.draw('prov', (el) => {
    if (!U.ready(el, ['prov'])) return;
    const rows = dash.data('prov').data;
    const aps = [...d3.rollup(rows, (rs) => ({done: d3.sum(rs.filter((r) => String(r.done) === '1'), (r) => +r.runs), not: d3.sum(rs.filter((r) => String(r.done) !== '1'), (r) => +r.runs)}), (r) => r.approach)]
      .sort((a, b) => (b[1].done + b[1].not) - (a[1].done + a[1].not));
    const rowH = 24, h = aps.length * rowH + 36;
    const {svg, w} = U.svg(el, h, 'Finished and unfinished runs per approach.');
    const lw = Math.ceil(U.textW(svg, aps.map((a) => a[0]))) + 10;
    const labels = aps.map(([, v]) => `${d3.format(',')(v.done)} / ${d3.format(',')(v.done + v.not)}`);
    let rw = Math.ceil(U.textW(svg, labels)) + 12; if (w - lw - rw < 120) rw = 0;
    const m = {l: lw, r: rw + 4, t: 4, b: 28};
    const x = d3.scaleLinear().domain([0, d3.max(aps, ([, v]) => v.done + v.not)]).range([m.l, w - m.r]);
    svg.append('g').attr('class', 'pm-axis').attr('transform', `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(Math.max(2, Math.floor((w - m.l - m.r) / 70))).tickFormat(d3.format('~s')).tickSizeOuter(0));
    const tip = U.tip(el);
    aps.forEach(([ap, v], i) => {
      const cy = m.t + i * rowH;
      const g = svg.append('g');
      g.append('text').attr('class', 'pm-lbl').attr('x', m.l - 8).attr('y', cy + rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text(ap);
      g.append('rect').attr('x', m.l).attr('y', cy + 3).attr('width', Math.max(0, x(v.done) - m.l)).attr('height', rowH - 6).attr('rx', 2).style('fill', U.col(ap));
      g.append('rect').attr('x', x(v.done) + 1).attr('y', cy + 3).attr('width', Math.max(0, x(v.done + v.not) - x(v.done) - 1)).attr('height', rowH - 6).attr('rx', 2).style('fill', 'var(--color-warn)');
      if (rw) g.append('text').attr('class', 'pm-val').attr('x', w - m.r + 6).attr('y', cy + rowH / 2).attr('dy', '0.35em').text(labels[i]);
      g.on('pointermove', (ev) => { const [px, py] = d3.pointer(ev, el); tip.show(px, py, [{text: ap, bold: true}, {text: `Finished ${d3.format(',')(v.done)}`}, {text: `Not finished ${d3.format(',')(v.not)}`}]); })
        .on('pointerleave', () => tip.hide());
    });
    U.legend(el, [{label: 'Finished (approach colour)', color: 'var(--cds-chart-muted)', square: true}, {label: 'Not finished', color: 'var(--color-warn)', square: true}]);
  });
  dash.draw('partable', (tb) => {
    const d = dash.data('parity');
    tb.replaceChildren();
    if (d.status !== 'ok') return;
    const rows = d.data.filter((r) => r.verdict !== 'ok')
      .sort((a, b) => a.task.localeCompare(b.task) || a.dataset.localeCompare(b.dataset) || U.num(a.minsup) - U.num(b.minsup));
    for (const r of rows) {
      const tr = document.createElement('tr');
      tr.setAttribute('data-key', ['task', 'dataset', 'minsup', 'query', 'ablation'].map((k) => encodeURIComponent(r[k] ?? '')).join(','));
      for (const k of ['task', 'dataset', 'minsup', 'query', 'ablation', 'arms_done']) { const td = document.createElement('td'); td.textContent = r[k] ?? ''; tr.appendChild(td); }
      tb.appendChild(tr);
    }
    if (!rows.length) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 6; td.textContent = 'Every checked instance agrees.'; tr.appendChild(td); tb.appendChild(tr); }
  });

  // Jump to a section named in the link
  const h = location.hash.slice(1);
  if (h) requestAnimationFrame(() => document.querySelectorAll('[id]').forEach((n) => { if (n.id === h) n.scrollIntoView(); }));
})();
(() => {
  const U = window.PMU;
  const P = window.PMP = {};
  const C = (i) => dash.colors[i % dash.colors.length];
  P.rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // Geometric mean with a seeded percentile-bootstrap 95% interval.
  P.gmci = (ratios, B = 2000) => {
    const r = ratios.filter((v) => isFinite(v) && v > 0).map(Math.log);
    if (!r.length) return {est: NaN, lo: NaN, hi: NaN, k: 0};
    const n = r.length, rnd = P.rng(1), bs = [];
    for (let b = 0; b < B; b++) { let s = 0; for (let i = 0; i < n; i++) s += r[(rnd() * n) | 0]; bs.push(s / n); }
    bs.sort((a, b) => a - b);
    return {est: Math.exp(d3.mean(r)), lo: Math.exp(bs[Math.floor(0.025 * B)]), hi: Math.exp(bs[Math.floor(0.975 * B)]), k: n};
  };
  P.b = (block, arm, ref) => {
    const r = dash.data('blocks').data.find((q) => q.block === block && q.arm === arm && (ref ? q.ref === ref : String(q.ref_rank) === '0'));
    return r ? {est: U.num(r.ratio_gm), lo: U.num(r.ratio_ci_lo), hi: U.num(r.ratio_ci_hi), p: U.num(r.wilcoxon_p), solved: +r.solved, n: +r.n, ref: r.ref, approach: r.approach, row: r} : null;
  };
  P.a = (block, arm, variant) => {
    const r = dash.data('abl').data.find((q) => q.block === block && q.arm === arm && q.variant === variant);
    return r ? {est: U.num(r.ratio_gm), lo: U.num(r.ratio_ci_lo), hi: U.num(r.ratio_ci_hi), p: U.num(r.wilcoxon_p), solved: +r.both_solved, n: +r.n, nodes: U.num(r.nodes_ratio_gm), approach: r.approach, row: r} : null;
  };
  P.key = (r) => `${r.dataset}|${U.num(r.minsup)}|${r.query ?? ''}`;
  // PV with the span bound over NV PPICt without it, joined per instance.
  P.c3 = () => {
    const a = dash.data('ablinst').data.filter((r) => r.block === 'C3');
    const nv = new Map(a.filter((r) => r.arm === 'nv-ppict').map((r) => [P.key(r), r]));
    const pv = a.filter((r) => r.arm === 'pv-timed');
    const rat = [];
    for (const r of pv) { const q = nv.get(P.key(r)); if (q && String(r.solved) === '1' && String(q.default_solved) === '1') rat.push(U.num(r.time_s) / U.num(q.default_time_s)); }
    return {...P.gmci(rat), solved: pv.filter((r) => String(r.solved) === '1').length, n: pv.length, approach: 'PV'};
  };
  P.get = (spec) => (spec[0] === 'b' ? P.b(...spec.slice(1)) : spec[0] === 'a' ? P.a(...spec.slice(1)) : P.c3());
  P.fx = (v) => (!isFinite(v) ? '–' : v < 10 ? v.toFixed(2) : v.toFixed(1));
  P.tipFor = (lab, v) => [{text: lab, bold: true}, {text: `Ratio ${U.fmtX(v.est)}, 95% CI ${U.fmtX(v.lo)} – ${U.fmtX(v.hi)}`},
    ...(isFinite(v.p) ? [{text: `Wilcoxon p = ${U.fmtP(v.p)}`}] : []), {text: `Solved ${v.solved}/${v.n}`}];
  P.diag = (svg, x, y, lo, hi) => {
    svg.append('line').attr('x1', x(lo)).attr('y1', y(lo)).attr('x2', x(hi)).attr('y2', y(hi)).style('stroke', 'var(--cds-chart-reference)');
    for (const f of [2, 0.5, 0.1]) {
      const x1 = f > 1 ? lo : lo / f, x2 = f > 1 ? hi / f : hi;
      svg.append('line').attr('x1', x(x1)).attr('y1', y(x1 * f)).attr('x2', x(x2)).attr('y2', y(x2 * f)).style('stroke', 'var(--cds-chart-axis)').attr('stroke-dasharray', '2 3');
    }
  };

  // Summary
  P.SUMMARY = [
    ['RQ2 · plain mining (PV ÷ NV)', [['frequent itemsets', ['b', 'A1.3', 'pv-minsup']], ['discriminative', ['b', 'A1.4', 'pv']], ['sequences', ['b', 'A2.1', 'pv-maxext']], ['timed, max-gap sweep', ['b', 'A3.3', 'pv-timed']], ['episodes', ['b', 'A4.2', 'pv']]]],
    ['RQ3 · combined queries (PV ÷ fused NV)', [['closed itemsets', ['b', 'S1P', 'pv-closed']], ['closed + cost + categories', ['b', 'B3.2', 'pv-closed']], ['frequent + side constraints', ['b', 'B3.1', 'pv-minsup']], ['discriminative sequences', ['b', 'S5', 'pv']], ['minimum span, bound', ['c3']], ['regular / count / length', ['b', 'B4.1', 'pv-maxext']]]],
    ['RQ4 · search', [['min-extension selector (FIM)', ['b', 'A1.3', 'pv-minext']], ['terminate decisions (seq)', ['a', 'R1', 'pv-maxext', 'terminate-first']]]],
    ['RQ5 · cost of the abstraction', [['dynamic dispatch', ['a', 'B6.1', 'pv-minsup', 'dyn-dispatch']], ['coarse events', ['a', 'B6.1', 'pv-minsup', 'coarse-events']], ['dense bitsets', ['a', 'B6.1', 'pv-minsup', 'dense']], ['eager views', ['a', 'B6.1', 'pv-minsup', 'eager-views']], ['incremental supports', ['a', 'B6.1', 'pv-minsup', 'support-cache incremental']]]],
    ['RQ6 · several variables, new language', [['rules: PV ÷ native', ['b', 'M1', 'pv', 'nv']], ['rules: PV ÷ CP4AR', ['b', 'M1P', 'pv', 'orig-cp4ar']], ['seq. of itemsets: PV ÷ PrefixSpan', ['b', 'G1', 'pv', 'orig-spmf-prefixspan']], ['seq. of itemsets: PV ÷ CM-SPADE', ['b', 'G1', 'pv', 'orig-spmf-cmspade']]]],
  ];
  dash.draw('p_summary', (el) => {
    if (!U.ready(el, ['blocks', 'abl', 'ablinst'])) return;
    const items = [];
    for (const [h, specs] of P.SUMMARY) {
      items.push({header: true, label: h});
      for (const [lab, spec] of specs) { const v = P.get(spec); if (v) items.push({label: lab, est: v.est, lo: v.lo, hi: v.hi, color: U.col(v.approach), right: P.fx(v.est), tip: P.tipFor(lab, v)}); }
    }
    U.forest(el, items, {band: true, aria: 'Every headline time ratio of the paper, grouped by research question.', xLabel: 'Time ratio (gm, 95% CI, log; below 1 = PV side faster)'});
  });

  // Table 2
  P.T2 = [['fim', 'frequent itemsets'], ['closed', 'closed itemsets'], ['disc', 'discriminative'], ['spm', 'sequences'], ['spm-timed', 'timed sequences'], ['fem', 'episodes'], ['rules', 'association rules'], ['concept', 'concept learning']];
  dash.draw('p_t2', (el) => {
    if (!U.ready(el, ['msize'])) return;
    const rows = dash.data('msize').data;
    const data = P.T2.map(([t, lab]) => {
      const v = {};
      for (const ap of ['STD', 'NV', 'PV']) { const xs = rows.filter((r) => r.task === t && r.approach === ap).map((r) => U.num(r.sum_scope_median)).filter((x) => x > 0); if (xs.length) v[ap] = d3.min(xs); }
      return {t, lab, v};
    });
    const rowH = 26, h = data.length * rowH + 44;
    const {svg, w} = U.svg(el, h, 'Median total constraint scope per task for STD, NV and PV models, log scale.');
    const lw = Math.ceil(U.textW(svg, data.map((d) => d.lab))) + 12;
    const m = {l: lw, r: 56, t: 14, b: 40};
    const x = d3.scaleLog().domain([0.7, 1e9]).range([m.l, w - m.r]);
    const xt = [1, 100, 1e4, 1e6, 1e8];
    const yb = h - m.b;
    svg.append('g').attr('class', 'pm-grid').selectAll('line').data(xt).join('line').attr('x1', (d) => x(d)).attr('x2', (d) => x(d)).attr('y1', m.t).attr('y2', yb);
    svg.append('g').attr('class', 'pm-axis').attr('transform', `translate(0,${yb})`).call(d3.axisBottom(x).tickValues(xt).tickFormat(d3.format('~s')).tickSizeOuter(0));
    svg.append('text').attr('class', 'pm-albl').attr('x', (m.l + w - m.r) / 2).attr('y', h - 4).attr('text-anchor', 'middle').text('Median total constraint scope (log)');
    svg.append('line').attr('x1', x(3e8)).attr('x2', x(3e8)).attr('y1', m.t - 6).attr('y2', yb).style('stroke', 'var(--color-bad)').attr('stroke-dasharray', '2 3');
    svg.append('text').attr('class', 'pm-val').attr('x', x(3e8)).attr('y', m.t - 8).attr('text-anchor', 'middle').text('guard');
    const tip = U.tip(el);
    data.forEach((d, i) => {
      const cy = m.t + i * rowH + rowH / 2;
      const g = svg.append('g');
      g.append('rect').attr('class', 'pm-rowhl').attr('x', 0).attr('y', cy - rowH / 2).attr('width', w).attr('height', rowH);
      g.append('text').attr('class', 'pm-lbl').attr('x', m.l - 10).attr('y', cy).attr('dy', '0.35em').attr('text-anchor', 'end').text(d.lab);
      const vs = Object.values(d.v);
      if (vs.length > 1) g.append('line').attr('x1', x(d3.min(vs))).attr('x2', x(d3.max(vs))).attr('y1', cy).attr('y2', cy).style('stroke', 'var(--cds-chart-muted)').attr('stroke-width', 2);
      for (const [ap, v] of Object.entries(d.v)) g.append('circle').attr('cx', x(v)).attr('cy', cy).attr('r', 5).style('fill', U.col(ap));
      if (d.v.STD && d.v.PV) g.append('text').attr('class', 'pm-val').attr('x', x(d.v.STD) + 9).attr('y', cy).attr('dy', '0.35em').text('×' + d3.format('.1~s')(d.v.STD / d.v.PV).replace('G', 'B'));
      g.on('pointermove', (ev) => { const [px, py] = d3.pointer(ev, el); tip.show(px, py, [{text: d.lab, bold: true}, ...Object.entries(d.v).map(([ap, v]) => ({color: U.col(ap), text: `${ap}: ${d3.format(',.4~g')(v)}`}))]); }).on('pointerleave', () => tip.hide());
    });
    U.legend(el, ['STD', 'NV', 'PV'].map((a) => ({label: a, color: U.col(a), square: true})));
  });

  // Table 3
  P.T3 = [['A1.3', 'frequent itemsets', 'pv-minsup', 'orig-cs-frequent'], ['A1.4', 'discriminative itemsets', 'pv', 'orig-cs-disc'], ['A2.1', 'sequences', 'pv-maxext', 'orig-ppic'], ['A2.2', 'sequences, length 1–6', 'pv-maxext', 'orig-ppic'],
    ['A3.1', 'timed: gap', 'pv-timed', 'orig-ppict'], ['A3.2', 'timed: gap + span', 'pv-timed', 'orig-ppict'], ['A3.3', 'timed: max-gap sweep', 'pv-timed', 'orig-ppict'], ['A3.4', 'timed: no limits', 'pv-timed', 'orig-ppict'], ['A4.2', 'episodes', 'pv', null], ['A4.3', 'episodes + window', 'pv', null]];
  dash.draw('p_t3', (el) => {
    if (!U.ready(el, ['blocks'])) return;
    const items = [];
    for (const [b, lab, pv, osc] of P.T3) {
      const p = P.b(b, pv); if (!p) continue;
      const ref = P.b(b, p.ref, p.ref), o = osc ? P.b(b, osc) : null, std = P.b(b, 'std');
      const pts = [{est: p.est, lo: p.lo, hi: p.hi, color: U.col('PV')}];
      if (o) pts.push({est: o.est, color: U.col('OscaR'), shape: 'square'});
      items.push({label: `${lab} (${b})`, pts, right: `${P.fx(p.est)} · ${ref ? ref.solved : '–'}/${p.solved}/${std ? std.solved : '–'} of ${p.n}`,
        tip: [...P.tipFor(`${lab} (${b}): ${pv} ÷ ${p.ref}`, p), ...(o ? [{color: U.col('OscaR'), text: `${osc} ÷ ${p.ref}: ${U.fmtX(o.est)}`}] : []), {text: `Solved NV ${ref ? ref.solved : '–'}, PV ${p.solved}, STD ${std ? std.solved : '–'} of ${p.n}`}]});
    }
    U.forest(el, items, {band: true, aria: 'PV over NV time ratio per plain-mining block, with the original OscaR implementation.', xLabel: 'Time ÷ NV reference (log; below 1 = faster)'});
    U.legend(el, [{label: 'PV ÷ NV (gm, 95% CI)', color: U.col('PV'), square: true}, {label: 'original OscaR ÷ NV', color: U.col('OscaR'), square: true}]);
  });

  // Fig. 2(a)
  P.F2TASK = ['fim', 'disc', 'spm', 'spm-timed', 'fem'];
  P.F2LAB = {fim: 'frequent itemsets', disc: 'discriminative', spm: 'sequences', 'spm-timed': 'timed sequences', fem: 'episodes'};
  P.f2pts = () => dash.data('pairs').data.filter((r) => P.T3.some(([b, , pv]) => r.block === b && r.arm === pv) && String(r.ref_rank) === '0');
  dash.draw('p_f2a', (el) => {
    if (!U.ready(el, ['pairs'])) return;
    const pts = P.f2pts().map((r) => ({r, x: U.num(r.ref_time_capped_s), y: U.num(r.time_capped_s), both: String(r.solved) === '1' && String(r.ref_solved) === '1'})).filter((p) => p.x > 0 && p.y > 0);
    if (!pts.length) return U.msg(el, 'No instance pairs.');
    const lo = 0.008, hi = U.TL * 1.4, h = 320;
    const {svg, w} = U.svg(el, h, 'Per-instance times, pattern variable against native variables with globals, log scales.');
    const {x, y} = U.frame(svg, w, h, {x: {log: true, domain: [lo, hi], label: 'Native variables + global (s, log)'}, y: {log: true, domain: [lo, hi], label: 'Pattern variable (s, log)'}});
    P.diag(svg, x, y, lo, hi);
    const tip = U.tip(el);
    svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (p) => x(p.x)).attr('cy', (p) => y(p.y)).attr('r', 3.2)
      .style('fill', (p) => (p.both ? C(P.F2TASK.indexOf(p.r.task)) : 'none')).style('stroke', (p) => C(P.F2TASK.indexOf(p.r.task))).attr('fill-opacity', 0.75)
      .on('pointermove', (ev, p) => { const [px, py] = d3.pointer(ev, el); tip.show(px, py, [{text: `${p.r.block} · ${p.r.dataset} · ${p.r.minsup}${p.r.query ? ' · ' + p.r.query : ''}`, bold: true}, {text: `NV ${U.fmt(p.x)} s · PV ${U.fmt(p.y)} s · ratio ${U.fmtX(U.num(p.r.ratio))}`}]); })
      .on('pointerleave', () => tip.hide());
    U.legend(el, P.F2TASK.map((t, i) => ({label: P.F2LAB[t], color: C(i), square: true})));
  });
  dash.draw('p_f2a_hist', (el) => {
    if (!U.ready(el, ['pairs'])) return;
    const rs = P.f2pts().filter((r) => String(r.solved) === '1' && String(r.ref_solved) === '1').map((r) => ({t: r.task, v: U.num(r.ratio)})).filter((o) => o.v > 0);
    if (!rs.length) return U.msg(el, 'No instances solved by both.');
    const lo = 0.25, hi = 4, nb = 32, lb = (v) => Math.min(nb - 1, Math.max(0, Math.floor((Math.log(v) - Math.log(lo)) / (Math.log(hi / lo) / nb))));
    const counts = d3.range(nb).map(() => P.F2TASK.map(() => 0));
    for (const o of rs) counts[lb(o.v)][P.F2TASK.indexOf(o.t)]++;
    const ymax = d3.max(counts, (c) => d3.sum(c)) || 1, h = 320;
    const {svg, w} = U.svg(el, h, 'Distribution of the per-instance PV over NV time ratio, log scale.');
    const {x, y, m} = U.frame(svg, w, h, {x: {log: true, domain: [lo, hi], ticks: [0.25, 0.5, 1, 2, 4], label: 'PV ÷ NV per instance (log)'}, y: {domain: [0, ymax * 1.1], label: 'Instances'}});
    svg.insert('rect', ':first-child').attr('x', x(0.95)).attr('width', x(1.05) - x(0.95)).attr('y', m.t).attr('height', h - m.b - m.t).style('fill', 'var(--cds-chart-grid)').attr('opacity', 0.7);
    const bw = (x(hi) - x(lo)) / nb;
    counts.forEach((c, i) => { let acc = 0; c.forEach((k, j) => { if (!k) return; svg.append('rect').attr('x', x(lo) + i * bw + 0.5).attr('width', bw - 1).attr('y', y(acc + k)).attr('height', y(acc) - y(acc + k)).style('fill', C(j)); acc += k; }); });
    const g = P.gmci(rs.map((o) => o.v), 400).est;
    svg.append('line').attr('x1', x(1)).attr('x2', x(1)).attr('y1', m.t).attr('y2', h - m.b).style('stroke', 'var(--cds-chart-reference)');
    svg.append('line').attr('x1', x(g)).attr('x2', x(g)).attr('y1', m.t).attr('y2', h - m.b).style('stroke', 'var(--color-fg)').attr('stroke-dasharray', '4 3');
    svg.append('text').attr('class', 'pm-val').attr('x', x(g) - 4).attr('y', m.t + 10).attr('text-anchor', 'end').text(`gm ${g.toFixed(2)}`);
  });

  // Fig. 2(b)
  P.F2B = [['nv-ppic-post', 'NV PPIC + post-filter', 'pair', 1], ['pv-timed', 'PV, termination check', 'pair', 3], ['nv-ppict', 'NV PPICt + span bound', 'abl', 4], ['pv-timed', 'PV, span bound', 'abl', 0]];
  dash.draw('p_f2b', (el) => {
    if (!U.ready(el, ['pairs', 'ablinst'])) return;
    const pr = dash.data('pairs').data.filter((r) => r.block === 'C3' && r.ref === 'nv-ppict');
    const ref = new Map(pr.filter((r) => r.arm === 'pv-timed').map((r) => [P.key(r), U.num(r.ref_time_capped_s)]));
    const ab = dash.data('ablinst').data.filter((r) => r.block === 'C3');
    const pts = [];
    P.F2B.forEach(([arm, lab, src, ci]) => {
      const rows = src === 'pair' ? pr.filter((r) => r.arm === arm) : ab.filter((r) => r.arm === arm);
      for (const r of rows) {
        const xv = ref.get(P.key(r)); if (!(xv > 0)) continue;
        const yv = src === 'pair' ? U.num(r.time_capped_s) : (String(r.solved) === '1' ? U.num(r.time_s) : U.TL);
        if (yv > 0) pts.push({lab, c: C(ci), x: xv, y: yv, r});
      }
    });
    if (!pts.length) return U.msg(el, 'No C3 instances.');
    const lo = 0.001, hi = U.TL * 1.4, h = 320;
    const {svg, w} = U.svg(el, h, 'Minimum span: each model against NV PPICt without the bound, log scales.');
    const {x, y} = U.frame(svg, w, h, {x: {log: true, domain: [lo, hi], label: 'NV PPICt, no bound (s, log)'}, y: {log: true, domain: [lo, hi], label: 'Time (s, log)'}});
    P.diag(svg, x, y, lo, hi);
    const tip = U.tip(el);
    svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (p) => x(p.x)).attr('cy', (p) => y(p.y)).attr('r', 3.2).style('fill', (p) => p.c).attr('fill-opacity', 0.8)
      .on('pointermove', (ev, p) => { const [px, py] = d3.pointer(ev, el); tip.show(px, py, [{text: `${p.r.dataset} · ${p.r.minsup} · ${p.r.query ?? ''}`, bold: true}, {color: p.c, text: `${p.lab}: ${U.fmt(p.y)} s`}, {text: `PPICt, no bound: ${U.fmt(p.x)} s`}]); })
      .on('pointerleave', () => tip.hide());
    U.legend(el, P.F2B.map(([, lab, , ci]) => ({label: lab, color: C(ci), square: true})));
  });
  dash.draw('p_f2b_slope', (el) => {
    if (!U.ready(el, ['ablinst'])) return;
    const pv = dash.data('ablinst').data.filter((r) => r.block === 'C3' && r.arm === 'pv-timed');
    if (!pv.length) return U.msg(el, 'No C3 instances.');
    const prs = pv.map((r) => ({r, a: String(r.default_solved) === '1' ? U.num(r.default_time_s) : U.TL, b: String(r.solved) === '1' ? U.num(r.time_s) : U.TL}));
    const ok = prs.filter((p) => String(p.r.solved) === '1' && String(p.r.default_solved) === '1');
    const ga = Math.exp(d3.mean(ok, (p) => Math.log(p.a))), gb = Math.exp(d3.mean(ok, (p) => Math.log(p.b))), gn = Math.exp(d3.mean(ok, (p) => Math.log(U.num(p.r.nodes_ratio))));
    const h = 320;
    const {svg, w} = U.svg(el, h, 'PV time per instance with the termination check and with the span bound, log scale.');
    const all = prs.flatMap((p) => [p.a, p.b]);
    const {x, y, m} = U.frame(svg, w, h, {x: {domain: [0, 1], ticks: [0, 1], fmt: (d) => (d ? 'span bound' : 'termination check')}, y: {log: true, domain: [d3.min(all) / 1.5, d3.max(all) * 1.5], label: 'PV time (s, log)'}, m: {r: 110, l: 0}});
    x.range([m.l + 50, w - m.r - 20]);
    svg.selectAll('.pm-axis').filter((d, i) => i === 0).remove();
    svg.append('g').attr('class', 'pm-axis').attr('transform', `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues([0, 1]).tickFormat((d) => (d ? 'span bound' : 'termination check')).tickSizeOuter(0));
    const tip = U.tip(el);
    for (const p of prs) {
      svg.append('line').attr('x1', x(0)).attr('x2', x(1)).attr('y1', y(p.a)).attr('y2', y(p.b)).style('stroke', U.col('PV')).attr('stroke-opacity', 0.35).attr('stroke-width', 1.2)
        .on('pointermove', (ev) => { const [px, py] = d3.pointer(ev, el); tip.show(px, py, [{text: `${p.r.dataset} · ${p.r.minsup} · ${p.r.query ?? ''}`, bold: true}, {text: `${U.fmt(p.a)} s → ${U.fmt(p.b)} s (×${U.fmt(p.b / p.a)})`}, {text: `nodes ×${U.fmt(U.num(p.r.nodes_ratio))}`}]); })
        .on('pointerleave', () => tip.hide());
    }
    svg.append('line').attr('x1', x(0)).attr('x2', x(1)).attr('y1', y(ga)).attr('y2', y(gb)).style('stroke', 'var(--color-fg)').attr('stroke-width', 2.5);
    svg.append('text').attr('class', 'pm-val').attr('x', x(1) + 8).attr('y', y(gb)).attr('dy', '-0.2em').text(`gm time ×${(gb / ga).toFixed(2)}`);
    svg.append('text').attr('class', 'pm-val').attr('x', x(1) + 8).attr('y', y(gb)).attr('dy', '1em').text(`gm nodes ×${gn.toFixed(2)}`);
  });

  // Table 4
  P.T4 = [
    ['closed itemsets (48)', [['NV, two covers', ['b', 'S1P', 'nv-dup']], ['NV, ClosedFim + rescan shortcut', ['b', 'S1P', 'nv-closedfim-rescan']], ['NV, ClosedFim + skip shortcut', ['b', 'S1P', 'nv-closedfim-skip']], ['NV, ClosedFim + both shortcuts', ['b', 'S1P', 'nv-closedfim-plus']], ['PV', ['b', 'S1P', 'pv-closed']], ['PV, private cover for Closed', ['b', 'S1P', 'pv-closed-unshared']]]],
    ['closed + cost + categories (16)', [['NV, two covers', ['b', 'B3.2', 'nv-dup']], ['PV', ['b', 'B3.2', 'pv-closed']]]],
    ['frequent + size/cost/categories (30)', [['NV CoverSize', ['b', 'B3.1', 'nv-coversize']], ['PV', ['b', 'B3.1', 'pv-minsup']]]],
    ['disc. + closed + minsup + cost + size (54)', [['PV', ['b', 'B3.3', 'pv']]]],
    ['discriminative sequences (17)', [['PV, one projection', ['b', 'S5', 'pv']]]],
    ['timed sequences + min. span (36)', [['NV PPIC + post-filter', ['b', 'C3', 'nv-ppic-post']], ['NV PPICt + span bound', ['a', 'C3', 'nv-ppict', 'span-bound']], ['PV, termination check', ['b', 'C3', 'pv-timed']], ['PV, span bound', ['c3']]]],
    ['sequences + regular/count/length (60)', [['PV', ['b', 'B4.1', 'pv-maxext']], ['PV, symbol view', ['b', 'B4.1', 'pv-view']]]],
  ];
  P.kind = (lab) => (lab.includes('view') ? 3 : lab.startsWith('PV') ? 0 : (lab.includes('shortcut') || lab.includes('bound')) ? 5 : 1);
  P.KINDS = [[0, 'PV'], [1, 'NV, as shipped'], [5, "NV + PV's shortcut or bound"], [3, 'through a view']];
  dash.draw('p_t4', (el) => {
    if (!U.ready(el, ['blocks', 'abl', 'ablinst'])) return;
    const items = [];
    for (const [h, specs] of P.T4) {
      items.push({header: true, label: h});
      for (const [lab, spec] of specs) { const v = P.get(spec); if (v) items.push({label: lab, est: v.est, lo: v.lo, hi: v.hi, color: C(P.kind(lab)), right: `${P.fx(v.est)} · ${v.solved}/${v.n}`, tip: P.tipFor(`${h}: ${lab}`, v)}); }
    }
    U.forest(el, items, {band: true, aria: 'Combined queries: time of each model over the fused native reference.', xLabel: 'Time ÷ fused NV reference (gm, 95% CI, log)'});
    U.legend(el, P.KINDS.map(([i, l]) => ({label: l, color: C(i), square: true})));
  });

  // Fig. 3(a)
  P.CLOSED = [['pv-closed', 'PV Closed', 0, ''], ['pv-closed-unshared', 'PV Closed, private cover', 0, '6 3'], ['nv-closedfim-plus', 'NV ClosedFim+', 5, ''], ['nv-closedfim', 'NV ClosedFim', 1, ''],
    ['nv-dup', 'NV two covers', 1, '6 3'], ['nv-coverclosure', 'NV CoverClosure', 1, '2 3'], ['orig-closedpattern', 'ClosedPattern (Choco)', 3, '8 4'], ['orig-lcm-closed', 'LCM 5.3', 4, '8 4']];
  dash.draw('p_f3a', (el) => {
    if (!U.ready(el, ['cactus'])) return;
    const rows = dash.data('cactus').data.filter((r) => r.block === 'A1.2');
    const series = P.CLOSED.map(([arm, lab, ci, dsh]) => ({lab, c: C(ci), dsh, pts: rows.filter((r) => r.arm === arm).map((r) => [U.num(r.n_solved), U.num(r.time_s)]).sort((a, b) => a[0] - b[0])})).filter((s) => s.pts.length);
    if (!series.length) return U.msg(el, 'No closed-itemset curves.');
    const all = series.flatMap((s) => s.pts.map((p) => p[1])), h = 320;
    const {svg, w} = U.svg(el, h, 'Closed itemsets: instances solved within a time, per model.');
    const {x, y, m} = U.frame(svg, w, h, {x: {domain: [0, 48], label: 'Instances solved (of 48)'}, y: {log: true, domain: [d3.min(all) / 1.5, d3.max(all) * 1.5], label: 'Time (s, log)'}});
    for (const s of series) svg.append('path').attr('d', d3.line().x((d) => x(d[0])).y((d) => y(d[1]))(s.pts)).attr('fill', 'none').style('stroke', s.c).attr('stroke-width', 2).attr('stroke-dasharray', s.dsh);
    const tip = U.tip(el);
    const vl = svg.append('line').attr('class', 'pm-hover').attr('y1', m.t).attr('y2', h - m.b).attr('visibility', 'hidden');
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', w - m.l - m.r).attr('height', h - m.t - m.b).attr('fill', 'transparent')
      .on('pointermove', (ev) => { const [px, py] = d3.pointer(ev, el); const n = Math.max(1, Math.round(x.invert(px))); vl.attr('x1', x(n)).attr('x2', x(n)).attr('visibility', 'visible');
        tip.show(px, py, [{text: `${n} instances solved`, bold: true}, ...series.map((s) => ({s, p: s.pts.find((p) => p[0] === n)})).filter((o) => o.p).sort((a, b) => a.p[1] - b.p[1]).map((o) => ({color: o.s.c, text: `${o.s.lab}: ${U.fmt(o.p[1])} s`}))]); })
      .on('pointerleave', () => { vl.attr('visibility', 'hidden'); tip.hide(); });
    U.legend(el, series.map((s) => ({label: `${s.lab} (${s.pts.length})`, color: s.c, dash: s.dsh})));
  });
  dash.draw('p_f3a_bars', (el) => {
    if (!U.ready(el, ['blocks'])) return;
    const arms = ['pv-closed', 'nv-closedfim-plus', 'nv-closedfim', 'nv-dup', 'nv-coverclosure'];
    const data = arms.map((a) => { const r = dash.data('blocks').data.find((q) => q.block === 'A1.2' && q.arm === a && String(q.ref_rank) === '0'); const s = P.CLOSED.find((c) => c[0] === a); return {lab: s[1], c: C(s[2]), v: r ? U.num(r.us_per_node_median) : NaN}; }).filter((d) => isFinite(d.v));
    if (!data.length) return U.msg(el, 'No per-node costs.');
    const rowH = 30, h = data.length * rowH + 40;
    const {svg, w} = U.svg(el, h, 'Median microseconds per search node on closed itemsets.');
    const lw = Math.ceil(U.textW(svg, data.map((d) => d.lab))) + 12;
    const m = {l: lw, r: 40, t: 4, b: 36};
    const x = d3.scaleLinear().domain([0, d3.max(data, (d) => d.v) * 1.05]).range([m.l, w - m.r]);
    svg.append('g').attr('class', 'pm-axis').attr('transform', `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(4).tickSizeOuter(0));
    svg.append('text').attr('class', 'pm-albl').attr('x', (m.l + w - m.r) / 2).attr('y', h - 4).attr('text-anchor', 'middle').text('µs per node (median)');
    data.forEach((d, i) => {
      const cy = m.t + i * rowH;
      svg.append('text').attr('class', 'pm-lbl').attr('x', m.l - 8).attr('y', cy + rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text(d.lab);
      svg.append('rect').attr('x', m.l).attr('y', cy + 5).attr('width', x(d.v) - m.l).attr('height', rowH - 10).attr('rx', 2).style('fill', d.c);
      svg.append('text').attr('class', 'pm-val').attr('x', x(d.v) + 5).attr('y', cy + rowH / 2).attr('dy', '0.35em').text(d.v.toFixed(0));
    });
  });

  // Fig. 3(b)
  P.ABL = {'dyn-dispatch': 'dyn. dispatch', 'refinement-objects': 'refinement objects', events: 'six event kinds', 'coarse-events': 'coarse events', 'coarse-events events': 'coarse + six kinds', dense: 'dense bitsets', 'eager-views': 'eager views', 'support-cache cached': 'cached supports', 'support-cache incremental': 'incremental supports'};
  P.ABLB = ['B6.1', 'B6.2', 'B6.3', 'AB2', 'AB3', 'B6.4'];
  P.FAM = [['fim', 'FIM'], ['closed', 'closed'], ['disc', 'disc'], ['spm', 'seq']];
  dash.draw('p_f3b', (el) => {
    if (!U.ready(el, ['abl'])) return;
    const seen = new Set(), rows = [];
    for (const b of P.ABLB) for (const r of dash.data('abl').data.filter((q) => q.block === b && P.ABL[q.variant])) { const k = `${r.task}|${r.arm}|${r.variant}`; if (!seen.has(k)) { seen.add(k); rows.push(r); } }
    const fi = (t) => P.FAM.findIndex((f) => f[0] === t);
    const items = [...d3.group(rows, (r) => r.variant)].map(([v, rs]) => {
      rs.sort((a, b) => fi(a.task) - fi(b.task) || a.arm.localeCompare(b.arm));
      const ests = rs.map((r) => U.num(r.ratio_gm));
      return {label: P.ABL[v], max: d3.max(ests), pts: rs.map((r) => ({est: U.num(r.ratio_gm), lo: U.num(r.ratio_ci_lo), hi: U.num(r.ratio_ci_hi), color: C(fi(r.task)), hollow: r.approach === 'NV'})),
        right: `${P.fx(d3.min(ests))}–${P.fx(d3.max(ests))}`,
        tip: [{text: P.ABL[v], bold: true}, ...rs.map((r) => ({color: C(fi(r.task)), text: `${r.block} ${r.arm}: ${U.fmtX(U.num(r.ratio_gm))} [${U.fmtX(U.num(r.ratio_ci_lo))}, ${U.fmtX(U.num(r.ratio_ci_hi))}] · nodes ${U.fmtX(U.num(r.nodes_ratio_gm))}`}))]};
    }).sort((a, b) => a.max - b.max);
    U.forest(el, items, {band: true, aria: 'Cost of each abstraction choice: variant time over default.', xLabel: 'Variant time ÷ default (gm, 95% CI, log)'});
    U.legend(el, [...P.FAM.filter(([t]) => rows.some((r) => r.task === t)).map(([t, l]) => ({label: l, color: C(fi(t)), square: true})), {label: 'hollow = NV model', color: 'var(--cds-chart-muted)', square: true}]);
  });

  // Events
  P.EVA = [['pv-minsup', 'frequent itemsets'], ['pv-closed', 'closed itemsets'], ['pv', 'discriminative'], ['pv-maxext', 'sequences']];
  P.EVV = [['default', 'kernel markers (default)'], ['events', 'six event kinds'], ['coarse-events', 'coarse events, no marker'], ['coarse-events events', 'coarse + six kinds']];
  dash.draw('p_events', (el) => {
    if (!U.ready(el, ['ctr', 'abl'])) return;
    const c = dash.data('ctr').data.filter((r) => r.block === 'AB2');
    if (!c.length) return U.msg(el, 'No AB2 counters.');
    const barH = 15, gap = 14, h = P.EVA.length * (P.EVV.length * barH + gap) + 36;
    const {svg, w} = U.svg(el, h, 'Propagator calls per node, total and idle, with the time ratio, per event variant.');
    const lw = Math.ceil(U.textW(svg, P.EVA.map((a) => a[1]))) + 12;
    const m = {l: lw, r: 80, t: 4, b: 32};
    const x = d3.scaleLinear().domain([0, d3.max(c, (r) => U.num(r.propagator_calls_per_node)) * 1.02]).range([m.l, w - m.r]);
    svg.append('g').attr('class', 'pm-axis').attr('transform', `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickSizeOuter(0));
    svg.append('text').attr('class', 'pm-albl').attr('x', (m.l + w - m.r) / 2).attr('y', h - 4).attr('text-anchor', 'middle').text('Propagator calls per node (dark part: idle calls)');
    const tip = U.tip(el);
    let yy = m.t;
    for (const [arm, lab] of P.EVA) {
      const top = yy;
      P.EVV.forEach(([v, vl], j) => {
        const r = c.find((q) => q.arm === arm && q.variant === v); if (!r) return;
        const calls = U.num(r.propagator_calls_per_node), idle = U.num(r.propagator_idle_per_node);
        const t = v === 'default' ? 1 : (P.a('AB2', arm, v) || {}).est;
        const cy = yy + j * barH;
        svg.append('rect').attr('x', m.l).attr('y', cy + 1).attr('width', Math.max(1, x(calls) - m.l)).attr('height', barH - 2).style('fill', C(j)).attr('opacity', 0.35);
        svg.append('rect').attr('x', m.l).attr('y', cy + 1).attr('width', Math.max(0, x(idle) - m.l)).attr('height', barH - 2).style('fill', C(j));
        svg.append('text').attr('class', 'pm-val').attr('x', x(calls) + 5).attr('y', cy + barH / 2).attr('dy', '0.35em').text(`time ×${isFinite(t) ? t.toFixed(2) : '–'}`);
        svg.append('rect').attr('x', m.l).attr('y', cy).attr('width', w - m.l).attr('height', barH).attr('fill', 'transparent')
          .on('pointermove', (ev) => { const [px, py] = d3.pointer(ev, el); tip.show(px, py, [{text: `${lab} · ${vl}`, bold: true}, {text: `${d3.format('.3~g')(calls)} calls per node, ${d3.format('.3~g')(idle)} idle`}, {text: `Skipped ${d3.format('.3~g')(U.num(r.propagator_skips_per_node))} per node · time ×${isFinite(t) ? t.toFixed(2) : '–'}`}]); })
          .on('pointerleave', () => tip.hide());
      });
      svg.append('text').attr('class', 'pm-lbl').attr('x', m.l - 10).attr('y', top + P.EVV.length * barH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text(lab);
      yy += P.EVV.length * barH + gap;
    }
    U.legend(el, P.EVV.map(([, l], j) => ({label: l, color: C(j), square: true})));
  });

  // RQ4
  P.RQ4 = [['R1', 'pv-closed', 'terminate-first', 'terminate first (closed)'], ['R1', 'pv-minsup', 'terminate-first', 'terminate first (FIM)'], ['R1', 'pv-maxext', 'terminate-first', 'terminate first (seq)'],
    ['B6.5', 'pv-maxext', 'unit-append', 'commit forced symbol'], ['R1', 'nv-fim', 'nv-id-order', 'NV item-id order (FIM)'], ['R1', 'nv-closedfim', 'nv-id-order', 'NV item-id order (closed)'],
    ['M1P', 'nv', 'nv-id-order', 'NV item-id order (rules)'], ['C5', 'pv-minsup', 'order-weight', 'conversion order (min. avg.)']];
  dash.draw('p_rq4', (el) => {
    if (!U.ready(el, ['abl'])) return;
    const pts = P.RQ4.map(([b, arm, v, lab], i) => ({i: i + 1, lab, v: P.a(b, arm, v)})).filter((p) => p.v && isFinite(p.v.nodes));
    if (!pts.length) return U.msg(el, 'No search settings.');
    const h = 300;
    const {svg, w} = U.svg(el, h, 'Nodes ratio against time ratio for each search setting, log scales.');
    const {x, y, m} = U.frame(svg, w, h, {x: {log: true, domain: [0.7, 2], ticks: [0.7, 1, 1.5, 2], label: 'Nodes ratio (variant ÷ default, log)'}, y: {log: true, domain: [0.7, 2.6], ticks: [0.7, 1, 1.5, 2, 2.5], label: 'Time ratio (log)'}});
    svg.insert('rect', ':first-child').attr('x', m.l).attr('width', w - m.l - m.r).attr('y', y(1.05)).attr('height', y(0.95) - y(1.05)).style('fill', 'var(--cds-chart-grid)').attr('opacity', 0.7);
    const tip = U.tip(el);
    for (const p of pts) {
      const c = U.col(p.v.approach), g = svg.append('g');
      g.append('line').attr('x1', x(p.v.nodes)).attr('x2', x(p.v.nodes)).attr('y1', y(p.v.lo)).attr('y2', y(p.v.hi)).style('stroke', c).attr('stroke-width', 1.5);
      g.append('circle').attr('cx', x(p.v.nodes)).attr('cy', y(p.v.est)).attr('r', 7).style('fill', c);
      g.append('text').attr('x', x(p.v.nodes)).attr('y', y(p.v.est)).attr('dy', '0.35em').attr('text-anchor', 'middle').style('fill', 'var(--color-bg)').style('font-size', '9px').style('font-weight', '600').text(p.i);
      g.on('pointermove', (ev) => { const [px, py] = d3.pointer(ev, el); tip.show(px, py, [{text: `${p.i}. ${p.lab}`, bold: true}, {text: `Time ${U.fmtX(p.v.est)} [${U.fmtX(p.v.lo)}, ${U.fmtX(p.v.hi)}]`}, {text: `Nodes ${U.fmtX(p.v.nodes)}`}]); }).on('pointerleave', () => tip.hide());
    }
    const L = document.createElement('ol'); L.className = 'pm-legend'; L.style.paddingLeft = '1.2em'; L.style.display = 'block'; L.style.columns = '2 180px';
    for (const p of pts) { const li = document.createElement('li'); li.textContent = p.lab; L.appendChild(li); }
    el.appendChild(L);
  });

  // Concept win / tie / loss
  dash.draw('p_concept', (el) => {
    if (!U.ready(el, ['concept'])) return;
    const rows = dash.data('concept').data;
    const data = [['std', 'k-pattern decomposition'], ['orig-omegaps-mip', 'Boolean-circuit MIP']].map(([k, lab]) => {
      const m = rows.filter((r) => isFinite(U.num(r.pv)) && isFinite(U.num(r[k])));
      return {lab: `PV vs ${lab}`, win: m.filter((r) => U.num(r.pv) < U.num(r[k])).length, tie: m.filter((r) => U.num(r.pv) === U.num(r[k])).length, loss: m.filter((r) => U.num(r.pv) > U.num(r[k])).length};
    });
    const rowH = 30, h = data.length * rowH + 36;
    const {svg, w} = U.svg(el, h, 'Instances where PV finds a lower, equal or higher error than each competitor.');
    const lw = Math.ceil(U.textW(svg, data.map((d) => d.lab))) + 12;
    const m = {l: lw, r: 12, t: 4, b: 30};
    const x = d3.scaleLinear().domain([0, d3.max(data, (d) => d.win + d.tie + d.loss)]).range([m.l, w - m.r]);
    svg.append('g').attr('class', 'pm-axis').attr('transform', `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickSizeOuter(0));
    const cols = [U.col('PV'), 'var(--cds-chart-muted)', 'var(--color-bad)'];
    data.forEach((d, i) => {
      const cy = m.t + i * rowH;
      svg.append('text').attr('class', 'pm-lbl').attr('x', m.l - 8).attr('y', cy + rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text(d.lab);
      let acc = 0;
      [d.win, d.tie, d.loss].forEach((v, j) => {
        if (!v) return;
        svg.append('rect').attr('x', x(acc)).attr('y', cy + 4).attr('width', Math.max(0, x(acc + v) - x(acc) - 1)).attr('height', rowH - 8).style('fill', cols[j]);
        if (x(acc + v) - x(acc) > 16) svg.append('text').attr('x', (x(acc) + x(acc + v)) / 2).attr('y', cy + rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'middle').style('fill', j === 1 ? 'var(--color-fg)' : 'var(--color-bg)').style('font-size', '11px').text(v);
        acc += v;
      });
    });
    U.legend(el, [{label: 'PV lower error', color: cols[0], square: true}, {label: 'tie', color: cols[1], square: true}, {label: 'PV higher error', color: cols[2], square: true}]);
  });

  // Association rules
  dash.draw('p_rules', (el) => {
    if (!U.ready(el, ['blocks', 'pairs'])) return;
    const specs = [['PV ÷ native model', ['b', 'M1', 'pv', 'nv']], ['native ÷ CP4AR (same tree)', ['b', 'M1P', 'nv', 'orig-cp4ar']], ['PV ÷ CP4AR', ['b', 'M1P', 'pv', 'orig-cp4ar']], ['PV ÷ SPMF, all runs', ['b', 'M1', 'pv', 'orig-spmf-rules']]];
    const items = specs.map(([lab, s]) => { const v = P.get(s); return v && {label: lab, est: v.est, lo: v.lo, hi: v.hi, color: U.col(v.approach), right: P.fx(v.est), tip: P.tipFor(lab, v)}; }).filter(Boolean);
    const q = dash.data('pairs').data.filter((r) => r.block === 'M1' && r.arm === 'pv' && r.ref === 'orig-spmf-rules' && String(r.solved) === '1' && String(r.ref_solved) === '1');
    for (const [lab, f] of [['   SPMF runs under 5 s', (r) => U.num(r.ref_time_s) < 5], ['   SPMF runs of 5 s or more', (r) => U.num(r.ref_time_s) >= 5]]) {
      const v = P.gmci(q.filter(f).map((r) => U.num(r.ratio)));
      items.push({label: lab, pts: [{est: v.est, lo: v.lo, hi: v.hi, color: U.col('PV'), hollow: true}], right: `${P.fx(v.est)} · n=${v.k}`, tip: [{text: `PV ÷ SPMF,${lab}`, bold: true}, {text: `gm ${U.fmtX(v.est)} [${U.fmtX(v.lo)}, ${U.fmtX(v.hi)}] over ${v.k} instances (bootstrap)`}]});
    }
    U.forest(el, items, {band: true, aria: 'Association rules: time ratios of PV, the native model, CP4AR and SPMF.', xLabel: 'Time ratio (gm, 95% CI, log)'});
  });

  // G1
  dash.draw('p_g1', (el) => {
    if (!U.ready(el, ['pairs'])) return;
    const q = dash.data('pairs').data.filter((r) => r.block === 'G1' && r.ref === 'orig-spmf-cmspade' && String(r.ref_rank) === '0');
    const inst = [...d3.group(q, (r) => `${r.dataset} ${U.num(r.minsup)}`)].map(([lab, rs]) => {
      const pt = (arm) => { const r = rs.find((z) => z.arm === arm); return r ? {t: U.num(r.time_capped_s), ok: String(r.solved) === '1'} : null; };
      return {lab, ref: {t: U.num(rs[0].ref_time_capped_s), ok: String(rs[0].ref_solved) === '1'}, pv: pt('pv'), ps: pt('orig-spmf-prefixspan')};
    }).sort((a, b) => a.ref.t - b.ref.t);
    if (!inst.length) return U.msg(el, 'No G1 instances.');
    const M = [['pv', 'PV', U.col('PV')], ['ref', 'CM-SPADE', U.col('External')], ['ps', 'PrefixSpan', U.col('NV')]];
    const rowH = 24, h = inst.length * rowH + 44;
    const {svg, w} = U.svg(el, h, 'Sequences of itemsets: time per instance of PV, CM-SPADE and PrefixSpan, log scale.');
    const lw = Math.ceil(U.textW(svg, inst.map((d) => d.lab))) + 12;
    const m = {l: lw, r: 14, t: 4, b: 40};
    const all = inst.flatMap((d) => [d.ref, d.pv, d.ps].filter(Boolean).map((p) => p.t)).filter((v) => v > 0);
    const x = d3.scaleLog().domain([d3.min(all) / 1.5, d3.max(all) * 1.5]).range([m.l, w - m.r]);
    const xt = U.logTicks(x), yb = h - m.b;
    svg.append('g').attr('class', 'pm-grid').selectAll('line').data(xt).join('line').attr('x1', (d) => x(d)).attr('x2', (d) => x(d)).attr('y1', m.t).attr('y2', yb);
    svg.append('g').attr('class', 'pm-axis').attr('transform', `translate(0,${yb})`).call(d3.axisBottom(x).tickValues(xt).tickFormat(d3.format('~g')).tickSizeOuter(0));
    svg.append('text').attr('class', 'pm-albl').attr('x', (m.l + w - m.r) / 2).attr('y', h - 4).attr('text-anchor', 'middle').text('Time (s, log)');
    const tip = U.tip(el);
    inst.forEach((d, i) => {
      const cy = m.t + i * rowH + rowH / 2, g = svg.append('g');
      g.append('rect').attr('class', 'pm-rowhl').attr('x', 0).attr('y', cy - rowH / 2).attr('width', w).attr('height', rowH);
      g.append('text').attr('class', 'pm-lbl').attr('x', m.l - 10).attr('y', cy).attr('dy', '0.35em').attr('text-anchor', 'end').text(d.lab);
      const ts = M.map(([k]) => d[k]).filter(Boolean).map((p) => p.t);
      g.append('line').attr('x1', x(d3.min(ts))).attr('x2', x(d3.max(ts))).attr('y1', cy).attr('y2', cy).style('stroke', 'var(--cds-chart-muted)').attr('stroke-width', 1.5);
      for (const [k, , c] of M) { const p = d[k]; if (p && p.t > 0) g.append('circle').attr('cx', x(p.t)).attr('cy', cy).attr('r', 5).style('fill', p.ok ? c : 'var(--color-panel)').style('stroke', c).attr('stroke-width', 1.5); }
      g.on('pointermove', (ev) => { const [px, py] = d3.pointer(ev, el); tip.show(px, py, [{text: d.lab, bold: true}, ...M.filter(([k]) => d[k]).map(([k, l, c]) => ({color: c, text: `${l}: ${d[k].ok ? U.fmt(d[k].t) + ' s' : 'not solved'}`}))]); }).on('pointerleave', () => tip.hide());
    });
    U.legend(el, M.map(([, l, c]) => ({label: l, color: c, square: true})));
  });
})();
