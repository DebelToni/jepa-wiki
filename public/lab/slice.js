(() => {
  'use strict';
  const room = document.querySelector('#scope .slice-room');
  if (!room) return;
  const find = (selector) => room.querySelector(selector);
  const caseButtons = room.querySelectorAll('button[data-slice-case]');
  const angleButtons = room.querySelectorAll('button[data-slice-angle]');
  const scatter = find('.slice-scatter');
  const density = find('.slice-density');
  const slider = find('#slice-angle');
  const degrees = find('.slice-degrees');
  const score = find('.slice-score');
  const status = find('.slice-sr');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const n = 240;
  const tau = 2 * Math.PI;
  let seed = 9847;
  function uniform() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed + .5) / 4294967296;
  }
  const normal = Array.from({ length: n }, () => {
    const r = Math.sqrt(-2 * Math.log(uniform()));
    const a = tau * uniform();
    return [r * Math.cos(a), r * Math.sin(a)];
  });
  const clouds = {
    normal: { points: normal, note: 'N(0, I₂)', alt: 'Normal cloud. Every population projection is standard normal.' },
    diagonal: {
      points: normal.map(([g]) => [g, g]), note: 'x₁ = x₂ ∼ N(0, 1)',
      alt: 'Diagonal cloud. Both coordinates are standard normal and they are identical. The projected population standard deviation is',
    },
    ring: {
      points: Array.from({ length: n }, (_, i) => {
        const a = tau * (i + .5) / n;
        return [Math.SQRT2 * Math.cos(a), Math.SQRT2 * Math.sin(a)];
      }),
      note: 'Covariance I₂', alt: 'Ring with identity covariance. Each projection has more mass near its two ends than at its center.',
    },
    collapse: {
      points: Array.from({ length: n }, () => [0, 0]),
      note: 'All points at (0, 0)', alt: 'Collapsed cloud. All 240 projections are zero at every angle.',
    },
  };

  // One column of A in LeJEPA MINIMAL.md. The factor of two is in the weights.
  const dt = 3 / 16;
  const knots = Array.from({ length: 17 }, (_, i) => {
    const t = i * dt;
    const phi = Math.exp(-t * t / 2);
    return { t, phi, weight: (i === 0 || i === 16 ? dt : 2 * dt) * phi };
  });
  function statistic(values) {
    let total = 0;
    for (const { t, phi, weight } of knots) {
      let real = 0, imag = 0;
      for (const s of values) {
        real += Math.cos(t * s);
        imag += Math.sin(t * s);
      }
      total += weight * ((real / values.length - phi) ** 2 + (imag / values.length) ** 2);
    }
    return total * values.length;
  }

  // Fixed data coordinates allow comparison between angles and between clouds.
  const cx = 150, cy = 108, scale = 26, half = 94;
  const sx = (x) => cx + x * scale;
  const sy = (y) => cy - y * scale;
  const nBins = 21, binWidth = .4, edge = nBins * binWidth / 2, limit = .6;
  const hx = (s) => 38 + (s + edge) * (249 / (2 * edge));
  const hy = (p) => 191 - p * (152 / limit);
  const f = (v) => v.toFixed(2);
  const line = (x1, y1, x2, y2) => `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`;
  const path = (name, d = '') => `<path class="slice-${name}" d="${d}"/>`;
  const label = (x, y, value, anchor = 'middle', name = 'ticktext') =>
    `<text class="slice-${name}" x="${f(x)}" y="${f(y)}" text-anchor="${anchor}">${value}</text>`;
  const circle = (x, y, r) => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}"/>`;
  const minus = (value) => String(value).replace('-', '−');

  const grid = [-3, -2, -1, 1, 2, 3].map((k) => (
    line(sx(k), cy - half, sx(k), cy + half) + line(cx - half, sy(k), cx + half, sy(k))
  )).join('');
  const touch = matchMedia('(pointer: coarse)');
  scatter.innerHTML = `<title>${touch.matches ? 'Use the angle slider to rotate' : 'Drag to rotate'}</title>
    ${path('rotate-mark', 'M282 25a7 7 0 1 1-2-8l2 2m0-4v4h-4')}
    ${path('gridline', grid + `M${cx - half} ${cy - half}h${2 * half}v${2 * half}h-${2 * half}Z`)}
    ${path('axis', line(cx - half, cy, cx + half, cy) + line(cx, cy - half, cx, cy + half))}
    ${[-3, 0, 3].map((k) => label(sx(k), 219, minus(k))).join('')}
    ${[-3, 3].map((k) => label(48, sy(k) + 4, minus(k), 'end')).join('')}
    ${label(252, cy + 5, 'x₁', 'start')}${label(cx + 6, 11, 'x₂', 'start')}
    ${path('guide')}${path('drops')}<g class="slice-points"/>
    <g class="slice-feet"/>${path('vector')}${label(0, 0, 'u', 'middle', 'vector-label')}<g class="slice-flight"/>`;
  const guide = find('.slice-guide');
  const dots = find('.slice-points');
  const drops = find('.slice-drops');
  const feet = find('.slice-feet');
  const vector = find('.slice-vector');
  const u = find('.slice-vector-label');
  const flight = find('.slice-flight');

  const ticks = [-4, -2, 0, 2, 4];
  const levels = [.2, .4, .6];
  const curve = Array.from({ length: 141 }, (_, i) => {
    const x = (2 * i / 140 - 1) * edge;
    const p = Math.exp(-x * x / 2) / Math.sqrt(tau);
    return `${i ? 'L' : 'M'}${f(hx(x))} ${f(hy(p))}`;
  }).join('');
  density.innerHTML = `${path('gridline', levels.map((p) => line(hx(-edge), hy(p), hx(edge), hy(p))).join(''))}
    ${path('axis', line(hx(-edge), hy(limit), hx(-edge), hy(0)) + line(hx(-edge), hy(0), hx(edge), hy(0)) +
      ticks.map((k) => line(hx(k), hy(0), hx(k), hy(0) + 4)).join(''))}
    ${levels.map((p) => label(32, hy(p) + 4, p.toFixed(1), 'end')).join('')}
    ${ticks.map((k) => label(hx(k), 208, minus(k))).join('')}${label(hx(0), 222, 'x · u')}
    ${path('bars')}${path('normal', curve)}<g class="slice-caps"/>
    ${label(286, 28, '', 'end', 'overflow')}`;
  const bars = find('.slice-bars');
  const caps = find('.slice-caps');
  const overflow = find('.slice-overflow');

  let cloud = 'diagonal', angle = 0, frame = 0, announceTimer, pointer = null;
  let traces = [], result = {};
  const traceIds = [6, 47, 86, 124, 169, 208];
  const diagonalTraces = normal.map(([x], i) => ({ x, i })).sort((a, b) => a.x - b.x)
    .filter((_, j) => j % 36 === 30).map(({ i }) => i);

  function renderCloud() {
    const { points, note } = clouds[cloud];
    find('.slice-case-note').textContent = note;
    dots.innerHTML = cloud === 'collapse' ? circle(cx, cy, 5) : points.map(([x, y]) =>
      circle(sx(x), sy(y), cloud === 'ring' ? 1.24 : 1.8)).join('');
    for (const button of caseButtons) button.setAttribute('aria-pressed', button.dataset.sliceCase === cloud);
  }

  function renderScatter(points, values, a, b) {
    const span = half / Math.max(Math.abs(a), Math.abs(b));
    guide.setAttribute('d', line(cx - span * a, cy + span * b, cx + span * a, cy - span * b));
    vector.setAttribute('d', line(cx, cy, sx(a), sy(b)) +
      `M${f(sx(.76 * a - .16 * b))} ${f(sy(.76 * b + .16 * a))}` +
      `L${f(sx(a))} ${f(sy(b))}L${f(sx(.76 * a + .16 * b))} ${f(sy(.76 * b - .16 * a))}`);
    u.setAttribute('x', sx(1.38 * a - .25 * b));
    u.setAttribute('y', sy(1.38 * b + .25 * a) + 4);
    const ids = cloud === 'diagonal' ? diagonalTraces : traceIds;
    traces = cloud === 'collapse' ? [] : ids.map((i) => {
      const [x, y] = points[i];
      return [sx(x), sy(y), sx(values[i] * a), sy(values[i] * b)];
    });
    drops.setAttribute('d', traces.map(([x, y, qx, qy]) => line(x, y, qx, qy)).join(''));
    feet.innerHTML = traces.map(([, , x, y]) => circle(x, y, 2.25)).join('');
  }

  function renderDensity(values) {
    const bins = Array(nBins).fill(0);
    for (const s of values) bins[Math.floor((s + edge) / binWidth)]++;
    let peak = 0;
    let markers = '';
    bars.setAttribute('d', bins.map((count, i) => {
      if (!count) return '';
      const p = count / (values.length * binWidth);
      peak = Math.max(peak, p);
      const x = hx(i * binWidth - edge), width = 249 / nBins, y = hy(Math.min(p, limit));
      if (p > limit) markers += `<path fill="var(--slice-gold)" d="M${f(x + width / 2)} ${y - 6}l-3 5h6Z"/>`;
      return `M${f(x + .65)} ${y}h${f(width - 1.3)}V${hy(0)}H${f(x + .65)}Z`;
    }).join(''));
    caps.innerHTML = markers;
    overflow.textContent = peak > limit ? `↑ ${peak.toFixed(2)} peak` : '';
  }

  function announce() {
    clearTimeout(announceTimer);
    const { s, mean, sd, populationSD } = result;
    const formattedMean = Math.abs(mean) < .005 ? '0.00' : mean.toFixed(2);
    const explanation = clouds[cloud].alt + (cloud === 'diagonal' ? ` ${populationSD.toFixed(2)}.` : '');
    status.textContent = `${explanation} Angle ${angle} degrees. Sample mean ${formattedMean}, ` +
      `standard deviation ${sd.toFixed(2)}. Single-slice statistic ${s.toFixed(2)}.`;
  }

  function stopTrace() {
    cancelAnimationFrame(frame);
    flight.replaceChildren();
  }

  function trace() {
    stopTrace();
    if (reducedMotion.matches || !traces.length) return;
    const start = performance.now();
    function step(now) {
      const t = Math.min(1, (now - start) / 290);
      if (t >= 1) return stopTrace();
      const m = 1 - (1 - t) ** 2;
      flight.innerHTML = traces.map(([x, y, qx, qy]) => circle(x + m * (qx - x), y + m * (qy - y), 2.5)).join('');
      frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
  }

  function render() {
    stopTrace();
    const radians = angle * Math.PI / 180;
    const a = Math.cos(radians), b = Math.sin(radians);
    const { points } = clouds[cloud];
    const values = points.map(([x, y]) => x * a + y * b);
    const mean = values.reduce((sum, s) => sum + s, 0) / n;
    const sd = Math.sqrt(values.reduce((sum, s) => sum + (s - mean) ** 2, 0) / n);
    result = { s: statistic(values), mean, sd, populationSD: Math.abs(a + b) };
    slider.value = angle;
    slider.setAttribute('aria-valuetext', `${angle} degrees`);
    degrees.textContent = `${minus(angle)}°`;
    score.textContent = result.s.toFixed(2);
    for (const button of angleButtons) button.setAttribute('aria-pressed', Number(button.dataset.sliceAngle) === angle);
    renderScatter(points, values, a, b);
    renderDensity(values);
  }

  for (const button of caseButtons) button.addEventListener('click', () => {
    cloud = button.dataset.sliceCase;
    renderCloud();
    render();
    announce();
    trace();
  });
  for (const button of angleButtons) button.addEventListener('click', () => {
    angle = Number(button.dataset.sliceAngle);
    render();
    announce();
    trace();
  });
  slider.addEventListener('input', () => {
    angle = slider.valueAsNumber;
    render();
    clearTimeout(announceTimer);
    announceTimer = setTimeout(announce, 220);
  });
  slider.addEventListener('change', () => {
    announce();
    trace();
  });

  function rotate(event) {
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(scatter.getScreenCTM().inverse());
    const dx = point.x - cx, dy = cy - point.y;
    if (dx * dx + dy * dy < 49) return;
    const next = Math.round(Math.atan2(dy, dx) * 180 / Math.PI) || 0;
    if (next === angle) return;
    angle = next;
    render();
  }
  scatter.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch' || pointer !== null || event.button !== 0) return;
    clearTimeout(announceTimer);
    pointer = event.pointerId;
    scatter.setPointerCapture(pointer);
    rotate(event);
  });
  scatter.addEventListener('pointermove', (event) => {
    if (event.pointerId === pointer) rotate(event);
  });
  scatter.addEventListener('lostpointercapture', (event) => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    announce();
    trace();
  });
  reducedMotion.addEventListener('change', stopTrace);
  renderCloud();
  render();
  announce();
})();
